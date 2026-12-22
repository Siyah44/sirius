#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';
import { readFileSync, realpathSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { estimateTokensFromChars, recordCall, buildSavingsReport, getLedgerPath } from '../scripts/lib/savings-ledger.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = join(__dirname, '..', 'config', 'providers.default.json');

export function resolveProvidersPath() {
    const envPath = (process.env.SIRIUS_PROVIDERS_PATH || '').trim();
    if (envPath && existsSync(envPath)) {
        return { path: envPath, source: 'env:SIRIUS_PROVIDERS_PATH' };
    }
    try {
        const home = homedir();
        if (home) {
            const userPath = join(home, '.sirius', 'providers.json');
            if (existsSync(userPath)) {
                return { path: userPath, source: '~/.sirius/providers.json' };
            }
        }
    } catch {
        // fallback to default
    }
    return { path: CONFIG_PATH, source: 'default' };
}

export function loadProviders() {
    const { path } = resolveProvidersPath();
    const raw = readFileSync(path, 'utf8');
    return JSON.parse(raw).providers;
}

// Ucretsiz once, sonra ucretli -- config sirasi zaten bu varsayimla yazildi,
// burada ayrica stabil sort ile garanti ediyoruz (tier sirasi bozulmasin).
export function orderByTier(providers) {
    const rank = { free: 0, paid: 1 };
    return [...providers].sort((a, b) => (rank[a.tier] ?? 1) - (rank[b.tier] ?? 1));
}

// Gorev turune gore saglayici siralamasi -- varsayilan 'bulk' orderByTier ile
// AYNI sirayi uretir (config zaten ucretsiz-once yazildi), yani task_type
// verilmeyen eski route_call cagrilari davranissal olarak degismez.
export const TASK_TYPE_PROVIDER_ORDER = {
    bulk: ['groq', 'nvidia', 'deepseek', 'openai', 'anthropic'],
    code: ['deepseek', 'openai', 'nvidia', 'groq', 'anthropic'],
    review: ['anthropic', 'openai', 'deepseek', 'groq', 'nvidia'],
    architecture: ['anthropic', 'openai', 'deepseek', 'groq', 'nvidia']
};

// Config'te listelenen ama siralama tablosunda olmayan bir id varsa sona
// atilir (yok sayilmaz) -- gelecekte yeni bir saglayici eklenirse kirilmaz.
export function orderByTaskType(providers, taskType = 'bulk') {
    const order = TASK_TYPE_PROVIDER_ORDER[taskType] ?? TASK_TYPE_PROVIDER_ORDER.bulk;
    const rank = new Map(order.map((id, i) => [id, i]));
    return [...providers].sort((a, b) => (rank.get(a.id) ?? order.length) - (rank.get(b.id) ?? order.length));
}

function buildOpenAiCompatRequest(provider, prompt, options) {
    const messages = [];
    if (options.system) messages.push({ role: 'system', content: options.system });
    messages.push({ role: 'user', content: prompt });

    const body = { model: provider.model, messages };
    if (options.maxTokens) body.max_tokens = options.maxTokens;

    return {
        url: provider.baseUrl,
        headers: {
            'Content-Type': 'application/json',
            [provider.authHeader]: `${provider.authPrefix}${process.env[provider.envKey]}`
        },
        body: JSON.stringify(body),
        extractText: (data) => data.choices?.[0]?.message?.content ?? '',
        // OpenAI-uyumlu (Groq/NVIDIA/DeepSeek/OpenAI) govdesi -- usage.total_tokens
        // varsa KESIN, yoksa null (callProvider chars/4 tahminine duser).
        extractUsage: (data) => {
            const total = data.usage?.total_tokens;
            return typeof total === 'number' ? { tokens: total, estimated: false } : null;
        }
    };
}

function buildAnthropicRequest(provider, prompt, options) {
    const body = {
        model: provider.model,
        max_tokens: options.maxTokens ?? provider.maxTokens,
        messages: [{ role: 'user', content: prompt }]
    };
    if (options.system) body.system = options.system;

    return {
        url: provider.baseUrl,
        headers: {
            'Content-Type': 'application/json',
            'x-api-key': process.env[provider.envKey],
            'anthropic-version': provider.anthropicVersion
        },
        body: JSON.stringify(body),
        extractText: (data) => data.content?.[0]?.text ?? '',
        // Anthropic govdesi -- usage.input_tokens + output_tokens varsa KESIN,
        // yoksa null (callProvider chars/4 tahminine duser).
        extractUsage: (data) => {
            const u = data.usage;
            if (u && typeof u.input_tokens === 'number' && typeof u.output_tokens === 'number') {
                return { tokens: u.input_tokens + u.output_tokens, estimated: false };
            }
            return null;
        }
    };
}

function buildRequest(provider, prompt, options) {
    if (provider.shape === 'anthropic') return buildAnthropicRequest(provider, prompt, options);
    return buildOpenAiCompatRequest(provider, prompt, options);
}

// Kota tespiti: ONCE HTTP durum kodu/govde sinyali (hemen gelir, guvenilir).
// Zaman asimi SADECE "hic cevap gelmedi" durumunda ikincil sinyal -- kota
// bitti ANLAMINA gelmez, sadece "bu saglayiciyi simdilik atla" demektir.
export async function callProvider(provider, prompt, options = {}) {
    if (!process.env[provider.envKey]) {
        return { ok: false, quotaExhausted: false, skippedNoKey: true, error: `${provider.envKey} is not set / ${provider.envKey} tanimli degil.` };
    }

    const { url, headers, body, extractText, extractUsage } = buildRequest(provider, prompt, options);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), provider.timeoutMs);

    try {
        const res = await fetch(url, { method: 'POST', headers, body, signal: controller.signal });
        const bodyText = await res.text();

        if (!res.ok) {
            const quotaExhausted =
                provider.quotaSignal.statusCodes.includes(res.status) ||
                provider.quotaSignal.bodySubstrings.some((s) => bodyText.includes(s));
            return { ok: false, quotaExhausted, error: `HTTP ${res.status}: ${bodyText.slice(0, 200)}` };
        }

        const data = JSON.parse(bodyText);
        const text = extractText(data);
        // Saglayici gercek usage donmediyse (ya da beklenmedik bir govde
        // sekli geldiyse) kaba chars/4 tahminine duser, `estimated: true`
        // ile isaretlenir -- get_savings_report bu farki acikca gosterir.
        const usage = extractUsage(data) ?? { tokens: estimateTokensFromChars(prompt.length + text.length), estimated: true };
        return { ok: true, quotaExhausted: false, text, tokensUsed: usage.tokens, tokensEstimated: usage.estimated };
    } catch (err) {
        const timedOut = err.name === 'AbortError';
        return { ok: false, quotaExhausted: false, timedOut, error: `${timedOut ? 'Request timed out / Zaman asimi' : 'Request error / Istek hatasi'}: ${err.message}` };
    } finally {
        clearTimeout(timer);
    }
}

