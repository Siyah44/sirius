# Yapı Katmanı — Kurumsal Ekran Desenleri

**Kaynak ilke:** Bu desenler gerçek, üretimde kanıtlanmış bir ERP arayüzünün
(SAP B1 tarzı) 18 bölümlük bir stil kataloğundan GENELLEŞTİRİLEREK
çıkarıldı. **Gerçek kod kopyalanmadı** — her desen kendi projende, kendi
bileşen kütüphanenle (vanilla JS, React, Vue, ne olursa) yeniden
uygulanmalı. Burada verilen, "bu ekran tipinde nelere dikkat edilir"
tarifidir, kopyala-yapıştır CSS değildir.

## Neden tek dosyadan beslenen bir mimari

Her yeni ekran kendi layout/kart/tab/tablo stilini İCAT ETMEZ — mevcut
desen kataloğundan seçer. Sonuç: daha az ekran-arası tutarsızlık, daha az
"bu ekranda buton farklı görünüyor" hatası, yeni ekranı daha hızlı (tek
seferde) doğru çıkarma.

## Desen Kataloğu

1. **Liste + Filtre Çubuğu** — üstte filtre satırı (metin arama + 2-4
   dropdown), altında sonuç tablosu, en altta sayfalama/toplam. Filtre
   çubuğu her zaman AYNI yükseklikte, tablo başlığı sticky.
2. **Durum Rozeti (Badge)** — her durum değeri (onaylandı/bekliyor/
   reddedildi/iptal) sabit bir renk+metin kombinasyonuna bağlanır, ekranlar
   arası AYNI durum AYNI renkte görünür.
3. **Standart Modal** — ortalanmış, başlık çubuğu (koyu renkli, marka
   vurgusu) + gövde (kaydırılabilir) + alt aksiyon çubuğu (Kaydet/İptal
   sağda). Her modal bu 3 bölümü korur.
4. **CFL (Choose-From-List) Seçim Penceresi** — bir alan (cari/ürün/hesap
   seçimi) serbest metin yerine arama+listeden-seç penceresi açar; klavye
   (yukarı/aşağı/Enter) ve çift tık ile seçim desteklenir. Serbest `<select>`
   yerine, büyük veri setlerinde arama kutusu + sunucu taraflı filtreleme.
5. **İki Kolonlu Başlık Grid'i (Header Grid)** — bir belge formunun üst
   kısmı (belge no, tarih, cari, vade gibi alanlar) iki sütuna simetrik
   dağıtılır, SAP B1 tarzı yoğun ama düzenli bilgi yoğunluğu.
6. **Satır Tablosu (Row Grid)** — kalem/satır girişi gerektiren belgelerde
   (fatura, sipariş) satır ekle/sil, sütun genişliği sürüklenebilir, en
   altta footer toplamları (ara toplam/KDV/genel toplam gibi sabit satırlar).
7. **Form Başlık Çubuğu (Titlebar) + Araç Çubuğu** — her form ekranının
   üstünde belge başlığı + sağda aksiyon butonları (Kaydet/Yazdır/Excel gibi)
   sabit bir şerit.
8. **MDI Masaüstü / Üst Menü** — çoklu pencere/sekme yönetimi gerektiren
   ana ekranda üst menü çubuğu + açılır alt menüler + kullanıcı/kiracı
   rozeti sağda sabit.
9. **Mesaj & Bildirim** — başarı/hata/uyarı mesajları tutarlı konumda
   (genelde üst veya toast), aynı renk kodlamasını (bkz. `tokens.md` durum
   renkleri) kullanır.

## Yeni Ekran Yazarken Kontrol Listesi

- Bu ekran yukarıdaki 9 desenden hangilerini içeriyor? Her biri için kendi
  CSS/bileşenini İCAT ETME, kataloğa bak.
- Durum değerleri varsa, zaten var olan badge renk kodlamasını kullan,
  yeni bir renk icat etme.
- Belge/form ekranıysa, Header Grid + Row Grid + Footer Toplamları üçlüsünü
  birlikte düşün (çoğu belge ekranı bu üçünü de içerir).
- Cari/ürün/hesap gibi büyük veri setinden seçim varsa, ilk refleks
  `<select>` değil CFL penceresi olmalı.
