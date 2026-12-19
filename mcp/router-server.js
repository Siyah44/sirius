#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { estimateTokensFromChars, recordCall, buildSavingsReport } from '../scripts/lib/savings-ledger.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = join(__dirname, '..', 'config', 'providers.default.json');

export function loadProviders() {
    const raw = readFileSync(CONFIG_PATH, 'utf8');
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
        return { ok: false, quotaExhausted: false, skippedNoKey: true, error: `${provider.envKey} tanimli degil.` };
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
        return { ok: false, quotaExhausted: false, timedOut, error: `${timedOut ? 'Zaman asimi' : 'Istek hatasi'}: ${err.message}` };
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
            attempts.push({ id: provider.id, tier: provider.tier, ok: false, quotaExhausted: true, skippedCooldown: true, error: 'Kota cooldown suresinde, atlandi.' });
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

function createServer() {
    const server = new McpServer(
        { name: 'sirius-router', version: '0.7.0' },
        {
            instructions:
                'Sirius router: routes LLM prompts across five providers in a free-tier-first cost cascade ' +
                '(Groq, NVIDIA NIM free tier -> DeepSeek, OpenAI, Anthropic Claude paid tier). Use route_call to ' +
                'send a prompt; it tries each configured provider in order and returns the first successful ' +
                'response. Pass `task_type` ("bulk" [default], "code", "review", or "architecture") to reorder ' +
                'which provider is tried first -- "bulk" is the free-first cascade above; "code" prefers ' +
                'coding-focused paid providers before falling back to free ones; "review"/"architecture" ' +
                'prefer the strongest-reasoning paid providers (Claude, OpenAI, DeepSeek) first, falling back ' +
                'to free providers only if none of those are configured. A provider that returns a ' +
                'quota/rate-limit signal (HTTP 429/402, or a quota-related substring in the response body) is ' +
                'put into a 5-minute in-memory cooldown and skipped on this and subsequent calls, instead of ' +
                'being retried every time (the cooldown resets if this process restarts). Use list_providers to ' +
                'see which providers have an API key configured and their current cooldown status. Use ' +
                'reset_cooldowns to force an immediate retry of one provider or all providers instead of ' +
                'waiting out the cooldown. Use get_savings_report to see how many route_call calls went to a ' +
                'free provider and the estimated USD saved versus a direct Claude Sonnet baseline. Use ' +
                'validate_review after the orkestra-reviewer agent produces its DECISION/CRITICAL/HIGH/... ' +
                'output, to programmatically enforce the fixed decision rule (a CRITICAL or HIGH finding makes ' +
                'DECISION: APPROVE invalid) and to detect out-of-scope file changes against the approved plan, ' +
                'instead of relying on the orchestrating model to apply the rule correctly by instruction ' +
                'alone. Use second_opinion to get an independent code review of a diff from a DIFFERENT model ' +
                'than the one that wrote the code (excludes Anthropic/Claude by default), with the result ' +
                'automatically run through the same validate_review gate.'
        }
    );

    server.registerTool(
        'route_call',
        {
            description:
                'Send a prompt to the first available LLM provider in a cascade whose order depends on ' +
                '`task_type`. Default ("bulk"): Groq and NVIDIA NIM (free tier) are tried first, then ' +
                'DeepSeek, OpenAI, and Anthropic Claude (paid tier) -- unchanged from previous versions when ' +
                '`task_type` is omitted. "code" tries coding-focused paid providers (DeepSeek, OpenAI) before ' +
                'the free ones. "review"/"architecture" try the strongest-reasoning paid providers (Claude, ' +
                'OpenAI, DeepSeek) first, falling back to free providers only if none of those have a key ' +
                'configured. A provider missing its API key is skipped. A provider that responds with a ' +
                '429/402 status (or a quota-related substring in its error body) is put into a 5-minute ' +
                'in-memory cooldown and skipped on this and subsequent calls until the cooldown expires or ' +
                'reset_cooldowns is called for it. On success, the call is recorded in the local savings ' +
                'ledger (see get_savings_report). Returns the text of the first successful completion, or an ' +
                'error listing what every attempted provider returned if all of them failed.',
            inputSchema: z.object({
                prompt: z.string(),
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
            const summary = result.attempts.map((a) => `${a.id}: ${a.error ?? 'bilinmiyor'}`).join(' | ');
            return { content: [{ type: 'text', text: `Hicbir saglayici cevap vermedi. ${summary}` }], isError: true };
        }
    );

    server.registerTool(
        'list_providers',
        {
            description:
                'List all configured LLM providers with their id, display label, pricing tier (free/paid), ' +
                'model, whether an API key is currently set for them (`configured: true/false` -- the key ' +
                "value itself is never returned), and how many seconds remain on their quota cooldown " +
                '(`cooldownRemainingSec`, 0 if not in cooldown). Use this to check provider availability ' +
                'before calling route_call, or to diagnose why a previous call failed.',
            inputSchema: z.object({})
        },
        async () => {
            return { content: [{ type: 'text', text: JSON.stringify(listProviders(), null, 2) }] };
        }
    );

    server.registerTool(
        'reset_cooldowns',
        {
            description:
                'Clear the in-memory quota cooldown for one provider (pass `provider_id`) or for all ' +
                'providers (omit `provider_id`), so route_call retries them immediately instead of waiting ' +
                "out the 5-minute cooldown window. Returns the list of provider ids whose cooldown was " +
                'actually cleared.',
            inputSchema: z.object({
                provider_id: z.string().optional()
                    .describe('Id of a single provider to reset (e.g. "groq"). Omit to reset every provider\'s cooldown.')
            })
        },
        async ({ provider_id }) => {
            const result = resetCooldowns(provider_id);
            return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
        }
    );

    server.registerTool(
        'validate_review',
        {
            description:
                'Programmatically validate an orkestra-reviewer agent output against the fixed decision rule ' +
                '(skills/orkestra/decision-rules.md): a DECISION: APPROVE combined with a real CRITICAL or HIGH ' +
                'finding (anything other than "yok" / "none" / "-" / empty) is an invalid combination. When ' +
                'detected, the result reports `valid: false`, `code: "INVALID_REVIEW_DECISION"`, and ' +
                '`enforcedDecision: "REJECT"` regardless of what the reviewer text says -- treat the review as ' +
                'rejected and do not proceed. Optionally pass `planned_files` (the approved plan\'s file list) ' +
                'and `changed_files` (actual changed paths, e.g. from `git diff --name-only`) to also detect a ' +
                'scope violation: any path present in `changed_files` but absent from `planned_files` is ' +
                'collected into `outOfScopeFiles` and flags `scopeViolation: true`. This is a pure text/array ' +
                'parser -- it does not call git, re-run the reviewer, or execute anything; you pass in the ' +
                "reviewer's raw text and (optionally) the two file lists yourself.",
            inputSchema: z.object({
                review_text: z.string().min(1)
                    .describe("Raw text output from the orkestra-reviewer agent (agents/reviewer.md), expected to contain a 'DECISION: APPROVE|REJECT' line and CRITICAL/HIGH/etc. finding fields."),
                planned_files: z.array(z.string()).optional()
                    .describe('File paths from the approved plan. Omit together with changed_files to skip scope-violation checking.'),
                changed_files: z.array(z.string()).optional()
                    .describe('Actually changed file paths, e.g. from `git diff --name-only`. Omit together with planned_files to skip scope-violation checking.')
            })
        },
        async ({ review_text, planned_files, changed_files }) => {
            const result = validateReview({ reviewText: review_text, plannedFiles: planned_files, changedFiles: changed_files });
            return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
        }
    );

    server.registerTool(
        'second_opinion',
        {
            description:
                'Get an independent code review of a `diff` from a DIFFERENT model than the one that wrote ' +
                'the code -- by default excludes Anthropic/Claude (`exclude_provider`, default "anthropic") ' +
                'so Claude is never asked to grade its own work. Sends the diff (plus `plan`, if given) to the ' +
                'best configured provider other than `exclude_provider` using the "review" task-type order ' +
                '(strongest-reasoning paid providers first, free providers as fallback), with a strict ' +
                'independent-reviewer system prompt that forces the same DECISION/CRITICAL/HIGH/... format as ' +
                'the orkestra-reviewer agent. The raw response is automatically run through the validate_review ' +
                'gate. Returns `{ providerUsed, modelUsed, rawReview, gateResult }` -- treat `gateResult.valid ' +
                '=== false` (code INVALID_REVIEW_DECISION) the same way you would for orkestra-reviewer\'s own ' +
                'output: as a forced REJECT regardless of what the raw text says.',
            inputSchema: z.object({
                diff: z.string().min(1).describe('The git diff text to review.'),
                plan: z.string().optional().describe('Optional summary of the approved implementation plan, given to the reviewer for plan-vs-diff mismatch checking.'),
                risk_level: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional()
                    .describe('Optional risk tier (see skills/orkestra/decision-rules.md), passed to the reviewer as context. Defaults to "MEDIUM".'),
                planned_files: z.array(z.string()).optional()
                    .describe('Same as validate_review\'s `planned_files` -- file paths from the approved plan, for scope-violation detection on the result.'),
                changed_files: z.array(z.string()).optional()
                    .describe('Same as validate_review\'s `changed_files` -- actual changed paths, for scope-violation detection on the result.'),
                exclude_provider: z.string().optional()
                    .describe('Provider id to exclude from selection, so it never reviews its own output. Defaults to "anthropic".')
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
                const summary = routeResult.attempts.map((a) => `${a.id}: ${a.error ?? 'bilinmiyor'}`).join(' | ');
                return { content: [{ type: 'text', text: `Hicbir bagimsiz saglayici ikinci gorus veremedi (exclude_provider: ${excludeId}). ${summary}` }], isError: true };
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
            return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
        }
    );

    server.registerTool(
        'get_savings_report',
        {
            description:
                'Return the local, cumulative savings ledger built from every successful route_call call: ' +
                '`totalCalls`, `freeTierCalls`, `freeTierRatioPct` (% of calls that hit a free provider), ' +
                '`byProvider` (per-provider call count, token total, and estimated USD saved), and ' +
                '`totalEstimatedSavingsUsd`. The USD figures are a rough estimate (blended per-provider ' +
                'USD/1M-token rates vs. a direct Claude Sonnet baseline, not exact billing) -- see the `note` ' +
                "field in the response for the exact caveat. The ledger lives in a local JSON file (under " +
                "CLAUDE_PLUGIN_DATA or the OS temp dir), never in the user's git repo.",
            inputSchema: z.object({})
        },
        async () => {
            return { content: [{ type: 'text', text: JSON.stringify(buildSavingsReport(), null, 2) }] };
        }
    );

    return server;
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
    void serveStdio(createServer);
    console.error('sirius-router MCP server stdio uzerinde calisiyor');
}
