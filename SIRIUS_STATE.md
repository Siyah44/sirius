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
