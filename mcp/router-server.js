import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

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
        extractText: (data) => data.choices?.[0]?.message?.content ?? ''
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
        extractText: (data) => data.content?.[0]?.text ?? ''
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

    const { url, headers, body, extractText } = buildRequest(provider, prompt, options);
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
        return { ok: true, quotaExhausted: false, text: extractText(data) };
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
    const providers = orderByTier(loadProviders());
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
            return { ok: true, usedProvider: provider.id, text: result.text, attempts };
        }
        if (result.quotaExhausted) {
            quotaCooldownUntil.set(provider.id, now + QUOTA_COOLDOWN_MS);
        }
        // skippedNoKey veya quota/timeout fark etmeksizin siradakine gec.
    }

    return { ok: false, attempts };
}

function createServer() {
    const server = new McpServer(
        { name: 'sirius-router', version: '0.5.0' },
        {
            instructions:
                'Sirius router: routes LLM prompts across five providers in a free-tier-first cost cascade ' +
                '(Groq, NVIDIA NIM free tier -> DeepSeek, OpenAI, Anthropic Claude paid tier). Use route_call to ' +
                'send a prompt; it tries each configured provider in order and returns the first successful ' +
                'response. A provider that returns a quota/rate-limit signal (HTTP 429/402, or a quota-related ' +
                'substring in the response body) is put into a 5-minute in-memory cooldown and skipped on this ' +
                'and subsequent calls, instead of being retried every time (the cooldown resets if this process ' +
                'restarts). Use list_providers to see which providers have an API key configured and their ' +
                'current cooldown status. Use reset_cooldowns to force an immediate retry of one provider or ' +
                'all providers instead of waiting out the cooldown.'
        }
    );

    server.registerTool(
        'route_call',
        {
            description:
                'Send a prompt to the first available LLM provider in a free-tier-first cascade: Groq and ' +
                'NVIDIA NIM (free tier) are tried first, then DeepSeek, OpenAI, and Anthropic Claude (paid ' +
                'tier). A provider missing its API key is skipped. A provider that responds with a 429/402 ' +
                'status (or a quota-related substring in its error body) is put into a 5-minute in-memory ' +
                'cooldown and skipped on this and subsequent calls until the cooldown expires or ' +
                'reset_cooldowns is called for it. Returns the text of the first successful completion, or an ' +
                'error listing what every attempted provider returned if all of them failed.',
            inputSchema: z.object({
                prompt: z.string(),
                system: z.string().optional()
                    .describe("Optional system prompt. Prepended as a system message for OpenAI-compatible providers, or sent as Anthropic's top-level `system` field."),
                max_tokens: z.number().int().positive().max(8192).optional()
                    .describe("Optional max output tokens, capped at 8192. Falls back to each provider's own default when omitted.")
            })
        },
        async ({ prompt, system, max_tokens }) => {
            const result = await routeWithCascade(prompt, { system, maxTokens: max_tokens });
            if (result.ok) {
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

    return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    void serveStdio(createServer);
    console.error('sirius-router MCP server stdio uzerinde calisiyor');
}
