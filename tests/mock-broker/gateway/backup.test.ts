// @vitest-environment node
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createGateway } from '../../../src/mock-broker/gateway';
import {
    BackupProblem, diffByName, fromBase64, mergeByName, newBackupKey, nextRun, openBackup, scheduleProblem,
    sealBackup, sessionEnders, settingsChanges, toBase64, type BackupDoc, type BackupSchedule,
} from '../../../src/mock-broker/gateway/backup';
import { settingsFromBackup } from '../../../src/mock-broker/gateway/settings';
import { CONTRACT_DIR, contractSeed } from './helpers';
import { mockCode, stepOf } from '../../../src/mock-broker/gateway/authenticator';
import type { UserRec } from '../../../src/mock-broker/gateway/types';

/**
 * The fake gateway's Backup & Restore (src/mock-broker/gateway/backup.ts):
 * the file format against the shared vector the real gateway also opens
 * (go-web-proxy/backup_test.go TestBackup_SharedVector), every refusal, the
 * schedule arithmetic, and the routes. The answers both gateways must agree
 * on are in contract.test.ts.
 */
const PASS = 'a long passphrase';
/** The messaging connect settings of a settings file that holds none. */
const SDK_DEFAULTS = { connectRetries: 1, connectTimeoutSeconds: 10, reconnectRetries: 1, reconnectWaitSeconds: 3 };
const vector = JSON.parse(readFileSync(path.join(CONTRACT_DIR, 'backup.json'), 'utf-8'));
const NOW = new Date(Date.UTC(2026, 10, 9, 9, 0, 0)); // Monday 2026-11-09 09:00 UTC

afterEach(() => {
    vi.restoreAllMocks();
});

const enc = new TextEncoder();

/** A file sealed exactly as the gateway seals one, around any plaintext. */
async function sealRaw(plain: string, passphrase = PASS): Promise<string> {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 1000 }, base,
        { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    const head = new Uint8Array([0x53, 0x4d, 0x55, 0x53, 1, 4]);
    const nonce = crypto.getRandomValues(new Uint8Array(12));
    const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, additionalData: head }, key, enc.encode(plain)));
    const data = new Uint8Array([...head, ...nonce, ...sealed]);
    return JSON.stringify({ format: 'smu-backup', version: 1, kdf: { name: 'pbkdf2-sha256', iter: 1000, salt: toBase64(salt) }, data: toBase64(data) });
}

const settings = () => contractSeed().settings;
const user = (username: string, password: string, admin = false): UserRec =>
    ({ username, password, admin, mustChangePassword: false, operate: [], readOnly: [], modules: null });

function doc(over: Partial<BackupDoc> = {}): BackupDoc {
    return {
        created: '2026-11-09T02:00:00Z', gateway: 'demo',
        users: [{ ...user('admin', 'admin-password-1', true), mustChangePassword: true, modules: ['queue-browser'] }],
        connections: [{ broker: 'b1', hostname: 'host1', semp: { port: '1943', username: 'mon', password: 's' }, client: { port: '1443', msgVpns: [] } }],
        settings: settings(),
        ...over,
    };
}

async function problem(p: Promise<unknown>): Promise<[string, string]> {
    try {
        await p;
    } catch (e) {
        expect(e).toBeInstanceOf(BackupProblem);
        return [(e as BackupProblem).field, (e as BackupProblem).reason];
    }
    throw new Error('no refusal');
}

const NOT_BACKUP: [string, string] = ['file', 'This is not a Solace Message Utility backup file.'];
const DAMAGED: [string, string] = ['file', 'This backup file is damaged.'];
const WRONG: [string, string] = ['passphrase', 'The passphrase does not open this file, or the file is damaged.'];
const RULE: [string, string] = ['passphrase', 'The passphrase must be 12 to 128 characters.'];

