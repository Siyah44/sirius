import test from 'node:test';
import assert from 'node:assert/strict';
import {
    orderByTier, orderByTaskType, callProvider, routeWithCascade, _resetQuotaCooldowns,
    resetCooldowns, listProviders, validateReview, parseReviewFields, hasRealFinding,
    buildSecondOpinionPrompt
} from '../mcp/router-server.js';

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

    // reset_cooldowns'un dayandigi resetCooldowns('groq'): cooldown'u temizler,
    // bir sonraki cagrida groq TEKRAR fetch'e gider (atlanmaz).
    const resetResult = resetCooldowns('groq');
    assert.deepEqual(resetResult, { reset: ['groq'] });

    const third = await routeWithCascade('merhaba');
    assert.equal(third.ok, true);
    assert.equal(callCount, 4); // groq'a gercekten tekrar gidildi (429), sonra nvidia basarili.
    assert.equal(third.attempts[0].id, 'groq');
    assert.equal(third.attempts[0].skippedCooldown, undefined);

    delete process.env.GROQ_API_KEY;
    delete process.env.NVIDIA_API_KEY;
});

test('resetCooldowns: var olmayan/zaten temiz bir saglayici icin bos liste doner', () => {
    _resetQuotaCooldowns();
    assert.deepEqual(resetCooldowns('groq'), { reset: [] });
});

test('callProvider: system ve max_tokens OpenAI-uyumlu govdeye dogru gider', async (t) => {
    const provider = {
        id: 'test', tier: 'free', shape: 'openai-compat', envKey: 'TEST_KEY',
        baseUrl: 'https://example.invalid/chat', model: 'x',
        authHeader: 'Authorization', authPrefix: 'Bearer ',
        quotaSignal: { statusCodes: [429, 402], bodySubstrings: [] },
        timeoutMs: 1000
    };
    process.env.TEST_KEY = 'fake';
    let capturedBody = null;
    t.mock.method(global, 'fetch', async (url, opts) => {
        capturedBody = JSON.parse(opts.body);
        return { ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: 'ok' } }] }) };
    });

    await callProvider(provider, 'merhaba', { system: 'Sen yardimci bir asistansin.', maxTokens: 512 });

    assert.deepEqual(capturedBody.messages, [
        { role: 'system', content: 'Sen yardimci bir asistansin.' },
        { role: 'user', content: 'merhaba' }
    ]);
    assert.equal(capturedBody.max_tokens, 512);
    delete process.env.TEST_KEY;
});

test('callProvider: system ve max_tokens Anthropic govdesine dogru gider (system alani ayri, messages icinde degil)', async (t) => {
    const provider = {
        id: 'anthropic-test', tier: 'paid', shape: 'anthropic', envKey: 'TEST_ANTHROPIC_KEY',
        baseUrl: 'https://example.invalid/messages', model: 'claude-x', maxTokens: 1024,
        anthropicVersion: '2026-10-21',
        quotaSignal: { statusCodes: [429, 402], bodySubstrings: [] },
        timeoutMs: 1000
    };
    process.env.TEST_ANTHROPIC_KEY = 'fake';
    let capturedBody = null;
    t.mock.method(global, 'fetch', async (url, opts) => {
        capturedBody = JSON.parse(opts.body);
        return { ok: true, status: 200, text: async () => JSON.stringify({ content: [{ text: 'ok' }] }) };
    });

    await callProvider(provider, 'merhaba', { system: 'Sen yardimci bir asistansin.', maxTokens: 256 });

    assert.equal(capturedBody.system, 'Sen yardimci bir asistansin.');
    assert.deepEqual(capturedBody.messages, [{ role: 'user', content: 'merhaba' }]);
    assert.equal(capturedBody.max_tokens, 256);
    delete process.env.TEST_ANTHROPIC_KEY;
});

test('callProvider: system/max_tokens verilmezse Anthropic govdesi provider.maxTokens varsayilanini kullanir, system alani hic yok', async (t) => {
    const provider = {
        id: 'anthropic-test', tier: 'paid', shape: 'anthropic', envKey: 'TEST_ANTHROPIC_KEY',
        baseUrl: 'https://example.invalid/messages', model: 'claude-x', maxTokens: 1024,
        anthropicVersion: '2026-10-21',
        quotaSignal: { statusCodes: [429, 402], bodySubstrings: [] },
        timeoutMs: 1000
    };
    process.env.TEST_ANTHROPIC_KEY = 'fake';
    let capturedBody = null;
    t.mock.method(global, 'fetch', async (url, opts) => {
        capturedBody = JSON.parse(opts.body);
        return { ok: true, status: 200, text: async () => JSON.stringify({ content: [{ text: 'ok' }] }) };
    });

    await callProvider(provider, 'merhaba');

    assert.equal(capturedBody.max_tokens, 1024);
    assert.equal('system' in capturedBody, false);
    delete process.env.TEST_ANTHROPIC_KEY;
});

