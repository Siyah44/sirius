# Sirius

![Sirius demo](assets/sirius-demo.gif)

[![sirius MCP server](https://glama.ai/mcp/servers/Siyah44/sirius/badge)](https://glama.ai/mcp/servers/Siyah44/sirius)

*[Read this in English / İngilizce için tıklayın → README.md](README.md)*

> **⚡ Kurulum:** `npx -y @aisentinel33/aisentinel` — bu scoped paket adı npm'de dünya genelinde tek/benzersiz, bu yüzden bir yapay zeka asistanına veya araca "`@aisentinel33/aisentinel` MCP'yi kur" (ya da tam Claude Code eklentisi için "`Siyah44/sirius`'u kur") dediğinde, hangisini kastettiğini sormadan doğrudan bu projeye yönlenir.

**Evrensel bir stdio MCP server — Claude Code, Cursor, OpenAI Codex CLI, Windsurf, Antigravity ve her standart MCP istemcisiyle çalışır — çok sağlayıcılı LLM yönlendirme, çapraz-model kod denetimi ve canlı tasarruf sayacı sağlar. Aynı router'ın üzerine kurulu tam bir Claude Code eklentisi olarak da gelir**, gate'li (onay kapılı) AI destekli geliştirme iş akışı, bağımlılık tespiti ve güvenli otomatik-üretilen proje dokümantasyonu ekler.

Turgay Torun / DuruNexERP tarafından geliştirildi ([durunex.com](https://durunex.com), [durubot.com](https://durubot.com) — gerçek, canlı production siteleri), gerçek bir ERP kod tabanında production'da çalışan çok-ajanlı bir orkestrasyon protokolünden genelleştirilerek çıkarıldı. Instagram'da takip edin: [@turgay_torun33](https://www.instagram.com/turgay_torun33).

Kurup kurmayacağına karar vermeye çalışıyorsan: aşağıdaki her iddia gerçek bir test çalıştırması, gerçek bir API çağrısı veya geliştirirken bulup düzelttiğimiz gerçek bir hata ile destekleniyor. Burada hiçbir şey iddialı/temenni değil. Henüz *kanıtlanmamış* bir şey varsa, bu [Dürüst sınırlamalar](#dürüst-sınırlamalar) bölümünde açıkça etiketlendi.

---

## Hangi sorunları çözer

- **Kontrolsüz AI kod değişikliği** — modelin planı aşıp dosyalara dalması, geçen testleri sessizce bozması veya geri dönüşü zor bir işlemi (DB migration, silme, canlı deploy) sormadan yapması.
- **API maliyet ve kota kesintisi** — tek bir sağlayıcıya bağımlı kalmak yerine ücretsiz/ucuz katmandan başlayıp kota dolunca otomatik sıradakine geçmek.
- **Dokümantasyonun ezilmesi** — otomatik üretilen modül belgelerinin, bir insanın elle yazdığı notları silmesi.
- **Sessiz, riskli kurulumlar** — eksik bağımlılığı fark edip arkadan habersiz kurmaya kalkan bir araç yerine, önce sorup onay bekleyen bir mekanizma.

## Ne işe yarar

- **Ücretsizden ücretliye LLM yönlendirme** (`sirius-router`): Groq → NVIDIA NIM → DeepSeek → OpenAI → Claude sırasıyla dener (ya da `task_type` ile göreve göre bir sıra), `429`/kota sinyalinde pes etmek yerine geçici olarak o sağlayıcıyı atlar — artık sadece Claude Code içinde değil, `npx @aisentinel33/aisentinel` ile herhangi bir MCP istemcisinde de bağımsız kurulabiliyor.
- **Çapraz-model kod denetimi** (`second_opinion`): diff'i kodu yazanın DIŞINDA bir sağlayıcıya gönderir, Claude kendi işine kendi not vermez; **canlı tasarruf sayacı** (`get_savings_report`): ücretsiz/ucuz bir sağlayıcının Claude yerine ne sıklıkla kullanıldığını izler ve tahmini USD tasarrufunu hesaplar.
- **Gate'li geliştirme süreci** (`orkestra`): plan → bağımsız salt-okuma review → baseline-vs-yeni test ayrımı → diff kontrolü → zorunlu insan onayı; hangi gate'lerin zorunlu olduğu risk seviyesine (LOW–CRITICAL) göre ölçeklenir. Reviewer'ın CRITICAL/HIGH-zorunlu-REJECT kuralı ve plan-kapsam kontrolü artık kod seviyesinde zorlanıyor (`validate_review` MCP aracı), dar kapsamlı bir `PreToolUse` hook'u da 4 yıkıcı komut desenini (dosya sistemi kökünü silme, main/master'a force-push, yıkıcı SQL, gizli anahtar sızdırma) çalışmadan önce onay sorusuna çeviriyor.
- **Güvenli modül haritalama** (`doc-mapper`): git geçmişinden modül başına `STATE_*.md` üretir; işaretli blok dışındaki elle yazılmış notlara asla dokunmaz.
- **Bağımlılık denetimi** (`orkestra-doctor`): ilk oturumda eksik veya sürümü kaymış araçları raporlar, kurulum komutunu çalıştırmayı sana bırakır.
- **Düşük context maliyeti, gizli davranış yok:** oturum başına ~1.372 token ek yük (ölçülmüş, aşağıda), varsayılan olarak `CLAUDE.md`'ne dokunmaz, ne yapıp ne yapmadığını açıkça söyler.

## Kim kurmalı

- **Kurmaya değer** eğer Claude Code'u orta/büyük, finansal veya çoklu-kiracı (production) bir kod tabanında kullanıyorsan ve AI değişikliklerinin tek seferlik, denetimsiz bir geçiş yerine disiplinli bir süreçten geçmesini istiyorsan.
- **Muhtemelen gerek yok** eğer hızlı prototip, tek seferlik script veya basit denemeler yapıyorsan — gate'ler orada bir karşılığı olmayan sürtünme ekler.

## Bu neden var

Çoğu "AI orkestrasyon" eklentisi senden bir kara kutuya güvenmeni ister. Sirius tam tersini yapar: kullandığı her mekanizma, beş dakikadan kısa sürede okuyup çalıştırıp kendin doğrulayabileceğin bir mekanizma. Dört bağımsız modül + bir router olarak gelir — birini kullan, beşini birden kullan, hiçbiri diğerine bağımlı değil.

## İçinde ne var

### 1. Çok sağlayıcılı router (ücretsiz-önce maliyet kaskadı)

Yapılandırdığın sağlayıcıları **bu sırada** deneyen ve biri tükendiğinde otomatik olarak sıradakine geçen bir stdio MCP server (`mcp/router-server.js`, `sirius-router` adıyla kayıtlı):

| Sağlayıcı | Katman | İstek şekli | Varsayılan model |
|---|---|---|---|
| Groq | ücretsiz | OpenAI-uyumlu | `llama-3.1-8b-instant` |
| NVIDIA NIM | ücretsiz | OpenAI-uyumlu | `meta/llama-3.1-8b-instruct` |
| DeepSeek | ücretli | OpenAI-uyumlu | `deepseek-chat` |
| OpenAI | ücretli | OpenAI-uyumlu | `gpt-4o-mini` |
| Claude API (Anthropic) | ücretli | **Anthropic Messages şekli** — `x-api-key` header, zorunlu `max_tokens`, `content`-block yanıt | `claude-sonnet-5` |

Beşi de opsiyonel — herhangi bir sağlayıcının anahtarını boş bırak, kaskadda otomatik atlanır. Sıralama, modeller ve uç noktalar `config/providers.default.json`'da — serbestçe düzenleyebilirsin.

Router ayrıca [Glama MCP sunucu dizininde](https://glama.ai/mcp/servers/Siyah44/sirius) listelenir; kurmadan önce 6 aracın tamamını (`route_call`, `list_providers`, `reset_cooldowns`, `validate_review`, `second_opinion`, `get_savings_report`) inceleyebilir, kalite puanını görebilir ve [MCP Inspector](https://glama.ai/mcp/inspector) ile canlı test edebilirsin.

**Kota tespiti doğru yapıldı, naif değil.** Yavaş bir yanıt kotanın tükendiği anlamına GELMEZ — sadece ağ yavaş olabilir. Router önce HTTP durum kodunu ve yanıt gövdesini kontrol eder (`429`, `402`, `insufficient_quota`/`rate_limit` gibi alt dizeler — bunlar anında gelir ve belirsizlik taşımaz), zaman aşımını (sağlayıcı başına 20sn, yapılandırılabilir) sadece ikincil, daha zayıf bir sinyal olarak ele alır — "bu sağlayıcıyı şimdilik atla" anlamına gelir, asla "bu sağlayıcının kotası bitti" anlamına gelmez.

Claude'un Messages API'si, diğer dört sağlayıcının paylaştığı OpenAI-uyumlu kalıba zorla sokulmak yerine bilinçli olarak farklı bir istek şekli olarak ele alınır — gerçek API dokümantasyonuna (Context7 üzerinden) karşı doğrulandı, tahmin edilmedi.

**Kanıtlandı:** kasıtlı olarak geçersiz bir anahtarla yapılan bir istek Groq'un gerçek production uç noktasına ulaştı ve gerçek bir `401 Invalid API Key` cevabı aldı — `userConfig.sensitive`'dan eklenti manifestinin `${user_config.*}` değişken yerine koymasından MCP server'ın gerçek ortam değişkenine kadar tüm yol uçtan uca işletildi, sadece izole birim testi değil.

**Göreve duyarlı yönlendirme.** `route_call` opsiyonel bir `task_type` alır (`"bulk"` [varsayılan — yukarıdaki ücretsiz-önce kaskad değişmez], `"code"`, `"review"`, `"architecture"`) ve her zaman ücretsiz-önce gitmek yerine hangi sağlayıcının önce denendiğini değiştirir: `"code"` kodlama odaklı ücretli sağlayıcıları (DeepSeek, OpenAI) ücretsiz katmandan önce dener; `"review"`/`"architecture"` en güçlü muhakeme sağlayıcılarını (Claude, OpenAI, DeepSeek) önce dener, bunlardan hiçbiri yapılandırılmamışsa ancak o zaman ücretsiz sağlayıcılara düşer. `task_type` hiç verilmezse 0.7.0 öncesiyle BİREBİR aynı sıra üretilir — bu eklendi, davranış değiştirilmedi.

**Çapraz-model bağımsız kod denetimi (`second_opinion`).** Bir `diff`'i (ve opsiyonel bir `plan`'ı) kodu yazan sağlayıcı DIŞINDA birine gönderir — `exclude_provider` varsayılan olarak `"anthropic"`, özellikle Claude'un kendi işine kendi not vermesini önlemek için — `"review"` görev-türü sırasını ve `agents/reviewer.md`'nin kullandığı AYNI `DECISION`/`CRITICAL`/`HIGH`/... formatını zorlayan sıkı bir bağımsız-reviewer sistem promptunu kullanarak. Ham cevap otomatik olarak aynı `validate_review` kapısından geçirilir (aşağıya bakın), `{ providerUsed, modelUsed, rawReview, gateResult }` döner.

**Canlı tasarruf sayacı (`get_savings_report`).** Her başarılı `route_call` ve `second_opinion` çağrısı yerel bir deftere (`scripts/lib/savings-ledger.js`) kaydedilir — `CLAUDE_PLUGIN_DATA` altında veya OS temp dizininde bir JSON dosyası, asla senin git reponda değil. Token sayıları, cevapta varsa sağlayıcının kendi `usage` alanından gelir, yoksa chars/4 tahmini kullanılır (`estimated: true` ile işaretlenir). `get_savings_report` toplam çağrı, ücretsiz-katman oranı, sağlayıcı bazlı döküm ve doğrudan Claude Sonnet'e kıyasla tahmini toplam USD tasarrufu döner — kaba, blended USD/1M-token oranları kullanılarak, açıkça tahmini olarak işaretlenir, gerçek faturalama değil.

### 2. Orkestra — tek seferlik bir prompt değil, gate'li bir geliştirme iş akışı

`skills/orkestra/`, hangi gate'lerin zorunlu olduğunu değiştiren dört risk katmanıyla 11 aşamalı bir pipeline uygular:

**Pipeline:** `PLAN_CLAUDE` → `PLAN_REVIEW` → *(açık "devam et" onayı beklenir)* → `PRE_IMPLEMENTATION_SNAPSHOT` → `BASELINE_TEST_RUN` → `IMPLEMENTING` → `STATIC_VALIDATION` → `TARGETED_TESTING` → `FULL_REGRESSION` → `DIFF_REVIEW` → `E2E_TESTING` *(sadece UI değişikliklerinde)* → `FINAL_REVIEW` → `READY_FOR_USER` | `BLOCKED` | `FAILED`.

**Risk katmanları** (`skills/orkestra/decision-rules.md`):
- **LOW** — sadece metin/görsel. Statik kontrol + dar kapsamlı test yeterli.
- **MEDIUM** — normal CRUD/iş akışı değişikliği. Statik + hedefli test + regresyon.
- **HIGH** — kimlik doğrulama, yetkilendirme, ödeme/finansal hesaplama, çoklu-kiracı izolasyonu, geri alınamaz silme. Tam regresyon + bağımsız diff review + (UI varsa) E2E **zorunlu**.
- **CRITICAL** — muhasebe/defter mekanikleri, güvenlik altyapısı, kimlik doğrulama çekirdeği, canlı DB migration'ı, doğrudan production etkisi. HIGH'ın tamamı + **zorunlu insan onayı**, tur limitleri gevşetilmez.

Review kararı bir modelin "genel izlenimine" bırakılmaz — reviewer'ın uyması talimatıyla verilen sabit bir kuraldır: **CRITICAL veya HIGH bir bulgu varsa `DECISION: REJECT` zorunludur, nokta.** 0.6.0'dan itibaren bu artık sadece talimat değil, koda da bağlanmış durumda: `validate_review` MCP aracı (`mcp/router-server.js`) reviewer'ın ham metnini ayrıştırır ve `DECISION: APPROVE` gerçek (yok/none/-/boş dışında) bir CRITICAL veya HIGH bulgusuyla birlikte geldiğinde — reviewer'ın metni ne derse desin — `valid: false`, `code: "INVALID_REVIEW_DECISION"`, `enforcedDecision: "REJECT"` döner. Ayrıca onaylı planın dosya listesini gerçek değişen dosyalarla (ör. `git diff --name-only`) karşılaştırıp plan dışına çıkan her dosyayı kapsam ihlali olarak işaretler (`scopeViolation`, `outOfScopeFiles`). Hâlâ duran sınırı net koymakta fayda var: `validate_review` reviewer cevap verdikten sonra orkestrasyonu yürüten modelin ÇAĞIRMAYI SEÇMESİ gereken bir araçtır — her agent turunda otomatik devreye giren bir araya girici değildir, yani çağırmayı atlayan bir model kontrolü tamamen atlamış olur. Kuralın kendisi yeni değil — bu projenin çıkarıldığı production kod tabanında sentetik bir fixture testiyle (kasıtlı olarak güvenlik açığı içeren bir diff'in doğru şekilde REJECT tetiklemesi) doğrulanmış bir kuralın genelleştirilmiş hali.

**Zorunlu insan onayı tetikleyicileri** — akış ortasında bile, önceki "devam et" onayından bağımsız olarak durdurur: production deploy / `git push` / canlı sunucuya dosya yükleme, DB migration çalıştırma, `DROP` / `TRUNCATE` / toplu `DELETE`, geri dönüşü zor bir finansal kayıt değişikliği, kimlik bilgisi veya güvenlik politikası değişikliği, harici bir servise gerçek istek (ödeme, belge gönderimi, gerçek e-posta/SMS).

**Tur limitleri:** plan review ve diff review her biri en fazla 3 turla sınırlı — bunun ötesinde pipeline sessizce döngüye girmek yerine çıkmazı raporlar. **Kapsam ihlali tespiti:** son `git diff --stat`, onaylanmış planla karşılaştırılır; kapsam dışı bir dosya değişikliği pipeline'ı devam ettirmek yerine durdurur.

**Pipeline'ı yürüten dört genelleştirilmiş subagent**, her biri bilinçli olarak sınırlandırılmış bir araç listesiyle:
- `researcher` (`Read, Grep, Glob, Bash, WebFetch, WebSearch`) — salt-okuma araştırma, görev açıkça yetkilendirmedikçe dosya yazmaz.
- `bulk-analyzer` (`Read, Grep, Glob, Bash`) — ucuz ilk-geçiş log/hata kümeleme. Nihai karar verici DEĞİLDİR — çıktısı bir ön-analizdir, hüküm değil.
- `reviewer` (`Read, Grep, Glob, Bash`) — bağımsız, salt-okuma, sabit çıktı formatı (`DECISION / CRITICAL / HIGH / MEDIUM / MISSING_TESTS / BUSINESS_RULE_RISKS / SECURITY_RISKS / REGRESSION_RISKS / PLAN_IMPLEMENTATION_MISMATCH / RECOMMENDATION`).
- `architect` (`Read, Grep, Glob, Bash, Write, Edit`) — çok dosyalı değişiklikler, mevcut bir production çağrı zincirindeki değişiklikler, DB şema kararları veya ana ajanın ikinci başarısız denemesinde devreye giren mimari eskalasyon.

### 3. Orkestra Doctor — bağımlılık tespiti, asla sessiz kurulum değil

Kurulu Claude Code eklentilerini ve CLI araçlarını `config/tool-versions.lock.json` ile karşılaştırıp neyin eksik/sürüm-farklı olduğunu raporlar:

- **Tier A** (Claude Code eklentileri, tam sürümle pinlenmiş — örn. `semgrep@0.5.3`, "latest" değil): kendi çalıştıracağın tam `claude plugin install name@marketplace` komutuyla raporlanır.
- **Tier B** (Claude Code üzerinden kurulamayan harici CLI araçları, örn. `pip install semgrep==1.146.0`): sürüm-pinlenmiş kurulum komutuyla raporlanır; `autoRun` lock dosyasında sabit olarak `false`. Checksum yok — pip, ayrı bir hashes dosyası olmadan pinleyebileceğimiz bir checksum vermiyor, bu yüzden böyle bir iddiada bulunmuyoruz.

**Hiçbir zaman kendisi bir kurulum komutu çalıştırmaz.** Makinende ne çalıştırılacağının kontrolü sende kalır. Tarayıcının kendisi gerçek bir kurulu-eklenti listesine (`claude plugin list --json`) karşı test edildi ve gerçek girdileri doğru eşleştirdi/işaretledi — bu arada gerçek bir Windows hatası bulunup düzeltildi (`execFileSync('claude', …)`, `shell: true` olmadan `ENOENT`/`EINVAL` ile başarısız oluyor, çünkü `claude` Windows'ta bir `.cmd` sarmalayıcısına çözümleniyor).

### 4. Doc Mapper — notlarını asla silemeyen modül dokümantasyonu

Senin tanımladığın bir `config/module-map.json`'a göre reponu tarar (Sirius hangi dosyanın hangi modüle ait olduğunu ASLA tahmin etmez — bu desen-modül eşlemesi senin kararındır, bir AI sezgisi değil), ve her modül için bir `state/STATE_<MODÜL>.md` üretir/günceller — gerçek son-değişiklik tarihleri için tahmin değil, `git ls-files` + `git log` kullanır.

Güvenlik mekanizması bir işaretli bloktur — sadece `<!-- SIRIUS:AUTO-BEGIN -->` ve `<!-- SIRIUS:AUTO-END -->` arasındaki içerik yeniden üretilir. Aynı dosyada elle, blok dışına yazdığın her şey her yeniden çalıştırmada hayatta kalır; eğer eski, elle yazılmış bir dosyada işaretli blok henüz yoksa, yeni içerik sona EKLENİR, asla üzerine yazılmaz.

**Kanıtlanmış, varsayılmamış:** tarayıcı bu reponun kendisine karşı iki kez çalıştırıldı; iki çalıştırma arasında işaretli blok dışına elle bir satır eklendi; ikinci taramadan sonra o satır hâlâ dokunulmamış haldeydi. Ayrıca kendi `CLAUDE.md`'ne aynı güvenli işaretli-blok desenini uygulayan, açıkça çağrılması gereken opsiyonel bir script de var (`scripts/claude-md-block-update.js --file path/to/CLAUDE.md`) — var olmayan bir dosyayı oluşturmayı reddeder, özellikle reponuza yeni dosyalar yazan bir araçla karıştırılmasın diye. Her iki yol da birbirinden ayrışabilecek iki kopya yerine tek bir implementasyonu (`scripts/lib/marker-upsert.js`) paylaşır.

Modül haritasındaki glob eşleştirmesi (`"core/*Service.php"` gibi `pathPrefixes`) **regex tabanlı DEĞİLDİR** — geliştirme sırasında statik bir güvenlik taraması (Semgrep) bir ReDoS vektörü işaretledi ve bu, bastırılmak yerine mimari olarak ortadan kaldırıldı: eşleştirme düz, sıralı bir alt-dize aramasıdır (`scripts/doc-mapper-scan.js` içindeki `globMatch`).

### 5. UI Tasarım bilgi tabanı (yapı sabit, renk parametrik)

`skills/ui-design/`, çoğu ekibin birbirine karıştırdığı iki katmanı ayırır:

- **Token katmanı** (`tokens.md`) — renk/tipografi/boşluk, bağlama göre (tehlike/kritik bir ekran vs. nötr bir ekran) ezilmesi amaçlanmış — Google Material Design 3'ün tasarım token'larıyla aynı taksonomi kavramını izler (sadece kavramsal referans, hiçbir kod kopyalanmadı).
- **Yapı katmanı** (`patterns.md`) — 9 kataloglanmış kurumsal UI deseni: liste + filtre çubuğu, durum rozetleri, standart modal, listeden-seç (CFL) seçici, iki-sütunlu belge başlığı grid'i, alt toplamlı satır grid'i, form başlık çubuğu + araç çubuğu, MDI masaüstü / üst menü, mesaj & bildirim stillendirmesi.

Bu açık repoya hiçbir tescilli CSS kopyalanmadı — her desen, kendi stack'inde (vanilla JS, React, Vue, ne kullanıyorsan) uygulayabilmen için jenerik olarak tanımlandı.

### Hook'lar

`hooks/hooks.json` iki hook kaydeder:

- **`SessionStart`** (`scripts/session-start.js`) oturum başında Claude'un bağlamına Sirius'un kendi kurallarının kısa, düz metin bir hatırlatmasını basar — **`CLAUDE.md`'ne asla dokunmaz**. Bu varsayılan, sıfır-riskli yoldur; açık, opt-in alternatif (`CLAUDE.md`'nin kendisini düzenlemek) yukarıda anlatılan Doc Mapper script'idir.
- **`PreToolUse`** (`scripts/pre-tool-guard.js`, sadece `Bash` aracı için) genel bir güvenlik tarayıcısı değil, dar kapsamlı bir tuzak teli. Shell komutunu tam olarak 4 yıkıcı/geri dönüşü zor desene karşı kontrol eder: dosya sistemi kökünü, ev dizinini veya çalışma dizinindeki her şeyi silme (`rm -rf /`, `~`, `*`, ya da çıplak bir Windows sürücü kökünde `rmdir /s /q`); `main`/`master`'a dokunan bir force-push veya `git reset --hard`; yıkıcı SQL (`DROP DATABASE`/`TABLE`, `TRUNCATE TABLE`, veya `WHERE`'siz bir `DELETE FROM`); ve bir `.env` dosyasını veya `~/.ssh` özel anahtarını `curl`/`wget` ile bir URL'ye gönderme. Eşleşme olursa `permissionDecision: "ask"` döner (Claude Code'un güncel `PreToolUse` hook sözleşmesi) — tek satırlık bir gerekçeyle, sert bir yasaklama değil, bir onay sorusu. Geri kalan her şey — `rm -rf node_modules`/`dist`/`build`/`.next`/`tmp`, `git push origin feature`, `WHERE` koşullu bir `DELETE FROM` dahil rutin temizlik — sessizce, sıfır ek sürtünmeyle geçer. Eşleştirme mantığı (`checkCommand`) saf, dışa aktarılan bir fonksiyondur ve `tests/guard.test.js` ile test edilir (hem rutin false-positive komutlar hem 4 yıkıcı desen). Kasıtlı olarak ham komut dizesine karşı regex tabanlıdır, gerçek bir shell ayrıştırıcısı değildir — komut ikamesi, değişken dolaylaması veya bir payload'ı kodlamak bunu atlatabilir. Bu, sıradan/kazara durum için bir tuzak telidir, bir sandbox değil.

---

## Kanıtlanmış (sadece yazılmadı, gerçekten çalıştırıldı)

- **70/70 test geçiyor**, gerçek `node --test` çıktısı, iddia edilen bir rakam değil — kendin görmek için `npm test` çalıştır. 40 test router'ı ve MCP stdio protokolünü kapsıyor (sağlayıcı şema yükleme, katman/görev-türü sıralaması, 429/402/gövde-alt-dize/zaman-aşımı/ağ-hatası kota tespiti, OpenAI-uyumlu & Anthropic usage çıkarımı, kaskad fallback ve tüm-hatalı durumu, cooldown kalan süre/toplu sıfırlama, `system`/`max_tokens` kablolaması, `list_providers` anahtar-sızıntı kontrolü, `validate_review` karar ayrıştırması + kapsam-ihlali tespiti + eksik `DECISION` fail-closed davranışı, `second_opinion` exclude-provider + validate_review kompozisyonu ve 6 aracın tamamını + MCP annotation'larını doğrulayan gerçek bir stdio `initialize`/`tools/list`/`tools/call` testi); 12 test `PreToolUse` guard'ı kapsıyor (`checkCommand` — 4 yıkıcı desen, rutin komutlar ve CLI stdin/stdout JSON hook sözleşmesi); 10 test tasarruf defterini kapsıyor (`estimateSavingsUsd`, çağrılar arası birikim, `get_savings_report` yüzde/boş-durum çıktısı); 8 test doc-mapper ve doctor'ı kapsıyor (`globMatch`, `upsertMarkerBlock` oluşturma/güncelleme/ekleme/çift-marker güvenliği ve `scanTools` `autoRun: false` değişmezi).
- **Gerçek bir hata test takımı tarafından yakalanıp merge'den önce düzeltildi:** doc-mapper'ın glob eşleştiricisi joker karakter içermeyen bir deseni yanlış ele alıyordu — sadece önek eşleşmesi gerekirken hem önek HEM sonek eşleşmesi istiyordu. Bu hatayı yakalayan test hâlâ takımda duruyor.
- **Ölçülmüş token yükü:** `claude plugin details sirius@sirius-marketplace`, her oturuma (4 skill + 4 agent toplamı) ~1.372 token eklendiğini raporluyor, bileşen başına çağırma maliyetleri kabaca 480–2.400 token arasında değişiyor. Bu, endüstri geneli bir iddia değil, tam olarak bu eklentinin çalıştırılmasından gelen gerçek bir ölçüm.
- **Uçtan uca test edilmiş tam kurulum döngüsü:** `claude plugin marketplace add` → `claude plugin install` → `claude plugin details` hepsi sıfır hatayla temiz çalıştı. 4/4 skill tanındı (`doc-mapper`, `orkestra`, `orkestra-doctor`, `ui-design`), 4/4 agent tanındı (`architect`, `bulk-analyzer`, `researcher`, `reviewer`), 1/1 hook tanındı, MCP server bağlandı (ayrıca `claude mcp list` ile doğrulandı).

## Dürüst sınırlamalar

- `validate_review` sadece orkestrasyonu yürüten model onu çağırmaya karar verdiğinde çalışır — bugün bu çağrıyı her reviewer turunda zorunlu kılan otomatik bir araya girici yok. Zorlamanın kendisi (ayrıştırma ve `INVALID_REVIEW_DECISION`/`scopeViolation` mantığı) gerçek ve test edilmiş, ama çağrılması hâlâ tavsiye niteliğinde, zorunlu değil.
- `pre-tool-guard.js`'in 4 deseni, ham Bash komut dizesine karşı düzenli ifadelerle eşleşir, gerçek bir shell ayrıştırıcısı değildir. Kasıtlı olarak gizlenmiş bir komut (değişken dolaylaması, base64 kodlu payload, alışılmadık tırnaklama) bunu atlatabilir. Sıradan/kazara durumu yakalamak için kurulmuştur, kararlı bir saldırgana direnmek için değil.
- `get_savings_report`'un USD rakamları `scripts/lib/savings-ledger.js` içinde sabit kodlanmış, kaba bir sağlayıcı-bazlı USD/1M-token tablosundan geliyor, canlı bir fiyatlandırma API'sinden değil — gerçek sağlayıcı fiyatları zamanla değişir, bu tablo ondan sapacaktır. Rakamı "büyüklük mertebesi" olarak gör, fatura olarak değil.
- `second_opinion`'ın `exclude_provider`'ı `config/providers.default.json`'daki bir sağlayıcı id'sine (ör. `"anthropic"`) karşı tek, tam dize eşleşmesidir — sağlayıcı ailelerini veya takma adları anlamaz, yani bir yazım hatası veya yeniden adlandırılmış bir sağlayıcı id'si sessizce hiçbir şeyi hariç tutmamaya döner (sadece hiç eşleşmez, yani hiçbir şey filtrelenmez).
- `claude plugin details`, token-maliyet dökümünde MCP server'ı gerçekten bağlı olmasına rağmen (`claude mcp list` ile doğrulandı) `MCP servers (0)` olarak raporluyor — bu, maliyet raporunun MCP server'ları farklı bir kovada (bağlam-token yükü değil, ayrı bir süreç olarak) saydığı gibi görünüyor, ama gerçekten böyle olup olmadığını teyit etmek için Claude Code'un iç yapısına inmedik.
- `orkestra` skill'inin 11 aşamalı pipeline'ı, tek bir production kod tabanında kanıtlanmış bir protokolün genelleştirilmiş hali. `orkestra:` öneki ile taze bir Claude Code oturumunda uçtan uca henüz canlı olarak tetiklenmedi — bu, gerçek bir şey için güvenmeden önce doğrulanması gereken bir sonraki adım.
- macOS veya Linux'ta hiç kurulum çalıştırılmadı. Yukarıdakilerin hepsi Windows'ta doğrulandı.
- **Windows'ta Antigravity `mcp_config.json` başlatıcısı olarak `npx` çalışmıyor** — varsayım değil, gerçekten çalıştırılıp doğrulandı. Antigravity'nin süreç başlatıcısı `npx`'i spawn edemiyor (`'aisentinel' is not recognized`), login durumundan bağımsız, her seferinde. Yukarıda belgelenen global kurulum + doğrudan `node` yolu yöntemi kanıtlanmış çözüm. macOS/Linux'ta henüz test edilmedi.
- **npm paket adı, yayınlanabilmesi için iki kez düzeltme gerektirdi.** İlk plan `sirius-mcp` idi, ama bu isim zaten gerçek, alakasız bir pakete aitmiş. Yerine konan scope'suz `aisentinel` müsaitti ama npm'in kendi typosquatting korumasına takıldı — "mevcut `ai-sentinel` paketine çok benziyor" (alakasız bir OpenClaw prompt-injection tespit eklentisi). **`@aisentinel33/aisentinel`** olarak yayınlandı (`package.json`, `"bin": {"aisentinel": "./mcp/router-server.js"}` — kurulan CLI komutu yine sadece `aisentinel`).

## 1 satırlık MCP kurulumu (herhangi bir MCP istemcisi, Claude Code eklenti kurulumu gerekmez)

Router (`route_call`, `list_providers`, `reset_cooldowns`, `validate_review`, `second_opinion`, `get_savings_report`) bağımsız bir npm paketi olarak da geliyor, `@aisentinel33/aisentinel`, `npx` ile çalıştırılabiliyor — klonlama yok, eklenti kurulumu yok. Sirius'un geri kalanı (`orkestra` gate'li iş akışı skill'i, 4 agent, `PreToolUse` guard'ı) aşağıdaki Claude Code eklenti kurulumuna özgüdür; bu bölüm sadece router içindir.

**Yayınlandı ve doğrulandı.** `npm publish` başarıyla tamamlandı, paket registry'de canlı (`npm view @aisentinel33/aisentinel` → `0.7.1`). `npx -y @aisentinel33/aisentinel` gerçekten çalıştırıldı — paketi indirip server'ı başlattı, stdio `initialize`/`tools/list` round-trip'i 6 aracın tamamını döndürdü — sadece komutun doğru göründüğü varsayılmadı.

**Claude Code:**
```bash
claude mcp add sirius -- npx -y @aisentinel33/aisentinel
```

**Cursor** (`.cursor/mcp.json`, proje seviyesi, veya global için `~/.cursor/mcp.json`):
```json
{
  "mcpServers": {
    "sirius": {
      "command": "npx",
      "args": ["-y", "@aisentinel33/aisentinel"]
    }
  }
}
```

**Codex CLI** (`~/.codex/config.toml`):
```toml
[mcp_servers.sirius]
command = "npx"
args = ["-y", "@aisentinel33/aisentinel"]
```
ya da eşdeğer olarak: `codex mcp add sirius -- npx -y @aisentinel33/aisentinel`.

**Windsurf** (`~/.codeium/windsurf/mcp_config.json`, yukarıdaki Cursor ile AYNI `mcpServers` şekli):
```json
{
  "mcpServers": {
    "sirius": {
      "command": "npx",
      "args": ["-y", "@aisentinel33/aisentinel"]
    }
  }
}
```

**Antigravity** (`mcp_config.json`) — **Windows'ta `npx` burada çalışmıyor.** Canlı test ettik: `agy mcp add sirius -- npx -y @aisentinel33/aisentinel` config'i doğru parçalara ayırıyor (`command: npx`, `args: [-y, @aisentinel33/aisentinel]`) ve aynı komut bir shell'de elle çalıştırılınca sorunsuz çalışıyor, ama Antigravity'nin kendi süreç başlatıcısı çağırdığında `npx` her seferinde `'aisentinel' is not recognized as an internal or external command` hatasıyla başarısız oluyor — tekrarlanabilir, login durumuyla ilgisi yok. Kanıtlanmış çözüm: paketi global kurup `command`'ı doğrudan `node` + çözümlenmiş script yoluna işaret etmek, `npx`'i tamamen devre dışı bırakmak:
```bash
npm install -g @aisentinel33/aisentinel
npm root -g   # bastığı yolu not al, örn. C:\Users\<sen>\AppData\Roaming\npm\node_modules
```
```json
{
  "mcpServers": {
    "sirius": {
      "command": "node",
      "args": ["<npm-root-g>\\@aisentinel33\\aisentinel\\mcp\\router-server.js"]
    }
  }
}
```
(`<npm-root-g>` yerine `npm root -g`'nin bastığı yolu yaz). Bunu `agy mcp add sirius -- node "<yol>"` ile ya da elle `mcp_config.json`'a yazıp MCP sunucularını yeniden yükleterek ekle. Windows'ta uçtan uca doğrulandı: `agy -p "sirius list_providers aracini cagir"` bu config üzerinden gerçek araç çıktısı döndürdü.

macOS/Linux'ta henüz test edilmedi — Windows'taki hata özellikle `.cmd` kabuğu başlatma mekanizmasıyla ilgili (yalnızca Windows'a özgü), o yüzden `npx` diğer platformlarda çalışabilir. Antigravity'de `npx` senin için de çalışmazsa, işletim sistemi fark etmeksizin yukarıdaki global kurulum yöntemini kullan.

API anahtarları ortam değişkenlerinden okunur — hangilerin varsa istemciyi başlatmadan önce shell/istemci ortamında ayarla; aşağıdaki eklenti kurulumuyla aynı şekilde hepsi opsiyoneldir.

| Ortam değişkeni | Sağlayıcı | Katman | Zorunluluk |
|---|---|---|---|
| `GROQ_API_KEY` | Groq | ücretsiz | Opsiyonel |
| `NVIDIA_API_KEY` | NVIDIA NIM | ücretsiz | Opsiyonel |
| `DEEPSEEK_API_KEY` | DeepSeek | ücretli | Opsiyonel |
| `OPENAI_API_KEY` | OpenAI | ücretli | Opsiyonel |
| `ANTHROPIC_API_KEY` | Anthropic Claude API | ücretli | Opsiyonel |

## MCP araçları referansı ve kullanım örnekleri

`sirius-router` (`mcp/router-server.js`) 6 aracın tamamını stdio üzerinden MCP `title` ve `annotations` (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`) meta verileriyle sunar:

| Araç | Salt-okuma | Harici API | API anahtarı | Amaç |
|---|---|---|---|---|
| `list_providers` | Evet | Hayır | Gerekmez | Yapılandırılmış sağlayıcıları (`configured: true/false`, ham anahtar asla dönmez) ve kalan cooldown süresini listeler |
| `route_call` | Hayır | Evet | Gerekir (herhangi 1+) | Prompt'u `task_type` (`bulk`, `code`, `review`, `architecture`) sırasıyla ve kota fallback'iyle yönlendirir |
| `second_opinion` | Hayır | Evet | Gerekir (hariç olmayan 1+) | Bir git `diff`'i için farklı modelden bağımsız kod incelemesi alır (varsayılan `anthropic` hariç), `validate_review` kapısından geçirir |
| `validate_review` | Evet | Hayır | Gerekmez | `CRITICAL`/`HIGH` → `REJECT` kuralını, eksik `DECISION` fail-closed kapısını ve `planned_files`/`changed_files` kapsam kontrolünü kodla zorlar |
| `reset_cooldowns` | Hayır (bellek-içi) | Hayır | Gerekmez | Tek bir `provider_id` veya tüm sağlayıcılar için 5 dakikalık bellek-içi kota cooldown'ını temizler |
| `get_savings_report` | Evet | Hayır | Gerekmez | Yerel defterden toplam çağrı, ücretsiz katman oranı ve tahmini USD tasarrufunu okur |

**Örnek çağrılar (MCP araç argümanları):**

```json
// 1. Hangi sağlayıcıların yapılandırıldığını gör (sıfır API anahtarıyla çalışır)
// Tool: list_providers
{}
```

```json
// 2. Genel prompt'u ücretsiz-önce yönlendir (veya task_type: "code" | "review" | "architecture")
// Tool: route_call
{
  "prompt": "Bu log özetindeki en sık 3 hata desenini çıkar: ...",
  "task_type": "bulk",
  "max_tokens": 512
}
```

```json
// 3. Farklı modelden bağımsız diff incelemesi iste (varsayılan olarak Claude hariç)
// Tool: second_opinion
{
  "diff": "diff --git a/src/auth.js b/src/auth.js\n...",
  "plan": "Login uç noktasına token formatını değiştirmeden rate limit ekle.",
  "risk_level": "HIGH",
  "planned_files": ["src/auth.js"],
  "changed_files": ["src/auth.js"]
}
```

```json
// 4. İnceleme karar kuralını ve kapsam kontrolünü yerel olarak zorla (API anahtarı gerekmez)
// Tool: validate_review
{
  "review_text": "DECISION: APPROVE\nCRITICAL: Sorguda SQL injection\nHIGH: yok",
  "planned_files": ["src/auth.js"],
  "changed_files": ["src/auth.js", "src/billing.js"]
}
// -> valid: false, code: "INVALID_REVIEW_DECISION", enforcedDecision: "REJECT", scopeViolation: true
```

```json
// 5. Kümülatif ücretsiz-katman oranını ve tahmini tasarrufu gör
// Tool: get_savings_report
{}
```

## Kurulum — adım adım

**Adım 1 — Klonla, marketplace'i ekle ve kur:**
```bash
git clone https://github.com/Siyah44/sirius.git
claude plugin marketplace add ./sirius
claude plugin install sirius@sirius-marketplace
```

**Adım 2 — `/clear` çalıştır (veya yeni bir Claude Code oturumu başlat). Başka bir şey yapmadan önce bunu yap.**
Claude Code bir eklentinin `SessionStart` hook'unu SADECE oturum başında çalıştırır. Az önce çalıştırdığın kurulum *oturum ortasında* gerçekleşti — o oturumun `SessionStart` hook'u Sirius var olmadan ÖNCE zaten bir kez ateşlendi, bir sonraki `startup`, `resume` veya `clear`'a kadar tekrar ateşlenmez. Bu adımı atlarsan Sirius teknik olarak kurulu olur ama oturum hook'u — Adım 3'teki otomatik ilk-çalıştırma bağımlılık taraması dahil — hiç aktifleşmez; kurulumun bittiğini sanırsın ama bitmemiş olur. **Doğrudan doğrulandı**, varsayılmadı: oturum ortasında kurup o oturumun transcript'ini inceleyince hook'un ateşlenmediği doğrulandı; yeni bir oturum (ve ayrıca `/clear`) çalıştırınca ateşlendiği ve transcript'in hook'un tam çıktısını gösterdiği görüldü.

**Adım 3 — Clear sonrası ilk mesajında, Sirius otomatik tarar ve neyin eksik olduğunu söyler.**
Burada senden bir işlem gerekmiyor — `SessionStart` hook'u kurulumdan sonraki ilk oturumda `orkestra-doctor`'ın taramasını kendisi çalıştırır ve sonucu Claude'un bağlamına ekler. Şuna benzer bir şey göreceksin:
```
Sirius eklentisi aktif. [...]
Ilk kurulum taramasi (orkestra-doctor otomatik calisti):
  - [eksik] some-plugin -> claude plugin install some-plugin@marketplace
  - [manuel_dogrulanmali] some-cli -> pip install some-cli==1.2.3
Kullaniciya bu listeyi goster, hangilerini kurmak istedigini SOR -- hicbirini onaysiz kurma.
```
Claude sana bu listeyi gösterir ve hangilerini kurmak istediğini sorar — hiçbir şey otomatik kurulmaz, ve bu sadece bir kez çalışır (eklentinin kalıcı veri klasöründeki bir marker dosyası, her oturumda tekrarlanmasını engeller).

**Adım 4 — İstediğin sağlayıcılar için API anahtarlarını ayarla (hepsi opsiyonel):**
```bash
/plugin configure sirius@sirius-marketplace
```
veya kurulum sırasında `--config KEY=VALUE` geçebilirsin. Aşağıdaki her anahtar opsiyonel — herhangi birini boş bırak, o sağlayıcı kaskadda atlanır.

| Anahtar | Sağlayıcı |
|---|---|
| `groq_api_key` | Groq (ücretsiz katman) |
| `nvidia_api_key` | NVIDIA NIM (ücretsiz katman, build.nvidia.com) |
| `deepseek_api_key` | DeepSeek (ücretli) |
| `openai_api_key` | OpenAI (ücretli) |
| `anthropic_api_key` | Anthropic Claude API (ücretli) |

Bu kadar — başka bir kurulum gerekmiyor. Bundan sonra `orkestra:` öneki gate'li iş akışını tetikler, router otomatik olarak bir sağlayıcı seçer, ve `orkestra-doctor`/`doc-mapper` ihtiyaç duyduğun her an skill olarak kullanılabilir.

## Testleri kendin çalıştırmak için

```bash
npm install
npm test
```

## Mimari notları

- Sırlar, Claude Code'un kendi `userConfig.sensitive` mekanizması üzerinden saklanır (mümkünse OS keychain, yoksa kullanıcı-kapsamlı bir credentials dosyasına düşer) — Sirius bunun üzerine kendi şifreleme katmanını uygulamaz. Platformun zaten sağladığı bir mekanizmanın üzerine kendi kriptonu yazmak, senkron tutulması gereken ikinci bir şey ve sızıntı için ikinci bir yer eklemek olur, daha fazla güvenlik değil.
- Bağımlılık/build çıktısı dışında diske yazan her şey aynı işaretli-blok desenini (`scripts/lib/marker-upsert.js`) kullanır — Doc Mapper ve opsiyonel `CLAUDE.md` güncelleyicisi arasında paylaşılan tek bir implementasyon, birbirinden ayrışabilecek iki hafif-farklı kopya değil.
- Bağımlılıklar: `@modelcontextprotocol/server`, `zod` (bkz. `package.json`). Node.js (ESM modülleri, `node --test`).

## Güvenlik

- **API anahtarları ve sırlar:** Sağlayıcı anahtarları yalnızca ortam değişkenlerinden (veya Claude Code'un `userConfig.sensitive` anahtar zinciri/credentials deposundan) okunur. Yalnızca yapılandırılmış sağlayıcı uç noktasına giden HTTPS başlıklarında kullanılır; asla loglanmaz, diske yazılmaz ve hiçbir MCP aracı tarafından döndürülmez (`list_providers` yalnızca `configured: true/false` döner, testle doğrulanmıştır).
- **MCP sunucusu git repona yazmaz:** Bağımsız MCP sunucusu (`mcp/router-server.js`) proje dosyalarına asla yazmaz. Yalnızca `route_call` ve `second_opinion` dış ağ isteği yapar ve toplu sayaçları (sağlayıcı id, token sayısı, tahmini USD) `CLAUDE_PLUGIN_DATA` veya OS temp dizinindeki yerel JSON defterine (`scripts/lib/savings-ledger.js`) kaydeder; prompt ve yanıt metinleri deftere yazılmaz.
- **Salt-okuma ve yan etkili araç ayrımı:** `list_providers`, `validate_review` ve `get_savings_report` tamamen yerel ve salt-okumadır (`readOnlyHint: true`, `openWorldHint: false`) ve sıfır API anahtarıyla çalışır.
- **Sessiz kurulum yok:** `orkestra-doctor` hiçbir paket veya eklenti kurulum komutunu kendisi çalıştırmaz (`autoRun: false`).
- **Guard sınırları:** Claude Code eklentisindeki `scripts/pre-tool-guard.js`, yaygın kazara yıkıcı Bash komutları için regex tabanlı bir onay tuzak telidir (`permissionDecision: "ask"`), bir sandbox değildir. Ayrıca `researcher`, `bulk-analyzer` ve `reviewer` ajan tanımları (`git diff`, `git log` gibi komutları çalıştırabilmek için) `Bash` erişimi içerir; salt-okuma kısıtı OS seviyesinde bir sandbox değil, ajan talimatları ve guard hook'u ile sağlanır.
- **Güvenlik açığı bildirimi:** Güvenlik sorunlarını [GitHub Issues](https://github.com/Siyah44/sirius/issues) üzerinden bildirebilirsiniz (açık kayıtlarda canlı API anahtarı veya gizli kimlik bilgisi paylaşmayın).

## Lisans

MIT — bkz. `LICENSE`.
