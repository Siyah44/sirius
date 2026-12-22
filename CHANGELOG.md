# Changelog

## 0.9.0
- Official MCP Registry (`registry.modelcontextprotocol.io`) yayini icin `server.json` (schema `2025-12-11`) ve `package.json` `mcpName` (`io.github.Siyah44/sirius`) eklendi.
- Cursor Marketplace ve tek tik kurulum icin koke `mcp.json` eklendi.
- `npx -y @aisentinel33/aisentinel check` CLI teshis modu + `SIRIUS_PROVIDERS_PATH` / `~/.sirius/providers.json` ozel saglayici destegi eklendi.
- Tasarruf metrikleri `os.tmpdir()` yerine kalici `~/.sirius/metrics.json` (`0600`, symlink korumali) altina tasindi.
- 20 uretim diff hatasini kapsayan tekrarlanabilir `benchmarks/` paketi (`node benchmarks/run-benchmark.js`, 20/20 PASS) ve `tests/v08.test.js` (toplam 76/76 PASS) eklendi.
- `skills/ui-design/tokens.md` kurumsal UI tokenlari genisletildi.

## 0.8.0
- Glama Tool Definition Quality Score (TDQS) icin 6 MCP aracinin (`route_call`,
  `list_providers`, `reset_cooldowns`, `validate_review`, `second_opinion`,
  `get_savings_report`) tamamina MCP `title` ve `annotations`
  (`readOnlyHint`/`destructiveHint`/`idempotentHint`/`openWorldHint`) eklendi;
  `McpServer` `instructions` metni yapilandirildi (Providers & Prerequisites /
  Tool Selection / Behavioral & Privacy Notes), eksik/celiskili ayrintilar
  (get_savings_report'un second_opinion'i da kapsadigi gibi) duzeltildi.
- `package.json`: `engines` (`node >=20`), `bugs` URL'i, `mcp` keyword'u
  eklendi. `.claude-plugin/plugin.json`'a `repository` alani eklendi.
- README.md/README.tr.md'ye MCP araclari referans tablosu + JSON kullanim
  ornekleri, ortam degiskenleri tablosu, ayri `Security`/`Guvenlik` bolumu
  eklendi; surum/test sayisi referanslari guncellendi.
- **Cift dilli (EN/TR) calisma-zamani hata mesajlari**: router-server.js'teki
  tum hata/durum metinleri artik hem Ingilizce hem Turkce.
- **Bugfix**: `scripts/lib/savings-ledger.js`'te bilinmeyen/tanimsiz bir
  `providerId` ile yapilan `recordCall` cagrisi yanlislikla `freeTierCalls`a
  sayiliyordu (`costUsd()` ile `recordCall()` arasinda tutarsiz kontrol).
  Ortak `ratePerMillionTokens()` yardimcisina birlestirildi, regresyon testi
  eklendi.
- Paylasilan `/tmp` metrik dosyasi icin symlink kontrolu + siki dosya izinleri
  (`0o600`/`0o700`) eklendi (dosya yolu geriye-donuk uyumluluk icin AYNI
  kaldi). `scripts/doctor-scan.js`'teki Node 24 `DEP0190` deprecation uyarisi
  giderildi. `route_call.prompt`'a `.min(1)` + 4 araca `outputSchema`/
  `structuredContent` eklendi (mevcut `content[0].text` sozlesmesi korunarak).
- Arastirildi ama YAPILMADI: 3 salt-okuma ajanin (`researcher`, `bulk-analyzer`,
  `reviewer`) `Bash` iznini komut-deseniyle (`Bash(git diff:*)`) kisitlamak --
  Claude Code'un subagent `tools:` alani bunu desteklemiyor (resmi
  dokumantasyonla dogrulandi, bkz. sub-agents.md/errors.md), tahminle yanlis
  syntax yazip ajanlari bozmaktan kacinildi.
- Testler: 57 -> **71/71 PASS**.

