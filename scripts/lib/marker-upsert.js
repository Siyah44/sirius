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
    if (existing.includes(beginMarker) && existing.includes(endMarker)) {
        const before = existing.split(beginMarker)[0];
        const after = existing.split(endMarker)[1] ?? '';
        writeFileSync(filePath, before + beginMarker + '\n' + blockBody + '\n' + endMarker + after);
        return 'updated';
    }
    // Isaretli blok yok -- VAR OLAN ICERIGE DOKUNMADAN sona ekle.
    writeFileSync(filePath, existing.replace(/\s*$/, '\n\n') + beginMarker + '\n' + blockBody + '\n' + endMarker + '\n');
    return 'appended';
}
