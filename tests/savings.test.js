import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
    _setLedgerPathForTests,
    loadLedger,
    recordCall,
    buildSavingsReport,
    estimateSavingsUsd,
    estimateTokensFromChars
} from '../scripts/lib/savings-ledger.js';

// Her test kendi izole dosya yolunu kullanir -- gercek CLAUDE_PLUGIN_DATA/
// tmpdir'deki kalici sirius-metrics.json'a ASLA dokunmaz.
function freshLedgerPath() {
    const dir = mkdtempSync(join(tmpdir(), 'sirius-savings-test-'));
    const path = join(dir, 'sirius-metrics.json');
    _setLedgerPathForTests(path);
    return { dir, path };
}

test('estimateTokensFromChars: kaba chars/4 tahmini, negatif/NaN icin 0', () => {
    assert.equal(estimateTokensFromChars(400), 100);
    assert.equal(estimateTokensFromChars(0), 0);
    assert.equal(estimateTokensFromChars(-10), 0);
});

test('estimateSavingsUsd: ucretsiz saglayici (groq/nvidia) icin tasarruf = tam baseline maliyeti', () => {
    const savings = estimateSavingsUsd('groq', 1_000_000);
    assert.equal(savings, 6); // baseline (anthropic) 6 USD/1M - 0 (groq ucretsiz) = 6
});

test('estimateSavingsUsd: anthropic kullanildiginda tasarruf sifir (baseline ile ayni saglayici)', () => {
    assert.equal(estimateSavingsUsd('anthropic', 1_000_000), 0);
});

test('estimateSavingsUsd: ucretli ama anthropic-den ucuz saglayicida (deepseek) kismi tasarruf', () => {
    const savings = estimateSavingsUsd('deepseek', 1_000_000);
    assert.ok(savings > 0 && savings < 6, `beklenen 0 ile 6 arasi, gelen: ${savings}`);
});

test('estimateSavingsUsd: gecersiz/sifir token icin 0 doner', () => {
    assert.equal(estimateSavingsUsd('groq', 0), 0);
    assert.equal(estimateSavingsUsd('groq', NaN), 0);
    assert.equal(estimateSavingsUsd('groq', -5), 0);
});

test('recordCall + loadLedger: tek cagri sonrasi toplam/saglayici-bazli sayaclar dogru guncellenir', (t) => {
    const { dir } = freshLedgerPath();
    t.after(() => rmSync(dir, { recursive: true, force: true }));

    const res = recordCall('groq', 1000, { estimated: true });
    assert.equal(res.estimated, true);
    assert.ok(res.savingsUsd > 0);

    const ledger = loadLedger();
    assert.equal(ledger.totalCalls, 1);
    assert.equal(ledger.freeTierCalls, 1);
    assert.equal(ledger.byProvider.groq.calls, 1);
    assert.equal(ledger.byProvider.groq.tokens, 1000);
});

test('recordCall: ucretli saglayici freeTierCalls sayacini artirmaz', (t) => {
    const { dir } = freshLedgerPath();
    t.after(() => rmSync(dir, { recursive: true, force: true }));

    recordCall('deepseek', 2000);
    const ledger = loadLedger();
    assert.equal(ledger.totalCalls, 1);
    assert.equal(ledger.freeTierCalls, 0);
    assert.equal(ledger.byProvider.deepseek.calls, 1);
});

test('recordCall: bilinmeyen/tanimsiz providerId freeTierCalls sayacini artirmaz (regresyon)', (t) => {
    const { dir } = freshLedgerPath();
    t.after(() => rmSync(dir, { recursive: true, force: true }));

    const res1 = recordCall('unknown-provider', 1_000_000);
    const res2 = recordCall(undefined, 500_000);
    const res3 = recordCall('toString', 500_000);

    assert.equal(res1.savingsUsd, 0);
    assert.equal(res2.savingsUsd, 0);
    assert.equal(res3.savingsUsd, 0);

    const ledger = loadLedger();
    assert.equal(ledger.totalCalls, 3);
    assert.equal(ledger.freeTierCalls, 0);
    assert.equal(ledger.totalEstimatedSavingsUsd, 0);
});

test('recordCall: ardisik cagrilar birikir, sifirlanmaz', (t) => {
    const { dir } = freshLedgerPath();
    t.after(() => rmSync(dir, { recursive: true, force: true }));

    recordCall('groq', 1000);
    recordCall('groq', 500);
    recordCall('deepseek', 3000);

    const ledger = loadLedger();
    assert.equal(ledger.totalCalls, 3);
    assert.equal(ledger.freeTierCalls, 2);
    assert.equal(ledger.byProvider.groq.calls, 2);
    assert.equal(ledger.byProvider.groq.tokens, 1500);
    assert.equal(ledger.byProvider.deepseek.calls, 1);
});

test('buildSavingsReport: toplam cagri, ucretsiz-oran (%) ve tahmini USD tasarrufu dogru hesaplanir', (t) => {
    const { dir } = freshLedgerPath();
    t.after(() => rmSync(dir, { recursive: true, force: true }));

    recordCall('groq', 1_000_000);   // ucretsiz -> tam baseline tasarrufu (6 USD)
    recordCall('groq', 1_000_000);   // ucretsiz -> 6 USD daha
    recordCall('anthropic', 1_000_000); // baseline'in kendisi -> 0 USD tasarruf

    const report = buildSavingsReport();
    assert.equal(report.totalCalls, 3);
    assert.equal(report.freeTierCalls, 2);
    assert.equal(report.freeTierRatioPct, 66.7);
    assert.equal(report.totalEstimatedSavingsUsd, 12);
    assert.equal(report.byProvider.groq.calls, 2);
    assert.equal(report.byProvider.anthropic.calls, 1);
    assert.equal(report.byProvider.anthropic.estimatedSavingsUsd, 0);
    assert.match(report.note, /estimate/i);
    assert.ok(report.updatedAt);
});

test('buildSavingsReport: hic cagri yoksa sifir/bos degerler doner, hata firlatmaz', (t) => {
    const { dir } = freshLedgerPath();
    t.after(() => rmSync(dir, { recursive: true, force: true }));

    const report = buildSavingsReport();
    assert.equal(report.totalCalls, 0);
    assert.equal(report.freeTierRatioPct, 0);
    assert.equal(report.totalEstimatedSavingsUsd, 0);
    assert.deepEqual(report.byProvider, {});
});