## 0.7.1
- Dokumantasyon duzeltmesi (kod degisikligi yok): README.md/README.tr.md'deki
  Antigravity kurulum talimati gercekten `agy` ile uctan uca test edildi --
  `npx` Windows'ta Antigravity'nin surec baslaticisi tarafindan spawn
  edilemiyor (`'aisentinel' is not recognized`, login durumundan bagimsiz,
  her seferinde tekrarlanan bir hata). Kanitlanmis cozum belgelendi:
  `npm install -g @aisentinel33/aisentinel` + `command: "node"` + `npm root -g`
  ile bulunan mutlak script yolu. "Honest limitations"a yeni madde eklendi.
- README/README.tr'nin en ustune tek satirlik, belirsizlige yer birakmayan
  kurulum cagrisi eklendi (`npx -y @aisentinel33/aisentinel` -- scoped paket
  adi npm'de benzersiz, bir AI asistanina "bunu kur" dendiginde yanlis
  pakete gitme riski yok).

## 0.7.0
- Yeni `second_opinion` MCP aracı (`mcp/router-server.js`): Claude'un kendi
  yazdigi koda kendi not vermesini onlemek icin, bir `diff` (+ opsiyonel
  `plan`) `exclude_provider` (varsayilan `"anthropic"`) DISINDAKI en uygun
  yapilandirilmis saglayiciya, `agents/reviewer.md` ile AYNI DECISION/
  CRITICAL/HIGH/... formatini zorlayan sikisi bir bagimsiz-reviewer sistem
  promptuyla gonderilir. Donen metin otomatik olarak `validate_review`
  kapisindan gecirilir. `{ providerUsed, modelUsed, rawReview, gateResult }`
  doner.
- `route_call`'a opsiyonel `task_type` (`"bulk"` [varsayilan, mevcut
  cagrilar %100 degismez] | `"code"` | `"review"` | `"architecture"`)
  parametresi eklendi -- hangi saglayicinin once denendigini degistirir
  (`orderByTaskType`, `TASK_TYPE_PROVIDER_ORDER`). `second_opinion` ve
  `routeWithCascade`'in yeni `excludeProviderId` secenegi de bunun uzerine
  kuruldu.
- Yeni canli tasarruf sayaci: `scripts/lib/savings-ledger.js` (yeni dosya) +
  yeni `get_savings_report` MCP araci. Her basarili `route_call` cagrisi
  (saglayicinin kendi `usage` alanindan ya da chars/4 tahmininden token
  sayisiyla) yerel bir JSON deftere (`CLAUDE_PLUGIN_DATA` ya da
  `os.tmpdir()`, ASLA kullanicinin git reposu) kaydedilir; rapor toplam
  cagri, ucretsiz-katman orani (%), saglayici-bazli dokum ve dogrudan
  Claude Sonnet baseline'ina kiyasla tahmini toplam USD tasarrufu doner
  (kaba, blended USD/1M-token tablosu, acikca "tahmini" isaretli).
- `npx` ile tek satirlik kuruluma hazirlik: `mcp/router-server.js`'e
  `#!/usr/bin/env node` eklendi, dogrudan-calistirma kontrolu
  `realpathSync` ile symlink-guvenli hale getirildi (npx/global bin
  sembolik baglantilari altinda calisir). `package.json`: `"private": true`
  kaldirildi, `"bin": {"aisentinel": "./mcp/router-server.js"}` ve
  `mcp/config/scripts/skills/agents/hooks/.claude-plugin/README.md/LICENSE`
  icin bir `"files"` beyaz listesi eklendi. `npm pack --dry-run` ile paket
  icerigi dogrulandi (29 dosya, gercek `npm publish` CALISTIRILMADI).
