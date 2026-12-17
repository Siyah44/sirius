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

function buildOpenAiCompatRequest(provider, prompt) {
    return {
        url: provider.baseUrl,
        headers: {
            'Content-Type': 'application/json',
            [provider.authHeader]: `${provider.authPrefix}${process.env[provider.envKey]}`
        },
        body: JSON.stringify({ model: provider.model, messages: [{ role: 'user', content: prompt }] }),
        extractText: (data) => data.choices?.[0]?.message?.content ?? ''
    };
}

function buildAnthropicRequest(provider, prompt) {
    return {
        url: provider.baseUrl,
        headers: {
            'Content-Type': 'application/json',
            'x-api-key': process.env[provider.envKey],
            'anthropic-version': provider.anthropicVersion
        },
        body: JSON.stringify({
            model: provider.model,
            max_tokens: provider.maxTokens,
            messages: [{ role: 'user', content: prompt }]
        }),
        extractText: (data) => data.content?.[0]?.text ?? ''
    };
}

function buildRequest(provider, prompt) {
    if (provider.shape === 'anthropic') return buildAnthropicRequest(provider, prompt);
    return buildOpenAiCompatRequest(provider, prompt);
}

// Kota tespiti: ONCE HTTP durum kodu/govde sinyali (hemen gelir, guvenilir).
// Zaman asimi SADECE "hic cevap gelmedi" durumunda ikincil sinyal -- kota
// bitti ANLAMINA gelmez, sadece "bu saglayiciyi simdilik atla" demektir.
export async function callProvider(provider, prompt) {
    if (!process.env[provider.envKey]) {
        return { ok: false, quotaExhausted: false, skippedNoKey: true, error: `${provider.envKey} tanimli degil.` };
    }

    const { url, headers, body, extractText } = buildRequest(provider, prompt);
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

export async function routeWithCascade(prompt) {
    const providers = orderByTier(loadProviders());
    const attempts = [];
    const now = Date.now();

    for (const provider of providers) {
        const cooldownUntil = quotaCooldownUntil.get(provider.id);
        if (cooldownUntil && cooldownUntil > now) {
            attempts.push({ id: provider.id, tier: provider.tier, ok: false, quotaExhausted: true, skippedCooldown: true, error: 'Kota cooldown suresinde, atlandi.' });
            continue;
        }

        const result = await callProvider(provider, prompt);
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
    const server = new McpServer({ name: 'sirius-router', version: '0.4.2' });

    server.registerTool(
        'route_call',
        {
            description: 'Yapilandirilmis saglayicilarda ucretsiz->ucretli sirayla dener, ilk basarili cevabi doner.',
            inputSchema: z.object({ prompt: z.string() })
        },
        async ({ prompt }) => {
            const result = await routeWithCascade(prompt);
            if (result.ok) {
                return { content: [{ type: 'text', text: result.text }] };
            }
            const summary = result.attempts.map((a) => `${a.id}: ${a.error ?? 'bilinmiyor'}`).join(' | ');
            return { content: [{ type: 'text', text: `Hicbir saglayici cevap vermedi. ${summary}` }], isError: true };
        }
    );

    return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    void serveStdio(createServer);
    console.error('sirius-router MCP server stdio uzerinde calisiyor');
}