describe('mock-broker/gateway/backup -- the file format', () => {
    it('opens the shared vector the real gateway opens', async () => {
        const d = await openBackup(vector.file, vector.passphrase);
        expect([d.created, d.gateway, d.users.map(u => u.username), d.connections.map(c => c.broker), d.settings.connModes])
            .toEqual([vector.expect.created, vector.expect.gateway, vector.expect.users, vector.expect.connections, vector.expect.connModes]);
        expect(d.settings).not.toHaveProperty('usersFile'); // removed keys are not settings
    });

    it('seals and opens a document, carrying every user and connection field', async () => {
        const original = doc();
        original.users.push({ ...user('held', 'held-password-1'), noForwarding: true });
        // An appliance behind a reverse proxy: its messaging answers on a host of its own, and each address has a URL path.
        original.connections.push({
            broker: 'ap1', hostname: 'mgmt1',
            semp: { port: '443', urlPath: '/semp/ap1', username: 'mon', password: 's' },
            client: { hostname: 'msg1', port: '443', urlPath: '/smf/ap1', msgVpns: [] },
        });
        const file = await sealBackup(await newBackupKey(PASS, 1000), original);
        expect(file).not.toContain('admin-password-1');
        expect(JSON.parse(file).kdf).toEqual({ name: 'pbkdf2-sha256', iter: 1000, salt: expect.any(String) });
        expect(await openBackup(file, PASS)).toEqual(original);
    });

    it('refuses a new key for a passphrase outside the password length', async () => {
        expect(await problem(newBackupKey('short', 1000))).toEqual(RULE);
    });

    it('refuses what is not a backup, or not one it reads', async () => {
        const good = JSON.parse(await sealBackup(await newBackupKey(PASS, 1000), doc()));
        const edit = (f: (e: any) => void) => {
            const e = JSON.parse(JSON.stringify(good));
            f(e);
            return JSON.stringify(e);
        };
        const cases: [string, string, [string, string]][] = [
            ['not JSON', 'users: []', NOT_BACKUP],
            ['an unknown key', edit(e => { e.extra = 1; }), NOT_BACKUP],
            ['a mistyped key', edit(e => { e.version = '1'; }), NOT_BACKUP],
            ['another format', edit(e => { e.format = 'zip'; }), NOT_BACKUP],
            ['another kdf', edit(e => { e.kdf.name = 'scrypt'; }), DAMAGED],
            ['no iterations', edit(e => { e.kdf.iter = 0; }), DAMAGED],
            ['too many iterations', edit(e => { e.kdf.iter = 10_000_001; }), DAMAGED],
            ['a salt that is not base64', edit(e => { e.kdf.salt = '!'; }), DAMAGED],
            ['a short salt', edit(e => { e.kdf.salt = 'AAAA'; }), DAMAGED],
            ['data that is not base64', edit(e => { e.data = 'AAA'; }), DAMAGED],
            ['data shorter than the header', edit(e => { e.data = 'U01VUw=='; }), DAMAGED],
            ['a store file\'s header', edit(e => { e.data = toBase64(new Uint8Array([0x53, 0x4d, 0x55, 0x53, 1, 1, 0, 0])); }), DAMAGED],
            ['a passphrase outside the rule', JSON.stringify(good), RULE],
        ];
        for (const [name, file, want] of cases) {
            const pass = want === RULE ? 'short' : PASS;
            expect([name, ...(await problem(openBackup(file, pass)))]).toEqual([name, ...want]);
        }
        expect(await problem(openBackup(edit(e => { e.version = 2; }), PASS)))
            .toEqual(['file', 'This backup has format version 2, which this gateway does not read.']);
        expect(await problem(openBackup(JSON.stringify(good), 'not the passphrase'))).toEqual(WRONG);
    });

    it('refuses content the gateway would not have written, reads ports written as numbers, and drops a record\'s rev', async () => {
        for (const plain of ['{"version":2}', '{"version":1,"extra":true}', 'not JSON', '{"version":1,"settings":[]}']) {
            expect(await problem(openBackup(await sealRaw(plain), PASS))).toEqual(DAMAGED);
        }
        const d = await openBackup(await sealRaw(JSON.stringify({
            version: 1,
            'msg-utility-connections': [{ broker: 'b9', hostname: 'h', semp: { port: 1943 }, client: { port: '1443', msgVpns: [{ name: 'v' }] }, rev: 7 }],
            'msg-utility-users': [{ username: 'u', password: 'p', 'read-only': [{ brokers: 'b', msgVpns: 'v', queues: 'q' }], modules: null, rev: 3 }],
            settings: { version: 1, appDir: '/old', usersFile: '/old/u.yaml', connectionsFile: '/old/c.yaml', connModes: 'both' },
        })), PASS);
        expect(d.connections[0]).toEqual({ broker: 'b9', hostname: 'h', semp: { port: '1943', username: '', password: '' }, client: { port: '1443', msgVpns: [{ name: 'v', username: '', password: '' }] } });
        expect(d.users[0]).toEqual({ ...user('u', 'p'), readOnly: [{ brokers: 'b', msgVpns: 'v', queues: 'q' }] });
        expect([d.created, d.gateway, d.settings.connModes, d.settings.hosted]).toEqual(['', '', 'both', true]);   // hosted: the default's
        expect(d.settings).not.toHaveProperty('connectionsFile');
    });

    it('reads base64 as the gateway does: padded, nothing else', () => {
        expect(fromBase64('AAAA')).toEqual(new Uint8Array([0, 0, 0]));
        expect(fromBase64('AA==')).toEqual(new Uint8Array([0]));
        expect(fromBase64('AA')).toBeNull();
        expect(fromBase64('AA AA')).toBeNull();
        expect(toBase64(new Uint8Array(70_000)).length).toBe(93_336);
    });

    it('decodes settings onto the default file: a missing key reads as its default, mistyped ones are refused', () => {
        expect(settingsFromBackup(undefined).connModes).toBe('direct');
        expect(settingsFromBackup({ tls: null }).tls).toEqual({ insecureSkipVerify: false, standardRoots: true });
        expect(settingsFromBackup(null).session).toEqual({ idleMinutes: 10, absoluteMinutes: 30, connectsPerMinute: 20, ...SDK_DEFAULTS });
        expect(settingsFromBackup({ session: { idleMinutes: 5 } }).session).toEqual({ idleMinutes: 5, absoluteMinutes: 30, connectsPerMinute: 20, ...SDK_DEFAULTS });
        expect(settingsFromBackup(null).modules).toEqual({ offered: ['queue-browser', 'queue-copy', 'queue-subscription-explorer', 'queue-monitor'], userDefault: 'all' });
        expect(() => settingsFromBackup({ hosted: 'yes' })).toThrow();
    });

    it('reads a backup without the sign-in limits and the connect limit as their defaults, and keeps the keys it holds', () => {
        const { login, session, ...rest } = settings();
        const { perClient, clientMaxFailures, resetMinutes, passwordMinLength, twoFactorMinutes, ...kept } = login;
        expect([perClient, clientMaxFailures, resetMinutes, passwordMinLength, twoFactorMinutes]).toEqual([true, 10, 15, 12, 10]);
        const from = settingsFromBackup({ ...rest, login: { ...kept, maxFailures: 3 }, session: { idleMinutes: session.idleMinutes, absoluteMinutes: session.absoluteMinutes } });
        expect(from.login).toEqual({ ...login, maxFailures: 3 });
        expect(from.session).toEqual(session);
    });

    it('drops the three TLS paths a backup holds, whatever their case', () => {
        const old = { ...settings(), tls: { certFile: '/old/tls.crt', KeyFile: '/old/tls.key', trustdir: '/old/trust', insecureSkipVerify: true } };
        expect(settingsFromBackup(old).tls).toEqual({ insecureSkipVerify: true, standardRoots: true });
        expect(settingsFromBackup({ TLS: { certFile: '/x' } }).tls).toEqual({ insecureSkipVerify: false, standardRoots: true });
        expect(() => settingsFromBackup({ tls: { certfile2: '/x' } })).toThrow();
        expect(() => settingsFromBackup({ tls: 'file' })).toThrow();
        expect(() => settingsFromBackup({ tls: ['/x'] })).toThrow();
    });

    it('opens a backup with no audit section, with both audit keys off and onFailure continue', () => {
        const { audit, ...old } = settings();
        expect(audit).toEqual({ stdout: false, access: false, onFailure: 'continue' });
        expect(settingsFromBackup(old).audit).toEqual({ stdout: false, access: false, onFailure: 'continue' });
        expect(settingsFromBackup({ ...old, audit: { stdout: true } }).audit).toEqual({ stdout: true, access: false, onFailure: 'continue' });
    });
});

