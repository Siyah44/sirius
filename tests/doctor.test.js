import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { globMatch } from '../scripts/doc-mapper-scan.js';
import { upsertMarkerBlock } from '../scripts/lib/marker-upsert.js';

test('globMatch: joker karaktersiz desen tam basla-ile eslesir', () => {
    assert.equal(globMatch('skills/orkestra/SKILL.md', 'skills/orkestra/'), true);
    assert.equal(globMatch('agents/reviewer.md', 'skills/orkestra/'), false);
});

test('globMatch: "*" joker karakteri dogru eslesir', () => {
    assert.equal(globMatch('config/providers.default.json', 'config/providers*'), true);
    assert.equal(globMatch('config/tool-versions.lock.json', 'config/providers*'), false);
});

test('globMatch: joker ortada da calisir', () => {
    assert.equal(globMatch('core/AssetFinanceLinkService.php', 'core/*Service.php'), true);
    assert.equal(globMatch('core/AssetFinanceLinkApi.php', 'core/*Service.php'), false);
});

test('upsertMarkerBlock: dosya yoksa ve createIfMissing=false ise hata firlatir', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sirius-test-'));
    const filePath = join(dir, 'yok.md');
    assert.throws(() => upsertMarkerBlock(filePath, '<!--B-->', '<!--E-->', 'icerik', false));
    rmSync(dir, { recursive: true, force: true });
});

test('upsertMarkerBlock: ikinci cagri elle eklenen icerigi KORUR', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sirius-test-'));
    const filePath = join(dir, 'test.md');

    upsertMarkerBlock(filePath, '<!--B-->', '<!--E-->', 'v1', '# Baslik');
    appendFileSync(filePath, 'ELLE EKLENEN SATIR\n');

    const action = upsertMarkerBlock(filePath, '<!--B-->', '<!--E-->', 'v2', '# Baslik');
    const sonHal = readFileSync(filePath, 'utf8');

    assert.equal(action, 'updated');
    assert.ok(sonHal.includes('v2'), 'yeni icerik blokta olmali');
    assert.ok(!sonHal.includes('v1'), 'eski blok icerigi silinmeli');
    assert.ok(sonHal.includes('ELLE EKLENEN SATIR'), 'elle eklenen satir KORUNMALI');

    rmSync(dir, { recursive: true, force: true });
});
