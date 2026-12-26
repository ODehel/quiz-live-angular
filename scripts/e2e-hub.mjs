// Le hub jetable des tests de bout en bout (e2e/) : `node scripts/e2e-hub.mjs start | crash | restart`.
//
// Le job `e2e` le démarre, les tests le font tomber puis revenir (`e2e/hub-restart.spec.ts`) : le hub est un processus à part,
// dont ce script garde le numéro (`hub.pid`) et le journal (`hub.log`) dans `e2e-hub/`, avec sa base SQLite jetable.
// Le hub à lancer est celui de `E2E_HUB_DIR` (défaut : `quiz-live-server`, le dépôt cloné à côté de celui-ci), sous Node 26.
//
// - `start`   : sème la base si elle n'existe pas encore, lance le hub sur le port 3000 et attend qu'il réponde.
// - `crash`   : tue le hub sans lui laisser le temps de se fermer (SIGKILL), comme un plantage, et attend que le port soit libre.
// - `restart` : `crash`, puis `start` sur la même base : ce que le hub a écrit avant de tomber est ce qu'il retrouve.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { get } from 'node:https';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HEALTH_URL = 'https://localhost:3000/api/v1/health';
// Ancrés sur la racine du dépôt, d'où que le script soit lancé.
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const STATE_DIR = resolve(ROOT, 'e2e-hub');
const DB_PATH = resolve(STATE_DIR, 'quiz.db');
const PID_PATH = resolve(STATE_DIR, 'hub.pid');
const LOG_PATH = resolve(STATE_DIR, 'hub.log');
const HUB_DIR = resolve(ROOT, process.env['E2E_HUB_DIR'] ?? 'quiz-live-server');

// Comptes et secret d'un hub jetable, non secrets ; l'administrateur est celui d'`environment.development.ts`, les buzzers suivent
// la convention de `buzzerAccount()` (e2e/hub.ts).
const buzzerPasswords = Object.fromEntries(
    Array.from({ length: 10 }, (_, index) => String(index + 1).padStart(2, '0')).map(number => [`SEED_PASSWORD_BUZZER_${number}`, `buzz-${number}-pass`]),
);
const hubEnvironment = {
    ...process.env,
    JWT_SECRET: 'e2e-only-secret-of-a-throwaway-hub-0123456789',
    SEED_PASSWORD_ADMIN: 'dev-password',
    ...buzzerPasswords,
    SQLITE_DB_PATH: DB_PATH,
    // Plusieurs scénarios dans la minute : ni la limite des requêtes (100 par minute) ni celle des connexions WebSocket
    // (15 par IP et par minute, hub PR #400) n'est ce que l'e2e teste.
    MAX_REQUESTS_PER_MINUTE: '1000',
    MAX_WS_CONNECTIONS_PER_MINUTE: '1000',
    NODE_NO_WARNINGS: '1',
};
// Les tests ne vérifient pas le certificat du hub (e2e/hub.ts) ; le hub qu'ils relancent n'en hérite pas.
delete hubEnvironment.NODE_TLS_REJECT_UNAUTHORIZED;

const sleep = milliseconds => new Promise(done => setTimeout(done, milliseconds));

// Le certificat du hub est auto-signé (US-024 du hub) : la sonde de santé ne le vérifie pas.
function isUp() {
    return new Promise(done => {
        get(HEALTH_URL, { rejectUnauthorized: false, agent: false }, response => {
            response.resume();
            done(response.statusCode === 200);
        }).once('error', () => done(false));
    });
}

async function waitUntil(condition, seconds, failure) {
    for (let attempt = 0; attempt < seconds * 4; attempt++) {
        if (await condition() === true) return;
        await sleep(250);
    }
    throw new Error(failure);
}

// `node --import tsx` : le hub se lance sans passer par npx, le numéro gardé est donc celui du processus du hub.
function runHub(file, options) {
    return [process.execPath, ['--import', 'tsx', file], { cwd: HUB_DIR, env: hubEnvironment, ...options }];
}

async function start() {
    if (await isUp()) throw new Error('A hub already answers on port 3000.');
    mkdirSync(STATE_DIR, { recursive: true });
    if (!existsSync(DB_PATH)) {
        const [command, args, options] = runHub('src/seed.ts', { stdio: 'inherit' });
        const seed = spawnSync(command, args, options);
        if (seed.status !== 0) throw new Error(`The seed of the hub failed (status ${seed.status}).`);
    }
    const log = openSync(LOG_PATH, 'a');
    const [command, args, options] = runHub('src/index.ts', { stdio: ['ignore', log, log], detached: true });
    const hub = spawn(command, args, options);
    hub.unref();
    writeFileSync(PID_PATH, String(hub.pid));
    // Un hub qui s'arrête au démarrage (port pris, base refusée) échoue tout de suite, sans attendre les 60 s.
    let exitCode;
    hub.once('exit', code => { exitCode = code ?? 'a signal'; });
    try {
        await waitUntil(async () => {
            if (exitCode !== undefined) throw new Error(`The hub stopped at startup (${exitCode}).`);
            return isUp();
        }, 60, 'The hub does not answer on port 3000.');
    } catch (error) {
        console.error(readFileSync(LOG_PATH, 'utf8'));
        throw error;
    }
}

async function crash() {
    // Sans effet quand le hub est déjà tombé ou n'a jamais été lancé par ce script.
    try {
        process.kill(Number(readFileSync(PID_PATH, 'utf8')), 'SIGKILL');
    } catch (error) {
        if (error.code !== 'ENOENT' && error.code !== 'ESRCH') throw error;
    }
    await waitUntil(async () => !await isUp(), 30, 'The hub still answers on port 3000 after its kill.');
}

const commands = { start, crash, restart: async () => { await crash(); await start(); } };
const command = commands[process.argv[2] ?? ''];
if (command === undefined) {
    console.error('Usage: node scripts/e2e-hub.mjs start | crash | restart');
    process.exit(2);
}
await command();