test('listProviders: hicbir API anahtari degeri sizdirmaz, sadece configured boolean doner', () => {
    process.env.GROQ_API_KEY = 'cok-gizli-gercek-anahtar-12345';
    delete process.env.NVIDIA_API_KEY;

    const providers = listProviders();
    const serialized = JSON.stringify(providers);

    assert.equal(serialized.includes('cok-gizli-gercek-anahtar-12345'), false);

    const groq = providers.find((p) => p.id === 'groq');
    const nvidia = providers.find((p) => p.id === 'nvidia');
    assert.equal(groq.configured, true);
    assert.equal(nvidia.configured, false);
    assert.equal(typeof groq.cooldownRemainingSec, 'number');
    assert.ok(!('envKey' in groq)); // ham config alanlari da sizmamali, sadece secili alanlar donmeli

    delete process.env.GROQ_API_KEY;
});

// --- validate_review ------------------------------------------------------

test('hasRealFinding: yok/none/-/bos gercek bulgu sayilmaz, baska her sey sayilir', () => {
    for (const v of ['yok', 'Yok', 'none', 'None', '-', '', '  ', undefined, null]) {
        assert.equal(hasRealFinding(v), false, `gercek bulgu sayilmamaliydi: ${JSON.stringify(v)}`);
    }
    for (const v of ['SQL injection riski var', 'TenantID bypass', '1 adet HIGH bulgu']) {
        assert.equal(hasRealFinding(v), true, `gercek bulgu sayilmaliydi: ${JSON.stringify(v)}`);
    }
});

test('parseReviewFields: coklu satirlik CRITICAL/HIGH bir sonraki alana kadar yakalanir', () => {
    const text = [
        'DECISION: REJECT',
        'CRITICAL: SQL injection parametresiz sorguda',
        '- ayrica TenantID kontrolu yok',
        'HIGH: yok',
        'MEDIUM: yok',
        'RECOMMENDATION: parametreli sorguya gecin'
    ].join('\n');
    const fields = parseReviewFields(text);
    assert.equal(fields.DECISION, 'REJECT');
    assert.match(fields.CRITICAL, /SQL injection/);
    assert.match(fields.CRITICAL, /TenantID kontrolu yok/);
    assert.equal(fields.HIGH, 'yok');
    assert.equal(fields.RECOMMENDATION, 'parametreli sorguya gecin');
});

test('validateReview: DECISION APPROVE + gercek CRITICAL bulgu -> INVALID_REVIEW_DECISION', () => {
    const reviewText = [
        'DECISION: APPROVE',
        'CRITICAL: TenantID izolasyonu bypass ediliyor',
        'HIGH: yok',
        'MEDIUM: yok'
    ].join('\n');
    const result = validateReview({ reviewText });
    assert.equal(result.valid, false);
    assert.equal(result.code, 'INVALID_REVIEW_DECISION');
    assert.equal(result.enforcedDecision, 'REJECT');
    assert.equal(result.criticalFinding, true);
});

test('validateReview: DECISION APPROVE + gercek HIGH bulgu -> INVALID_REVIEW_DECISION', () => {
    const reviewText = 'DECISION: APPROVE\nCRITICAL: yok\nHIGH: yetki bypass riski\nMEDIUM: -';
    const result = validateReview({ reviewText });
    assert.equal(result.valid, false);
    assert.equal(result.code, 'INVALID_REVIEW_DECISION');
    assert.equal(result.enforcedDecision, 'REJECT');
    assert.equal(result.highFinding, true);
});

test('validateReview: DECISION APPROVE + CRITICAL/HIGH gercekten "yok" -> gecerli', () => {
    const reviewText = 'DECISION: APPROVE\nCRITICAL: yok\nHIGH: -\nMEDIUM: kucuk bir iyilestirme\nRECOMMENDATION: devam edilebilir';
    const result = validateReview({ reviewText });
    assert.equal(result.valid, true);
    assert.equal(result.code, null);
    assert.equal(result.decision, 'APPROVE');
    assert.equal(result.enforcedDecision, 'APPROVE');
    assert.equal(result.criticalFinding, false);
    assert.equal(result.highFinding, false);
});

test('validateReview: DECISION REJECT + CRITICAL bulgu -> zaten tutarli, valid=true', () => {
    const reviewText = 'DECISION: REJECT\nCRITICAL: SQL injection\nHIGH: yok';
    const result = validateReview({ reviewText });
    assert.equal(result.valid, true);
    assert.equal(result.code, null);
    assert.equal(result.decision, 'REJECT');
    assert.equal(result.enforcedDecision, 'REJECT');
});

