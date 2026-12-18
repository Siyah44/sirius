# Changelog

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