- **Paket adi iki kez degisti, ikisi de gercek bir sorunu duzeltmek icin:**
  once `sirius` -> `sirius-mcp` (bin anahtariyla eslesmesi icin), sonra
  `npm view sirius-mcp` ile bu ismin ZATEN gercek, alakasiz bir pakete ait
  oldugu bulunup (3 ay once yayinlanmis, farkli bir yazar) **`sirius-mcp`
  -> `aisentinel`**'e degistirildi -- hem isim catismasini hem de "ayni
  isim koku farkli urun" kafa karisikligi/itibar riskini ortadan kaldirmak
  icin. `npm view aisentinel`/`npm view @siyah44/sirius-mcp` ile alternatif
  adaylar GERCEKTEN kontrol edildi (varsayilmadi). Claude Code eklenti
  kimligi `.claude-plugin/plugin.json`'da hala ayri ve degismeden
  `"sirius"` kaldi, bu degisiklik onu ETKILEMEZ -- `aisentinel` sadece
  npm'e yayinlanan STANDALONE router paketinin adi.
- **`npm publish` ilk denemelerde calismadi, uc ayri gercek engel cikti:**
  (1) hesapta npm oturumu yoktu (`npm whoami` -> need auth) -- `npm login`
  ile cozuldu; (2) hesapta 2FA yoktu, npm publish icin zorunlu -- kullanici
  hesabina 2FA ekleyip cozdu; (3) scope'suz `aisentinel` ismi `npm view`
  ile GERCEKTEN musait cikmisti (404) ama `npm publish` sirasinda npm'in
  kendi typosquatting korumasi bunu reddetti -- "mevcut `ai-sentinel`
  paketine (alakasiz bir OpenClaw prompt-injection tespit eklentisi) cok
  benziyor". Paket adi son olarak scope'lu **`@aisentinel33/aisentinel`**'e
  cekildi (`publishConfig: {"access":"public"}` eklendi), kurulan CLI
  komutu yine `aisentinel`. README'ler/llms.txt/CHANGELOG bu uc engelin
  hepsini ve nihai ismi yansitacak sekilde guncellendi.
- **`npm publish` BASARILI oldu ve dogrulandi** (2026-12-21): `npm view
  @aisentinel33/aisentinel version` registry'de `0.7.0` donuyor;
  `npx -y @aisentinel33/aisentinel` gercekten calistirilip (paket
  indirilip) stdio `initialize`/`tools/list` ile 6 aracin tamami dogru
  sema/aciklamayla dondugu kanitlandi -- sadece komutun dogru gorundugu
  varsayilmadi. README/README.tr/llms.txt/RELEASE_NOTES'taki "henuz
  yayinlanmadi" notlari kaldirildi.
- Evrensel MCP konumlandirmasi: README.md/README.tr.md'nin acilis cumlesi
  ve `llms.txt` artik "sadece Claude Code eklentisi" degil, "evrensel
  stdio MCP server (Claude Code, Cursor, Codex CLI, Windsurf, Antigravity,
  her standart MCP istemcisi) + Claude Code eklentisi" olarak konumlaniyor.
  "1-line MCP setup" bolumune Antigravity (`agy mcp add` + elle
  `mcp_config.json` ornegi, Antigravity CLI'nin kendi dokumantasyonuna
  karsi Context7 ile dogrulandi) icin blok eklendi. `package.json`'a
  eksik `"repository"` alani ve `cursor`/`codex`/`windsurf`/`antigravity`
  keyword'leri eklendi.
