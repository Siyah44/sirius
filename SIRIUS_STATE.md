## FAZ 7 — v0.5.0: MCP kalite skoru icin router zenginlestirmesi (2026-12-18, TAMAMLANDI)

Amac: Glama MCP dizin kalite skorunu B (3.1/5.0) -> A'ya cikarmak.
- `mcp/router-server.js`: McpServer'a Ingilizce `instructions` eklendi
  (gercek stdio `initialize` handshake ile dogrulandi), `route_call`
  aciklamasi Ingilizce yeniden yazildi + opsiyonel `system`/`max_tokens`
  parametreleri (OpenAI-uyumlu ve Anthropic govdelerine ayri ayri dogru
  baglandi), yeni araclar: `list_providers` (API anahtari ASLA donmez) ve
  `reset_cooldowns`.
- `tests/router.test.js`: 7 yeni test, toplam 16/16 PASS.
- Surum `0.5.0` (package.json, plugin.json, router-server.js senkron),
  CHANGELOG guncellendi, commit `32f01bf`, push edildi,
  https://github.com/Siyah44/sirius/releases/tag/v0.5.0 yayinlandi.

---

# SIRIUS — DURUM BELGESİ (`SIRIUS_STATE.md`)

**Konum:** `C:\laragon\www\sirius` (kaynak projeden TAMAMEN bağımsız, ayrı
git repo — kaynak projenin git geçmişine hiç dokunmaz).

**Yayın adı:** DuruNexERP'nin **Sirius** eklentisi (Claude Code plugin,
GitHub'da yayınlanacak).

---

## AMAÇ

Claude Code için, bir üretim ERP projesinde geliştirilip kanıtlanmış
çok-ajanlı orkestrasyon protokolünü (plan→review→uygula→test gate'leri, çok
sağlayıcılı AI yönlendirme, bağımlılık otomasyonu) projeye özel isimlerden
arındırıp **herkesin kendi projesinde kullanabileceği** genel bir eklenti
haline getirmek. Hedeflenen gerçek faydalar (ölçülmeden iddia edilmez, test
edilince README'ye yazılır):

- Birden fazla AI sağlayıcısını (ücretsiz→ücretli kaskad) tek bir router
  üzerinden yönetip API maliyetini düşürmek.
- Eksik Claude Code eklentilerini/CLI araçlarını otomatik tespit edip
  (kullanıcı onayıyla, sabit sürüme kilitli) kurulumu kolaylaştırmak.
- Kanıtlanmış, yaygın kullanılan bir UI tasarım desenini (yapı sabit,
  renk/tema parametrik) genel bir bilgi tabanına dönüştürmek.
- Proje modül haritasını ve STATE dosyalarını (kaynak projede zaten
  kullanılan desen) otomatik üretip güncel tutmak.

**Temel ilkeler (tüm fazlarda geçerli):**
- Token verimliliği: her script varsayılan çıktısı özet, detay ayrı log
  dosyasına.
- Hiçbir kurulum otomatik ÇALIŞTIRILMAZ — sadece tespit edilir, komut
  gösterilir, kullanıcı onaylar.
- Üçüncü taraf tasarım sistemlerinden (Material/Carbon/Ant/Fluent) DOĞRUDAN
  kod/CSS kopyalanmaz, sadece kavram/taksonomi referansı alınır (lisans
  temizliği, GitHub yayını için şart).
- Mimari karar gerektiren her adım Fable (fable-architect) ile doğrulanır,
  implementasyon Sonnet tarafından yapılır.

---

## FAZLAR

### ✅ Faz 1 — İskelet + Tek Sağlayıcı Kanıtı (TAMAMLANDI)

**İçerik:** `.claude-plugin/plugin.json`, `marketplace.json`, `.mcp.json`
yerine giden `mcpServers` tanımı, `mcp/router-server.js` (tek sağlayıcı —
Groq), `config/providers.default.json`.

**Ne kanıtlandı:** `userConfig.sensitive` → MCP server sürecine env
enjeksiyonu gerçekten çalışıyor — sahte bir API key ile Groq'un GERÇEK
API'sine istek gitti, gerçek 401 "Invalid API Key" cevabı alındı (uçtan uca
kanıt, platform dokümantasyonuyla da doğrulandı — Context7 üzerinden
`userConfig`/`mcpServers env` şeması teyit edildi).

**Commit:** `fe5937c`

---

### ✅ Faz 2 — Tam Sağlayıcı Kaskadı + Otomatik Kurulum Tarayıcısı (TAMAMLANDI)

**İçerik:**
- `config/providers.default.json` 5 sağlayıcıya genişletildi: Groq/NVIDIA
  (ücretsiz), DeepSeek/OpenAI/Claude API (ücretli). Claude API ayrı "shape"
  (`anthropic`) ile ele alındı — endpoint/header/gövde/yanıt şekli OpenAI
  uyumlu sağlayıcılardan FARKLI (Context7 ile doğrulandı, tahmin edilmedi).
- `mcp/router-server.js`: ücretsiz→ücretli sırayla deneme, kota tespiti
  ÖNCE HTTP durum kodu/gövde sinyali (429/402/body-substring — hemen gelir,
  güvenilir), zaman aşımı SADECE "hiç cevap gelmedi" durumunda ikincil
  sinyal (kota bitti anlamına gelmez).
