// Jenerik, surecler-arasi kalici "tasarruf sayaci" -- route_call basarili her
// cagridan sonra provider id + token sayisini kaydeder, get_savings_report
// toplam/saglayici-bazli/ucretsiz-oran/tahmini-USD-tasarrufu doner. Kullanicinin
// git reposuna HIC yazmaz -- CLAUDE_PLUGIN_DATA (plugin'in kalici veri dizini)
// varsa orada, yoksa os.tmpdir() altinda tek bir JSON dosyasi tutar.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';

// KABA, blended (giris/cikis ayrilmamis) USD/1M-token tahminleri -- gercek
// faturalamayi degil, "bu cagri yerine dogrudan Claude Sonnet kullansaydin
// ne kadar tutardi" kiyaslamasini KABACA gostermek icin. get_savings_report
// bunu `note` alaninda acikca "tahmini" olarak isaretler.
const USD_PER_MILLION_TOKENS = {
    groq: 0,
    nvidia: 0,
    deepseek: 0.27,
    openai: 0.375,
    anthropic: 6
};
const BASELINE_PROVIDER_ID = 'anthropic';

// Sadece testler icin -- gercek CLAUDE_PLUGIN_DATA/tmpdir yolunu kirletmeden
// izole bir dosya yoluna yonlendirmeyi saglar.
let pathOverride = null;
export function _setLedgerPathForTests(path) {
    pathOverride = path;
}

function ledgerPath() {
    if (pathOverride) return pathOverride;
    const base = process.env.CLAUDE_PLUGIN_DATA || tmpdir();
    return join(base, 'sirius-metrics.json');
}

function emptyLedger() {
    return { totalCalls: 0, freeTierCalls: 0, totalEstimatedSavingsUsd: 0, byProvider: {}, updatedAt: null };
}

export function loadLedger() {
    try {
        const raw = readFileSync(ledgerPath(), 'utf8');
        const parsed = JSON.parse(raw);
        return { ...emptyLedger(), ...parsed, byProvider: { ...(parsed.byProvider ?? {}) } };
    } catch {
        return emptyLedger();
    }
}

function saveLedger(ledger) {
    try {
        const p = ledgerPath();
        mkdirSync(dirname(p), { recursive: true });
        writeFileSync(p, JSON.stringify(ledger, null, 2));
    } catch {
        // Metrik kaydi basarisiz olursa route_call'un kendi cevabini BOZMAZ.
    }
}

function costUsd(providerId, tokens) {
    const rate = USD_PER_MILLION_TOKENS[providerId] ?? USD_PER_MILLION_TOKENS[BASELINE_PROVIDER_ID];
    return (tokens / 1_000_000) * rate;
}

export function estimateSavingsUsd(providerId, tokens) {
    if (!Number.isFinite(tokens) || tokens <= 0) return 0;
    const baseline = costUsd(BASELINE_PROVIDER_ID, tokens);
    const actual = costUsd(providerId, tokens);
    return Math.max(0, baseline - actual);
}

// usage alani olmayan saglayicilar icin kaba tahmin: ~4 karakter = 1 token.
export function estimateTokensFromChars(charCount) {
    return Math.max(0, Math.ceil(charCount / 4));
}

export function recordCall(providerId, tokens, options = {}) {
    const safeTokens = Number.isFinite(tokens) && tokens > 0 ? tokens : 0;
    const savingsUsd = estimateSavingsUsd(providerId, safeTokens);

    const ledger = loadLedger();
    ledger.totalCalls += 1;
    if ((USD_PER_MILLION_TOKENS[providerId] ?? 0) === 0) ledger.freeTierCalls += 1;
    ledger.totalEstimatedSavingsUsd += savingsUsd;

    const current = ledger.byProvider[providerId] ?? { calls: 0, tokens: 0, estimatedSavingsUsd: 0 };
    current.calls += 1;
    current.tokens += safeTokens;
    current.estimatedSavingsUsd += savingsUsd;
    ledger.byProvider[providerId] = current;

    ledger.updatedAt = new Date().toISOString();
    saveLedger(ledger);

    return { savingsUsd, estimated: Boolean(options.estimated) };
}

export function buildSavingsReport() {
    const ledger = loadLedger();
    const freeTierRatioPct = ledger.totalCalls > 0
        ? Math.round((ledger.freeTierCalls / ledger.totalCalls) * 1000) / 10
        : 0;
    return {
        totalCalls: ledger.totalCalls,
        freeTierCalls: ledger.freeTierCalls,
        freeTierRatioPct,
        byProvider: ledger.byProvider,
        totalEstimatedSavingsUsd: Math.round(ledger.totalEstimatedSavingsUsd * 10000) / 10000,
        updatedAt: ledger.updatedAt,
        note: 'Estimated vs. a direct Claude Sonnet baseline using rough, blended per-provider USD/1M-token rates -- not exact billing. Token counts come from each provider\'s own `usage` field when the API returns one, otherwise a chars/4 estimate (every recorded call carries its own `estimated` flag upstream).'
    };
}