- `README.md`/`README.tr.md`/`llms.txt`: yeni "1-line MCP setup" bolumu
  (Claude Code/Cursor/Codex CLI/Windsurf/Antigravity icin hazir komut/
  config blocklari -- Cursor, Codex CLI ve Antigravity formatlari Context7
  ile gercek dokumantasyona karsi dogrulandi, Windsurf ayni `mcpServers`
  seklini kullandigi bilinen ekosistem konvansiyonuna dayanarak yazildi ve
  Dürüst sınırlamalar'da boyle isaretlendi); yeni ozellikler anlatildi;
  USD tahmini tablosunun canli fiyatlandirmadan degil sabit kod
  degerlerinden geldigi ve `exclude_provider`'in tam-dize eslesmesi oldugu
  gibi yeni durust sinirlamalar eklendi; "Proven" test sayisi
  37/37 -> 57/57 guncellendi.
- `tests/savings.test.js` (yeni, 10 test) + `tests/router.test.js`'e 10
  yeni test (`orderByTaskType` 4 senaryo, `routeWithCascade` task_type/
  exclude, `buildSecondOpinionPrompt`, `second_opinion` kompozisyonu 2
  senaryo, `validateReview` eksik-DECISION regresyon testi) --
  **mevcut tum eski testler (37) kirilmadan, toplam 57/57 PASS.**
- Versiyon her yerde (`package.json`, `.claude-plugin/plugin.json`,
  `mcp/router-server.js`, `CHANGELOG.md`, `llms.txt`) 0.7.0'a senkron.

### Yayin oncesi bulunan 3 bulgu (düzeltildi)
- `validateReview`: ikinci model istenen `DECISION:` formatina hic uymazsa
  (decision=null) sessizce `valid: true` donuyordu. Artik fail-closed:
  `valid: false`, `code: "MISSING_DECISION"`, `enforcedDecision: "REJECT"`.
  Regresyon testi eklendi.
- `second_opinion`: basarili cagrilar tasarruf defterine (`recordCall`)
  HIC yazilmiyordu -- `route_call` yaziyordu ama `second_opinion` da
  (genelde Claude disinda ucretsiz/ucuz bir saglayici kullanarak) gercek
  tasarruf sagladigi icin ayni deftere eklenmesi gerekiyordu, eklendi.
- Hijyen: `.gitignore`'a `.claude/settings.local.json` eklendi (sadece bu
  makinenin global git ignore'una degil, repo'nun kendi `.gitignore`'ina --
  baska bir katkida bulunanin klonunda bu dosya yanlislikla commit'e
  girebilirdi); README.md'deki Glama paragrafi artik 6 aracin hepsini
  (`route_call`, `list_providers`, `reset_cooldowns`, `validate_review`,
  `second_opinion`, `get_savings_report`) sayiyor, sadece `route_call`
  degil.

## 0.6.0
- Yeni `validate_review` MCP aracı (`mcp/router-server.js`): `orkestra-reviewer`
  çıktısını (`review_text`) ayrıştırıp `skills/orkestra/decision-rules.md`'deki
  programatik karar bağını KOD olarak zorluyor — artık sadece modelin uyması
  istenen bir talimat değil. `DECISION: APPROVE` ile birlikte gerçek (yok/none/
  -/boş dışında) bir CRITICAL veya HIGH bulgusu gelirse `valid: false`,
  `code: "INVALID_REVIEW_DECISION"`, `enforcedDecision: "REJECT"` döner.
  Opsiyonel `planned_files`/`changed_files` (ör. `git diff --name-only`)
  verilirse, planda olmayan her değişen dosyayı `outOfScopeFiles`'da toplayıp
  `scopeViolation: true` işaretler. `McpServer` `instructions` alanı aracı
  anlatacak şekilde güncellendi, MCP server sürümü 0.6.0'a çekildi.
