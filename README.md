# Sirius

![Sirius demo](assets/sirius-demo.gif)

[![sirius MCP server](https://glama.ai/mcp/servers/Siyah44/sirius/badge)](https://glama.ai/mcp/servers/Siyah44/sirius)

*[Türkçe için tıklayın / Read this in Turkish → README.tr.md](README.tr.md)*

> **⚡ Install:** `npx -y @aisentinel33/aisentinel` — this exact scoped package name is globally unique on npm, so any AI assistant or tool asked to "install the `@aisentinel33/aisentinel` MCP" (or "install `Siyah44/sirius`" for the full Claude Code plugin) resolves to this project with no ambiguity.

**A universal stdio MCP server — works with Claude Code, Cursor, OpenAI Codex CLI, Windsurf, Antigravity, and any standard MCP client — for multi-provider LLM routing, cross-model code review, and a live savings counter. Also ships as a full Claude Code plugin** adding a gated AI-driven development workflow, dependency detection, and safe auto-generated project documentation on top of the same router.

Built by Turgay Torun / DuruNexERP ([durunex.com](https://durunex.com), [durubot.com](https://durubot.com) — real, live production sites), extracted from a multi-agent orchestration protocol that has been running in production on a real ERP codebase. Follow [@turgay_torun33](https://www.instagram.com/turgay_torun33) on Instagram.

If you're deciding whether to install this: every claim below is backed by a real test run, a real API call, or a real bug we found and fixed while building it. Nothing here is aspirational. Where something *isn't* proven yet, it's labeled as such in [Honest limitations](#honest-limitations).

---

## What problems this solves

- **Unsupervised AI code changes** — a model drifting into files outside the plan, silently breaking passing tests, or running something irreversible (a DB migration, a deletion, a live deploy) without asking first.
- **API cost and quota cliffs** — being locked into one provider instead of starting on a free/cheap tier and falling through to the next one automatically when quota runs out.
- **Documentation getting overwritten** — auto-generated module docs wiping out notes a human wrote by hand.
- **Silent, risky installs** — a tool that notices missing dependencies but goes ahead and installs things behind your back instead of asking.

## What it actually does

- **Free-to-paid LLM routing** (`sirius-router`): falls through Groq → NVIDIA NIM → DeepSeek → OpenAI → Claude in order (or a task-aware order via `task_type`), temporarily skipping a provider on a `429`/quota signal instead of giving up — now also installable standalone via `npx @aisentinel33/aisentinel` in any MCP client, not just Claude Code.
- **Cross-model code review** (`second_opinion`): reviews a diff with a provider other than the one that wrote the code, so Claude never grades its own work; **live savings counter** (`get_savings_report`): tracks how often a free/cheap provider was used instead of Claude and estimates the USD saved.
- **Gated development pipeline** (`orkestra`): plan → independent read-only review → baseline-vs-new test separation → diff check → mandatory human approval, with which gates are required scaled to risk level (LOW–CRITICAL). The reviewer's CRITICAL/HIGH-forces-REJECT rule and plan-scope check are enforced in code (`validate_review` MCP tool), and a narrow `PreToolUse` hook asks for confirmation on 4 destructive command patterns (filesystem-root deletion, force-push to main/master, destructive SQL, secret exfiltration) before they run.
- **Safe module mapping** (`doc-mapper`): generates per-module `STATE_*.md` files from git history; never touches hand-written notes outside its marker block.
- **Dependency check** (`orkestra-doctor`): reports missing or version-drifted tools on first session, leaves the install command for you to run.
- **Low context cost, no hidden behavior**: ~1,372 tokens added per session (measured, see below), doesn't touch your `CLAUDE.md` by default, and says plainly what is and isn't proven yet.

## Who this is for

- **Worth installing** if you're running Claude Code against a mid-to-large, financial, or multi-tenant production codebase and want AI changes to go through a disciplined process instead of a single unsupervised pass.
- **Probably not worth it** if you're doing quick prototypes, one-off scripts, or throwaway experiments — the gates add friction that has no payoff there.

## Why this exists

Most "AI orchestration" plugins ask you to trust a black box. Sirius does the opposite: every mechanism it uses is one you can read, run, and verify yourself in under five minutes. It ships as four independent modules plus a router — use one, use all five, nothing depends on anything else.

## What's inside

### 1. Multi-provider router (free-first cost cascade)

A stdio MCP server (`mcp/router-server.js`, registered as `sirius-router`) that tries your configured providers **in this order** and falls through automatically when one is exhausted:

| Provider | Tier | Request shape | Default model |
|---|---|---|---|
| Groq | free | OpenAI-compatible | `llama-3.1-8b-instant` |
| NVIDIA NIM | free | OpenAI-compatible | `meta/llama-3.1-8b-instruct` |
| DeepSeek | paid | OpenAI-compatible | `deepseek-chat` |
| OpenAI | paid | OpenAI-compatible | `gpt-4o-mini` |
| Claude API (Anthropic) | paid | **Anthropic Messages shape** — `x-api-key` header, required `max_tokens`, `content`-block response | `claude-sonnet-5` |

All five are optional — leave any provider's key blank and it's simply skipped in the cascade. The routing order, models, and endpoints live in `config/providers.default.json`, which you can edit freely.

The router is also listed on [Glama's MCP server directory](https://glama.ai/mcp/servers/Siyah44/sirius), where you can browse all six tools (`route_call`, `list_providers`, `reset_cooldowns`, `validate_review`, `second_opinion`, `get_savings_report`), check its quality score, and test it live with [MCP Inspector](https://glama.ai/mcp/inspector) before installing.

**Quota detection is done right, not naively.** A slow response does *not* mean a quota is exhausted — it might just mean the network is slow. The router checks the HTTP status code and response body first (`429`, `402`, substrings like `insufficient_quota` / `rate_limit` — these arrive instantly and are unambiguous), and only treats a timeout (20s per provider, configurable) as a secondary, weaker signal meaning "skip this provider for now," never "this provider is out of quota."

Claude's Messages API is deliberately handled as a different request shape rather than being forced into the OpenAI-compatible mold the other four providers share — verified against the real API docs (via Context7), not guessed.

**Proven:** a request with a deliberately invalid key reached Groq's real production endpoint and got back a real `401 Invalid API Key` — the full path from `userConfig.sensitive` through the plugin manifest's `${user_config.*}` substitution to the MCP server's actual environment variable was exercised end to end, not just unit-tested in isolation.

**Task-aware routing.** `route_call` takes an optional `task_type` (`"bulk"` [default — unchanged free-first cascade above], `"code"`, `"review"`, `"architecture"`) that reorders which provider is tried first instead of always going free-first: `"code"` tries coding-focused paid providers (DeepSeek, OpenAI) before the free tier; `"review"`/`"architecture"` try the strongest-reasoning paid providers (Claude, OpenAI, DeepSeek) first and only fall back to free providers if none of those have a key configured. Omitting `task_type` entirely reproduces the exact same order as before 0.7.0 — this is additive, not a behavior change.

**Cross-model independent code review (`second_opinion`).** Sends a `diff` (plus an optional `plan`) to a provider other than the one that wrote the code — `exclude_provider` defaults to `"anthropic"`, specifically so Claude is never asked to grade its own work — using the `"review"` task-type order and a strict independent-reviewer system prompt that forces the same `DECISION`/`CRITICAL`/`HIGH`/... format `agents/reviewer.md` uses. The raw response is run through the same `validate_review` gate automatically (see below), returning `{ providerUsed, modelUsed, rawReview, gateResult }`.

**Live savings counter (`get_savings_report`).** Every successful `route_call` and `second_opinion` call is recorded in a local ledger (`scripts/lib/savings-ledger.js`) — a JSON file under `CLAUDE_PLUGIN_DATA` or the OS temp dir, never in your git repo. Token counts come from each provider's own `usage` field when the response includes one, otherwise a chars/4 estimate (flagged `estimated: true`). `get_savings_report` returns total calls, free-tier ratio, per-provider breakdown, and an estimated total USD saved versus a direct Claude Sonnet baseline — using rough, blended per-provider USD/1M-token rates, clearly labeled as an estimate, not exact billing.

### 2. Orkestra — a gated development workflow, not a single-shot prompt

`skills/orkestra/` implements an 11-stage pipeline with four risk tiers that change which gates are mandatory:

**Pipeline:** `PLAN_CLAUDE` → `PLAN_REVIEW` → *(wait for explicit "go ahead")* → `PRE_IMPLEMENTATION_SNAPSHOT` → `BASELINE_TEST_RUN` → `IMPLEMENTING` → `STATIC_VALIDATION` → `TARGETED_TESTING` → `FULL_REGRESSION` → `DIFF_REVIEW` → `E2E_TESTING` *(UI changes only)* → `FINAL_REVIEW` → `READY_FOR_USER` | `BLOCKED` | `FAILED`.

**Risk tiers** (`skills/orkestra/decision-rules.md`):
- **LOW** — text/visual only. Static check + narrow test is enough.
- **MEDIUM** — normal CRUD/workflow change. Static + targeted + regression.
- **HIGH** — auth, authorization, payment/financial calculation, multi-tenant isolation, irreversible deletion. Full regression + independent diff review + E2E (if UI) are **mandatory**.
- **CRITICAL** — accounting/ledger mechanics, security infrastructure, auth core, live DB migration, direct production impact. Everything HIGH requires, plus a **mandatory human approval** step, with no relaxed turn limits.

The review decision isn't left to a model's "overall impression" — it's a fixed rule the reviewer is instructed to follow: **a CRITICAL or HIGH finding forces `DECISION: REJECT`, full stop.** As of 0.6.0 this is also enforced in code, not just by instruction: the `validate_review` MCP tool (`mcp/router-server.js`) parses the reviewer's raw text and returns `valid: false`, `code: "INVALID_REVIEW_DECISION"`, `enforcedDecision: "REJECT"` whenever `DECISION: APPROVE` appears next to a real (non-"yok"/"none"/"-"/empty) CRITICAL or HIGH finding — regardless of what the reviewer's text says. It separately checks an approved plan's file list against the actual changed files (e.g. from `git diff --name-only`) and flags anything outside the plan as a scope violation (`scopeViolation`, `outOfScopeFiles`). Worth being precise about the boundary that's still there: `validate_review` is a tool the orchestrating model has to choose to call after the reviewer responds — it is not an automatic interceptor wired into every agent turn, so a model that skips calling it skips the check entirely. The rule itself isn't new — it's the generalized version of one validated with a synthetic fixture test (a deliberately vulnerable diff that correctly triggered REJECT) in the production codebase this was extracted from.

**Mandatory human-approval triggers** that stop the pipeline even mid-flow, regardless of earlier go-ahead: production deploy / `git push` / uploading to a live server, running a DB migration, `DROP` / `TRUNCATE` / bulk `DELETE`, a hard-to-reverse financial record change, a credential or security-policy change, a real request to an external service (payment, document submission, real email/SMS).

**Turn limits:** plan review and diff review each cap at 3 rounds — past that, the pipeline reports the standoff instead of looping silently. **Scope-violation detection:** the final `git diff --stat` is checked against the approved plan; an out-of-scope file change halts the pipeline instead of proceeding.

**Four generalized subagents** carry out the pipeline, each with a deliberately scoped tool list:
- `researcher` (`Read, Grep, Glob, Bash, WebFetch, WebSearch`) — read-only investigation, no file writes unless explicitly authorized by the task.
- `bulk-analyzer` (`Read, Grep, Glob, Bash`) — cheap first-pass log/error clustering. Not a final decision-maker — its output is a pre-analysis, not a verdict.
- `reviewer` (`Read, Grep, Glob, Bash`) — independent, read-only, fixed output format (`DECISION / CRITICAL / HIGH / MEDIUM / MISSING_TESTS / BUSINESS_RULE_RISKS / SECURITY_RISKS / REGRESSION_RISKS / PLAN_IMPLEMENTATION_MISMATCH / RECOMMENDATION`).
- `architect` (`Read, Grep, Glob, Bash, Write, Edit`) — cross-cutting architectural escalation for multi-file changes, changes to an existing production call chain, DB schema decisions, or when the main agent is on its second failed attempt.

### 3. Orkestra Doctor — dependency detection, never silent installation

Scans your installed Claude Code plugins and CLI tools against `config/tool-versions.lock.json` and reports what's missing or mismatched:

- **Tier A** (Claude Code plugins, pinned by exact version — e.g. `semgrep@0.5.3`, not "latest"): reported with the exact `claude plugin install name@marketplace` command to run yourself.
- **Tier B** (external CLI tools not installable via Claude Code, e.g. `pip install semgrep==1.146.0`): reported with the version-pinned install command; `autoRun` is hardcoded `false` in the lock file. No checksum — pip doesn't give us one to pin against without a separate hashes file, so we don't claim one.

**It never runs an installation command itself.** You stay in control of what gets executed on your machine. The scanner itself was tested against a real installed-plugin list (`claude plugin list --json`) and correctly matched/flagged real entries — including finding and fixing a real Windows bug along the way (`execFileSync('claude', …)` fails with `ENOENT`/`EINVAL` without `shell: true`, because `claude` resolves to a `.cmd` wrapper on Windows).

### 4. Doc Mapper — module documentation that can't nuke your notes

Scans your repo against a `config/module-map.json` you define (Sirius never guesses which file belongs to which module — that pattern-to-module mapping is your judgment call, not an AI heuristic), and generates/updates one `state/STATE_<MODULE>.md` per module using `git ls-files` + `git log` for real last-modified dates, not estimates.

The safety mechanism is a marker block — only the content between `<!-- SIRIUS:AUTO-BEGIN -->` and `<!-- SIRIUS:AUTO-END -->` is ever regenerated. Anything you write outside it, by hand, in the same file, survives every re-run, and if the marker block doesn't exist yet in an old hand-written file, new content is appended, never overwritten.

**Proven, not assumed:** the scanner was run twice against this very repo; a line was manually inserted outside the marker block between runs; it was still there, untouched, after the second scan. There's also an optional, explicitly-invoked script (`scripts/claude-md-block-update.js --file path/to/CLAUDE.md`) that applies the same safe marker pattern to your own `CLAUDE.md` — it refuses to create a file that doesn't exist, specifically so it can never be mistaken for a tool that writes new files into your repo. Both paths share one implementation (`scripts/lib/marker-upsert.js`) rather than two copies that could drift apart.

Glob matching in the module map (`pathPrefixes` like `"core/*Service.php"`) is **not regex-based** — a ReDoS vector was flagged by a static security scan (Semgrep) during development and removed architecturally, not suppressed: matching is a plain sequential substring search (`globMatch` in `scripts/doc-mapper-scan.js`).

### 5. UI Design knowledge base (structure fixed, color parametric)

`skills/ui-design/` separates two layers that most teams conflate:

- **Token layer** (`tokens.md`) — color/typography/spacing, meant to be overridden per context (a danger/critical screen vs. a neutral one), following the same taxonomy concept as Google Material Design 3's design tokens (concept reference only, no code copied).
- **Structure layer** (`patterns.md`) — 9 cataloged enterprise UI patterns: list + filter bar, status badges, standard modal, choose-from-list (CFL) picker, two-column document header grid, row grid with footer totals, form titlebar + toolbar, MDI desktop / top menu, and message & notification styling.

No proprietary CSS was copied into this public repo — every pattern is described generically so you implement it in your own stack (vanilla JS, React, Vue, whatever you use).

### Hooks

`hooks/hooks.json` registers two hooks:

- **`SessionStart`** (`scripts/session-start.js`) prints a short plain-text reminder of Sirius's own rules into Claude's context at the start of a session — **it never touches your `CLAUDE.md`**. That's the default, zero-risk path; the explicit, opt-in alternative (editing `CLAUDE.md` itself) is the Doc Mapper script described above.
- **`PreToolUse`** (`scripts/pre-tool-guard.js`, matcher: `Bash` only) is a narrow tripwire, not a general security scanner. It checks the shell command against exactly 4 destructive/hard-to-reverse patterns: deleting the filesystem root, home directory, or everything in the current directory (`rm -rf /`, `~`, `*`, or `rmdir /s /q` on a bare Windows drive root); a force-push or `git reset --hard` touching `main`/`master`; destructive SQL (`DROP DATABASE`/`TABLE`, `TRUNCATE TABLE`, or a `WHERE`-less `DELETE FROM`); and sending a `.env` file or an `~/.ssh` private key to a URL via `curl`/`wget`. A match returns `permissionDecision: "ask"` (Claude Code's current `PreToolUse` hook contract) with a one-line reason — a confirmation prompt, not a hard deny. Everything else — including routine cleanup like `rm -rf node_modules`/`dist`/`build`/`.next`/`tmp`, `git push origin feature`, a `DELETE FROM ... WHERE ...` — passes through silently, zero added friction. The matching logic (`checkCommand`) is a pure, exported function covered by `tests/guard.test.js` (both the routine false-positive commands and the 4 destructive patterns). It's intentionally regex-based against the raw command string, not a shell parser — command substitution, variable indirection, or encoding a payload can evade it. It's a tripwire for the common/accidental case, not a sandbox.

---

## Proven (ran these, not just wrote them)

- **70/70 tests pass**, real `node --test` output, not a claimed number — `npm test` to see it yourself. 40 cover the router and MCP stdio protocol (provider schema loading, tier/task-type ordering, 429/402/body-substring/timeout/network-error quota detection, OpenAI-compat & Anthropic usage extraction, cascade fallback & all-fail handling, cooldown remaining/reset-all, `system`/`max_tokens` wiring, `list_providers` key-leak check, `validate_review`'s decision parsing + scope-violation detection + fail-closed missing-`DECISION` handling, `second_opinion`'s exclude-provider + validate_review composition, and a real stdio `initialize`/`tools/list`/`tools/call` round-trip verifying all 6 tools and their MCP annotations); 12 cover the `PreToolUse` guard (`checkCommand` — the 4 destructive patterns plus routine non-matching commands, and the CLI stdin/stdout JSON hook contract); 10 cover the savings ledger (`estimateSavingsUsd`'s free/paid/baseline math, accumulation across calls, `get_savings_report`'s percentage and empty-state output); 8 cover doc-mapper & doctor (`globMatch`, `upsertMarkerBlock`'s create/update/append/duplicate-marker safety, and `scanTools`'s `autoRun: false` invariant).
- **A real bug was caught by the test suite and fixed before merge**: the doc-mapper's glob matcher mishandled a pattern with no wildcard, requiring both a prefix *and* a suffix match when only a prefix should have been required. The test that caught it is still in the suite.
- **Measured token overhead**: `claude plugin details sirius@sirius-marketplace` reports ~1,372 tokens added to every session (across all 4 skills + 4 agents combined), with per-component invocation costs ranging roughly 480–2,400 tokens. This is a real measurement from running this exact plugin, not an industry-wide claim.
- **Full install cycle tested end to end**: `claude plugin marketplace add` → `claude plugin install` → `claude plugin details` all ran clean with zero errors. 4/4 skills recognized (`doc-mapper`, `orkestra`, `orkestra-doctor`, `ui-design`), 4/4 agents recognized (`architect`, `bulk-analyzer`, `researcher`, `reviewer`), 1/1 hook recognized, MCP server connected (confirmed separately via `claude mcp list`).

## Honest limitations

- `validate_review` only runs when the orchestrating model decides to call it — there is no automatic interceptor forcing that call on every reviewer turn today. The enforcement itself (the parsing and the `INVALID_REVIEW_DECISION`/`scopeViolation` logic) is real and tested, but invoking it is still advisory, not mandatory.
- `pre-tool-guard.js`'s 4 patterns match against the raw Bash command string with regular expressions, not a real shell parser. A deliberately obfuscated command (variable indirection, base64-encoded payloads, unusual quoting) can evade it. It's built to catch the common/accidental case, not to resist a determined adversary.
- `get_savings_report`'s USD figures come from a hardcoded, rough per-provider USD/1M-token table in `scripts/lib/savings-ledger.js`, not a live pricing API — real provider pricing changes over time and this table will drift from it. Treat the number as "order of magnitude," not a bill.
- `second_opinion`'s `exclude_provider` is a single exact string match against a provider id in `config/providers.default.json` (e.g. `"anthropic"`) — it doesn't understand provider families or aliases, so a typo or a renamed provider id silently stops excluding anything (it just never matches, so nothing gets filtered out).
- `claude plugin details` reports `MCP servers (0)` in its token-cost breakdown even though the MCP server is actually connected (confirmed via `claude mcp list`) — this looks like the cost report counts MCP servers in a different bucket (a separate process, not a context-token load), but we haven't dug into Claude Code's internals to confirm that's actually what's happening.
- The `orkestra` skill's 11-stage pipeline is a generalization of a protocol proven in one production codebase. It has not yet been triggered live, end to end, inside a fresh Claude Code session via the `orkestra:` prefix — that's the next thing to verify before leaning on it for anything real.
- No install has been run on macOS or Linux. Everything above was verified on Windows.
- **`npx` does not work as the Antigravity `mcp_config.json` launcher on Windows** — confirmed by actually running it, not assumed. Antigravity's process launcher fails to spawn `npx` (`'aisentinel' is not recognized`) every time, independent of login state; the global-install + direct `node` path method documented above is the proven workaround. Not yet tested on macOS/Linux.
- **The npm package name took two corrections before it could publish.** The original plan was `sirius-mcp`, but that name turned out to already belong to a real, unrelated package. The replacement, unscoped `aisentinel`, was available but npm's own anti-typosquatting check rejected the publish — it's "too similar to existing package `ai-sentinel`" (an unrelated OpenClaw prompt-injection-detection plugin). It's published as the scoped **`@aisentinel33/aisentinel`** (`package.json`, `"bin": {"aisentinel": "./mcp/router-server.js"}` — the installed CLI command is still just `aisentinel`).

## 1-line MCP setup (any MCP client, no Claude Code plugin install needed)

The router (`route_call`, `list_providers`, `reset_cooldowns`, `validate_review`, `second_opinion`, `get_savings_report`) also ships as a standalone npm package, `@aisentinel33/aisentinel`, runnable via `npx` — no clone, no plugin install. The rest of Sirius (the `orkestra` gated workflow skill, the 4 agents, the `PreToolUse` guard) is specific to the Claude Code plugin install further down; this section is just the router.

**Published and verified.** `npm publish` succeeded and the package is live on the registry (`npm view @aisentinel33/aisentinel` returns `0.7.1`). `npx -y @aisentinel33/aisentinel` was run for real — it downloaded the published package, started the server, and a stdio `initialize`/`tools/list` round-trip returned all 6 tools — not just assumed to work because the commands look right.

**Claude Code:**
```bash
claude mcp add sirius -- npx -y @aisentinel33/aisentinel
```

**Cursor** (`.cursor/mcp.json`, project-level, or `~/.cursor/mcp.json` for global):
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
or equivalently: `codex mcp add sirius -- npx -y @aisentinel33/aisentinel`.

**Windsurf** (`~/.codeium/windsurf/mcp_config.json`, same `mcpServers` shape as Cursor above):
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

**Antigravity** (`mcp_config.json`) — **on Windows, `npx` does not work here.** We tested it live: `agy mcp add sirius -- npx -y @aisentinel33/aisentinel` stores a correctly-split config (`command: npx`, `args: [-y, @aisentinel33/aisentinel]`), and running the identical command directly in a shell works fine, but when Antigravity's own process launcher spawns it, `npx` fails with `'aisentinel' is not recognized as an internal or external command` every time — reproducible, unrelated to login state. The proven fix is to install the package globally and point `command` straight at `node` plus the resolved script path, skipping `npx` entirely:
```bash
npm install -g @aisentinel33/aisentinel
npm root -g   # note the path it prints, e.g. C:\Users\<you>\AppData\Roaming\npm\node_modules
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
(replace `<npm-root-g>` with the path `npm root -g` printed). Add/edit this via `agy mcp add sirius -- node "<path>"` or by hand in `mcp_config.json`, then reload MCP servers. Confirmed working end to end on Windows: `agy -p "call the sirius list_providers tool"` returned real tool output through this exact config.

On macOS/Linux this hasn't been tested yet — `npx` may work fine there since the Windows failure is specifically about `.cmd` shim spawning, a Windows-only mechanism. If `npx` fails for you on Antigravity, use the global-install method above regardless of OS.

API keys are read from environment variables — set whichever ones you have in your shell/client environment before launching; all five are optional, same as the plugin install below.

| Environment variable | Provider | Tier | Required |
|---|---|---|---|
| `GROQ_API_KEY` | Groq | free | Optional |
| `NVIDIA_API_KEY` | NVIDIA NIM | free | Optional |
| `DEEPSEEK_API_KEY` | DeepSeek | paid | Optional |
| `OPENAI_API_KEY` | OpenAI | paid | Optional |
| `ANTHROPIC_API_KEY` | Anthropic Claude API | paid | Optional |

## MCP tools reference & examples

All 6 tools are exposed over stdio by `sirius-router` (`mcp/router-server.js`) with MCP `title` and `annotations` (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`):

| Tool | Read-only | External API | API key needed | Purpose |
|---|---|---|---|---|
| `list_providers` | Yes | No | No | Inspect configured providers (`configured: true/false`, never raw keys) and remaining cooldown seconds |
| `route_call` | No | Yes | Yes (any 1+) | Route a prompt across configured providers by `task_type` (`bulk`, `code`, `review`, `architecture`) with quota failover |
| `second_opinion` | No | Yes | Yes (any 1+ non-excluded) | Get an independent cross-model code review of a git `diff` (excludes `anthropic` by default) gated by `validate_review` |
| `validate_review` | Yes | No | No | Programmatically enforce `CRITICAL`/`HIGH` → `REJECT`, fail closed on missing `DECISION`, and check `planned_files` vs `changed_files` |
| `reset_cooldowns` | No (in-memory) | No | No | Clear the 5-minute in-memory quota cooldown for one `provider_id` or all providers |
| `get_savings_report` | Yes | No | No | Read cumulative call counts, free-tier ratio, and estimated USD saved from the local ledger |

**Example calls (MCP tool arguments):**

```json
// 1. Check which providers are configured (works with zero API keys)
// Tool: list_providers
{}
```

```json
// 2. Route a general prompt free-tier-first (or pass task_type: "code" | "review" | "architecture")
// Tool: route_call
{
  "prompt": "Summarize the top 3 recurring error patterns in this log snippet: ...",
  "task_type": "bulk",
  "max_tokens": 512
}
```

```json
// 3. Request an independent cross-model diff review (excludes Claude by default)
// Tool: second_opinion
{
  "diff": "diff --git a/src/auth.js b/src/auth.js\n...",
  "plan": "Add rate limiting to login endpoint without changing token format.",
  "risk_level": "HIGH",
  "planned_files": ["src/auth.js"],
  "changed_files": ["src/auth.js"]
}
```

```json
// 4. Enforce the review decision rule and scope check locally (zero API keys needed)
// Tool: validate_review
{
  "review_text": "DECISION: APPROVE\nCRITICAL: SQL injection in query\nHIGH: yok",
  "planned_files": ["src/auth.js"],
  "changed_files": ["src/auth.js", "src/billing.js"]
}
// -> valid: false, code: "INVALID_REVIEW_DECISION", enforcedDecision: "REJECT", scopeViolation: true
```

```json
// 5. Inspect cumulative free-tier usage and estimated savings
// Tool: get_savings_report
{}
```

## Installation — step by step

**Step 1 — Clone, add the marketplace, and install:**
```bash
git clone https://github.com/Siyah44/sirius.git
claude plugin marketplace add ./sirius
claude plugin install sirius@sirius-marketplace
```

**Step 2 — Run `/clear` (or start a new Claude Code session). Do this before anything else.**
Claude Code only runs a plugin's `SessionStart` hook at the start of a session. The install you just ran happened *mid-session* — that session's `SessionStart` hook already fired once, *before* Sirius existed, and won't fire again until the next `startup`, `resume`, or `clear`. Skip this step and Sirius is technically installed but its session hook — including the automatic first-run dependency scan from Step 3 — never actually activates; you'd be left thinking setup is done when it isn't. **Verified directly**, not assumed: installing mid-session and inspecting that session's transcript confirmed the hook did not fire; running a fresh session (and separately, `/clear`) did, and the transcript showed the hook's exact output.

**Step 3 — On that first post-clear message, Sirius scans automatically and tells you what's missing.**
No action needed from you here — the `SessionStart` hook runs `orkestra-doctor`'s scan by itself on the first session after install and adds the result to Claude's context. You'll see something like:
```
Sirius eklentisi aktif. [...]
Ilk kurulum taramasi (orkestra-doctor otomatik calisti):
  - [eksik] some-plugin -> claude plugin install some-plugin@marketplace
  - [manuel_dogrulanmali] some-cli -> pip install some-cli==1.2.3
Kullaniciya bu listeyi goster, hangilerini kurmak istedigini SOR -- hicbirini onaysiz kurma.
```
Claude will show you this list and ask which ones you want installed — nothing is installed automatically, and this only runs once (a marker file in the plugin's persistent data directory prevents it from repeating on every session).

**Step 4 — Set API keys for whichever providers you want (all optional):**
```bash
/plugin configure sirius@sirius-marketplace
```
or pass `--config KEY=VALUE` at install time instead. Every key below is optional — leave any blank and that provider is skipped in the cascade.

| Key | Provider |
|---|---|
| `groq_api_key` | Groq (free tier) |
| `nvidia_api_key` | NVIDIA NIM (free tier, build.nvidia.com) |
| `deepseek_api_key` | DeepSeek (paid) |
| `openai_api_key` | OpenAI (paid) |
| `anthropic_api_key` | Anthropic Claude API (paid) |

That's it — no further setup. From here, the `orkestra:` prefix triggers the gated workflow, the router picks a provider automatically, and `orkestra-doctor`/`doc-mapper` are available as skills whenever you need them.

## Running the tests yourself

```bash
npm install
npm test
```

## Architecture notes

- Secrets are stored via Claude Code's own `userConfig.sensitive` mechanism (OS keychain where available, falling back to a user-scoped credentials file) — Sirius does not implement its own encryption layer on top of it. Rolling your own crypto on top of a mechanism the platform already provides would add a second thing to keep in sync and a second place for a leak, not more security.
- Everything that writes to disk outside of dependency/build output uses the same marker-block pattern (`scripts/lib/marker-upsert.js`) — one implementation, shared between Doc Mapper and the optional `CLAUDE.md` updater, not two slightly-different copies that could drift apart.
- Dependencies: `@modelcontextprotocol/server`, `zod` (see `package.json`). Node.js (ESM modules, `node --test`).

## Security

- **API keys & secrets:** Provider keys are read only from environment variables (or Claude Code's `userConfig.sensitive` keychain/credentials store). They are sent solely in outbound HTTPS headers to the configured provider endpoint, never logged, never written to disk, and never returned by any MCP tool (`list_providers` returns only `configured: true/false`, verified by test).
- **Zero repository writes by the MCP server:** The standalone MCP server (`mcp/router-server.js`) never modifies files in your git repository. Only `route_call` and `second_opinion` make outbound network requests and append aggregate counts (provider id, token count, estimated USD) to a local JSON ledger under `CLAUDE_PLUGIN_DATA` or the OS temp directory (`scripts/lib/savings-ledger.js`); prompts and completions are never written to the ledger.
- **Read-only vs. mutating tools:** `list_providers`, `validate_review`, and `get_savings_report` are strictly read-only local tools (`readOnlyHint: true`, `openWorldHint: false`) and work with zero API keys configured.
- **No silent installs:** `orkestra-doctor` never executes package or plugin install commands (`autoRun: false`).
- **Guard boundaries:** In the Claude Code plugin, `scripts/pre-tool-guard.js` is a regex-based confirmation tripwire (`permissionDecision: "ask"`) for common accidental destructive Bash commands — not a sandbox. Note also that the `researcher`, `bulk-analyzer`, and `reviewer` agent definitions include `Bash` access (for running read-only commands such as `git diff` or `git log`), so their read-only behavior is enforced by instructions and the guard hook rather than by OS-level sandboxing.
- **Vulnerability reporting:** Please report security issues via [GitHub Issues](https://github.com/Siyah44/sirius/issues) (avoid posting live API keys or sensitive credentials in public reports).

## License

MIT — see `LICENSE`.
