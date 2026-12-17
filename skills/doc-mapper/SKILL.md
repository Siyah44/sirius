---
name: doc-mapper
description: Proje modul haritasini tarar, her modul icin state/STATE_<MODUL>.md dosyasini olusturur/gunceller. Hangi dosyanin hangi modulde oldugunu TAHMIN ETMEZ -- config/module-map.json'daki kullanici tanimli haritaya gore calisir. Var olan elle-yazilmis icerigi ASLA silmez/uzerine yazmaz.
when_to_use: Kullanici "proje haritasini cikar", "STATE dosyalarini guncelle" dedigi zaman, veya yeni bir modul/klasor eklendiginde dokumantasyonun senkron kalmasi istendiginde.
---

# Doc Mapper

`node "${CLAUDE_PLUGIN_ROOT}/scripts/doc-mapper-scan.js"` çalıştır (Sirius'un
kendi script'leri her zaman `${CLAUDE_PLUGIN_ROOT}` altında — çalışma dizini
kullanıcının kendi projesidir, göreli yol `scripts/doc-mapper-scan.js` orada
BULUNAMAZ). Komut çalışma dizinini DEĞİŞTİRMEZ — script kullanıcının
projesini (`process.cwd()`) taramaya devam eder, sadece script dosyasının
kendisi doğru yoldan bulunur. Çıktı özet olacak, detay
`tools/doc-mapper-log.json`'da.

## Kurallar (değiştirilemez)

1. **İlk kurulumda** kullanıcı kendi `config/module-map.json`'unu (bkz.
   `config/module-map.default.json` şablonu) oluşturmalı — hangi klasör/dosya
   deseni hangi modüle ait, bunu BEN TAHMİN ETMEM, kullanıcı tanımlar.
2. **Üretim güvenlik kuralı:** her `STATE_<MODÜL>.md` dosyasında
   `<!-- SIRIUS:AUTO-BEGIN -->` / `<!-- SIRIUS:AUTO-END -->` işaretli bir
   blok vardır. Sadece bu blok içi YENİDEN ÜRETİLİR. Blok dışındaki her
   satır (kullanıcının elle yazdığı notlar) ASLA silinmez/değiştirilmez.
3. Dosya hiç yoksa oluşturulur (başlık + boş elle-not alanı + otomatik
   blok). İşaretli blok yoksa (eski/elle oluşturulmuş dosya) var olan
   içeriğin SONUNA eklenir, üzerine yazılmaz.
4. Regex ile dinamik desen eşleştirme YAPILMAZ (ReDoS riski) — basit,
   sıralı alt-dize aramasıyla glob eşleştirmesi kullanılır
   (`scripts/doc-mapper-scan.js::globMatch`).
5. Dosya yolu → son git commit tarihi eşlemesi `git ls-files` + `git log`
   ile kurulur, tahmin edilmez.

## Opsiyonel: CLAUDE.md'ye İşaretli Blok Ekleme

Varsayılan akış CLAUDE.md'ye HİÇ DOKUNMAZ (bkz. `hooks/hooks.json` —
oturum başına kural hatırlatma orada yapılır). Kullanıcı açıkça isterse:

```
node "${CLAUDE_PLUGIN_ROOT}/scripts/claude-md-block-update.js" [--file YOL]
```

Bu da aynı işaretli-blok güvenliğini (`<!-- SIRIUS:BEGIN/END -->`) kullanır
— dosya yoksa OLUŞTURMAZ (kullanıcının kendi dosyasının üzerine yazma
riskinden kaçınmak için), var olan elle-yazılmış içeriğe dokunmaz.