describe('mock-broker/gateway/backup -- import planning', () => {
    const canon = (u: UserRec) => JSON.stringify(u);

    it('diffs, merges and lists the sessions an import ends', () => {
        const cur = [user('admin', 'a', true), user('ops', 'o'), user('gone', 'g')];
        const file = [user('admin', 'a', false), user('ops', 'o'), user('new', 'n')];
        expect(diffByName(cur, file, u => u.username, canon)).toEqual({ added: ['new'], changed: ['admin'], removed: ['gone'] });
        expect(mergeByName(cur, file, u => u.username).map(u => u.username)).toEqual(['admin', 'ops', 'gone', 'new']);
        expect(sessionEnders(cur, file)).toEqual(['admin', 'gone']);
        expect(sessionEnders(cur, [user('admin', 'a2', true), ...cur.slice(1)])).toEqual(['admin']);
        // Forwarding turned off is a change, and ends no session.
        const held = [cur[0], { ...cur[1], noForwarding: true as const }, cur[2]];
        expect([diffByName(cur, held, u => u.username, canon).changed, sessionEnders(cur, held)]).toEqual([['ops'], []]);
    });

    it('names the settings an import changes, dotted and sorted', () => {
        const cur = settings();
        const next = { ...cur, logLevel: 'info', tls: { ...cur.tls, insecureSkipVerify: !cur.tls.insecureSkipVerify }, access: { allow: ['10.0.0.0/8'], trustedProxies: [] } };
        expect(settingsChanges(cur, next)).toEqual(['access.allow', 'logLevel', 'tls.insecureSkipVerify']);
    });
});

