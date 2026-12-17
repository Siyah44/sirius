import test from 'node:test';
import assert from 'node:assert/strict';
import { orderByTier, callProvider, routeWithCascade, _resetQuotaCooldowns } from '../mcp/router-server.js';

test('orderByTier: ucretsiz her zaman ucretliden once gelir', () => {
    const providers = [
        { id: 'paid-a', tier: 'paid' },
        { id: 'free-a', tier: 'free' },
        { id: 'paid-b', tier: 'paid' },
        { id: 'free-b', tier: 'free' }
    ];
    const ordered = orderByTier(providers).map((p) => p.id);
    assert.deepEqual(ordered, ['free-a', 'free-b', 'paid-a', 'paid-b']);
});

test('callProvider: HTTP 429 quotaExhausted=true olarak isaretler', async (t) => {
    const provider = {
        id: 'test', tier: 'free', shape: 'openai-compat', envKey: 'TEST_KEY',
        baseUrl: 'https://example.invalid/chat', model: 'x',
        authHeader: 'Authorization', authPrefix: 'Bearer ',
        quotaSignal: { statusCodes: [429, 402], bodySubstrings: ['insufficient_quota'] },
        timeoutMs: 1000
    };
    process.env.TEST_KEY = 'fake';
    t.mock.method(global, 'fetch', async () => ({
        ok: false, status: 429, text: async () => 'Too Many Requests'
    }));

    const result = await callProvider(provider, 'merhaba');
    assert.equal(result.ok, false);
    assert.equal(result.quotaExhausted, true);
    delete process.env.TEST_KEY;
});

test('callProvider: govde icinde insufficient_quota gecerse 200 bile olsa degil, 4xx ile quotaExhausted=true', async (t) => {
    const provider = {
        id: 'test', tier: 'free', shape: 'openai-compat', envKey: 'TEST_KEY',
        baseUrl: 'https://example.invalid/chat', model: 'x',
        authHeader: 'Authorization', authPrefix: 'Bearer ',
        quotaSignal: { statusCodes: [429, 402], bodySubstrings: ['insufficient_quota'] },
        timeoutMs: 1000
    };
    process.env.TEST_KEY = 'fake';
    t.mock.method(global, 'fetch', async () => ({
        ok: false, status: 400, text: async () => '{"error":"insufficient_quota"}'
    }));

    const result = await callProvider(provider, 'merhaba');
    assert.equal(result.quotaExhausted, true);
    delete process.env.TEST_KEY;
});

test('callProvider: zaman asimi quotaExhausted=false olarak isaretlenir (kota bitti DEMEK DEGIL)', async (t) => {
    const provider = {
        id: 'test', tier: 'free', shape: 'openai-compat', envKey: 'TEST_KEY',
        baseUrl: 'https://example.invalid/chat', model: 'x',
        authHeader: 'Authorization', authPrefix: 'Bearer ',
        quotaSignal: { statusCodes: [429, 402], bodySubstrings: ['insufficient_quota'] },
        timeoutMs: 50
    };
    process.env.TEST_KEY = 'fake';
    t.mock.method(global, 'fetch', async (url, opts) => {
        return new Promise((_, reject) => {
            opts.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        });
    });

    const result = await callProvider(provider, 'merhaba');
    assert.equal(result.ok, false);
    assert.equal(result.quotaExhausted, false);
    assert.equal(result.timedOut, true);
    delete process.env.TEST_KEY;
});

test('routeWithCascade: ilk saglayici basarisiz olursa ikinciye gecer', async (t) => {
    _resetQuotaCooldowns();
    process.env.GROQ_API_KEY = 'fake';
    process.env.NVIDIA_API_KEY = 'fake';
    let callCount = 0;
    t.mock.method(global, 'fetch', async () => {
        callCount += 1;
        if (callCount === 1) {
            return { ok: false, status: 429, text: async () => 'Too Many Requests' };
        }
        return { ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: 'ikinci saglayicidan cevap' } }] }) };
    });

    const result = await routeWithCascade('merhaba');
    assert.equal(result.ok, true);
    assert.equal(result.text, 'ikinci saglayicidan cevap');
    assert.equal(result.attempts.length, 2);
    delete process.env.GROQ_API_KEY;
    delete process.env.NVIDIA_API_KEY;
});

test('routeWithCascade: kota cooldown suresinde ayni saglayici tekrar denenmez', async (t) => {
    _resetQuotaCooldowns();
    process.env.GROQ_API_KEY = 'fake';
    process.env.NVIDIA_API_KEY = 'fake';
    let callCount = 0;
    t.mock.method(global, 'fetch', async () => {
        callCount += 1;
        if (callCount === 1) {
            return { ok: false, status: 429, text: async () => 'Too Many Requests' };
        }
        return { ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: 'ikinci saglayicidan cevap' } }] }) };
    });

    // Ilk cagri: groq 429 ile kota-tukendi isaretlenir, nvidia basarili olur.
    const first = await routeWithCascade('merhaba');
    assert.equal(first.ok, true);
    assert.equal(callCount, 2);

    // Ikinci cagri: groq hala cooldown'da olmali, fetch'e HIC ulasmadan atlanmali
    // (callCount artmadan nvidia'ya tek seferde gecmeli).
    const second = await routeWithCascade('merhaba');
    assert.equal(second.ok, true);
    assert.equal(callCount, 3);
    assert.equal(second.attempts[0].id, 'groq');
    assert.equal(second.attempts[0].skippedCooldown, true);

    delete process.env.GROQ_API_KEY;
    delete process.env.NVIDIA_API_KEY;
});