// Kota tukenen bir saglayici, MCP sureci canli kaldigi surece her
// route_call'da BASTAN denenmesin diye bellek-ici (process ömrü ile sinirli,
// kalici DEGIL) bir cooldown haritasi -- surec yeniden baslarsa sifirlanir,
// bu kasitli (yanlis pozitif "hala kotali" varsayimini kalici hale getirmez).
const QUOTA_COOLDOWN_MS = 5 * 60 * 1000;
const quotaCooldownUntil = new Map();

// Sadece testler icin -- ayni process icinde ard arda calisan testlerin
// bir onceki testten kalan cooldown durumunu miras almamasi icin.
export function _resetQuotaCooldowns() {
    quotaCooldownUntil.clear();
}

export function cooldownRemainingSec(providerId, now = Date.now()) {
    const until = quotaCooldownUntil.get(providerId);
    if (!until || until <= now) return 0;
    return Math.ceil((until - now) / 1000);
}

// list_providers/reset_cooldowns araclarinin da kullandigi, dis-dunyaya
// acik reset -- _resetQuotaCooldowns (testler icin, TUMUNU sessizce temizler)
// ile karistirilmamali: bu fonksiyon HANGI saglayicilarin gercekten
// sifirlandigini dondurur, araci cagiran taraf (MCP client) bunu gorebilsin.
// list_providers aracinin da kullandigi, dis-dunyaya acik liste -- API
// anahtarinin KENDISI asla dondurulmez, sadece `configured: true/false`.
export function listProviders() {
    const now = Date.now();
    return orderByTier(loadProviders()).map((p) => ({
        id: p.id,
        label: p.label,
        tier: p.tier,
        model: p.model,
        configured: Boolean(process.env[p.envKey]),
        cooldownRemainingSec: cooldownRemainingSec(p.id, now)
    }));
}

export function resetCooldowns(providerId) {
    if (providerId) {
        const had = quotaCooldownUntil.has(providerId);
        quotaCooldownUntil.delete(providerId);
        return { reset: had ? [providerId] : [] };
    }
    const reset = [...quotaCooldownUntil.keys()];
    quotaCooldownUntil.clear();
    return { reset };
}