describe('mock-broker/gateway/backup -- the schedule', () => {
    const s = (over: Partial<BackupSchedule>): BackupSchedule => ({ kind: 'daily', minute: 0, hour: 0, weekday: 0, day: 0, ...over });

    it("refuses what the gateway's schedule check refuses, with its reasons", () => {
        expect(scheduleProblem(s({ kind: 'yearly' }))).toBe('Choose hourly, daily, weekly or monthly.');
        expect(scheduleProblem(s({ minute: 60 }))).toBe('The minute must be 0 to 59.');
        expect(scheduleProblem(s({ minute: -1 }))).toBe('The minute must be 0 to 59.');
        expect(scheduleProblem(s({ hour: 24 }))).toContain('The hour must be 0 to 23');
        expect(scheduleProblem(s({ hour: -1 }))).toContain('The hour must be 0 to 23');
        expect(scheduleProblem(s({ kind: 'hourly', hour: 1 }))).toContain('an hourly schedule takes none');
        expect(scheduleProblem(s({ kind: 'weekly', weekday: 7 }))).toContain('The day of the week');
        expect(scheduleProblem(s({ weekday: -1 }))).toContain('The day of the week');
        expect(scheduleProblem(s({ weekday: 1 }))).toContain('only a weekly schedule takes one');
        expect(scheduleProblem(s({ kind: 'monthly' }))).toContain('The day of the month');
        expect(scheduleProblem(s({ kind: 'monthly', day: 32 }))).toContain('The day of the month');
        expect(scheduleProblem(s({ kind: 'monthly', day: -1 }))).toContain('The day of the month');
        expect(scheduleProblem(s({ day: 3 }))).toContain('only a monthly schedule takes one');
        expect(scheduleProblem(s({ kind: 'monthly', day: 31, hour: 23, minute: 59 }))).toBeNull();
    });

    it('finds the next run as the gateway does', () => {
        const at = (iso: string) => new Date(iso);
        const cases: [string, Partial<BackupSchedule>, string][] = [
            ['2026-11-09T09:10:00Z', { kind: 'hourly', minute: 30 }, '2026-11-09T09:30:00.000Z'],
            ['2026-11-09T09:30:00Z', { kind: 'hourly', minute: 30 }, '2026-11-09T10:30:00.000Z'],
            ['2026-11-09T01:00:00Z', { kind: 'daily', hour: 2 }, '2026-11-09T02:00:00.000Z'],
            ['2026-12-31T23:59:00Z', { kind: 'daily', minute: 30 }, '2027-01-01T00:30:00.000Z'],
            ['2026-11-09T09:00:00Z', { kind: 'weekly', weekday: 1, hour: 10 }, '2026-11-09T10:00:00.000Z'],
            ['2026-11-09T11:00:00Z', { kind: 'weekly', weekday: 1, hour: 10 }, '2026-11-16T10:00:00.000Z'],
            ['2026-11-09T11:00:00Z', { kind: 'weekly', weekday: 0, hour: 3 }, '2026-11-15T03:00:00.000Z'],
            ['2026-11-09T11:00:00Z', { kind: 'monthly', day: 15, hour: 2 }, '2026-11-15T02:00:00.000Z'],
            ['2026-12-20T00:00:00Z', { kind: 'monthly', day: 1 }, '2027-01-01T00:00:00.000Z'],
            ['2027-02-01T00:00:00Z', { kind: 'monthly', day: 31, hour: 2 }, '2027-02-28T02:00:00.000Z'],
            ['2028-02-01T00:00:00Z', { kind: 'monthly', day: 30 }, '2028-02-29T00:00:00.000Z'],
        ];
        for (const [now, over, want] of cases) expect([now, nextRun(at(now), s(over)).toISOString()]).toEqual([now, want]);
    });
});

