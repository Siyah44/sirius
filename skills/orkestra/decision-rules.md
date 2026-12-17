# Orkestra Karar Standardı

Bu dosya `skills/orkestra/SKILL.md` ve `agents/reviewer.md` tarafından ortak
referans alınır — tek kaynak, iki yerde kopya tutulmaz.

## Risk Sınıflandırması

Her görev, implementasyona başlamadan önce 4 sınıftan birine atanır:

- **LOW** — metin/görsel değişiklik, davranış etkisi yok. Statik kontrol +
  dar kapsamlı test yeterli.
- **MEDIUM** — normal CRUD/iş akışı değişikliği. Statik kontrol + hedefli
  test + regresyon.
- **HIGH** — kimlik doğrulama, yetkilendirme, ödeme/finansal hesaplama,
  çoklu-kiracı (multi-tenant) izolasyon, veri silme/geri alınamaz işlem.
  Tam regresyon + bağımsız diff review + (varsa UI) E2E ZORUNLU.
- **CRITICAL** — para/muhasebe kayıt mekanizması, güvenlik altyapısı, kimlik
  doğrulama çekirdeği, canlı veritabanı migration'ı, üretim ortamına
  doğrudan etki. HIGH'ın tamamı + insan onayı ZORUNLU, tur limitleri
  gevşetilmez.

## Programatik Karar Bağı (reviewer'ın "genel izlenimine" bırakılmaz)

- **CRITICAL bulgu varsa → DECISION mutlaka REJECT.**
- **HIGH bulgu varsa → DECISION mutlaka REJECT.**
- **MEDIUM** → reviewer'ın takdirine bırakılır, APPROVE ile birlikte gelebilir.
- **LOW** → APPROVE olabilir.
- **INVALID_REVIEW_DECISION**: reviewer `DECISION: APPROVE` derken aynı
  yanıtta CRITICAL veya HIGH bulgu listeliyorsa, bu APPROVE GEÇERSİZ sayılır
  — otomatik düzeltme turuna geçilir, kullanıcıya "reviewer'ın kararı
  tutarsızdı" diye açıkça bildirilir. CRITICAL/HIGH asla görmezden gelinmez.

## İnsan Onayı Zorunlu Tetikleyicileri

Aşağıdaki durumlarda, görev onaylanmış olsa bile akış durur ve AYRICA
sorulur (tek bir genel onay bunları kapsamaz):

- Üretim ortamına deploy / `git push` / canlı sunucuya dosya yükleme
- Veritabanı migration çalıştırma
- `DROP` / `TRUNCATE` / toplu `DELETE`
- Geri dönüşü zor finansal kayıt değişikliği
- Kimlik bilgisi / güvenlik politikası değişikliği
- Harici bir servise gerçek istek (ödeme, belge gönderimi, gerçek e-posta/SMS)

## Tur Limitleri

Plan review ve diff review turları en fazla **3 tur**. 3. turdan sonra hâlâ
REJECT ise otomatik devam edilmez, sonuç olduğu gibi kullanıcıya raporlanır.

## Kapsam Dışına Çıkma Tespiti (Scope Violation)

Uygulama bitince `git diff --stat` planla karşılaştırılır. Planda olmayan
bir dosya değişmişse, bir dosya baştan yeniden yazılmışsa, kullanıcı kodu
silinmiş gibi görünüyorsa → otomatik ilerlenmez, gerekçeyle geri dönülür.