export async function routeWithCascade(prompt, options = {}) {
    // taskType verilmezse 'bulk' -- bu, orderByTier ile AYNI sirayi uretir,
    // yani task_type parametresi olmadan yapilan eski cagrilar davranissal
    // olarak degismez (geriye %100 uyumlu).
    const ordered = orderByTaskType(loadProviders(), options.taskType ?? 'bulk');
    const providers = options.excludeProviderId
        ? ordered.filter((p) => p.id !== options.excludeProviderId)
        : ordered;
    const attempts = [];
    const now = Date.now();

    for (const provider of providers) {
        const cooldownUntil = quotaCooldownUntil.get(provider.id);
        if (cooldownUntil && cooldownUntil > now) {
            attempts.push({ id: provider.id, tier: provider.tier, ok: false, quotaExhausted: true, skippedCooldown: true, error: 'In quota cooldown, skipped / Kota cooldown suresinde, atlandi.' });
            continue;
        }

        const result = await callProvider(provider, prompt, options);
        attempts.push({ id: provider.id, tier: provider.tier, ...result });
        if (result.ok) {
            quotaCooldownUntil.delete(provider.id);
            return {
                ok: true,
                usedProvider: provider.id,
                text: result.text,
                tokensUsed: result.tokensUsed,
                tokensEstimated: result.tokensEstimated,
                attempts
            };
        }
        if (result.quotaExhausted) {
            quotaCooldownUntil.set(provider.id, now + QUOTA_COOLDOWN_MS);
        }
        // skippedNoKey veya quota/timeout fark etmeksizin siradakine gec.
    }

    return { ok: false, attempts };
}

// --- validate_review: kod seviyesinde review kapisi ---------------------
// orkestra-reviewer'in (agents/reviewer.md) cikis formati sabit alan
// basliklariyla gelir (DECISION/CRITICAL/HIGH/...). Bu fonksiyonlar o metni
// ayristirip skills/orkestra/decision-rules.md'deki programatik karar
// bagini KOD olarak zorlar -- artik sadece modelin uydugu bir talimat degil.
const REVIEW_FIELD_NAMES = [
    'DECISION', 'CRITICAL', 'HIGH', 'MEDIUM', 'MISSING_TESTS',
    'BUSINESS_RULE_RISKS', 'SECURITY_RISKS', 'REGRESSION_RISKS',
    'PLAN_IMPLEMENTATION_MISMATCH', 'RECOMMENDATION'
];

// Her alan degeri, bir sonraki bilinen alan basligina (ya da metin sonuna)
// kadar yakalanir -- CRITICAL/HIGH altinda birden fazla satirlik madde
// listesi olsa bile tek alan basligi tekrarlanmadan dogru yakalanir.
export function parseReviewFields(reviewText) {
    const text = String(reviewText ?? '');
    const pattern = new RegExp(`^\\s*(${REVIEW_FIELD_NAMES.join('|')}):`, 'gm');
    const matches = [...text.matchAll(pattern)];
    const fields = {};
    for (let i = 0; i < matches.length; i++) {
        const name = matches[i][1];
        const start = matches[i].index + matches[i][0].length;
        const end = i + 1 < matches.length ? matches[i + 1].index : text.length;
        fields[name] = text.slice(start, end).trim();
    }
    return fields;
}

// "yok" / "none" / "-" / bos -- reviewer'in "bulgu yok" demenin kabul
// edilen tum yollari. Bunlarin disinda herhangi bir metin gercek bir
// bulgu sayilir.
const NO_FINDING_VALUES = new Set(['', 'yok', 'none', '-', 'n/a', 'na']);

export function hasRealFinding(fieldValue) {
    if (fieldValue == null) return false;
    return !NO_FINDING_VALUES.has(String(fieldValue).trim().toLowerCase());
}

function normalizePath(p) {
    return String(p ?? '').trim().replace(/\\/g, '/');
}