describe('mock-broker/gateway/backup -- the routes', () => {
    let clock = NOW;
    const gateway = () => {
        clock = NOW;
        return createGateway({ seed: contractSeed(), backupIter: 1000, now: () => clock });
    };
    type Gw = ReturnType<typeof gateway>;
    /** `p` may end in `?query`, as a delete's `?rev=N` does. */
    const call = async (gw: Gw, method: string, p: string, body?: unknown, as = 'admin') => {
        const [path, query = ''] = p.split('?');
        const res = await gw.handle({ method, path, query, body: body === undefined ? '' : JSON.stringify(body), session: gw.openSession(as, false) });
        return { status: res.status, json: res.json as any };
    };
    const daily = { kind: 'daily', minute: 0, hour: 2, weekday: 0, day: 0 };

    it('keeps a schedule, runs it, names each file by the clock and keeps the newest', async () => {
        const gw = gateway();
        expect((await call(gw, 'POST', '/managed/backup/run')).status).toBe(404);
        expect((await call(gw, 'DELETE', '/managed/backup/schedule?rev=1')).status).toBe(404);
        expect(await call(gw, 'PUT', '/managed/backup/schedule', { ...daily, keep: 2, passphrase: PASS, rev: 0 })).toEqual({ status: 200, json: { rev: 1 } });
        expect((await call(gw, 'GET', '/managed/backup')).json).toEqual({
            schedule: { ...daily, keep: 2, rev: 1 }, nextRun: '2026-11-10T02:00:00Z', lastRun: null, dirProblem: '', files: [],
        });
        for (const minute of [0, 1, 2]) {
            clock = new Date(Date.UTC(2026, 10, 9, 9, minute));
            expect((await call(gw, 'POST', '/managed/backup/run')).json).toEqual({ file: `smu-backup-20261109T09${String(minute).padStart(2, '0')}00Z.json` });
        }
        const st = (await call(gw, 'GET', '/managed/backup')).json;
        expect(st.files.map((f: any) => [f.name, f.created])).toEqual([
            ['smu-backup-20261109T090200Z.json', '2026-11-09T09:02:00Z'],
            ['smu-backup-20261109T090100Z.json', '2026-11-09T09:01:00Z'],
        ]);
        expect(st.files[0].size).toBeGreaterThan(100);
        expect(st.lastRun).toEqual({ at: '2026-11-09T09:02:00Z', file: 'smu-backup-20261109T090200Z.json', error: '' });

        // The same second again.
        const again = await call(gw, 'POST', '/managed/backup/run');
        expect(again).toEqual({ status: 409, json: { error: 'backup_unavailable', reason: '/backup/smu-backup-20261109T090200Z.json already exists; wait a second and run it again' } });
        expect((await call(gw, 'GET', '/managed/backup')).json.lastRun.error).toContain('already exists');

        // An edit keeps the key: the files it writes open with the first passphrase.
        expect(await call(gw, 'PUT', '/managed/backup/schedule', { ...daily, keep: 5, passphrase: '', rev: 1 })).toEqual({ status: 200, json: { rev: 2 } });
        clock = new Date(Date.UTC(2026, 10, 9, 10));
        await call(gw, 'POST', '/managed/backup/run');
        const preview = await call(gw, 'POST', '/managed/backup/preview', { backup: 'smu-backup-20261109T100000Z.json', passphrase: PASS });
        expect(preview.status).toBe(200);

        expect((await call(gw, 'DELETE', '/managed/backup/schedule?rev=2')).status).toBe(204);
        expect((await call(gw, 'GET', '/managed/backup')).json.schedule).toBeNull();
    });

    it('downloads a saved backup as written, and nothing it did not write', async () => {
        const gw = gateway();
        const name = 'smu-backup-20261109T090000Z.json';
        for (const p of [name, 'users.yaml', '..%2Fusers.yaml']) {
            expect(await call(gw, 'GET', `/managed/backup/files/${p}`)).toEqual({ status: 404, json: { error: 'not_found' } });
        }
        await call(gw, 'PUT', '/managed/backup/schedule', { ...daily, keep: 2, passphrase: PASS, rev: 0 });
        await call(gw, 'POST', '/managed/backup/run');
        const got = await call(gw, 'GET', `/managed/backup/files/${name}`);
        expect([got.status, got.json.filename, gw.snapshot().backups?.files[0]]).toEqual([200, name, [name, got.json.content]]);
        expect((await openBackup(got.json.content, PASS)).created).toBe('2026-11-09T09:00:00Z');
        expect((await call(gw, 'GET', `/managed/backup/files/${name}`, undefined, 'viewer')).status).toBe(403);
    });

    it('refuses a schedule as the gateway does', async () => {
        const gw = gateway();
        const put = (body: object) => call(gw, 'PUT', '/managed/backup/schedule', { rev: 0, ...body });
        expect((await put({ ...daily, kind: 'yearly', keep: 1, passphrase: PASS })).json.field).toBe('schedule');
        expect((await put({ ...daily, keep: 0, passphrase: PASS })).json.field).toBe('keep');
        expect((await put({ ...daily, keep: 366, passphrase: PASS })).json.field).toBe('keep');
        expect((await put({ ...daily, keep: 1 })).json).toEqual({ error: 'invalid', field: 'passphrase', reason: 'A new schedule needs a passphrase.' });
        expect((await put({ ...daily, keep: 1, passphrase: 'short' })).json.reason).toBe(RULE[1]);
        expect((await put({ ...daily, keep: 1, extra: 1 })).status).toBe(400);
    });

    it('exports a file the next import opens, and refuses a short passphrase', async () => {
        const gw = gateway();
        expect((await call(gw, 'POST', '/managed/backup/export', { passphrase: 'short' })).json.reason).toBe(RULE[1]);
        const ex = await call(gw, 'POST', '/managed/backup/export', { passphrase: PASS });
        expect(ex.json.filename).toBe('smu-backup-20261109T090000Z.json');
        const d = await openBackup(ex.json.content, PASS);
        expect([d.created, d.gateway, d.users.map(u => u.username), d.settings.tls])
            .toEqual(['2026-11-09T09:00:00Z', 'demo', ['admin', 'viewer', 'operator'], { insecureSkipVerify: false, standardRoots: true }]);
        expect(d.settings.logLevel).toBe('warn');
    });

    it('keeps the passphrase rule at 12 to 128 whatever login.passwordMinLength says', async () => {
        const gw = gateway();
        expect(gw.settings.save({ login: { passwordMinLength: 40 } }, gw.settings.rev()).ok).toBe(true);
        const twelve = 'twelve-chars';
        const ex = await call(gw, 'POST', '/managed/backup/export', { passphrase: twelve });
        expect(ex.status).toBe(200);
        expect((await openBackup(ex.json.content, twelve)).settings.login.passwordMinLength).toBe(40);
        expect((await call(gw, 'POST', '/managed/backup/export', { passphrase: 'eleven-char' })).json.reason).toBe(RULE[1]);
    });

    describe('import', () => {
        async function file(gw: Gw, edit: (d: BackupDoc) => void = () => {}): Promise<string> {
            const d = await openBackup((await call(gw, 'POST', '/managed/backup/export', { passphrase: PASS })).json.content, PASS);
            edit(d);
            return sealBackup(await newBackupKey(PASS, 1000), d);
        }
        /** The basis a preview would return now: the versions the import is checked against. */
        const basisOf = (gw: Gw) => ({ ...gw.store.seqs(), settings: gw.settings.rev() });
        const imp = (gw: Gw, f: string, users: string, connections: string, s: string, basis: object = basisOf(gw)) =>
            call(gw, 'POST', '/managed/backup/import', { file: f, passphrase: PASS, users, connections, settings: s, basis });

        it('brings in an appliance\'s messaging hostname: the preview names the connection as changed, and the list shows it after', async () => {
            const gw = gateway();
            const f = await file(gw, d => { d.connections[0].client.hostname = 'msg1'; });
            const preview = await call(gw, 'POST', '/managed/backup/preview', { file: f, passphrase: PASS });
            expect(preview.json.connections).toEqual({ added: [], changed: [gw.store.listConnections()[0].broker], removed: [] });
            expect((await imp(gw, f, 'skip', 'replace', 'skip')).json).toEqual({ signedOut: false });
            expect(gw.store.listConnections()[0].client.hostname).toBe('msg1');
        });

        it('brings in a connection\'s URL paths: either one makes the connection changed, and the list shows both after', async () => {
            const gw = gateway();
            const broker = gw.store.listConnections()[0].broker;
            for (const part of ['semp', 'client'] as const) {
                const one = await file(gw, d => { d.connections[0][part].urlPath = '/proxy/a'; });
                expect((await call(gw, 'POST', '/managed/backup/preview', { file: one, passphrase: PASS })).json.connections)
                    .toEqual({ added: [], changed: [broker], removed: [] });
            }
            const f = await file(gw, d => {
                d.connections[0].semp.urlPath = '/semp/a';
                d.connections[0].client.urlPath = '/smf/a';
            });
            expect((await imp(gw, f, 'skip', 'replace', 'skip')).json).toEqual({ signedOut: false });
            const listed = gw.store.listConnections()[0];
            expect([listed.semp.urlPath, listed.client.urlPath]).toEqual(['/semp/a', '/smf/a']);
        });

        it('refuses a backup whose connection holds a URL path the gateway cannot use', async () => {
            const gw = gateway();
            const f = await file(gw, d => { d.connections[0].semp.urlPath = '/a/../b'; });
            const res = await imp(gw, f, 'skip', 'replace', 'skip');
            expect(res.status).toBe(422);
            expect(res.json.reason).toContain('semp.urlPath "/a/../b" must be blank, or a path such as /proxy/broker1');
        });

        it('refuses a missing source, a missing saved backup and a file it cannot open', async () => {
            const gw = gateway();
            const f = await file(gw);
            expect((await imp(gw, '', 'merge', 'skip', 'skip')).json.field).toBe('file');
            expect((await call(gw, 'POST', '/managed/backup/import', { file: f, backup: 'x', passphrase: PASS, users: 'merge', connections: 'skip', settings: 'skip', basis: basisOf(gw) })).json.field).toBe('file');
            expect((await call(gw, 'POST', '/managed/backup/preview', { backup: 'smu-backup-20261109T090000Z.json', passphrase: PASS })).json)
                .toEqual({ error: 'invalid', field: 'backup', reason: 'There is no backup named "smu-backup-20261109T090000Z.json".' });
            expect((await call(gw, 'POST', '/managed/backup/preview', { file: 'x', passphrase: PASS })).json.reason).toBe(NOT_BACKUP[1]);
        });

        it('refuses a result with no administrator, or users or connections the gateway would not keep', async () => {
            const gw = gateway();
            expect((await imp(gw, await file(gw, d => { d.users = d.users.filter(u => !u.admin); }), 'replace', 'skip', 'skip')).json).toEqual({ error: 'last_admin' });
            const usersWith = async (edit: (us: UserRec[]) => void) =>
                (await imp(gw, await file(gw, d => edit(d.users)), 'replace', 'skip', 'skip')).json;
            expect((await usersWith(us => { us[1].username = 'not valid!'; })).reason).toMatch(/^The backup's users cannot be imported: user 2: username/);
            expect((await usersWith(us => { us[1].username = 'admin'; })).reason).toContain('appears more than once');
            expect((await usersWith(us => { us[1].password = ''; })).reason).toContain('has no password');
            expect((await usersWith(us => { us[1].modules = ['nope']; })).reason).toContain('user "viewer"');
            const connsWith = async (edit: (d: BackupDoc) => void) => (await imp(gw, await file(gw, edit), 'skip', 'replace', 'skip')).json;
            expect((await connsWith(d => { d.connections[0].hostname = 'http://x'; })).reason).toMatch(/^The backup's connections cannot be imported: connection 1:/);
            expect((await connsWith(d => { d.connections[1].broker = 'b1'; })).reason).toContain('broker "b1" appears more than once');
            // A merge checks the result of merging, so a file's bad connection or user is refused as a replace refuses it.
            const mergedConns = async (edit: (d: BackupDoc) => void) => (await imp(gw, await file(gw, edit), 'skip', 'merge', 'skip')).json;
            expect((await mergedConns(d => { d.connections[0].hostname = 'http://x'; })).reason).toMatch(/^The backup's connections cannot be imported: connection 1:/);
            const mergedUsers = (await imp(gw, await file(gw, d => { d.users[1].username = 'not valid!'; }), 'merge', 'skip', 'skip')).json;
            expect(mergedUsers.reason).toMatch(/^The backup's users cannot be imported: user \d+: username/);
            // A section the import skips is not checked, and nothing it holds is written.
            const skipped = await imp(gw, await file(gw, d => { d.users[1].username = 'not valid!'; d.connections[0].hostname = 'http://x'; }), 'skip', 'skip', 'replace');
            expect(skipped.json).toEqual({ signedOut: false });
            expect([gw.store.listUsers().map(u => u.username), gw.store.listConnections()[0].hostname])
                .toEqual([['admin', 'viewer', 'operator'], 'host1']);
            // Settings are refused as a save is, and nothing else is written.
            const lockOut = await imp(gw, await file(gw, d => { d.settings.access.allow = ['10.0.0.0/8']; d.users = d.users.slice(0, 1); }), 'replace', 'skip', 'replace');
            expect(lockOut.json.error).toBe('would_lock_out');
            expect(lockOut.json.field).toBe('access.allow');
            const direct = await imp(gw, await file(gw, d => { d.settings.connModes = 'direct'; }), 'skip', 'skip', 'replace');
            expect([direct.json.error, direct.json.field]).toEqual(['invalid', 'connModes']);
            gw.faults.changedOnDisk = true;
            expect((await imp(gw, await file(gw), 'skip', 'skip', 'replace')).json).toEqual({ error: 'config_changed_on_disk' });
            expect(gw.store.listUsers().map(u => u.username)).toEqual(['admin', 'viewer', 'operator']);
        });

        it('replaces and merges, ends the sessions of changed users, and applies the settings', async () => {
            const gw = gateway();
            const viewer = gw.openSession('viewer', false);
            const operator = gw.openSession('operator', false);
            const f = await file(gw, d => {
                d.users = d.users.filter(u => u.username !== 'operator');
                d.users[1].password = 'viewer password two';
                d.connections = d.connections.slice(0, 1);
                d.settings.logLevel = 'info';
            });
            expect((await imp(gw, f, 'merge', 'replace', 'replace')).json).toEqual({ signedOut: false });
            expect(gw.sessions.get(viewer)).toBeNull();
            expect(gw.sessions.get(operator)).not.toBeNull(); // merge keeps the operator
            expect(gw.store.listConnections().map(c => c.broker)).toEqual(['b1']);
            expect(gw.settings.current().logLevel).toBe('info');
            expect(gw.signIn('viewer', 'viewer password two').ok).toBe(true);

            expect((await imp(gw, f, 'replace', 'merge', 'skip')).json).toEqual({ signedOut: false });
            expect(gw.sessions.get(operator)).toBeNull();
            expect(gw.store.listUsers().map(u => u.username)).toEqual(['admin', 'viewer']);

            const own = await file(gw, d => { d.users[0].password = 'admin password two'; });
            expect((await imp(gw, own, 'merge', 'skip', 'skip')).json.signedOut).toBe(true);
        });

        it('applies tls.insecureSkipVerify at once', async () => {
            const gw = gateway();
            const f = await file(gw, d => { d.settings.tls.insecureSkipVerify = true; });
            expect((await imp(gw, f, 'skip', 'skip', 'replace')).json).toEqual({ signedOut: false });
            expect(gw.settings.current().tls.insecureSkipVerify).toBe(true);
        });
    });

    it('carries the backup directory and the last run across a reload, but not the schedule', async () => {
        const gw = gateway();
        await call(gw, 'PUT', '/managed/backup/schedule', { ...daily, keep: 3, passphrase: PASS, rev: 0 });
        await call(gw, 'POST', '/managed/backup/run');
        const snap = gw.snapshot();
        const next = gateway();
        next.restore(snap);
        const st = (await call(next, 'GET', '/managed/backup')).json;
        expect([st.files.length, st.lastRun.file, st.schedule]).toEqual([1, 'smu-backup-20261109T090000Z.json', null]);
        // A snapshot with no backups section restores the rest.
        const old = { ...snap };
        delete old.backups;
        const third = gateway();
        third.restore(old);
        expect((await call(third, 'GET', '/managed/backup')).json.files).toEqual([]);
    });
});

describe('mock-broker/gateway/backup -- two-factor', () => {
    const totp = { secret: 'JBSWY3DPEHPK3PXP'.repeat(2), recovery: ['a'.repeat(64), 'b'.repeat(64)] };
    const withTotp = (name: string, t: unknown) => JSON.stringify({
        version: 1,
        'msg-utility-users': [{ username: name, password: 'p', admin: true, totp: t }],
        settings: { version: 1 },
    });

    it('seals a user\'s secret and recovery hashes in the file, and opens them again', async () => {
        const original = doc({ users: [{ ...user('admin', 'admin-password-1', true), totp }, user('viewer', 'viewer-password-1')] });
        const file = await sealBackup(await newBackupKey(PASS, 1000), original);
        expect(file).not.toContain(totp.secret);
        expect(await openBackup(file, PASS)).toEqual(original);
    });

    it('reads a user with no totp, or a null one, as having none', async () => {
        for (const t of [undefined, null]) {
            const d = await openBackup(await sealRaw(withTotp('u', t)), PASS);
            expect(d.users[0]).not.toHaveProperty('totp');
        }
    });

    it('refuses what the store\'s load check refuses: a secret not of 32 base32 characters, a recovery entry not of 64 lower-case hex, any other field', async () => {
        const bad: [string, unknown][] = [
            ['a short secret', { ...totp, secret: totp.secret.slice(1) }],
            ['a lower-case secret', { ...totp, secret: totp.secret.toLowerCase() }],
            ['a secret outside the alphabet', { ...totp, secret: '1'.repeat(32) }],
            ['a short recovery hash', { ...totp, recovery: ['a'.repeat(63)] }],
            ['an upper-case recovery hash', { ...totp, recovery: ['A'.repeat(64)] }],
            ['an unknown field', { ...totp, extra: 1 }],
            ['a mistyped record', 'secret'],
            ['a mistyped secret', { ...totp, secret: 7 }],
        ];
        for (const [name, t] of bad) {
            expect([name, ...(await problem(openBackup(await sealRaw(withTotp('u', t)), PASS)))]).toEqual([name, ...DAMAGED]);
        }
        expect((await openBackup(await sealRaw(withTotp('u', { secret: totp.secret })), PASS)).users[0].totp).toEqual({ secret: totp.secret, recovery: [] });
    });

    it('lists the user whose two-factor was added, removed or replaced as an end of sessions, and not one whose recovery codes were used', () => {
        const plain = user('ops', 'o');
        const armed = { ...plain, totp };
        expect(sessionEnders([plain], [armed])).toEqual(['ops']);
        expect(sessionEnders([armed], [plain])).toEqual(['ops']);
        expect(sessionEnders([armed], [{ ...plain, totp: { ...totp, secret: 'A'.repeat(32) } }])).toEqual(['ops']);
        expect(sessionEnders([armed], [{ ...plain, totp: { ...totp, recovery: totp.recovery.slice(1) } }])).toEqual([]);
        expect(sessionEnders([plain], [plain])).toEqual([]);
    });

    describe('through the routes', () => {
        const clock = NOW;
        const gateway = () => createGateway({ seed: contractSeed(), backupIter: 1000, now: () => clock });
        type Gw = ReturnType<typeof gateway>;
        const call = async (gw: Gw, p: string, body: unknown) => {
            const res = await gw.handle({ method: 'POST', path: p, query: '', body: JSON.stringify(body), session: gw.openSession('admin', false) });
            return { status: res.status, json: res.json as any };
        };
        const arm = (gw: Gw, name: string) => gw.store.setTotp(name, totp, gw.store.findUser(name)!.password);
        const exportFile = async (gw: Gw) => (await call(gw, '/managed/backup/export', { passphrase: PASS })).json.content as string;
        const basisOf = (gw: Gw) => ({ ...gw.store.seqs(), settings: gw.settings.rev() });

        it('exports a user\'s two-factor, and previews a user that differs only by it as changed', async () => {
            const gw = gateway();
            expect(arm(gw, 'viewer')).toBe('ok');
            const file = await exportFile(gw);
            expect((await openBackup(file, PASS)).users.find(u => u.username === 'viewer')!.totp).toEqual(totp);

            gw.store.clearTotp('viewer');
            const preview = await call(gw, '/managed/backup/preview', { file, passphrase: PASS });
            expect(preview.json.users).toEqual({ added: [], changed: ['viewer'], removed: [] });
            expect(preview.json.signsOutCaller).toEqual({ replace: false, merge: false });
        });

        it('restores it on import, and ends the sessions of a user whose two-factor changed', async () => {
            const gw = gateway();
            arm(gw, 'viewer');
            const file = await exportFile(gw);
            gw.store.clearTotp('viewer');
            const session = gw.openSession('viewer', false);
            const operator = gw.openSession('operator', false);

            const res = await call(gw, '/managed/backup/import', { file, passphrase: PASS, users: 'replace', connections: 'skip', settings: 'skip', basis: basisOf(gw) });
            expect(res.json).toEqual({ signedOut: false });
            expect(gw.store.totpOf('viewer')).toEqual(totp);
            expect(gw.sessions.get(session)).toBeNull();
            expect(gw.sessions.get(operator)).not.toBeNull();
        });

        it('forgets the accepted code steps of each user it signs out, and only theirs', async () => {
            const gw = gateway();
            const pw = (name: string) => gw.store.findUser(name)!.password;
            arm(gw, 'operator');
            const file = await exportFile(gw);   // operator with two-factor, viewer without
            arm(gw, 'viewer');
            gw.settings.save({ login: { twoFactor: 'optional' } }, gw.settings.rev());
            const code = mockCode(totp.secret, stepOf(clock.getTime()));
            for (const name of ['viewer', 'operator']) {
                expect(gw.signIn(name, pw(name))).toEqual({ ok: true, step: 'code' });
                expect(gw.submitCode(code)).toMatchObject({ ok: true });
            }

            await call(gw, '/managed/backup/import', { file, passphrase: PASS, users: 'replace', connections: 'skip', settings: 'skip', basis: basisOf(gw) });
            // viewer's two-factor changed, so its sessions ended and its steps are forgotten;
            // operator's did not, and the code it used is still a replay.
            expect(gw.snapshot().lastSteps!.map(([user]) => user)).toEqual(['operator']);
            arm(gw, 'viewer');
            expect(gw.signIn('viewer', pw('viewer'))).toEqual({ ok: true, step: 'code' });
            expect(gw.submitCode(code)).toMatchObject({ ok: true });
            expect(gw.signIn('operator', pw('operator'))).toEqual({ ok: true, step: 'code' });
            expect(gw.submitCode(code)).toEqual({ ok: false, error: 'The code is not correct.' });
        });

        it('removes it on import when the file has none', async () => {
            const gw = gateway();
            const file = await exportFile(gw);
            arm(gw, 'viewer');
            const session = gw.openSession('viewer', false);
            const res = await call(gw, '/managed/backup/import', { file, passphrase: PASS, users: 'replace', connections: 'skip', settings: 'skip', basis: basisOf(gw) });
            expect(res.status).toBe(200);
            expect(gw.store.totpOf('viewer')).toBeUndefined();
            expect(gw.sessions.get(session)).toBeNull();
        });
    });
});
