#!/usr/bin/env node
// SessionStart hook -- Sirius'un kendi kurallarini duz metin olarak stdout'a
// basar, Claude Code bunu otomatik baglama ekler. Dosya yazmaz, CLAUDE.md'ye
// dokunmaz (varsayilan, guvenli yol -- bkz. skills/doc-mapper/claude-md-block.md
// opsiyonel alternatif icin).
console.log(
  'Sirius eklentisi aktif. Kisa hatirlatma:\n' +
  '- "orkestra:" ile baslayan bir istek gelirse skills/orkestra/SKILL.md protokolunu uygula.\n' +
  '- Script ciktilari ozet olmali, detay ayri log dosyasina (token verimliligi).\n' +
  '- Hicbir kurulum otomatik calistirilmaz, sadece tespit edilip onay istenir.'
);