export function validateReview({ reviewText, plannedFiles, changedFiles }) {
    const fields = parseReviewFields(reviewText);
    const decisionRaw = (fields.DECISION ?? '').trim().toUpperCase();
    const decision = decisionRaw.startsWith('APPROVE') ? 'APPROVE' : decisionRaw.startsWith('REJECT') ? 'REJECT' : null;

    const criticalFinding = hasRealFinding(fields.CRITICAL);
    const highFinding = hasRealFinding(fields.HIGH);
    const invalidApprove = decision === 'APPROVE' && (criticalFinding || highFinding);
    // Ikinci bir model (ozellikle second_opinion'da) istenen DECISION/CRITICAL/
    // HIGH formatina hic uymayabilir -- bu durumda decision=null kalir ve
    // invalidApprove hesabi hic devreye girmez, sessizce valid:true donerdi.
    // DECISION satirinin hic olmamasi da ayri, acikca isaretlenmesi gereken
    // gecersiz bir durumdur (fail-closed: belirsizlik REJECT'e duser).
    const missingDecision = decision === null;
    const invalid = invalidApprove || missingDecision;

    let scopeViolation = false;
    let outOfScopeFiles = [];
    if (Array.isArray(plannedFiles) && Array.isArray(changedFiles)) {
        const plannedSet = new Set(plannedFiles.map(normalizePath));
        outOfScopeFiles = changedFiles.map(normalizePath).filter((f) => !plannedSet.has(f));
        scopeViolation = outOfScopeFiles.length > 0;
    }

    let reason = null;
    if (invalidApprove) {
        reason = `DECISION: APPROVE but a real ${criticalFinding && highFinding ? 'CRITICAL and HIGH' : criticalFinding ? 'CRITICAL' : 'HIGH'} finding is present -- this combination is invalid per the fixed decision rule (CRITICAL/HIGH always forces REJECT).`;
    } else if (missingDecision) {
        reason = 'No parseable "DECISION: APPROVE|REJECT" line found in review_text -- treated as invalid and forced to REJECT (fail-closed: an unparseable review is not the same as an approved one).';
    }

    return {
        valid: !invalid,
        code: invalidApprove ? 'INVALID_REVIEW_DECISION' : missingDecision ? 'MISSING_DECISION' : null,
        decision,
        enforcedDecision: invalid ? 'REJECT' : decision,
        criticalFinding,
        highFinding,
        scopeViolation,
        outOfScopeFiles,
        reason
    };
}

// --- second_opinion: cross-model bagimsiz kod denetimi ------------------
// Claude'un kendi yazdigi koda kendi not vermesini onlemek icin -- diff,
// exclude_provider (varsayilan 'anthropic') DISINDAKI en uygun (task_type
// 'review' sirasindaki ilk yapilandirilmis) saglayiciya gonderilir, donen
// metin otomatik olarak validate_review kapisindan gecirilir.
const INDEPENDENT_REVIEWER_SYSTEM_PROMPT =
    'You are an independent, read-only code reviewer. You did not write this code and have no stake in ' +
    'it being approved. Review the given git diff (and, if provided, the approved plan) strictly for: ' +
    'plan-vs-diff mismatch, security risks (injection, auth bypass, secret leakage, tenant/isolation ' +
    'bypass), missing input validation, irreversible operations (deletion/cancellation) without a ' +
    'reversal/soft-delete pattern, race conditions or missing transactions, missing tests, and any other ' +
    'regression risk.\n\n' +
    'Respond in EXACTLY this format, nothing else:\n' +
    'DECISION: APPROVE | REJECT\n' +
    'CRITICAL: <findings, or "yok">\n' +
    'HIGH: <findings, or "yok">\n' +
    'MEDIUM: <findings, or "yok">\n' +
    'MISSING_TESTS: <findings, or "yok">\n' +
    'BUSINESS_RULE_RISKS: <findings, or "yok">\n' +
    'SECURITY_RISKS: <findings, or "yok">\n' +
    'REGRESSION_RISKS: <findings, or "yok">\n' +
    'PLAN_IMPLEMENTATION_MISMATCH: <findings, or "yok">\n' +
    'RECOMMENDATION: <short, concrete recommendation>\n\n' +
    'Hard rule: if you list any CRITICAL or HIGH finding, DECISION must be REJECT. Do not soften a real ' +
    'finding to avoid a REJECT.';

export function buildSecondOpinionPrompt(diff, plan, riskLevel) {
    const planSection = plan ? `Approved plan summary:\n${plan}\n\n` : '';
    return `${planSection}Risk level: ${riskLevel}\n\nReview this diff:\n\n${diff}`;
}

const GATE_RESULT_SCHEMA = z.object({
    valid: z.boolean(),
    code: z.enum(['INVALID_REVIEW_DECISION', 'MISSING_DECISION']).nullable(),
    decision: z.enum(['APPROVE', 'REJECT']).nullable(),
    enforcedDecision: z.enum(['APPROVE', 'REJECT']),
    criticalFinding: z.boolean(),
    highFinding: z.boolean(),
    scopeViolation: z.boolean(),
    outOfScopeFiles: z.array(z.string()),
    reason: z.string().nullable()
});

