#!/usr/bin/env node
// PreToolUse hook (yalniz Bash) -- rutin gelistirme komutlarini HIC
// yavaslatmaz: eslesen 4 gercekten yikici/geri donusu zor desenden biri
// disinda, sessizce (stdout bos, exit 0) izin verir. Eslesirse Claude Code'un
// guncel PreToolUse sozlesmesine uygun `permissionDecision: "ask"` doner --
// SERT ENGEL degil, kullaniciya tek satirlik gerekceyle onay sorusu.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Her desen bagimsiz, saf (yan etkisiz) bir test fonksiyonu -- unit test
// edilebilsin diye checkCommand() disa aktariliyor, hook'un stdin/JSON
// sozlesmesinden tamamen ayri.
const DESTRUCTIVE_PATTERNS = [
    {
        name: 'rm-root-home-or-wildcard',
        test: (cmd) =>
            /\brm\s+(?:-[a-zA-Z]*r[a-zA-Z]*f[a-zA-Z]*|-[a-zA-Z]*f[a-zA-Z]*r[a-zA-Z]*|-r\s+-f|-f\s+-r)\s+(?:\/|~\/?|\*)(?:\s|$)/i.test(cmd),
        reason: 'Dosya sistemi kokunu, ev dizinini veya tum calisma dizinini siliyor (rm -rf /, ~, ya da * ile).'
    },
    {
        name: 'rmdir-drive-root',
        test: (cmd) => /\brmdir\s+\/s\s+\/q\s+[a-zA-Z]:\\?\s*$/i.test(cmd.trim()),
        reason: 'Tum bir Windows surucusunu siliyor (rmdir /s /q ile cizgi surucu kokunu hedefliyor).'
    },
    {
        name: 'force-push-main-or-master',
        test: (cmd) =>
            /\bgit\s+push\b/i.test(cmd) &&
            /(--force(?:-with-lease)?\b|(?:^|\s)-f(?=\s|$))/i.test(cmd) &&
            /\b(main|master)\b/i.test(cmd),
        reason: 'main/master dalina force-push yapiyor, paylasilan uzak gecmisi ezebilir.'
    },
    {
        name: 'git-reset-hard',
        test: (cmd) => /\bgit\s+reset\s+--hard\b/i.test(cmd),
        reason: 'Commit edilmemis yerel degisiklikleri geri donusumsuz siliyor (git reset --hard).'
    },
    {
        name: 'destructive-sql-ddl',
        test: (cmd) => /\bdrop\s+(?:database|table)\b/i.test(cmd) || /\btruncate\s+table\b/i.test(cmd),
        reason: 'Geri alinamaz bir SQL DDL calistiriyor (DROP DATABASE/TABLE veya TRUNCATE TABLE).'
    },
    {
        name: 'delete-without-where',
        test: (cmd) => {
            const m = /\bdelete\s+from\s+\S+/i.exec(cmd);
            if (!m) return false;
            return !/\bwhere\b/i.test(cmd.slice(m.index));
        },
        reason: 'WHERE kosulu olmadan DELETE FROM calistiriyor -- tablodaki TUM satirlari siler.'
    },
    {
        name: 'secret-exfiltration',
        test: (cmd) => {
            if (!/\b(?:curl|wget)\b/i.test(cmd)) return false;
            const hasEnv = /\.env(?!\.example\b)\b/i.test(cmd);
            const hasSshKey = /~[\/\\]\.ssh[\/\\]?/i.test(cmd);
            return hasEnv || hasSshKey;
        },
        reason: '.env dosyasini veya ~/.ssh ozel anahtarini curl/wget ile disari gondermeye calisiyor gibi gorunuyor.'
    }
];

export function checkCommand(cmd) {
    if (typeof cmd !== 'string' || cmd.trim() === '') return null;
    for (const pattern of DESTRUCTIVE_PATTERNS) {
        if (pattern.test(cmd)) {
            return { name: pattern.name, reason: pattern.reason };
        }
    }
    return null;
}

function readStdin() {
    try {
        return readFileSync(0, 'utf8');
    } catch {
        return '';
    }
}

function main() {
    const raw = readStdin();

    let input;
    try {
        input = JSON.parse(raw);
    } catch {
        process.exit(0);
    }

    if (input.tool_name !== 'Bash') {
        process.exit(0);
    }

    const hit = checkCommand(input.tool_input?.command);
    if (!hit) {
        process.exit(0);
    }

    process.stdout.write(JSON.stringify({
        hookSpecificOutput: {
            hookEventName: 'PreToolUse',
            permissionDecision: 'ask',
            permissionDecisionReason: `Sirius guard: ${hit.reason}`
        }
    }));
    process.exit(0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    main();
}