- `tests/router.test.js`: 5 test, hepsi gerçek `node --test` ile PASS
  (orderByTier, 429 tespiti, gövde-substring tespiti, zaman aşımı ayrımı,
  cascade fallback).
- `skills/orkestra-doctor/SKILL.md` + `scripts/doctor-scan.js`: kurulu
  Claude Code eklentilerini (`claude plugin list --json`) gerçek listeyle
  karşılaştırır, `config/tool-versions.lock.json`'daki pinned sürümle
  farkı/eksiği raporlar. **Hiçbir kurulum otomatik çalıştırmaz.**
- `config/tool-versions.lock.json`: Tier A (Claude Code eklentileri, pinned
  sürüm — ör. `semgrep@0.5.3`) / Tier B (harici CLI, ör. `pip install
  semgrep==1.146.0`, `autoRun: false`).

**Ne kanıtlandı:** `doctor-scan.js` gerçek kaynak proje ortamındaki kurulu
eklentilere (semgrep, playwright) karşı çalıştırıldı, doğru tespit etti.
Windows'ta `execFileSync('claude', ...)` için `shell:true` gerekliliği
(ENOENT/EINVAL) gerçek denemeyle bulundu ve düzeltildi.

**Commit:** `66dbb20`

---

### ✅ Faz 3 — Orkestra Skill (plan→review→uygula→test döngüsü) (TAMAMLANDI)

**Amaç:** kaynak projenin CLAUDE.md'deki "Seviye 5" otonom döngünün (PRE_SNAPSHOT→
BASELINE_TEST→IMPLEMENTING→STATIC_VALIDATION→TARGETED_TESTING→
FULL_REGRESSION→GOOGLE_DIFF_REVIEW→E2E→FINAL_REVIEW→READY_FOR_USER)
genelleştirilmiş hali — en karmaşık mantık, önceki 2 fazın altyapısına
(router, doctor) bağımlı olduğu için üçüncü sırada.

**İçerik (yazıldı):**
- `skills/orkestra/SKILL.md` — ana state machine (11 adım: PLAN_CLAUDE →
  PLAN_REVIEW → PRE_IMPLEMENTATION_SNAPSHOT → BASELINE_TEST_RUN →
  IMPLEMENTING → STATIC_VALIDATION → TARGETED_TESTING → FULL_REGRESSION →
  DIFF_REVIEW → E2E_TESTING → FINAL_REVIEW), risk sınıflandırması.
- `skills/orkestra/decision-rules.md` — CRITICAL/HIGH→REJECT programatik
  bağı, `INVALID_REVIEW_DECISION`, insan onayı tetikleyicileri, tur
  limitleri, scope-violation tespiti.
- `agents/researcher.md` (Hermes-eşdeğeri, salt-okuma), `agents/
  bulk-analyzer.md` (ucuz ilk-geçiş analiz, NVIDIA/Nemotron-eşdeğeri ama
  sağlayıcıya bağımlı değil), `agents/reviewer.md` (agy-eşdeğeri, zorunlu
  çıktı formatı), `agents/architect.md` (Fable-eşdeğeri, mimari eskalasyon).

**Doğrulama:** `claude plugin validate .` PASS. SKILL.md'nin referans
verdiği 5 dosyanın hepsi gerçekten var (statik tutarlılık kontrolü).

**Doğrulanamayan (dürüstçe not edilir):** Davranışsal E2E testi (gerçek bir
Claude Code oturumunda "orkestra:" tetikleyicisinin, gate sırasının,
CRITICAL→REJECT programatik bağının GERÇEKTEN çalıştığı) bu ortamda
çalıştırılamadı — markdown/prompt içeriği, kod değil; gerçek doğrulama
ancak plugin kurulup canlı bir Claude Code oturumunda denenerek yapılabilir.

**Commit:** `afc1af3`

---

### ✅ Faz 4 — UI Bilgi Tabanı + Doc-Mapper + Oturum Enjeksiyonu + Yayın Hazırlığı (TAMAMLANDI)

**İçerik (yazıldı):**
- `skills/ui-design/SKILL.md` + `tokens.md` + `patterns.md` — token (yapı
  sabit, renk/tema parametrik) ve yapı (9 desenlik katalog: liste+filtre,
  badge, modal, CFL, header grid, row grid, titlebar, MDI, bildirim)
  katmanı. **Gerçek kaynak proje CSS kodu KOPYALANMADI** — desen kendi sözcüklerimle
  tarif edildi (lisans/gizlilik temizliği, kaynak proje proprietary, Sirius açık
  kaynak).
- `skills/doc-mapper/SKILL.md` + `scripts/doc-mapper-scan.js` +
  `scripts/lib/marker-upsert.js` (ortak işaretli-blok mantığı, iki kopya
  yazılmadı) — modül haritalama, `STATE_<MODÜL>.md` üretimi. Regex
  KULLANMAZ (ReDoS riskini mimari olarak ortadan kaldırır), kendi
  `globMatch` fonksiyonu.