- Yeni `PreToolUse` güvenlik hook'u (`scripts/pre-tool-guard.js` +
  `hooks/hooks.json`, sadece `Bash` aracı için): sadece 4 gerçekten yıkıcı/
  geri dönüşü zor deseni (dosya sistemi kökü/ev dizini/joker karakterle
  silme, main/master'a force-push veya `git reset --hard`, yıkıcı SQL
  (`DROP DATABASE`/`TABLE`, `TRUNCATE TABLE`, `WHERE`'siz `DELETE FROM`),
  `.env`/`~/.ssh` özel anahtarını `curl`/`wget` ile sızdırma) yakalayıp
  Claude Code'un güncel `PreToolUse` sözleşmesine uygun `permissionDecision:
  "ask"` (sert yasaklama değil, tek satırlık gerekçeli onay sorusu) döner.
  Eşleşmeyen HER komut (rutin `rm -rf node_modules`/`dist`/`build` dahil)
  sessizce, sıfır sürtünmeyle geçer. Eşleştirme mantığı (`checkCommand`)
  saf, dışa aktarılan bir fonksiyon.
- `tests/guard.test.js` (yeni, 11 test): rutin komutların false-positive
  vermeden geçtiği + 4 yıkıcı desenin doğru yakalandığı doğrulandı.
- `tests/router.test.js`'e 10 yeni test eklendi (`INVALID_REVIEW_DECISION`,
  `scopeViolation`, temiz `APPROVE`/`REJECT`, çok satırlık alan ayrıştırma,
  Windows ters-slash yol normalizasyonu) — toplam **37/37 PASS**.
- `README.md`/`README.tr.md`/`llms.txt`: "henüz kod seviyesinde gate yok"
  notu kaldırıldı, gerçek `validate_review` + `PreToolUse` hook'u ve
  dürüstçe kalan sınırları (araç çağrısı hâlâ modelin tercihine bağlı,
  regex tabanlı eşleştirme kasıtlı obfuskasyona karşı dayanıksız)
  anlatacak şekilde güncellendi; "Proven" test sayısı (10/10 → 37/37,
  zaten 0.5.0'dan beri güncellenmemiş bir eski rakamdı) düzeltildi.

## 0.5.0
- `mcp/router-server.js`: MCP server artık `instructions` alanı taşıyor
  (İngilizce, ne zaman/nasıl kullanılacağını, ücretsiz→ücretli kaskadı ve
  5 dakikalık kota cooldown davranışını anlatıyor) — gerçek bir stdio
  `initialize` handshake ile doğrulandı (Glama kalite skorunu B'den A'ya
  çıkarmak için).
- `route_call` aracının açıklaması İngilizce, hangi sağlayıcıları hangi
  sırayla denediğini ve 429/402'de cooldown uyguladığını net anlatacak
  şekilde yeniden yazıldı; `inputSchema`'ya opsiyonel `system` (string) ve
  `max_tokens` (1-8192 arası tam sayı) parametreleri eklendi — hem
  OpenAI-uyumlu (`system` mesajı + `max_tokens`) hem Anthropic (`system`
  alanı + `max_tokens`) isteklerine doğru bağlandı.
- Yeni `list_providers` aracı: her sağlayıcı için `id`, `label`, `tier`,
  `model`, `configured` (boolean) ve `cooldownRemainingSec` döner — API
  anahtarının kendisi hiçbir zaman dönmez (test ile doğrulandı).
- Yeni `reset_cooldowns` aracı: tek bir sağlayıcının (`provider_id`) veya
  tüm sağlayıcıların bellek-içi kota cooldown'ını temizler, hangi
  sağlayıcıların gerçekten sıfırlandığını döner.
- `tests/router.test.js`'e 7 yeni test eklendi (cooldown reset sonrası
  gerçek yeniden deneme, `system`/`max_tokens`'ın hem OpenAI-uyumlu hem
  Anthropic gövdesine doğru gittiği, `list_providers`'ın anahtar
  sızdırmadığı) — toplam 16/16 PASS.

## 0.4.2
- Gemini code review bulgularının tamamı doğrulanıp gerçek olanlar düzeltildi:
  `doctor-scan.js`'de eksik `mkdirSync` (temiz kurulumda ENOENT), skill
  dosyalarındaki `node scripts/...` komutları `${CLAUDE_PLUGIN_ROOT}` ile
  düzeltildi (kullanıcının kendi projesinden çalıştırılınca script
  bulunamıyordu), `doc-mapper-scan.js`'de git için gereksiz `shell: true`
  kaldırıldı (git zaten `.exe`, değişken `relPath` ile kombinasyonu gerçek
  bir risk) ve dosya başına ayrı `git log` süreci tek geçişli bir
  `buildCommitDateMap()`'e indirgendi (ayrıca varsayılan 1MB `maxBuffer`
  büyük repolarda sessizce `ENOBUFS` atıp tüm tarihleri "bilinmiyor"
  gösteriyordu, 50MB'a çıkarıldı), `router-server.js`'in MCP server
  sürümü plugin.json/package.json ile (0.4.2) senkronize edildi +
  process-ömürlü kota cooldown eklendi (tükenen sağlayıcı her çağrıda
  baştan denenmiyor), `marker-upsert.js`'de `split(endMarker)[1]` yerine
  `indexOf` tabanlı sınır bulma (marker metni dosyada yanlışlıkla tekrar
  geçerse veri kaybı riskini kapatır), `marketplace.json`'daki "otomatik
  arac kurulumu" ifadesi (projenin kendi ilkesiyle çelişiyordu)
  düzeltildi, `tool-versions.lock.json`'da semgrep-cli kurulum komutu
  sürüme pinlendi, `doctor-scan.js`'in log dosyası yanlışlıkla eklentinin
  kendi kurulu olduğu dizine yazıyordu — kullanıcının projesine
  (`process.cwd()`) yazacak şekilde düzeltildi, README'deki SessionStart
  hook çelişkisi (limitations "doğrulanmadı" derken Installation
  "doğrulandı" diyordu) giderildi, var olmayan bir "checksum" iddiası
  kaldırıldı, `llms.txt`'deki eski "programmatic" ifadesi güncellendi.
- README artık İngilizce (ana, GitHub/SEO için) + Türkçe (`README.tr.md`)
  olarak iki dilli; üstte karşılıklı dil geçiş linki var.
- Yazar bilgisine Instagram (`@turgay_torun33`) eklendi.

## 0.4.1
- `SessionStart` hook artık ilk oturumda (CLAUDE_PLUGIN_DATA'da marker yoksa)
  `orkestra-doctor` taramasını OTOMATİK çalıştırıp sonucu bağlama ekliyor —
  kullanıcı bir şey yapmadan, eksik araçlar bulunup Claude'un kullanıcıya
  sorması sağlanıyor. İkinci oturumda tekrarlanmıyor (marker dosyası).
  Gerçek Windows bug'ı bulunup düzeltildi: Node'un dynamic `import()`'u
  mutlak path'i doğrudan kabul etmiyor, `pathToFileURL()` gerekiyordu.

## 0.4.0 — Faz 4
- UI tasarım bilgi tabanı (`skills/ui-design/`) — token katmanı (yapı sabit,
  renk/tema parametrik) + yapı deseni kataloğu.
- Doc-mapper (`skills/doc-mapper/`) — modül haritası tarayıp
  `STATE_<MODÜL>.md` üretir/günceller, işaretli blok dışına asla dokunmaz.
- Opsiyonel `scripts/claude-md-block-update.js` — kullanıcı açıkça isterse
  CLAUDE.md'ye işaretli blok ekler.
- `hooks/hooks.json` — SessionStart'ta kısa kural hatırlatması (CLAUDE.md'ye
  dokunmadan).
- `tests/doctor.test.js` — 5 test, gerçek bir `globMatch` edge-case hatası
  bu testler sırasında bulunup düzeltildi.

## 0.3.0 — Faz 3
- Orkestra skill (`skills/orkestra/`) — plan→review→uygula→test gate
  döngüsü, risk sınıflandırması, programatik karar standardı.
- 4 agent tanımı: researcher, bulk-analyzer, reviewer, architect.

## 0.2.0 — Faz 2
- 5 sağlayıcılı ücretsiz→ücretli kaskad (Groq/NVIDIA/DeepSeek/OpenAI/Claude).
- Kota tespiti: HTTP durum kodu/gövde sinyali öncelikli, zaman aşımı ikincil.
- `orkestra-doctor` — kurulu eklenti/CLI tarayıcı, otomatik kurulum YOK.

## 0.1.0 — Faz 1
- Plugin iskeleti, `userConfig.sensitive` → MCP server env enjeksiyonu
  uçtan uca kanıtlandı (gerçek Groq API'sine istek, gerçek 401 cevabı).
