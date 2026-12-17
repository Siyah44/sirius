#!/usr/bin/env node
// OPSIYONEL -- varsayilan akista HIC CAGRILMAZ. Kullanici acikca isterse
// elle calistirir: node scripts/claude-md-block-update.js
// Kullanicinin CLAUDE.md'sine (veya --file ile baska bir dosyaya) Sirius'un
// kendi kurallarini isaretli bir blok olarak ekler/gunceller. Blok disindaki
// elle yazilmis icerige ASLA dokunmaz (bkz. scripts/lib/marker-upsert.js).
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { upsertMarkerBlock } from './lib/marker-upsert.js';

const BEGIN = '<!-- SIRIUS:BEGIN -->';
const END = '<!-- SIRIUS:END -->';

const args = process.argv.slice(2);
const fileArgIdx = args.indexOf('--file');
const targetPath = resolve(fileArgIdx >= 0 ? args[fileArgIdx + 1] : 'CLAUDE.md');

if (!existsSync(targetPath)) {
    console.log(`UYARI: ${targetPath} bulunamadı. Önce dosyayı oluştur veya --file ile doğru yolu ver.`);
    console.log('Bu script yeni bir CLAUDE.md OLUŞTURMAZ (kullanıcının kendi dosyası üzerine yazma riskinden kaçınmak için).');
    process.exit(1);
}

const body = [
    '## Sirius Eklentisi',
    '',
    '- "orkestra:" ile başlayan görevler `skills/orkestra/SKILL.md` protokolüyle yürütülür.',
    '- Sağlayıcı yönlendirmesi (ücretsiz→ücretli kaskad) `mcp/router-server.js` üzerinden otomatik çalışır.',
    '- Eksik eklenti/CLI tespiti için `skills/orkestra-doctor` kullanılır, hiçbir kurulum otomatik çalıştırılmaz.',
].join('\n');

const action = upsertMarkerBlock(targetPath, BEGIN, END, body, false);
console.log(`${targetPath}: blok ${action}. Blok dışındaki içerik DOKUNULMADAN korundu.`);