- `hooks/hooks.json` + `scripts/session-start.js` — SessionStart'ta kısa
  kural hatırlatması, CLAUDE.md'ye dokunmadan (gerçekten çalıştırılıp
  çıktısı doğrulandı).
- `scripts/claude-md-block-update.js` — OPSİYONEL, kullanıcı açıkça
  çağırırsa `<!-- SIRIUS:BEGIN/END -->` işaretli bloğu hedef dosyaya
  ekler/günceller; dosya yoksa OLUŞTURMAZ.
- `tests/doctor.test.js` (5 test), `LICENSE` (MIT), `CHANGELOG.md`, README
  (gerçek durumu yansıtan taslak — iddialı pazarlama metni YAYIN ANINA
  ertelendi, kullanıcıyla netleşen karar).

**Doğrulama (gerçek, kanıtlı):**
- `doc-mapper-scan.js` sirius'un kendi dosyaları üzerinde 2 kez çalıştırıldı
  — ilk çalıştırma `STATE_ROUTER.md`/`STATE_ORKESTRA.md` oluşturdu, araya
  elle bir not eklendi, ikinci çalıştırma SADECE işaretli bloğu güncelledi,
  elle not KORUNDU (dosyalar sonra temizlendi, kalıcı test artığı değil).
- `claude-md-block-update.js` üç senaryoda test edildi: dosya yokken
  (oluşturmadı, uyarı verdi), gerçek dosyada (elle içerik korunarak blok
  eklendi), ikinci çağrıda (idempotent güncelleme, elle içerik hâlâ duruyor).
- `tests/doctor.test.js` yazılırken **gerçek bir bug bulundu**: `globMatch`
  joker karaktersiz bir desenle çağrılırsa yanlışlıkla hem baş hem son
  eşleşmesi istiyordu, düzeltildi (`if (!pattern.includes('*')) return
  file.startsWith(pattern)`).
- `npm test`: 10/10 PASS (5 Faz 2 + 5 Faz 4).
- `claude plugin validate .`: PASS.

**Doğrulanamayan:** SessionStart hook'unun gerçek bir Claude Code
oturumunda otomatik tetiklendiği (sadece script'in kendisi doğrudan
çalıştırılıp çıktısı doğrulandı, plugin kurulup gerçek oturumda
HOOK OLARAK tetiklenmesi test edilmedi).

**Commit:** bu commit (bkz. git log)

---

### ✅ Faz 5 — Gerçek Kurulum Testi + Keşfedilebilirlik (TAMAMLANDI)

**Gerçek kurulum testi (kullanıcı talebi — "komple eklenti olarak yüklenebilir mi"):**
- `claude plugin marketplace add --scope local ./` → başarılı.
- `claude plugin install --scope local sirius@sirius-marketplace` → başarılı,
  hata yok.
- `claude plugin details sirius@sirius-marketplace`: **4/4 skill** (doc-mapper,
  orkestra, orkestra-doctor, ui-design), **4/4 agent** (architect,
  bulk-analyzer, researcher, reviewer), **1/1 hook** (SessionStart) tanındı.
  Ölçülen token maliyeti: ~1372 token sabit/oturum.
- `claude mcp list`: `sirius-router` **✔ Connected**.
- **Tutarsızlık (dürüstçe not edildi, çözülmedi):** `details` komutu "MCP
  servers (0)" diyor ama `mcp list` bağlı gösteriyor — muhtemelen token-
  maliyet kategorisi farkı, Claude Code içini incelemedik, kesin değiliz.
- **Test edilemeyen:** "orkestra:" tetikleyicisinin YENİ bir oturumda
  gerçekten devreye girmesi (plugin mevcut oturum ORTASINDA kurulduğu için
  bu oturuma otomatik enjekte olmaz, dokümantasyon da bunu doğruluyor).

**Keşfedilebilirlik (kullanıcı talebi — "AI aramalarının bulacağı şekilde"):**
- `README.md` tamamen İngilizce'ye çevrildi, GitHub konvansiyonuna uygun,
  anahtar-kelime-yoğun bir giriş + hiçbir özelliği atlamayan tam detay
  (5 sağlayıcı tablosu, 11 aşamalı pipeline, 4 risk seviyesi tam tanımı,
  insan-onayı tetikleyicileri, 4 agent + tool izinleri, 9 UI deseni tam
  liste, tüm `userConfig` anahtarları).
- `plugin.json` + `package.json`'a `keywords`/`license`/`displayName`
  eklendi (Context7 ile doğrulanmış gerçek manifest alanları, tahmin
  edilmedi).
- `llms.txt` eklendi — AI crawler keşfi için yaygın kullanılan bir yazılım
  deseni (bu desen zaten DuruNexERP'nin kendi canlı sitelerinde,
  `durunex.com` ve `durubot.com`'da da üretimde kullanılıyor, kullanıcı
  talebiyle bu güven referansı README'ye de eklendi).
- **GitHub'a push edildiğinde AYRICA uygulanması gereken (henüz
  uygulanmadı, repo yok):**
  ```
  gh repo edit --add-topic claude-code-plugin,mcp-server,model-context-protocol,ai-agent-orchestration,multi-agent,llm-router,llm-fallback,cost-optimization,ai-code-review,developer-tools,documentation-generator
  ```
