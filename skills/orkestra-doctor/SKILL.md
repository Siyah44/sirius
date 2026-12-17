---
name: orkestra-doctor
description: Sirius'un kendi bagimlilik durumunu (gerekli Claude Code eklentileri + harici CLI araclari) tarar, config/tool-versions.lock.json ile karsilastirir, eksik/surum-farkli olanlari TEK bir ozet listede gosterir. Hicbir kurulumu otomatik calistirmaz.
when_to_use: Kullanici "sirius hazir mi", "eksik arac var mi", "bagimliliklari kontrol et" dedigi zaman, veya Sirius ilk kurulumda kendini tanitirken.
---

# Sirius Doctor

`node "${CLAUDE_PLUGIN_ROOT}/scripts/doctor-scan.js"` calistir (calisma dizini
kullanicinin kendi projesi oldugu icin goreli yol `scripts/doctor-scan.js`
BULUNAMAZ -- Sirius'un kendi dosyalari her zaman `${CLAUDE_PLUGIN_ROOT}`
altindadir). Cikti ozet olacak, detay `tools/doctor-log.json`'da.

## Kurallar (degistirilemez)

1. **Hicbir kurulum otomatik calistirilmaz.** Bulgu listesindeki `action` komutu
   kullaniciya gosterilir, kullanici onaylayip kendisi calistirir.
2. **Tier ayrimi:**
   - Claude Code eklentileri (`claudeCodePlugins`): `claude plugin install <id>`
     komutu onerilir -- bu ilk-taraf, guvenilir bir kurulum yolu.
   - Harici CLI araclari (`externalCliTools`, ornek: semgrep'in pip paketi):
     sadece komut gosterilir, **otomatik calistirma yasak** (`autoRun: false`
     lock dosyasinda sabit).
3. **Lock dosyasi tek kaynak.** `config/tool-versions.lock.json`'a yeni bir arac
   eklemek normal bir kod degisikligi/PR'dir, otomatik surum bump YOK.
4. Cikti her zaman OZET + ayri log dosyasi (token verimliligi).
