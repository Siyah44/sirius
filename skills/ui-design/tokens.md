# Token Katmanı — Yapı Sabit, Renk/Tema Parametrik

**Kaynak ilke:** Modern frontend mühendisliğinde en çok önerilen, yaygın
kabul görmüş bir desen — renk/tipografi/boşluk değerleri CSS custom
property (`--` önekli değişken) olarak TEK bir yerde tanımlanır, bileşenler
(kart/tab/buton/tablo) bu değişkenlere REFERANS verir, doğrudan sabit renk
yazmaz. **Bu dosya hiçbir projenin gerçek CSS kodunu içermez** — sadece
deseni/taksonomiyi tarif eder, her proje kendi değerlerini kendi değişken
setine yazar.

## Neden bu desen

- Bir ekranın rengini değiştirmek için 50 dosyada arama-değiştirme
  yapmazsın, tek değişken tanımını değiştirirsin.
- Kullanıcının "işleme göre renk değişsin" talebini (örn. kasa ekranı
  yeşil ağırlıklı, çek ekranı mavi ağırlıklı, uyarı/iptal kırmızı) doğal
  olarak karşılar — bileşen kodu DEĞİŞMEZ, sadece o bağlamda hangi
  değişken setinin aktif olduğu değişir.
- Google Material Design 3'ün "design tokens" kavramıyla aynı taksonomi
  (sadece isimlendirme/konsept referansı, kod kopyalanmadı).

## Önerilen Kategori Seti (her proje kendi gerçek değerlerini yazar)

- **Marka/vurgu renkleri**: birincil, birincil-koyu, birincil-açık, vurgu
- **Yüzey renkleri**: arkaplan, alternatif arkaplan, kart arkaplanı
- **Metin renkleri**: ana metin, ikincil metin, etiket metni, kod/mono metin
- **Durum renkleri**: başarı, hata, uyarı, bilgi (her biri: metin + arkaplan
  + kenarlık üçlüsü)
- **Kenarlık/çizgi renkleri**: standart, odaklanma (focus), tablo kenarlığı
- **Tipografi**: ana font ailesi, mono font ailesi, 2-3 boyut kademesi
  (küçük/normal/büyük)
- **Boşluk/boyut**: standart satır yüksekliği, standart etiket genişliği,
  köşe yarıçapı

## Somut Örnek (jenerik, gerçek proje değerleri değil)

Önce — her bileşen kendi sabit rengini taşır, tema değiştirmek için her
dosyada arama-değiştirme gerekir:
```css
.card-header { border-left: 3px solid #0078D4; }
.kpi-tile    { border-left: 3px solid #0078D4; }
.btn-primary { background: #0078D4; }
```
Sonra — tek bir yerde tanımlanan değişkene referans verilir; bir ekran
kendi kapsamında sadece değişkeni override ederek tema değiştirir, hiçbir
bileşen kuralı tekrar yazılmaz:
```css
.scope { --accent: #0078D4; --accent-dark: #005A9E; }
.scope .card-header { border-left: 3px solid var(--accent); }
.scope .kpi-tile    { border-left: 3px solid var(--accent); }
.scope .btn-primary { background: var(--accent); }

/* Belirli bir ekran kendi kapsamında rengi değiştirir: */
.scope.theme-green { --accent: #107C10; --accent-dark: #0B6A0B; }
```

## Hangi Renkler ASLA Parametrik Yapılmamalı

Her rengi değişkene bağlamak YANLIŞ bir genelleme olur. İki kategoriyi
karıştırma:

- **Marka/vurgu rengi (parametrik olmalı):** Sayfanın/bağlamın "ana"
  rengi — ekrana göre değişmesi beklenir (kasa=yeşil, çek=mavi gibi).
- **Durum/anlam rengi (SABİT kalmalı):** Başarı=yeşil, hata/tehlike=kırmızı,
  uyarı=sarı/amber gibi renkler bir ANLAM taşır. Bunları marka rengine
  bağlarsan, marka rengi kırmızı olan bir ekranda "başarı" mesajı da
  kırmızı görünür — kullanıcı yanlış anlar. Durum renkleri her zaman kendi
  sabit hex değerinde kalır, hiçbir bağlamda override edilmez.
- Ayrıca kasıtlı olarak zenginleştirilmiş/gradyanlı özel bir bileşen tonu
  (örn. birincil butonun kendine özgü, borderlardan biraz farklı bir mavi
  gradyanı) varsa, bunu da zorla ana vurgu değişkenine eşitleme — görsel
  olarak kasıtlı bir fark varsa ayrı kalmalı.

**Pratik denetim:** Bir rengi değişkene bağlamadan önce sor: "Bu renk bu
ekranın temasına göre mi değişir (parametrik), yoksa her zaman aynı anlamı
mı taşır (sabit)?" Cevap belirsizse, DOKUNMA — yanlış bir varsayımla
anlamsal rengi temalaştırmak, temasız bırakılan gerçek bir marka rengini
unutmaktan daha kötü bir hatadır (kullanıcıya yanlış sinyal verir).

## Bağlama Göre Geçersiz Kılma (override)

Yapı katmanı (`patterns.md`) hep aynı kalırken, bir ekran/modül kendi token
değerlerini bir ÜST kapsayıcıda (wrapper) geçersiz kılabilir — örn. bir
"tehlike/kritik" bağlamında vurgu rengini kırmızıya çekmek, bileşenin
kendisini değiştirmeden. Bu, "bir kere yaz, bağlama göre renklen" ilkesidir.

## Doğrulama Notu

Bu desen, token katmanının gerçekten uygulandığı bir üretim ERP projesinden
(621 satırlık gerçek bir üretim CSS dosyasında, 251 kez kullanılan bir önek
deseni) genelleştirildi — yani bu YENİ icat edilen bir fikir değil, hem
endüstri standardı (Material Design 3 "design tokens" taksonomisi) hem de
zaten çalışan, kanıtlı bir desenin genel tarifi.
