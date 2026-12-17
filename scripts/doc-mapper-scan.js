#!/usr/bin/env node
// Proje modul haritasini tarar, her modul icin state/STATE_<MODUL>.md
// dosyasini olusturur/gunceller. VAR OLAN EL-YAZISI ICERIGE DOKUNMAZ --
// sadece isaretli blok icini degistirir (bkz. scripts/lib/marker-upsert.js).
// Hangi dosyanin hangi module ait oldugunu TAHMIN ETMEZ -- config/
// module-map.json'daki (yoksa module-map.default.json) pathPrefixes'e gore
// calisir. Varsayilan cikti OZET, detay tools/doc-mapper-log.json'a yazilir.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { upsertMarkerBlock } from './lib/marker-upsert.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = process.cwd();

const AUTO_BEGIN = '<!-- SIRIUS:AUTO-BEGIN -->';
const AUTO_END = '<!-- SIRIUS:AUTO-END -->';

function loadModuleMap() {
    const userPath = join(repoRoot, 'config', 'module-map.json');
    const defaultPath = join(__dirname, '..', 'config', 'module-map.default.json');
    const path = existsSync(userPath) ? userPath : defaultPath;
    const isDefault = path === defaultPath;
    return { config: JSON.parse(readFileSync(path, 'utf8')), isDefault };
}

// git her platformda .exe (Windows dahil, claude'un .cmd sarmalayicisindan
// farkli -- dogrulandi: `where git` iki sonuc da .exe) -- shell:true GEREKSIZ,
// ayrica relPath git ls-files CIKTISINDAN gelen degisken bir deger oldugu icin
// shell:true ile birlikte gercek bir komut enjeksiyon riski olusturuyordu.
// Varsayilan execFileSync maxBuffer 1MB -- uzun gecmisli/buyuk bir repoda
// (orn. bir ERP projesi) bu asilip ENOBUFS firlatir, catch sessizce yutar ve
// TUM dosyalar "bilinmiyor" gorunur. 50MB'a cikarildi.
const GIT_MAX_BUFFER = 50 * 1024 * 1024;

function listRepoFiles() {
    try {
        const out = execFileSync('git', ['ls-files'], { cwd: repoRoot, encoding: 'utf8', maxBuffer: GIT_MAX_BUFFER });
        return out.split('\n').map((s) => s.trim()).filter(Boolean);
    } catch {
        return [];
    }
}

// Dosya basina ayri bir 'git log' sureci acmak yuzlerce dosyada yavas --
// TEK gecişte tum geçmiş taranır, her dosyanin EN SON (en yeni commit,
// log varsayilan olarak en yeniden en eskiye sıralar) gordugu tarih map'e
// yazilir, sonraki gorulmeler atlanir.
function buildCommitDateMap() {
    const map = new Map();
    let out;
    try {
        out = execFileSync('git', ['log', '--name-only', '--date=short', '--pretty=format:\x01%ad'], { cwd: repoRoot, encoding: 'utf8', maxBuffer: GIT_MAX_BUFFER });
    } catch {
        return map;
    }
    let currentDate = null;
    for (const line of out.split('\n')) {
        if (line.startsWith('\x01')) {
            currentDate = line.slice(1).trim();
        } else if (line.trim() && currentDate && !map.has(line.trim())) {
            map.set(line.trim(), currentDate);
        }
    }
    return map;
}

// Regex KULLANMAZ (ReDoS riskini mimari olarak ortadan kaldirir) -- "*" joker
// karakterini manuel olarak parca parca, sirali alt-dize aramasiyla eslestirir.
export function globMatch(file, pattern) {
    if (!pattern.includes('*')) return file.startsWith(pattern);
    const parts = pattern.split('*');
    let pos = 0;
    for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        if (part === '') continue;
        const idx = file.indexOf(part, pos);
        if (idx === -1) return false;
        if (i === 0 && idx !== 0) return false; // ilk parca basta olmali
        pos = idx + part.length;
    }
    const lastPart = parts[parts.length - 1];
    if (lastPart !== '' && !file.endsWith(lastPart)) return false;
    return true;
}

function matchesPrefix(file, prefixes) {
    return prefixes.some((p) => (p.includes('*') ? globMatch(file, p) : file.startsWith(p)));
}

function buildBlockBody(moduleName, files) {
    const rows = files.map((f) => `- \`${f.path}\` (son commit: ${f.date ?? 'bilinmiyor'})`).join('\n');
    return `**Modül:** ${moduleName}\n**Dosya sayısı:** ${files.length}\n**Son tarama:** ${new Date().toISOString().slice(0, 10)}\n\n${rows || '(eşleşen dosya yok)'}`;
}

function main() {
    const { config, isDefault } = loadModuleMap();
    if (isDefault) {
        console.log('UYARI: config/module-map.json bulunamadı, örnek (module-map.default.json) kullanılıyor.');
        console.log('Gerçek tarama için kendi haritanı config/module-map.json olarak oluştur.\n');
    }

    const allFiles = listRepoFiles();
    const commitDates = buildCommitDateMap();
    const summary = [];
    const detail = {};

    for (const mod of config.modules) {
        const matched = allFiles
            .filter((f) => matchesPrefix(f, mod.pathPrefixes))
            .map((path) => ({ path, date: commitDates.get(path) ?? null }));
        const filePath = join(repoRoot, config.stateDir, `STATE_${mod.name}.md`);
        const header = `# ${mod.name} — Durum Belgesi\n\n(Bu başlığın altına elle notlar eklenebilir, Sirius buraya hiç dokunmaz.)`;
        const action = upsertMarkerBlock(filePath, AUTO_BEGIN, AUTO_END, buildBlockBody(mod.name, matched), header);
        summary.push(`${mod.name}: ${matched.length} dosya (${action})`);
        detail[mod.name] = matched;
    }

    console.log('=== Sirius Doc-Mapper Özeti ===');
    summary.forEach((s) => console.log(`  ${s}`));
    console.log(`Detay: tools/doc-mapper-log.json`);

    mkdirSync(join(repoRoot, 'tools'), { recursive: true });
    writeFileSync(join(repoRoot, 'tools', 'doc-mapper-log.json'), JSON.stringify({ scannedAt: new Date().toISOString(), detail }, null, 2));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    main();
}