function createServer() {
    const server = new McpServer(
        { name: 'sirius-router', version: '0.9.0' },
        {
            instructions:
                'Sirius Router (sirius-router) is a multi-provider LLM router, cross-model code review gate, ' +
                'and API cost savings tracker.\n\n' +
                'Providers & Prerequisites:\n' +
                '- Supports five optional providers configured via environment variables: GROQ_API_KEY (free), ' +
                'NVIDIA_API_KEY (free), DEEPSEEK_API_KEY (paid), OPENAI_API_KEY (paid), and ANTHROPIC_API_KEY ' +
                '(paid). Unconfigured providers are skipped automatically.\n' +
                '- Only route_call and second_opinion call external LLM APIs and require at least one configured ' +
                'provider key. list_providers, reset_cooldowns, validate_review, and get_savings_report are ' +
                'entirely local and work with zero API keys.\n\n' +
                'Tool Selection:\n' +
                '- list_providers (read-only): Check which providers are configured and their remaining quota ' +
                'cooldown seconds before calling route_call or when diagnosing failures.\n' +
                '- route_call (external API): Send a general prompt across configured providers. Default ' +
                'task_type="bulk" tries free providers first (Groq -> NVIDIA NIM -> DeepSeek -> OpenAI -> ' +
                'Claude); "code" prefers coding-focused paid providers first; "review"/"architecture" prefer ' +
                'strongest-reasoning paid providers first with free fallback. Do NOT use route_call for ' +
                'independent git-diff reviews (use second_opinion).\n' +
                '- second_opinion (external API): Request an independent code review of a git diff from a ' +
                'different provider than the author (excludes "anthropic" by default), automatically gated ' +
                'through validate_review.\n' +
                '- validate_review (read-only): Programmatically enforce the fixed review rule on an existing ' +
                'reviewer output (CRITICAL/HIGH finding or missing/unparseable DECISION line fails closed to ' +
                'enforcedDecision="REJECT") and optionally detect out-of-scope file changes.\n' +
                '- reset_cooldowns (local state): Immediately clear a provider\'s (or all providers\') 5-minute ' +
                'in-memory quota cooldown triggered by HTTP 429/402 or quota error bodies.\n' +
                '- get_savings_report (read-only): Read the local cumulative savings ledger recorded from ' +
                'successful route_call and second_opinion calls (rough USD estimate vs. Claude Sonnet).\n\n' +
                'Behavioral & Privacy Notes:\n' +
                '- Quota cooldowns are in-memory only (5 minutes, cleared on process restart). Timeouts skip a ' +
                'provider for the current call without marking its quota exhausted.\n' +
                '- If all attempted providers fail, route_call and second_opinion return isError=true with a ' +
                'per-provider summary.\n' +
                '- API key values are never returned by any tool, and the savings ledger is stored under ' +
                'CLAUDE_PLUGIN_DATA or the OS temp directory (never in the user\'s git repository).'
        }
    );

    server.registerTool(
        'route_call',
        {
            title: 'Route LLM Call',
            description:
                'Send a prompt to the first available LLM provider in a cascade whose order depends on ' +
                '`task_type`. Default ("bulk"): Groq and NVIDIA NIM (free tier) are tried first, then ' +
                'DeepSeek, OpenAI, and Anthropic Claude (paid tier). "code" tries coding-focused paid ' +
                'providers (DeepSeek, OpenAI) before free ones. "review"/"architecture" try strongest-reasoning ' +
                'paid providers (Claude, OpenAI, DeepSeek) first, falling back to free providers only if none ' +
                'are configured. Requires at least one optional provider key env var (GROQ_API_KEY, ' +
                'NVIDIA_API_KEY, DEEPSEEK_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY); unconfigured ' +
                'providers are skipped. HTTP 429/402 or quota error bodies place that provider in a 5-minute ' +
                'in-memory cooldown (clearable via reset_cooldowns); timeouts skip the provider for this call ' +
                'only. Side effects: calls external LLM APIs and records successful calls in the local savings ' +
                'ledger (see get_savings_report). Returns the first successful completion text, or isError=true ' +
                'with every attempted provider\'s error if all fail. Use this for general LLM delegation with ' +
                'automatic free-first routing and quota failover; do NOT use it for independent git-diff code ' +
                'reviews (use second_opinion instead).',
            annotations: {
                readOnlyHint: false,
                destructiveHint: false,
                idempotentHint: false,
                openWorldHint: true
            },
            inputSchema: z.object({
                prompt: z.string().min(1)
                    .describe('The user prompt text to send to the selected LLM provider.'),
                system: z.string().optional()
                    .describe("Optional system prompt. Prepended as a system message for OpenAI-compatible providers, or sent as Anthropic's top-level `system` field."),
                max_tokens: z.number().int().positive().max(8192).optional()
                    .describe("Optional max output tokens, capped at 8192. Falls back to each provider's own default when omitted."),
                task_type: z.enum(['bulk', 'code', 'review', 'architecture']).optional()
                    .describe('Changes provider try-order. "bulk" (default, omit to get the original free-first cascade): free providers first. "code": coding-focused paid providers first. "review"/"architecture": strongest-reasoning paid providers first, free providers as fallback.')
            })
        },
        async ({ prompt, system, max_tokens, task_type }) => {
            const result = await routeWithCascade(prompt, { system, maxTokens: max_tokens, taskType: task_type });
            if (result.ok) {
                recordCall(result.usedProvider, result.tokensUsed, { estimated: result.tokensEstimated });
                return { content: [{ type: 'text', text: result.text }] };
            }
            const summary = result.attempts.map((a) => `${a.id}: ${a.error ?? 'unknown / bilinmiyor'}`).join(' | ');
            return { content: [{ type: 'text', text: `No provider could respond / Hicbir saglayici cevap vermedi. ${summary}` }], isError: true };
        }
    );

    server.registerTool(
        'list_providers',
        {
            title: 'List LLM Providers',
            description:
                'List all configured LLM providers in tier order with their id, display label, pricing tier ' +
                '(free/paid), model, whether an API key is set (`configured: true/false` -- key values are ' +
                'never returned), and remaining quota cooldown seconds (`cooldownRemainingSec`, 0 when ready). ' +
                'Read-only and local: makes no external network calls, requires no API keys, and has no side ' +
                'effects. Use this to verify provider availability before calling route_call or second_opinion, ' +
                'or to diagnose why a previous call failed; do NOT use it to clear cooldowns (use ' +
                'reset_cooldowns instead).',
            annotations: {
                readOnlyHint: true,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: false
            },
            inputSchema: z.object({})
        },
        async () => {
            return { content: [{ type: 'text', text: JSON.stringify(listProviders(), null, 2) }] };
        }
    );

    server.registerTool(
        'reset_cooldowns',
        {
            title: 'Reset Provider Cooldowns',
            description:
                'Clear the 5-minute in-memory quota cooldown for one provider (pass `provider_id`) or all ' +
                'providers (omit `provider_id`), so route_call and second_opinion retry them immediately. ' +
                'Idempotent and local: modifies in-memory cooldown state only, makes no external network ' +
                'calls, and returns `{"reset": [...]}` listing only provider ids whose active cooldown was ' +
                'cleared (returns `{"reset": []}` if the id is unknown or not currently in cooldown). Use ' +
                'this after adding/rotating an API key or to force an immediate retry after a transient ' +
                '429/402 error; do NOT use it merely to inspect cooldown state (use list_providers instead).',
            annotations: {
                readOnlyHint: false,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: false
            },
            inputSchema: z.object({
                provider_id: z.string().optional()
                    .describe('Id of a single provider to reset (e.g. "groq", "nvidia", "deepseek", "openai", "anthropic"; call list_providers to inspect ids and active cooldowns). Omit to reset every provider\'s cooldown.')
            }),
            outputSchema: z.object({
                reset: z.array(z.string())
            })
        },
        async ({ provider_id }) => {
            const result = resetCooldowns(provider_id);
            return {
                content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
                structuredContent: result
            };
        }
    );

    server.registerTool(
        'validate_review',
        {
            title: 'Validate Code Review',
            description:
                'Programmatically validate a reviewer output against the fixed decision rule ' +
                '(skills/orkestra/decision-rules.md): DECISION: APPROVE combined with any real CRITICAL or ' +
                'HIGH finding (anything other than "yok"/"none"/"-"/"n/a"/"na"/empty) fails with ' +
                '`valid: false`, `code: "INVALID_REVIEW_DECISION"`, and `enforcedDecision: "REJECT"`. A ' +
                'missing or unparseable DECISION line also fails closed with `valid: false`, ' +
                '`code: "MISSING_DECISION"`, and `enforcedDecision: "REJECT"`. Optionally pass BOTH ' +
                '`planned_files` and `changed_files` (e.g. from `git diff --name-only`) to detect out-of-scope ' +
                'edits (`scopeViolation: true`, `outOfScopeFiles`); passing only one skips scope checking. ' +
                'Read-only, pure local text/array parser: makes no git or network calls, requires no API ' +
                'keys, and has no side effects. Use this immediately after receiving a reviewer output before ' +
                'acting on an APPROVE; do NOT use it to generate a review from a diff (use second_opinion ' +
                'instead).',
            annotations: {
                readOnlyHint: true,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: false
            },
            inputSchema: z.object({
                review_text: z.string().min(1)
                    .describe("Raw text output from the orkestra-reviewer agent (agents/reviewer.md), expected to contain a 'DECISION: APPROVE|REJECT' line and CRITICAL/HIGH/etc. finding fields."),
                planned_files: z.array(z.string()).optional()
                    .describe('File paths from the approved plan. Must be passed together with changed_files to enable scope-violation checking; omit both to skip.'),
                changed_files: z.array(z.string()).optional()
                    .describe('Actually changed file paths, e.g. from `git diff --name-only`. Must be passed together with planned_files to enable scope-violation checking; omit both to skip.')
            }),
            outputSchema: GATE_RESULT_SCHEMA
        },
        async ({ review_text, planned_files, changed_files }) => {
            const result = validateReview({ reviewText: review_text, plannedFiles: planned_files, changedFiles: changed_files });
            return {
                content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
                structuredContent: result
            };
        }
    );

    server.registerTool(
        'second_opinion',
        {
            title: 'Get Independent Code Review',
            description:
                'Request an independent code review of a `diff` from a DIFFERENT LLM provider than the one ' +
                'that wrote the code -- excludes `exclude_provider` (default "anthropic", exact provider id ' +
                'match) so Claude never grades its own work. Routes via the "review" order (strongest-reasoning ' +
                'paid providers first, free fallback) with a strict reviewer system prompt enforcing the ' +
                'DECISION/CRITICAL/HIGH/... format, then automatically runs the response through ' +
                'validate_review. Side effects: calls external LLM APIs, updates quota cooldowns on 429/402, ' +
                'and records successful calls in the local savings ledger. Returns `{ providerUsed, modelUsed, ' +
                'rawReview, gateResult }` (treat `gateResult.valid === false` as a forced REJECT), or ' +
                'isError=true if no non-excluded configured provider succeeds. Use this before finalizing or ' +
                'merging non-trivial or high-risk changes; do NOT use it for general prompts (use route_call) ' +
                'or to validate an already-written review (use validate_review).',
            annotations: {
                readOnlyHint: false,
                destructiveHint: false,
                idempotentHint: false,
                openWorldHint: true
            },
            inputSchema: z.object({
                diff: z.string().min(1).describe('The git diff text to review.'),
                plan: z.string().optional().describe('Optional summary of the approved implementation plan, given to the reviewer for plan-vs-diff mismatch checking.'),
                risk_level: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional()
                    .describe('Optional risk tier (see skills/orkestra/decision-rules.md), passed to the reviewer as context. Defaults to "MEDIUM".'),
                planned_files: z.array(z.string()).optional()
                    .describe('Same as validate_review\'s `planned_files` -- file paths from the approved plan, for scope-violation detection on the result (must be paired with changed_files).'),
                changed_files: z.array(z.string()).optional()
                    .describe('Same as validate_review\'s `changed_files` -- actual changed paths, for scope-violation detection on the result (must be paired with planned_files).'),
                exclude_provider: z.string().optional()
                    .describe('Exact provider id to exclude from selection (e.g. "anthropic", "openai", "deepseek", "groq", "nvidia"), so it never reviews its own output. Defaults to "anthropic".')
            }),
            outputSchema: z.object({
                providerUsed: z.string(),
                modelUsed: z.string().nullable(),
                rawReview: z.string(),
                gateResult: GATE_RESULT_SCHEMA
            })
        },
        async ({ diff, plan, risk_level, planned_files, changed_files, exclude_provider }) => {
            const excludeId = exclude_provider ?? 'anthropic';
            const riskLevel = risk_level ?? 'MEDIUM';
            const routeResult = await routeWithCascade(
                buildSecondOpinionPrompt(diff, plan, riskLevel),
                { taskType: 'review', excludeProviderId: excludeId, system: INDEPENDENT_REVIEWER_SYSTEM_PROMPT, maxTokens: 2048 }
            );

            if (!routeResult.ok) {
                const summary = routeResult.attempts.map((a) => `${a.id}: ${a.error ?? 'unknown / bilinmiyor'}`).join(' | ');
                return { content: [{ type: 'text', text: `No independent provider could provide a second opinion / Hicbir bagimsiz saglayici ikinci gorus veremedi (exclude_provider: ${excludeId}). ${summary}` }], isError: true };
            }

            // second_opinion da -- tipik olarak Claude disindaki ucretsiz/ucuz bir
            // saglayici uzerinden -- gercek tasarruf sagliyor, route_call ile ayni
            // deftere kaydedilmeli (aksi halde get_savings_report bu cagrilari
            // hic saymaz).
            recordCall(routeResult.usedProvider, routeResult.tokensUsed, { estimated: routeResult.tokensEstimated });

            const gateResult = validateReview({ reviewText: routeResult.text, plannedFiles: planned_files, changedFiles: changed_files });
            const providerConfig = loadProviders().find((p) => p.id === routeResult.usedProvider);

            const result = {
                providerUsed: routeResult.usedProvider,
                modelUsed: providerConfig?.model ?? null,
                rawReview: routeResult.text,
                gateResult
            };
            return {
                content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
                structuredContent: result
            };
        }
    );

    server.registerTool(
        'get_savings_report',
        {
            title: 'Get API Cost Savings Report',
            description:
                'Return the local cumulative savings ledger built from every successful route_call and ' +
                'second_opinion call: `totalCalls`, `freeTierCalls`, `freeTierRatioPct` (% of calls handled ' +
                'by a free provider), `byProvider` (per-provider calls, tokens, and estimated USD saved), ' +
                '`totalEstimatedSavingsUsd`, `updatedAt`, and `note`. Read-only and local: makes no external ' +
                'network calls, works with zero API keys configured, and returns zeroed counters if no calls ' +
                'have been recorded yet. The ledger is stored under CLAUDE_PLUGIN_DATA or the OS temp dir ' +
                "(never in the user's git repo). Use this when the user asks about API cost, spend, savings, " +
                'or free-tier usage ratio; do NOT treat the USD estimate as exact provider billing (blended ' +
                'hardcoded rates vs. a direct Claude Sonnet baseline).',
            annotations: {
                readOnlyHint: true,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: false
            },
            inputSchema: z.object({}),
            outputSchema: z.object({
                totalCalls: z.number().int(),
                freeTierCalls: z.number().int(),
                freeTierRatioPct: z.number(),
                byProvider: z.record(z.string(), z.object({
                    calls: z.number().int(),
                    tokens: z.number(),
                    estimatedSavingsUsd: z.number()
                })),
                totalEstimatedSavingsUsd: z.number(),
                updatedAt: z.string().nullable(),
                note: z.string()
            })
        },
        async () => {
            const report = buildSavingsReport();
            return {
                content: [{ type: 'text', text: JSON.stringify(report, null, 2) }],
                structuredContent: report
            };
        }
    );

    return server;
}