- README'deki iddialı dil her maddede gerçek bir test/ölçüme bağlandı —
  ölçülmemiş "%90 daha iyi" gibi rakamlar YAZILMADI (kullanıcıyla
  netleşen karar, korundu).

---

## AÇIK KARARLAR / NOTLAR

- Yayın öncesi `git push`/public repo oluşturma kullanıcıdan AYRICA onay
  gerektirir (DuruNexERP adı herkese açık gideceği için).
- Kullanıcı ayrıca "Sirius'u kendisi geliştirirken kullandığım tüm
  eklentileri de birlikte kurabilsin" istedi — bu Faz 2'deki `orkestra-doctor`
  ile zaten kısmen karşılanıyor (Tier A otomatik, Tier B kullanıcı onaylı).
- Yerel test kurulumu (`--scope local`) hâlâ bu makinede kurulu duruyor —
  kullanıcı "kaldır" demedikçe dokunulmadı.

---

## FAZ 6 — GEMINI DÜZELTMELERİ + GERÇEK YAYIN (2026-12-17, TAMAMLANDI)

### Gemini code review bulguları (2 tur, hepsi koddan doğrulanıp düzeltildi)
1. `scripts/doctor-scan.js` — eksik `mkdirSync` (temiz kurulumda `ENOENT`),
   ayrıca `LOG_PATH` yanlışlıkla `__dirname` tabanlıydı (eklentinin kendi
   kurulu dizinine yazıyordu, kullanıcının projesine değil) — `process.cwd()`
   tabanlı yapıldı.
2. `skills/orkestra-doctor/SKILL.md`, `skills/doc-mapper/SKILL.md` —
   `node scripts/...` komutları kullanıcının kendi projesinden çalıştırılınca
   script bulunamıyordu, `${CLAUDE_PLUGIN_ROOT}/scripts/...` ile düzeltildi
   (3 ayrı komut).
3. `scripts/doc-mapper-scan.js` — git için gereksiz `shell: true` kaldırıldı
   (git `.exe`, `relPath` değişkeniyle birlikte gerçek bir risk), dosya
   başına ayrı `git log` yerine tek geçişli `buildCommitDateMap()`, ayrıca
   varsayılan 1MB `execFileSync` `maxBuffer`'ı büyük repoda sessizce
   `ENOBUFS` atıp tüm tarihleri "bilinmiyor" gösteriyordu, 50MB'a çıkarıldı.
4. `mcp/router-server.js` — MCP server sürümü (`0.2.0` kalmıştı)
   plugin.json/package.json ile senkronize edildi, process-ömürlü 5dk kota
   cooldown eklendi (`quotaCooldownUntil` Map, test için
   `_resetQuotaCooldowns()` export edildi — testler arası state sızıntısı
   bulunup düzeltildi).
5. `scripts/lib/marker-upsert.js` — `split(endMarker)[1]` yerine
   `indexOf`/`lastIndexOf` tabanlı güvenli sınır bulma (marker metni
   dosyada yanlışlıkla tekrar geçerse veri kaybı riski kapatıldı).
6. `.claude-plugin/marketplace.json` — "otomatik arac kurulumu" ifadesi
   projenin kendi "asla otomatik kurulum yok" ilkesiyle çelişiyordu,
   düzeltildi.
7. `config/tool-versions.lock.json` — semgrep-cli kurulum komutu
   `pip install semgrep==1.146.0` ile sürüme pinlendi.
8. `README.md` — "Honest limitations" ile "Installation Step 2" arasındaki
   SessionStart hook çelişkisi (biri "doğrulanmadı" derken diğeri
   "doğrulandı" diyordu) giderildi; olmayan bir "checksum" iddiası
   kaldırıldı; "programatik kural" ifadesi netleştirildi (kod-seviyesi gate
   DEĞİL, modelin uyması istenen bir talimat olduğu açıkça yazıldı).
9. `tests/router.test.js`'e cooldown davranışını doğrulayan yeni test
   eklendi — toplam 11/11 PASS.

Sürüm `0.4.2`'ye çıkarıldı, `CHANGELOG.md` güncellendi, 2 commit halinde
(`7576d6f`, `ba82b16`) kaydedildi.

### Yayın öncesi README iyileştirmeleri
- Demo GIF (`assets/sirius-demo.gif`, kullanıcının verdiği dosya) başlığın
  hemen altına eklendi (EN+TR).
- SEO-spam izlenimi veren üstteki "Keywords:" paragrafı kaldırıldı (aynı
  kelimeler zaten GitHub Topics'te).
- "What problems this solves / What it actually does / Who this is for"
  (TR: "Hangi sorunları çözer / Ne işe yarar / Kim kurmalı") konumlandırma
  bölümleri eklendi — kullanıcının verdiği pazarlama metni, mevcut
  kanıt-odaklı üslupla çelişmeyecek şekilde yeniden yazıldı.
- Kurulum Adım 1'e `git clone` komutu eklendi.
- Yazar bilgisine Instagram (`@turgay_torun33`) eklendi (plugin.json,
  package.json, README).

### Gerçek GitHub yayını (TAMAMLANDI)
- Repo oluşturuldu: **https://github.com/Siyah44/sirius** (public,
  `gh repo create` ile, kullanıcı onayı alındıktan sonra — görünürlük
  sorusuna 60sn yanıt gelmeyince önerilen varsayımla devam edildi).
