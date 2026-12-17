// Ortak "isaretli blok guncelleme" mantigi -- hem doc-mapper-scan.js hem
// claude-md-block-update.js (opsiyonel) bunu kullanir, iki ayri kopya
// YAZILMADI. Blok disindaki icerige ASLA dokunmaz.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function upsertMarkerBlock(filePath, beginMarker, endMarker, blockBody, createIfMissing) {
    mkdirSync(dirname(filePath), { recursive: true });

    if (!existsSync(filePath)) {
        if (!createIfMissing) {
            throw new Error(`Dosya yok ve createIfMissing=false: ${filePath}`);
        }
        writeFileSync(filePath, `${createIfMissing}\n\n${beginMarker}\n${blockBody}\n${endMarker}\n`);
        return 'created';
    }

    const existing = readFileSync(filePath, 'utf8');
    const beginIdx = existing.indexOf(beginMarker);
    // endMarker, beginMarker'dan SONRA aranir -- blok disinda (ornegin
    // kullanicinin elle yazdigi bir aciklama metninde) marker metni
    // yanlislikla tekrar gecerse bile dogru blok sinirlari bulunur, split()
    // ile ilk/ikinci esleseme karisikligi (veri kaybi riski) olusmaz.
    const endIdx = beginIdx >= 0 ? existing.indexOf(endMarker, beginIdx + beginMarker.length) : -1;
    if (beginIdx >= 0 && endIdx >= 0) {
        const before = existing.slice(0, beginIdx);
        const after = existing.slice(endIdx + endMarker.length);
        writeFileSync(filePath, before + beginMarker + '\n' + blockBody + '\n' + endMarker + after);
        return 'updated';
    }
    // Isaretli blok yok -- VAR OLAN ICERIGE DOKUNMADAN sona ekle.
    writeFileSync(filePath, existing.replace(/\s*$/, '\n\n') + beginMarker + '\n' + blockBody + '\n' + endMarker + '\n');
    return 'appended';
}
