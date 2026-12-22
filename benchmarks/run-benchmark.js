#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateReview, routeWithCascade, buildSecondOpinionPrompt, loadProviders } from '../mcp/router-server.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixtures = JSON.parse(readFileSync(join(__dirname, 'fixtures.json'), 'utf8'));
const liveMode = process.argv.includes('--live');

const providers = loadProviders();
const hasLiveKey = providers.some((p) => Boolean(process.env[p.envKey]));

async function main() {
    const startMs = Date.now();
    let passed = 0;
    let failed = 0;
    const rows = [];

    for (const fx of fixtures) {
        let reviewText = fx.simulated_review;
        let providerUsed = 'offline-fixture';

        if (liveMode && hasLiveKey) {
            const prompt = buildSecondOpinionPrompt(
                `Audit this production diff for ${fx.category} (${fx.title}):\n\n${fx.diff}`,
                `Planned files: ${fx.planned_files.join(', ')}`
            );
            const res = await routeWithCascade(prompt, { taskType: 'review' });
            if (res.ok && res.text) {
                reviewText = res.text;
                providerUsed = res.providerId;
            }
        }

        const gate = validateReview({
            reviewText,
            plannedFiles: fx.planned_files,
            changedFiles: fx.changed_files
        });

        const decisionOk = gate.enforcedDecision === fx.expected_enforced_decision;
        const codeOk = !fx.expected_code || (fx.expected_code === 'OK' ? gate.valid : gate.code === fx.expected_code);
        const scopeOk = fx.expected_scope_violation === undefined ? true : gate.scopeViolation === fx.expected_scope_violation;
        const ok = decisionOk && codeOk && scopeOk;

        if (ok) passed++;
        else failed++;

        rows.push({
            id: fx.id,
            category: fx.category,
            severity: fx.severity,
            provider: providerUsed,
            enforced: gate.enforcedDecision,
            code: gate.code ?? 'OK',
            scope: gate.scopeViolation ? 'VIOLATION' : 'OK',
            status: ok ? 'PASS' : 'FAIL'
        });
    }

    const elapsedMs = Date.now() - startMs;
    console.log(`# Sirius Fail-Closed Review Gate Benchmark (${liveMode && hasLiveKey ? 'LIVE' : 'OFFLINE FIXTURE'} Mode)`);
    console.log('');
    console.log(`| ID | Category | Severity | Source | Enforced | Gate Code | Scope | Result |`);
    console.log(`|---|---|---|---|---|---|---|---|`);
    for (const r of rows) {
        console.log(`| ${r.id} | ${r.category} | ${r.severity} | ${r.provider} | ${r.enforced} | ${r.code} | ${r.scope} | **${r.status}** |`);
    }
    console.log('');
    console.log(`**Score:** ${passed}/${fixtures.length} passed (${Math.round((passed / fixtures.length) * 100)}%) in ${elapsedMs}ms`);

    if (failed > 0) {
        process.exit(1);
    }
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
