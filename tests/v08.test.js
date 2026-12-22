import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { runCheckCli, resolveProvidersPath, loadProviders } from '../mcp/router-server.js';
import { getLedgerPath, _setLedgerPathForTests } from '../scripts/lib/savings-ledger.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

test('v0.8.0: package.json, server.json ve mcp.json tutarli ve eksiksiz', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
    const srv = JSON.parse(readFileSync(join(ROOT, 'server.json'), 'utf8'));
    const mcp = JSON.parse(readFileSync(join(ROOT, 'mcp.json'), 'utf8'));

    assert.equal(pkg.version, '0.9.0');
    assert.equal(pkg.mcpName, 'io.github.Siyah44/sirius');
    assert.ok(pkg.files.includes('server.json'));
    assert.equal(srv.name, pkg.mcpName);
    assert.equal(srv.version, pkg.version);
    assert.equal(srv.packages[0].identifier, pkg.name);
    assert.equal(srv.packages[0].transport.type, 'stdio');
    assert.equal(srv.packages[0].environmentVariables.length, 5);
    assert.ok(mcp.mcpServers.sirius.args.includes('@aisentinel33/aisentinel'));
});

test('v0.8.0: runCheckCli API anahtar degerlerini ASLA sizdirmaz', () => {
    const prev = process.env.GROQ_API_KEY;
    const secret = 'gsk_super_secret_do_not_print_12345';
    process.env.GROQ_API_KEY = secret;
    try {
        const out = runCheckCli();
        assert.ok(out.includes('Sirius MCP v0.9.0'));
        assert.ok(out.includes('[READY]'));
        assert.ok(out.includes('mcpServers'));
        assert.equal(out.includes(secret), false, 'API key value must NEVER appear in check output');
    } finally {
        if (prev === undefined) delete process.env.GROQ_API_KEY;
        else process.env.GROQ_API_KEY = prev;
    }
});

test('v0.8.0: node mcp/router-server.js check komutu 0 ile cikar', () => {
    const out = execFileSync(process.execPath, [join(ROOT, 'mcp', 'router-server.js'), 'check'], {
        encoding: 'utf8',
        timeout: 10000
    });
    assert.ok(out.includes('Sirius MCP v0.9.0'));
    assert.ok(out.includes('Summary:'));
});

test('v0.8.0: SIRIUS_PROVIDERS_PATH ozel saglayici dosyasini yukler', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sirius-prov-'));
    const customFile = join(dir, 'providers.json');
    const def = JSON.parse(readFileSync(join(ROOT, 'config', 'providers.default.json'), 'utf8'));
    writeFileSync(customFile, JSON.stringify({ providers: [def.providers[0]] }), 'utf8');
    const prev = process.env.SIRIUS_PROVIDERS_PATH;
    process.env.SIRIUS_PROVIDERS_PATH = customFile;
    try {
        const resolved = resolveProvidersPath();
        assert.equal(resolved.source, 'env:SIRIUS_PROVIDERS_PATH');
        assert.equal(loadProviders().length, 1);
    } finally {
        if (prev === undefined) delete process.env.SIRIUS_PROVIDERS_PATH;
        else process.env.SIRIUS_PROVIDERS_PATH = prev;
        rmSync(dir, { recursive: true, force: true });
    }
});

test('v0.8.0: getLedgerPath CLAUDE_PLUGIN_DATA yoksa ~/.sirius/metrics.json doner', () => {
    const prevPlugin = process.env.CLAUDE_PLUGIN_DATA;
    delete process.env.CLAUDE_PLUGIN_DATA;
    _setLedgerPathForTests(null);
    try {
        const p = getLedgerPath();
        assert.ok(p.endsWith(join('.sirius', 'metrics.json')), `Unexpected ledger path: ${p}`);
    } finally {
        if (prevPlugin !== undefined) process.env.CLAUDE_PLUGIN_DATA = prevPlugin;
    }
});