test('validateReview: planned_files/changed_files -- kapsam disi dosya scopeViolation ve outOfScopeFiles uretir', () => {
    const reviewText = 'DECISION: APPROVE\nCRITICAL: yok\nHIGH: yok';
    const result = validateReview({
        reviewText,
        plannedFiles: ['mcp/router-server.js', 'tests/router.test.js'],
        changedFiles: ['mcp/router-server.js', 'tests/router.test.js', 'core/Security.php']
    });
    assert.equal(result.scopeViolation, true);
    assert.deepEqual(result.outOfScopeFiles, ['core/Security.php']);
    // scope violation review karar gecerliligini etkilemez, ayri bir bayrak
    assert.equal(result.valid, true);
});

test('validateReview: planda olan dosyalarla tam eslesirse scopeViolation=false', () => {
    const result = validateReview({
        reviewText: 'DECISION: APPROVE\nCRITICAL: yok\nHIGH: yok',
        plannedFiles: ['a/b.js', 'c/d.js'],
        changedFiles: ['a/b.js', 'c/d.js']
    });
    assert.equal(result.scopeViolation, false);
    assert.deepEqual(result.outOfScopeFiles, []);
});

test('validateReview: planned_files/changed_files verilmezse scope kontrolu atlanir', () => {
    const result = validateReview({ reviewText: 'DECISION: APPROVE\nCRITICAL: yok\nHIGH: yok' });
    assert.equal(result.scopeViolation, false);
    assert.deepEqual(result.outOfScopeFiles, []);
});

test('validateReview: DECISION satiri hic parse edilemezse valid=false, code=MISSING_DECISION, enforcedDecision=REJECT (fail-closed)', () => {
    // Ikinci bir model (ozellikle second_opinion'da) istenen formata hic uymazsa
    // (DECISION: satiri yok) decision=null kalir -- bu sessizce valid:true
    // DONMEMELI, acikca gecersiz/REJECT sayilmali.
    const result = validateReview({ reviewText: 'Bu kod bence sorunsuz gorunuyor, onayliyorum.' });
    assert.equal(result.valid, false);
    assert.equal(result.code, 'MISSING_DECISION');
    assert.equal(result.decision, null);
    assert.equal(result.enforcedDecision, 'REJECT');
    assert.match(result.reason, /No parseable/);
});

test('validateReview: windows ters slash yollari normalize edilip karsilastirilir', () => {
    const result = validateReview({
        reviewText: 'DECISION: APPROVE\nCRITICAL: yok\nHIGH: yok',
        plannedFiles: ['mcp/router-server.js'],
        changedFiles: ['mcp\\router-server.js']
    });
    assert.equal(result.scopeViolation, false);
});

// --- task_type akilli yonlendirme ------------------------------------------

test('orderByTaskType: task_type verilmezse (varsayilan "bulk") orderByTier ile AYNI sirayi uretir', () => {
    const providers = [
        { id: 'groq', tier: 'free' }, { id: 'nvidia', tier: 'free' },
        { id: 'deepseek', tier: 'paid' }, { id: 'openai', tier: 'paid' }, { id: 'anthropic', tier: 'paid' }
    ];
    const byTier = orderByTier(providers).map((p) => p.id);
    const byTaskType = orderByTaskType(providers).map((p) => p.id);
    assert.deepEqual(byTaskType, byTier);
    assert.deepEqual(byTaskType, ['groq', 'nvidia', 'deepseek', 'openai', 'anthropic']);
});

test('orderByTaskType: "code" kodlama odakli ucretli saglayicilari ucretsizden once dener', () => {
    const providers = [
        { id: 'groq' }, { id: 'nvidia' }, { id: 'deepseek' }, { id: 'openai' }, { id: 'anthropic' }
    ];
    const ordered = orderByTaskType(providers, 'code').map((p) => p.id);
    assert.deepEqual(ordered, ['deepseek', 'openai', 'nvidia', 'groq', 'anthropic']);
});

test('orderByTaskType: "review" ve "architecture" en guclu muhakeme saglayicilarini once dener', () => {
    const providers = [
        { id: 'groq' }, { id: 'nvidia' }, { id: 'deepseek' }, { id: 'openai' }, { id: 'anthropic' }
    ];
    for (const taskType of ['review', 'architecture']) {
        const ordered = orderByTaskType(providers, taskType).map((p) => p.id);
        assert.deepEqual(ordered, ['anthropic', 'openai', 'deepseek', 'groq', 'nvidia']);
    }
});

test('orderByTaskType: bilinmeyen task_type "bulk"a duser', () => {
    const providers = [{ id: 'groq' }, { id: 'anthropic' }];
    const ordered = orderByTaskType(providers, 'bilinmeyen-tur').map((p) => p.id);
    assert.deepEqual(ordered, ['groq', 'anthropic']);
});