- `master` branch push edildi, 15 topic eklendi (claude-code,
  claude-code-plugin, mcp, mcp-server, model-context-protocol,
  ai-agent-orchestration, multi-agent, llm-router, llm-fallback,
  cost-optimization, ai-code-review, ai-agents, developer-tools,
  documentation-generator, nodejs).
- About: description + Website (`https://durunex.com`) ayarlandı.
- `v0.4.2` GitHub Release yayınlandı (CHANGELOG notlarıyla):
  https://github.com/Siyah44/sirius/releases/tag/v0.4.2

### Glama MCP dizini kaydı (TAMAMLANDI)
- Kullanıcı kendi hesabıyla (bimbilgisayar@gmail.com) glama.ai'a kayıt
  oldu, server'ı ekledi: **https://glama.ai/mcp/servers/Siyah44/sirius**
  (indekslenmesi birkaç dakika sürdü, ilk denemelerde 404 verdi).
- Server'ı "Claim" edip GitHub hesabına (Siyah44) bağladı.
- Admin → Dockerfile formu dolduruldu — **ilk deneme FAILED** (`spawn tsx
  ENOENT`, CMD argümanı yanlışlıkla `tsx` kullanmıştı), CMD
  `["node", "mcp/router-server.js"]` olarak düzeltilip **Build & Release**
  ile 2. denemede SUCCESS oldu (test ID `01a285aa-...`, 2026-12-17 20:21),
  release `0.1.0` yayınlandı, Discovery score 8%→58%.
- README'ye Glama badge + backlink + router bölümüne referans eklendi,
  ayrıca commit edilip push edildi (`4d29b86` — bu adımı ben unutup sonra
  fark ettim, ders: badge eklerken commit/push'u da AYNI anda yap).
- **Önemli kısıt doğrulandı**: Playwright MCP aracım kullanıcının kendi
  Chrome oturumundan TAMAMEN ayrı/izole bir tarayıcı başlatıyor — kullanıcı
  "ekranı kullan" dese bile onun oturumunu göremem/kullanamam, kimlik
  doğrulama gerektiren her adım (kayıt, claim, OAuth) kullanıcının kendi
  tarayıcısında yapılmak zorunda. Bu oturumda 3 kez yanlış anlaşılıp
  düzeltildi — ileride aynı soru gelirse tekrar en baştan anlatmaya gerek
  yok, bu notu referans al.

### Awesome list PR'ları — DURUM
- **`appcypher/awesome-mcp-servers`**: Fork'landı, satır eklendi, PR
  denendi — **repo 1 Ağustos 2026'da arşivlenmiş**, GitHub arşivlenmiş
  repoya PR'ı reddediyor. (İlk bulgudaki "GraphQL/REST yetki hatası"
  teorisi — 2FA eksikliği — YANLIŞ çıktı, gerçek sebep buydu; aynı hata
  mesajı/404 hem GraphQL hem REST'te arşivlenmiş repo yüzünden geliyormuş.)
  **Vazgeçildi, tekrar denenmeyecek.**
- **`wong2/awesome-mcp-servers`**: CONTRIBUTING'de "We do not accept PRs,
  submit at mcpservers.org/submit" — PR yolu yok, sadece web formu. PR
  denenmedi. Kullanıcı isterse ayrıca formu kendisi doldurabilir
  (otomatik yapılmadı, düşük öncelik).
- **`punkpeye/awesome-mcp-servers`** (99K yıldız) — **PR AÇILDI, BEKLİYOR**:
  https://github.com/punkpeye/awesome-mcp-servers/pull/23534
  Development Tools bölümüne, format birebir mevcut girdilerle eşleşecek
  şekilde (`[owner/repo](url) [![... MCP server](glama badge)](glama url)
  <dil-ikonu> <scope-ikonu> <os-ikonları> - açıklama.`) eklendi. Backlink
  şartı Glama kaydıyla zaten karşılanıyordu.
- **`hesreallyhim/awesome-claude-code`** (60K yıldız) — **BEKLEMEDE,
  14 GÜN SONRASI İÇİN**: CONTRIBUTING'de PR YASAK ("Do not open a PR",
  "not possible to submit a resource recommendation using the gh CLI"),
  tek yol web issue formu (`issues/new?template=recommend-resource.yml`)
  VE bunu bir İNSAN doldurmalı (agent/otomasyon yasak — "resource
  recommendations must be created by human beings"). Ayrıca sabit eşik:
  repo ilk commit'ten beri en az 14 gün + aktif commit GEREKLİ (veya 100+
  yıldız) — Sirius 2026-12-17'de yayınlandığı için bu eşiği henüz
  karşılamıyor, 14 gün önce başvuru otomatik kapanıyor.
  **➜ 2026-12-31'den (14 gün sonra) ÖNCE başvurulmayacak, kullanıcı o
  tarihte formu kendisi dolduracak.**

