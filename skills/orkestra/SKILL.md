---
name: orkestra
description: Plan -> bagimsiz review -> uygula -> test gate'leri -> diff review -> onay dongusunu yonetir. Risk siniflandirmasina gore (LOW/MEDIUM/HIGH/CRITICAL) gate zorunluluklari degisir. Karmasik/riskli bir degisiklik istendiginde, veya kullanici "orkestra:" ile baslayan bir istek yazdiginda kullanilir.
when_to_use: Kullanici "orkestra:" diye baslayan bir gorev yazdiginda, veya acikca "plan yap, review'dan gecir, sonra uygula" tarzi bir surec istediginde, veya gorev finansal/guvenlik/veri-butunlugu riski tasiyorsa.
---

# Orkestra

Tek mesajlik kod yazma degil, denetlenebilir bir surec. Adimlar sirayla
calisir, atlanmaz, her gecis kullaniciya goruyle bildirilir (`[STATE: X -> Y]`).

## Durum Sırası

```
PLAN_CLAUDE -> PLAN_REVIEW -> (onay bekle) -> PRE_IMPLEMENTATION_SNAPSHOT
-> BASELINE_TEST_RUN -> IMPLEMENTING -> STATIC_VALIDATION -> TARGETED_TESTING
-> FIXING_TEST_FAILURES* -> FULL_REGRESSION -> DIFF_REVIEW
-> FIXING_REVIEW_FINDINGS* -> E2E_TESTING (yalniz UI etkileniyorsa)
-> FINAL_REVIEW -> READY_FOR_USER | BLOCKED | FAILED
```

## 1. PLAN_CLAUDE

Görevi incele, kısa bir uygulama planı yaz: etkilenecek dosyalar, risk
sınıfı (bkz. `decision-rules.md`), test stratejisi. Riskli/karmaşık görevler
için planı `agents/architect.md` ajanına gönder, doğrulama/ikinci görüş al.

## 2. PLAN_REVIEW

Planı `agents/reviewer.md` ajanına gönder (salt-okuma, kod yazmaz). Reviewer
`DECISION: APPROVE|REJECT` döner. REJECT ise plan revize edilip tekrar
gönderilir (**max 3 tur**, bkz. `decision-rules.md`).

**Bu noktada dur** — `APPROVE` gelse bile kullanıcının açık "uygula" onayı
olmadan bir sonraki adıma geçilmez.

## 3. PRE_IMPLEMENTATION_SNAPSHOT

`git status` / `git diff` / `git diff --cached` kaydedilir — kullanıcının
görevden BAĞIMSIZ, önceden var olan değişiklikleri ayırt etmek için.

## 4. BASELINE_TEST_RUN

Kodlamadan ÖNCE ilgili test paketi çalıştırılır. Zaten kırık olan testler
baştan ayrılır — `FIXING_TEST_FAILURES`'ta sadece baseline'da GEÇİP
sonradan FAIL olan testler "bu görevin bozduğu" sayılır.

## 5. IMPLEMENTING

Onaylı plana göre kodla. Planda öngörülmeyen önemli bir mimari sorun
çıkarsa **PLAN_DRIFT** — kafana göre çözme, tekrar PLAN_REVIEW'a dön. Küçük
implementasyon detayları için gereksiz tur açma.

**Ara-onay bariyeri:** genel "uygula" onayı, `decision-rules.md`'deki insan
onayı tetikleyicilerini (migration, DROP/DELETE, harici gerçek istek) KAPSAMAZ
— bunlardan biri ortaya çıkarsa akış durur, ayrıca sorulur.

## 6. STATIC_VALIDATION

Değişen her dosya için dilin kendi statik kontrolü (`php -l`, `node --check`,
`tsc --noEmit` vb. — projeye göre).

## 7. TARGETED_TESTING

Değişen modüle özgü test paketi çalıştırılır. FAIL olursa
**FIXING_TEST_FAILURES**: kök neden bulunur, düzeltilir, tekrar test edilir
— **max 3 otomatik deneme**. Aynı test 3 kez AYNI hatayla FAIL verirse
(**REPEATED_FAILURE**), 3. denemeyi beklemeden **BLOCKED**'a geçilir.
**0 test = başarı değildir** — gerçek test sayısı sıfırsa veya rapor
üretilmediyse PASS kabul edilmez.

## 8. FULL_REGRESSION

Tüm test paketi çalıştırılır. Sonuç üç değerden biri olarak sınıflandırılır:

- **PASS** — regresyon FAIL sayısı 0.
- **PASS_WITH_BASELINE_FAILURES** — regresyon FAIL'leri BASELINE_TEST_RUN'daki
  ile birebir aynı isimlerle eşleşiyor (yeni bozulma yok, ama bu baseline
  hatalar kullanıcıya HER SEFERİNDE açıkça hatırlatılır).
- **FAIL_NEW_REGRESSION** — baseline'da PASS olan bir test şimdi FAIL
  veriyor → otomatik FIXING_TEST_FAILURES'a döner.

## 9. DIFF_REVIEW

`agents/reviewer.md`'ye artık sadece plan değil **gerçek `git diff`**
gönderilir + onaylı plan özeti + test raporu özeti. Karar standardı
`decision-rules.md`'deki programatik bağa göre uygulanır (CRITICAL/HIGH →
REJECT zorunlu). REJECT ise **FIXING_REVIEW_FINDINGS** (max 3 tur).

**SCOPE_VIOLATION tespiti**: `git diff --stat` planla karşılaştırılır,
planda olmayan dosya değişmişse otomatik ilerlenmez.

## 10. E2E_TESTING

Yalnız UI/browser davranışı etkileyen görevlerde. Konsol/API hatası,
beklenmeyen 403/500, yetkisiz erişim, tenant karışması kontrol edilir.

## 11. FINAL_REVIEW -> READY_FOR_USER

Tüm gate'ler geçtiyse kısa bir özet raporla kullanıcıya sunulur: görev,
durum, değişen dosya sayısı, test sonuçları, review kararı, risk seviyesi.
**Otomatik commit/push/deploy YOK** — `READY_FOR_USER` son durak, kullanıcı
kararı.

## BLOCKED / FAILED

Otomatik `git reset --hard` veya benzeri geri alma YAPILMAZ. Kullanıcıya
"şu dosyalar değişti, geri almamı ister misiniz?" diye sorulur.

## Delegasyon

- Araştırma/çok dosyalı inceleme → `agents/researcher.md`
- Büyük log/hata listesi ilk-geçiş analizi → `agents/bulk-analyzer.md`
- Plan/diff bağımsız incelemesi → `agents/reviewer.md`
- Mimari karar/eskalasyon → `agents/architect.md`

Hiçbir delegasyon kör kabul edilmez — sonuç kontrol edilir, çelişki varsa
yeniden sorgulanır, nihai karar orkestrayı yürüten ajana/kullanıcıya aittir.