test('routeWithCascade: task_type="review" ile anahtari olan en guclu saglayiciya (anthropic) once gider', async (t) => {
    _resetQuotaCooldowns();
    process.env.ANTHROPIC_API_KEY = 'fake';
    process.env.GROQ_API_KEY = 'fake';
    t.mock.method(global, 'fetch', async () => ({
        ok: true, status: 200, text: async () => JSON.stringify({ content: [{ text: 'anthropic cevabi' }], usage: { input_tokens: 10, output_tokens: 5 } })
    }));

    const result = await routeWithCascade('merhaba', { taskType: 'review' });
    assert.equal(result.ok, true);
    assert.equal(result.usedProvider, 'anthropic');
    assert.equal(result.tokensUsed, 15);
    assert.equal(result.tokensEstimated, false);

    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.GROQ_API_KEY;
});

test('routeWithCascade: excludeProviderId ile belirtilen saglayici cascade disinda tutulur', async (t) => {
    _resetQuotaCooldowns();
    process.env.ANTHROPIC_API_KEY = 'fake';
    process.env.OPENAI_API_KEY = 'fake';
    t.mock.method(global, 'fetch', async (url) => ({
        ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: 'openai cevabi' } }] })
    }));

    // "review" sirasinda anthropic ilk gelirdi -- excludeProviderId onu disarida birakmali.
    const result = await routeWithCascade('merhaba', { taskType: 'review', excludeProviderId: 'anthropic' });
    assert.equal(result.ok, true);
    assert.equal(result.usedProvider, 'openai');

    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.OPENAI_API_KEY;
});

// --- second_opinion ---------------------------------------------------------

test('buildSecondOpinionPrompt: plan verilince promptun basina eklenir, verilmezse atlanir', () => {
    const withPlan = buildSecondOpinionPrompt('diff-metni', 'plan ozeti', 'HIGH');
    assert.match(withPlan, /Approved plan summary:\nplan ozeti/);
    assert.match(withPlan, /Risk level: HIGH/);
    assert.match(withPlan, /diff-metni/);

    const noPlan = buildSecondOpinionPrompt('diff-metni', undefined, 'MEDIUM');
    assert.equal(noPlan.includes('Approved plan summary'), false);
});

test('second_opinion kompozisyonu: exclude_provider=anthropic ile farkli bir saglayiciya gider ve sonuc validate_review kapisindan gecer', async (t) => {
    _resetQuotaCooldowns();
    process.env.ANTHROPIC_API_KEY = 'fake';
    process.env.OPENAI_API_KEY = 'fake';
    t.mock.method(global, 'fetch', async () => ({
        ok: true, status: 200,
        text: async () => JSON.stringify({ choices: [{ message: { content: 'DECISION: REJECT\nCRITICAL: SQL injection\nHIGH: yok' } }] })
    }));

    const prompt = buildSecondOpinionPrompt('--- some diff ---', 'plan ozeti', 'HIGH');
    const routeResult = await routeWithCascade(prompt, { taskType: 'review', excludeProviderId: 'anthropic', maxTokens: 2048 });
    assert.equal(routeResult.ok, true);
    assert.equal(routeResult.usedProvider, 'openai'); // anthropic haric -- review sirasinda openai bir sonraki

    const gateResult = validateReview({ reviewText: routeResult.text });
    assert.equal(gateResult.valid, true);
    assert.equal(gateResult.decision, 'REJECT');
    assert.equal(gateResult.criticalFinding, true);

    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.OPENAI_API_KEY;
});

test('second_opinion kompozisyonu: APPROVE + gercek CRITICAL donerse gateResult INVALID_REVIEW_DECISION uretir', async (t) => {
    _resetQuotaCooldowns();
    process.env.OPENAI_API_KEY = 'fake';
    t.mock.method(global, 'fetch', async () => ({
        ok: true, status: 200,
        text: async () => JSON.stringify({ choices: [{ message: { content: 'DECISION: APPROVE\nCRITICAL: TenantID bypass\nHIGH: yok' } }] })
    }));

    const prompt = buildSecondOpinionPrompt('--- some diff ---', null, 'CRITICAL');
    const routeResult = await routeWithCascade(prompt, { taskType: 'review', excludeProviderId: 'anthropic' });
    assert.equal(routeResult.ok, true);

    const gateResult = validateReview({ reviewText: routeResult.text });
    assert.equal(gateResult.valid, false);
    assert.equal(gateResult.code, 'INVALID_REVIEW_DECISION');
    assert.equal(gateResult.enforcedDecision, 'REJECT');

    delete process.env.OPENAI_API_KEY;
});
