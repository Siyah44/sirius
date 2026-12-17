#!/usr/bin/env node
// SessionStart hook -- Sirius'un kendi kurallarini duz metin olarak stdout'a
// basar, Claude Code bunu otomatik baglama ekler. Dosya yazmaz, CLAUDE.md'ye
// dokunmaz (varsayilan, guvenli yol).
//
// ILK KURULUM TESPITI: Claude Code'da "plugin kuruldu" diye ayri bir hook
// olayi YOK (dogrulandi, Context7/resmi dokumantasyon) -- en yakin, dogru
// mekanizma: CLAUDE_PLUGIN_DATA (surumler arasi kalici veri klasoru, her
// hook surecine zaten enjekte ediliyor) icinde bir marker dosyasi ara. Yoksa
// bu GERCEKTEN ilk oturum demektir -- orkestra-doctor taramasini OTOMATIK
// calistirip sonucu bu oturumun baglamina ekleriz (kullanici bir sey
// yapmadan), VE marker dosyasini olusturup bir DAHA tekrarlamayiz.
import { existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const pluginData = process.env.CLAUDE_PLUGIN_DATA;
const markerPath = pluginData ? join(pluginData, '.sirius-onboarded') : null;

const baseReminder =
  'Sirius eklentisi aktif. Kisa hatirlatma:\n' +
  '- "orkestra:" ile baslayan bir istek gelirse skills/orkestra/SKILL.md protokolunu uygula.\n' +
  '- Script ciktilari ozet olmali, detay ayri log dosyasina (token verimliligi).\n' +
  '- Hicbir kurulum otomatik calistirilmaz, sadece tespit edilip onay istenir.';

async function firstRunDoctorSummary() {
    try {
        const { scanTools } = await import(pathToFileURL(join(__dirname, 'doctor-scan.js')));
        const { findings } = scanTools();
        if (!findings.length) return 'Ilk kurulum taramasi: eksik/surum farkli arac bulunamadi.';
        const lines = findings.map((f) => `  - [${f.type}] ${f.name} -> ${f.action}`).join('\n');
        return 'Ilk kurulum taramasi (orkestra-doctor otomatik calisti):\n' + lines +
            '\nKullaniciya bu listeyi goster, hangilerini kurmak istedigini SOR -- hicbirini onaysiz kurma.';
    } catch (e) {
        return `Ilk kurulum taramasi calistirilamadi: ${e.message}`;
    }
}

async function main() {
    let text = baseReminder;

    if (markerPath && !existsSync(markerPath)) {
        const doctorSummary = await firstRunDoctorSummary();
        text += '\n\n' + doctorSummary;
        try {
            mkdirSync(pluginData, { recursive: true });
            writeFileSync(markerPath, new Date().toISOString());
        } catch {
            // Marker yazilamazsa bir sonraki oturumda tekrar dener -- zararsiz.
        }
    }

    console.log(text);
}

main();
