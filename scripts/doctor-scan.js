#!/usr/bin/env node
// Kurulu plugin/CLI'lari config/tool-versions.lock.json ile karsilastirir.
// Varsayilan cikti OZET -- detay tools/doctor-log.json'a yazilir (token verimliligi).
// Hicbir kurulum burada OTOMATIK CALISTIRILMAZ -- sadece komut/liste gosterilir.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
// LOCK_PATH Sirius'un KENDI config'i (plugin dizini altinda, sabit). LOG_PATH
// ise kullanicinin PROJESINE yazilir (process.cwd(), doc-mapper-scan.js ile
// ayni konvansiyon) -- __dirname kullanilsaydi log, eklentinin kurulu oldugu
// dizine (kullanicinin projesi degil, bazen salt-okunur bir konum) yazilirdi.
const LOCK_PATH = join(__dirname, '..', 'config', 'tool-versions.lock.json');
const LOG_PATH = join(process.cwd(), 'tools', 'doctor-log.json');

function getInstalledPlugins() {
    try {
        // Windows'ta 'claude' bir .cmd sarmalayicisi oldugu icin kabuk uzerinden
        // tek sabit komut string'i ile cagrilir (execFileSync + args + shell:true
        // Node 24'te DEP0190 uyarisi uretir). Linux/macOS'ta ise kabuk olmadan
        // dogrudan execFileSync kullanilir. Komut tamamen sabittir, dis girdi YOK.
        const out = process.platform === 'win32'
            ? execSync('claude plugin list --json', { encoding: 'utf8' }) // nosemgrep: javascript.lang.security.detect-child-process.detect-child-process
            : execFileSync('claude', ['plugin', 'list', '--json'], { encoding: 'utf8' }); // nosemgrep: javascript.lang.security.detect-child-process.detect-child-process
        return JSON.parse(out);
    } catch {
        return null; // claude CLI yok veya --json henuz desteklenmiyor olabilir.
    }
}

// scanTools(): findings dizisini DONDURUR, yan etkisi yok (console'a basmaz) --
// hem doctor-scan.js'in kendi main()'i hem de session-start.js (ilk kurulum
// taramasi icin) bunu REUSE eder, iki ayri tarama mantigi yazilmadi.
export function scanTools() {
    const lock = JSON.parse(readFileSync(LOCK_PATH, 'utf8'));
    const installed = getInstalledPlugins();
    const findings = [];

    for (const entry of lock.claudeCodePlugins) {
        const expectedId = `${entry.name}@${entry.marketplace}`;
        const found = installed?.find?.((p) => p.id === expectedId);
        if (!found) {
            findings.push({ type: 'eksik', name: entry.name, target: entry.pinnedVersion, action: `claude plugin install ${expectedId}` });
        } else if (entry.pinnedVersion !== 'unknown' && found.version && found.version !== entry.pinnedVersion) {
            findings.push({ type: 'surum_farkli', name: entry.name, installed: found.version, target: entry.pinnedVersion, action: `claude plugin install ${expectedId}` });
        }
    }

    for (const entry of lock.externalCliTools) {
        findings.push({ type: 'manuel_dogrulanmali', name: entry.name, target: entry.pinnedVersion, action: entry.installCommand, autoRun: entry.autoRun });
    }

    return { installed, findings };
}

function main() {
    const { installed, findings } = scanTools();

    mkdirSync(dirname(LOG_PATH), { recursive: true });
    writeFileSync(LOG_PATH, JSON.stringify({ scannedAt: new Date().toISOString(), findings }, null, 2));

    console.log(`=== Sirius Doctor Ozeti ===`);
    console.log(`Claude Code plugin kontrolu: ${installed ? 'yapildi' : 'claude CLI bulunamadi, atlandi'}`);
    console.log(`Toplam bulgu: ${findings.length}`);
    for (const f of findings) {
        console.log(`  [${f.type}] ${f.name} -> ${f.action}`);
    }
    console.log(`Detay: tools/doctor-log.json`);
    console.log(`NOT: hicbir kurulum otomatik calistirilmadi, yukaridaki komutlari onayladiktan sonra sen calistir.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    main();
}
