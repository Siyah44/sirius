# Sirius Reproducible Benchmark Suite

20 realistic production diff fixtures covering:
- **Auth bypass & session fixation**
- **Multi-tenant isolation leaks** (`TenantID` / Redis namespace)
- **SQL injection**
- **Removed permission / CSRF guards**
- **Accounting & FX rounding / immutable ledger violations**
- **Race conditions** (TOCTOU & webhook idempotency)
- **Secret & backup leaks**
- **Scope creep & fail-closed malformed reviewer output**

## Run Locally (Zero API Keys Required)

```bash
node benchmarks/run-benchmark.js
```

Runs all 20 fixtures against Sirius's `validateReview` fail-closed gate and prints a Markdown verification table (`20/20` deterministic pass).

## Optional Live Cross-Model Run

If you have at least one provider key set (`GROQ_API_KEY`, `NVIDIA_API_KEY`, `DEEPSEEK_API_KEY`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY`):

```bash
node benchmarks/run-benchmark.js --live
```