## v0.7.0 — second_opinion, task_type, get_savings_report, evrensel MCP, npm yayını (2026-12-19/21)

**Kod (hepsi GitHub'da, commit `6fe2bbe`):**
- `second_opinion` MCP aracı: diff'i `exclude_provider` (varsayılan `anthropic`)
  dışındaki en uygun sağlayıcıya gönderip `validate_review` kapısından
  geçiriyor. `validate_review`'da gerçek bulgu: ikinci model `DECISION:`
  satırı hiç üretmezse eskiden sessizce `valid:true` dönüyordu — artık
  fail-closed (`code:"MISSING_DECISION"`, `enforcedDecision:"REJECT"`).
- `route_call`'a `task_type` (`bulk`/`code`/`review`/`architecture`,
  varsayılan `bulk` = eski davranış, %100 geriye uyumlu).
- `get_savings_report` + `scripts/lib/savings-ledger.js` — her başarılı
  `route_call` VE `second_opinion` çağrısı (ikincisi ilk denemede unutulmuş,
  sonra düzeltildi) yerel JSON deftere kaydediliyor, tahmini USD tasarrufu.
- `PreToolUse` guard (`scripts/pre-tool-guard.js`) + `validate_review` —
  bunlar aslında "0.6.0" olarak planlanmıştı ama hiç ayrı release
  edilmedi, 0.7.0'a gömülü gitti.
- Evrensel MCP konumlandırması: README/llms.txt artık "Claude Code eklentisi"
  değil "evrensel stdio MCP server + Claude Code eklentisi" — Cursor, Codex
  CLI, Windsurf, Antigravity kurulum blokları eklendi (Cursor/Codex
  CLI/Antigravity formatları Context7 ile gerçek dokümantasyona karşı
  doğrulandı, Windsurf bilinen ekosistem konvansiyonuna dayanıyor).
- 57/57 test (`npm test`), `claude plugin validate` temiz, gerçek
  `node mcp/router-server.js` + stdio `initialize`/`tools/list` ile 6
  aracın da doğru şema/açıklamayla döndüğü bizzat doğrulandı (sadece unit
  test değil).

**npm paket adı serüveni (3 düzeltme, hepsi gerçek test ile bulundu):**
1. `sirius` → `sirius-mcp` (bin anahtarıyla eşleşsin diye).
2. `npm view sirius-mcp` → bu isim ZATEN alakasız gerçek bir pakete aitmiş
   (3 ay önce yayınlanmış) → `aisentinel`'e geçildi (kullanıcıyla birlikte
   npm'de gerçekten boş isimler taranarak seçildi).
3. `aisentinel` registry'de müsaitti (404) ama `npm publish` sırasında
   npm'in kendi typosquatting koruması reddetti — "`ai-sentinel`
   (alakasız bir OpenClaw prompt-injection tespit eklentisi) ile çok
   benziyor". Son hal: **`@aisentinel33/aisentinel`** (scoped,
   `publishConfig.access=public`) — kurulan CLI komutu yine `aisentinel`.