export function runCheckCli() {
    const pkg = JSON.parse(readFileSync(join(__dirname, '..', 'package.json'), 'utf8'));
    const cfg = resolveProvidersPath();
    const providers = orderByTier(loadProviders());
    const configured = providers.filter((p) => Boolean(process.env[p.envKey]));
    const freeConfigured = configured.filter((p) => p.tier === 'free');
    const ledger = buildSavingsReport();

    const lines = [];
    lines.push(`Sirius MCP v${pkg.version} — Provider & Environment Diagnostic`);
    lines.push('================================================================');
    lines.push(`Providers config : ${cfg.source} (${cfg.path})`);
    lines.push(`Metrics ledger   : ${getLedgerPath()} (${ledger.totalCalls} calls, $${ledger.totalEstimatedSavingsUsd.toFixed(4)} est. saved)`);
    lines.push('');
    lines.push('Providers (API key values are NEVER printed):');
    for (const p of providers) {
        const isSet = Boolean(process.env[p.envKey]);
        const badge = isSet ? '[READY]  ' : '[not set]';
        lines.push(`  ${badge} ${p.id.padEnd(10)} (${p.tier.padEnd(4)})  env=${p.envKey.padEnd(18)}  model=${p.model}`);
    }
    lines.push('');
    lines.push(`Summary: ${configured.length}/${providers.length} providers configured (${freeConfigured.length} free-tier ready).`);
    if (configured.length === 0) {
        lines.push('Tip: Set GROQ_API_KEY or NVIDIA_API_KEY for zero-cost routing; local tools (list_providers, validate_review, get_savings_report) already work with zero keys.');
    }
    lines.push('');
    lines.push('Ready-to-paste mcp.json (Cursor / Claude Code / Windsurf / Antigravity):');
    lines.push(JSON.stringify({
        mcpServers: {
            sirius: {
                command: 'npx',
                args: ['-y', '@aisentinel33/aisentinel'],
                env: {
                    GROQ_API_KEY: '<optional>',
                    NVIDIA_API_KEY: '<optional>',
                    DEEPSEEK_API_KEY: '<optional>',
                    OPENAI_API_KEY: '<optional>',
                    ANTHROPIC_API_KEY: '<optional>'
                }
            }
        }
    }, null, 2));
    return lines.join('\n');
}

// realpathSync karsilastirmasi: npx/npm global bin sembolik baglantilar
// uzerinden calistigi icin ham process.argv[1] dogrudan karsilastirmasi
// (Claude Code plugin'i olarak dogrudan cagrildiginda calisan eski kontrol)
// npx altinda BASARISIZ olurdu -- her iki taraf da gercek yola cozulur.
function isMainModule() {
    try {
        return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
    } catch {
        return false;
    }
}

if (isMainModule()) {
    if (process.argv[2] === 'check' || process.argv.includes('check')) {
        console.log(runCheckCli());
        process.exit(0);
    }
    void serveStdio(createServer);
    console.error('sirius-router MCP server running on stdio / sirius-router MCP server stdio uzerinde calisiyor');
}
