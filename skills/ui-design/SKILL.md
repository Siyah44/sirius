---
name: ui-design
description: Kurumsal/ERP tarzi bir ekran tasarlarken veya yeniden tasarlarken kullanilir -- token katmani (renk/tema, bkz. tokens.md) ve yapi katmani (ekran desenleri, bkz. patterns.md) ayrimina gore ilerler. Yapi SABIT, renk/tema PARAMETRIKtir.
when_to_use: Kullanici yeni bir ekran/form/liste tasarlamak istediginde, veya mevcut bir ekranin tasarimini "kurumsal/ERP tarzina" getirmek istediginde.
---

# UI Design

İki ayrı katman var, karıştırma:

1. **Token katmanı** (`tokens.md`) — renk/tipografi/boşluk. PARAMETRİK,
   işleme/bağlama göre değişebilir.
2. **Yapı katmanı** (`patterns.md`) — ekran desenleri (liste+filtre, modal,
   CFL seçim penceresi, header grid, row grid). SABİT, her yeni ekran
   mevcut desenlerden seçer, yeni desen icat etmez.

## Kullanım Sırası

1. Ekran tipini belirle (liste mi, form mu, seçim penceresi mi) →
   `patterns.md`'den ilgili deseni/desenleri seç.
2. Renk/tema ihtiyacını belirle (sabit mi, bağlama göre değişken mi) →
   `tokens.md`'deki kategori setinden hangi token'ların override edileceğini
   belirle.
3. Gerçek kodu (CSS/JS/framework ne olursa) bu ikisine göre YAZ — bu dosyalar
   kopyala-yapıştır kod içermez, tarif içerir.

## Kısıt

Üçüncü taraf tasarım sistemlerinden (Material/Carbon/Ant/Fluent) veya başka
bir projeden DOĞRUDAN kod/CSS kopyalanmaz — sadece kavram/taksonomi
referansı alınır (lisans temizliği).