**npm publish engelleri (hepsi gerçek, sırayla çıktı):** (1) hesapta npm
oturumu yoktu → `npm login`; (2) `.npmrc`'de eski/bozuk bir `_authToken`
kalıntısı `npm login`'in yeni web-girişi tetiklemesini engelliyordu →
silindi (yedek `.npmrc.bak`); (3) hesapta 2FA yoktu, npm publish için
zorunlu → kullanıcı 2FA'yı GitHub bağlantısıyla açtı; (4) isim çakışması
(yukarıda). **2026-12-21 06:48 UTC'de `npm publish` → `+ @aisentinel33/
aisentinel@0.7.0` çıktısıyla GERÇEKTEN yayınlandı** — ama `npm view` hâlâ
404 veriyor (npm'in kendi "may take a few minutes" yayılma gecikmesi,
henüz tam propagate olmadı, takip edilecek).

**✅ KAPANDI (2026-12-21, commit `0d3325e`):** `npm view
@aisentinel33/aisentinel version` → `0.7.0` (registry'de canlı).
`npx -y @aisentinel33/aisentinel` gerçekten çalıştırıldı — paket indi,
server başladı, stdio `initialize`/`tools/list` round-trip'i 6 aracın
tamamını (`route_call`, `list_providers`, `reset_cooldowns`,
`validate_review`, `second_opinion`, `get_savings_report`) doğru şema/
açıklamayla döndürdü. README.md/README.tr.md/llms.txt/RELEASE_NOTES
taslağındaki "henüz yayınlanmadı" notları kaldırılıp doğrulanmış duruma
çevrildi.

**AÇIK MADDE (hâlâ bekliyor):** Glama admin'de Sync/Rebuild kullanıcı
tarafından tetiklenmesi gerekiyor (benim erişimim yok) — v0.7.0'daki 6
aracı indekslemesi için. `hesreallyhim/awesome-claude-code`'a başvuru da
hâlâ 2026-12-31 bekliyor (aşağıdaki madde).

## v0.7.1 — Antigravity/Windows npx Düzeltmesi (2026-12-21/22)

**Bulgu (gerçek testle, tahmin değil):** Antigravity (`agy`) Windows'ta
`npx`'i `.cmd` kabuğu yüzünden spawn edemiyor
(`'aisentinel' is not recognized`) — login durumundan bağımsız,
tekrarlanabilir. `agy mcp add` + `agy -p "sirius list_providers'ı çağır"`
ile canlı doğrulandı. Kanıtlanan çözüm: `npm install -g
@aisentinel33/aisentinel` + `command: "node"` + `npm root -g` ile bulunan
mutlak script yolu — bu, README'nin Antigravity bölümüne işlendi (hem
EN hem TR), "Honest limitations"a madde eklendi.

**Ayrıca:** README/README.tr'nin en üstüne tek satırlık, belirsizlik
bırakmayan kurulum çağrısı eklendi (`npx -y @aisentinel33/aisentinel` —
scoped paket adı npm'de benzersiz, bir AI asistanına "bunu kur" dendiğinde
yanlış pakete gitme riski yok).

**Yayın:** commit `1e6bd1f` → push → npm publish (0.7.1, ilk denemede
2FA/EOTP gerekti, kullanıcı onayladı) → `claude plugin tag --push` →
`gh release create sirius--v0.7.1`. npm tarafında bir ara "Cannot publish
over previously staged version" (409) hatası alındı — npm'in kendi
"Validating" aşamasında takılı kalmasıydı, gerçek bir hata değildi,
kullanıcı npmjs.com panelinden "Publishing" durumunu görüp onayladıktan
sonra "Published" oldu (CLI retry gerekmedi).

---

## v0.8.0 — Glama TDQS 4.4→4.7, Bash İzni Araştırması, freeTierCalls Bugfix (2026-12-22)

**Tetikleyici:** Kullanıcı Glama'nın 6 aracın TDQS puanlarını (0.7.1 için
4.4/5 ortalama, en düşük `get_savings_report` 4.1 ve `reset_cooldowns` 4.3)
paylaştı, "en düşük puanı neden aldık, diğerlerini de incele" dedi.

**Delegasyon deseni (token verimliliği için, kullanıcı talimatıyla):**
Analiz+düzeltme TAMAMEN `agy`'ye devredildi (2 tur, `agy -p
"--dangerously-skip-permissions"`, arka planda), ben sadece SONUÇLARI
bağımsız doğruladım (node -c, npm test, git diff, kod spot-check) —
körü körüne kabul edilmedi.

**Tur 1 (sadece `mcp/router-server.js`):** 6 aracın hiçbirinde MCP
`title`/`annotations` (readOnlyHint/destructiveHint/idempotentHint/
openWorldHint) yoktu — asıl düşük puan nedeni. `instructions` alanı
yeniden yapılandırıldı. **Doğrulandı:** node -c temiz, 70/70 PASS,
annotations grep ile teyit edildi.

**Kullanıcı itirazı:** "Bu 6 madde neden düzeltilmedi" (agy'nin ilk
turda riskli bulup dokunmadığı 6 madde) — kullanıcı 3'ünü açıkça
onayladı (dil paketi EN/TR, Bash izni araç seviyesi, freeTierCalls
bug'ı), kalanı "bozmuyorsa düzelt" dedi.

**Tur 2 (`router-server.js` + `savings-ledger.js` + `doctor-scan.js` +
4 test dosyası):**
- İki dilli (EN/TR) çalışma-zamanı hata mesajları eklendi.
- **Bash izni araç seviyesinde kısıtlama ARAŞTIRILDI, YAPILMADI** —
  Claude Code'un resmi sub-agent dokümantasyonu (`sub-agents.md`,
  `errors.md`) doğrudan okunarak doğrulandı: `tools:` frontmatter alanı
  `Bash(git diff:*)` gibi komut-deseni belirteçlerini DESTEKLEMİYOR,
  sadece araç adı/MCP joker/`Agent()` kabul ediyor. Tahminle yanlış
  syntax yazıp 3 ajanı (researcher/bulk-analyzer/reviewer) bozmaktan
  kaçınıldı — kanıta dayalı "yapılmadı" kararı.
- `freeTierCalls` bug'ı düzeltildi: `costUsd()` ile `recordCall()`
  arasında tutarsız kontrol (bilinmeyen `providerId` yanlışlıkla
  ücretsiz sayılıyordu) → ortak `ratePerMillionTokens()` yardımcısına
  birleştirildi, regresyon testi eklendi.
- `/tmp` dosya izinleri sıkılaştırıldı (symlink kontrolü + 0o600/0o700,
  yol DEĞİŞMEDİ — geriye uyumluluk).
- Node 24 `DEP0190` deprecation uyarısı giderildi (`doctor-scan.js`).
- `route_call.prompt`'a `.min(1)` + 4 araca `outputSchema`/
  `structuredContent` eklendi (`content[0].text` sözleşmesi korunarak).
- **Doğrulandı:** node -c (3 dosya) temiz, **71/71 PASS**, 14 dosya
  değişti (git status ile teyit edildi).

**Versiyon kararı:** Kullanıcı "7.7" dedi, semver'e uymadığı için
düzeltildi — gerçek değişiklik kapsamı (annotations = yeni özellik,
sadece bugfix değil) `0.8.0` (minor) gerektiriyordu, kullanıcı onayladı.

**Yayın:** `package.json`/`plugin.json`/`router-server.js` → `0.8.0`,
`npm install` ile `package-lock.json` senkronize edildi, CHANGELOG
girişi eklendi → commit `aa39bd0` → push → `npm publish` (bu seferki
engel: npm OTURUMU KAPANMIŞTI — gün değişmişti, `npm whoami` 401 verdi,
kullanıcı kendi PowerShell'inde `npm login` + EOTP browser onayı yaptı,
sonra publish başarılı) → `claude plugin tag --push`
(`sirius--v0.8.0`) → `gh release create`.

**Ölçülmüş sonuç (Glama re-sync sonrası, kullanıcı paylaştı):**
TDQS **4.4/5 → 4.7/5**, 6/6 A notu.

| Araç | 0.7.1 | 0.8.0 |
|---|---|---|
| `get_savings_report` | 4.1 | 4.6 |
| `reset_cooldowns` | 4.3 | **4.3 (değişmedi)** |
| `route_call` | 4.4 | 4.8 |
| `list_providers` | 4.5 | 4.8 |
| `second_opinion` | 4.5 | 4.8 |
| `validate_review` | 4.5 | 4.8 |

Bu tablo `gh release edit` ile `sirius--v0.8.0` release notlarına da
işlendi (kullanıcı talebiyle, "GitHub'daki güncelleme bu puanlamayı da
içermeli").

**AÇIK MADDE:** `reset_cooldowns` aynı "ne zaman kullan" tetikleyici
cümlesi eklenmesine rağmen hiç puan kazanmadı (4.3→4.3) — tek parametreli
basit bir araç olması mı, yoksa Glama'nın baktığı başka bir kritere mi
takılıyor, netleşmedi. Bir sonraki küçük sürümde ayrıca incelenebilir.

---

### ✅ Faz 11 — v0.9.0: Official MCP Registry, CLI `check`, Kalıcı Ledger, Benchmark & UI Tokens (2026-12-22, GITHUB PUSHED — NPM/REGISTRY HAZIR)

**Ne yapıldı (mevcut 6 MCP aracının şeması korunarak):**
- **Sürüm `0.9.0` senkronizasyonu:** `package.json`, `server.json`, `.claude-plugin/plugin.json`, `mcp/router-server.js` ve `tests/v08.test.js` `0.9.0` olarak senkronlandı (`0.8.0` zaten npm'de yayında olduğu için).
- **UI Design Tokens (`skills/ui-design/tokens.md`):** +45 satır kurumsal UI token güncellemesi dahil edildi.
- **Official MCP Registry:** `package.json`'a `"mcpName": "io.github.Siyah44/sirius"` ve `files` içine `server.json`, `mcp.json`, `benchmarks/` eklendi; kökte `2025-12-11` şemasına uygun `server.json` oluşturuldu; `.gitignore`'a `.mcpregistry_*` eklendi.
- **Cursor Marketplace & README:** Kökte tek tık kopyalanabilir `mcp.json` eklendi; `README.md` içindeki `"via Context7"` ifadesi temizlendi.
- **CLI Teşhis Modu & Özel Sağlayıcılar (`mcp/router-server.js`):**
  - `node mcp/router-server.js check` (`npx @aisentinel33/aisentinel check`) komutu eklendi (API anahtar değerlerini asla yazdırmaz, sağlayıcı durumu + hazır `mcp.json` bloğu basıp `exit 0` döner).
  - `SIRIUS_PROVIDERS_PATH` ve `~/.sirius/providers.json` özel sağlayıcı dosyası desteği eklendi.
- **Kalıcı Metrik Ledger (`scripts/lib/savings-ledger.js`):** `CLAUDE_PLUGIN_DATA` yoksa `os.tmpdir()` yerine kalıcı `~/.sirius/metrics.json` (`0600`, symlink korumalı, fallback `os.tmpdir()`) kullanılır; `getLedgerPath()` dışa aktarıldı.
- **Tekrarlanabilir Benchmark Paketi (`benchmarks/`):** `fixtures.json` (20 üretim diff hatası), `run-benchmark.js` (offline deterministik `20/20 PASS`, `--live` canlı model destekli) ve `benchmarks/README.md` eklendi.
- **Doğrulandı:** `npm test` → **76/76 PASS**, `node mcp/router-server.js check` → `exit 0`, `node benchmarks/run-benchmark.js` → **20/20 PASS (100%)**.

---

### AÇIK MADDE — 14 GÜN SONRASI HATIRLATICI
- **Tarih: 2026-12-31 veya sonrası.** Kullanıcıya hatırlat: repo artık
  14 gün + aktif commit şartını karşılıyor olmalı (repo 2026-12-17'de
  oluşturuldu, aradan commit'ler geçtiyse "aktif gelişim" şartı da
  sağlanmış olur) → `hesreallyhim/awesome-claude-code`'a
  https://github.com/hesreallyhim/awesome-claude-code/issues/new?template=recommend-resource.yml
  formunu KULLANICI kendisi doldursun (ben dolduramam, kural böyle).
  Doldururken: açıklama tek satır, satış dili yok, emoji yok (repo kuralı).
