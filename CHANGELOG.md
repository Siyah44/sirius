# Changelog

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
