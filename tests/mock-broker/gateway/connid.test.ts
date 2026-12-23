// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createGateway, type Gateway } from '../../../src/mock-broker/gateway';
import { connSegment, createConnIds, parseConnSegment } from '../../../src/mock-broker/gateway/connid';
import { parseRelayPath } from '../../../src/mock-broker/gateway/relay';
import { createSessions } from '../../../src/mock-broker/gateway/sessions';
import { buildSolaceSdk } from '../../../src/mock-broker/sdk';
import { setSocketGate } from '../../../src/mock-broker/sdk/session';
import { SessionEventCode } from '../../../src/mock-broker/sdk/enums';
import { createMessage, createTopicDestination } from '../../../src/mock-broker/sdk/message';
import { getQueue } from '../../../src/mock-broker/broker/store';
import { resetScenario, scenario, setBrokers } from '../../../src/mock-broker/fixtures';
import { contractSeed, seedContractBrokers } from './helpers';

/**
 * Connection ids and renames in the fake gateway
 * (src/mock-broker/gateway/connid.ts): what the contract cases do not reach,
 * which is the open SMF sockets, the demo broker's data behind a renamed
 * connection, the ids over an import and over a page reload.
 */
const ID1 = '0000000000000001';
const UP = String(SessionEventCode.UP_NOTICE);
const FAILED = String(SessionEventCode.CONNECT_FAILED_ERROR);
const DOWN = String(SessionEventCode.DISCONNECTED);

/** An access row for the VPN v1 of the broker called b1. */
const ROW = { brokers: 'b1', msgVpns: 'v1', queues: '*' };

let gw: Gateway;

beforeEach(() => {
    resetScenario();
    scenario.latencyMs = 0;
    seedContractBrokers();
    gw = createGateway({ seed: contractSeed() });
    setSocketGate(gw.sockets.gate);
});

afterEach(() => {
    setSocketGate(null);
    setBrokers({});
});

async function call(sid: string, method: string, path: string, body?: unknown, on: Gateway = gw): Promise<{ status: number; json?: any }> {
    const [p, query = ''] = path.split('?');
    return on.handle({ method, path: p, query, body: body === undefined ? '' : JSON.stringify(body), session: sid });
}

const admin = (method: string, path: string, body?: unknown) => call(gw.openSession('admin', false), method, path, body);

/** b1's record as the form sends it, at rev 1. */
const b1 = (over: object = {}) => ({
    rev: 1, hostname: 'host1', semp: { port: '1943', user: 'mon', pass: '' },
    client: { port: '1443', msgVpns: [{ name: 'v1', user: 'u1', pass: '' }, { name: 'v2', user: 'u2', pass: '' }] }, ...over,
});

const rename = (updateAccess: boolean) => admin('PUT', '/managed/connections/b1', b1({ rename: { to: 'b9', updateAccess } }));

/** A signed-in viewer the page holds, and the socket URL a dial of b1's v1 names. */
async function dialled(): Promise<{ sid: string; url: string }> {
    const sid = gw.openSession('viewer', false);
    gw.setCookie(sid);
    const res = await call(sid, 'POST', '/managed/dial', { broker: 'b1', vpn: 'v1' });
    return { sid, url: `ws://${res.json.smfPath}` };
}

async function open(url: string) {
    const events: string[] = [];
    const session = buildSolaceSdk().SolclientFactory.createSession({ url, vpnName: 'v1', userName: 'u1', password: 'cli-b1v1-pw' });
    for (const code of [SessionEventCode.UP_NOTICE, SessionEventCode.CONNECT_FAILED_ERROR, SessionEventCode.DISCONNECTED]) {
        session.on(code, () => events.push(String(code)));
    }
    session.connect();
    await new Promise(resolve => setTimeout(resolve, 0));
    return { session, events };
}

const queueNames = async (sid: string, segment: string, on: Gateway = gw) => {
    const res = await call(sid, 'GET', `/managed/relay/${segment}/SEMP/v2/monitor/msgVpns/v1/queues`, undefined, on);
    return res.status === 200 ? res.json.data.map((q: any) => q.queueName) : res.status;
};

describe('mock-broker/gateway/connid -- the path segment', () => {
    it('is name~id, or a name alone', () => {
        expect(parseConnSegment(connSegment('b1', ID1))).toEqual({ name: 'b1', id: ID1 });
        expect(parseConnSegment('b1')).toEqual({ name: 'b1' });
        for (const bad of ['b1~', 'b1~xyz', `b1~${ID1}0`, `~${ID1}`, 'b 1', `b1~${ID1}~x`]) expect({ bad, got: parseConnSegment(bad) }).toEqual({ bad, got: null });
        expect(parseRelayPath(`/managed/relay/b1~${ID1}/SEMP`)).toEqual({ broker: 'b1', id: ID1, rawTail: '/SEMP', v1: true });
    });
});

describe('mock-broker/gateway/connid -- the ids', () => {
    it('keeps an id by name over an import, and gives a name created again a new one', () => {
        const ids = () => gw.store.profile('admin', gw.settings.current().modules)!.brokers.map(b => [b.broker, b.id.slice(-2)]);
        const conns = gw.store.dump().conns;
        gw.store.replaceConnections(conns);
        expect(ids()).toEqual([['b1', '01'], ['b2', '02'], ['b3', '03']]);
        gw.store.replaceConnections(conns.slice(1));
        gw.store.replaceConnections(conns);
        expect(ids()).toEqual([['b1', '04'], ['b2', '02'], ['b3', '03']]);
    });

    it('carries the ids, former names, data brokers and counter through a dump', () => {
        const first = createConnIds();
        first.follow(['a'], 1);
        first.follow(['b'], 2, { from: 'a', to: 'b', had: { u: ['v1'] } });
        const second = createConnIds();
        second.load(JSON.parse(JSON.stringify(first.dump())));
        expect(second.of('b')).toEqual({ id: ID1, data: 'a', former: [{ name: 'a', until: 2, had: { u: ['v1'] } }] });
        second.follow(['b', 'c'], 3);
        expect(second.of('c').id).toBe('0000000000000002');
    });

    it('notes the first dial of a connection per session only', () => {
        const sessions = createSessions();
        const sid = sessions.create('u', false);
        expect(sessions.dialledAt(sid, ID1)).toBe(0);
        sessions.noteDial(sid, ID1, 3);
        sessions.noteDial(sid, ID1, 7);
        sessions.noteDial('gone', ID1, 1);
        expect([sessions.dialledAt(sid, ID1), sessions.dialledAt(sid, undefined), sessions.dialledAt('gone', ID1)]).toEqual([3, 0, 0]);
    });
});

describe('mock-broker/gateway/connid -- a rename and the open sockets', () => {
    it('keeps a dialled session\'s socket, lets the SDK reconnect on the old path, and closes it with the row', async () => {
        const { url } = await dialled();
        const first = await open(url);
        expect((await rename(false)).status).toBe(200);
        expect(first.events).toEqual([UP]);
        expect((await open(url)).events).toEqual([UP]);
        expect(gw.sockets.list().map(s => s.broker)).toEqual(['b1', 'b1']);

        const removed = await admin('PUT', '/managed/users/viewer', { password: '', admin: false, operate: [], readOnly: [], modules: null, rev: 1 });
        expect(removed.status).toBe(200);
        expect(first.events).toEqual([UP, DOWN]);
        expect(gw.sockets.list()).toEqual([]);
    });

    it('lets a dialled session dial again by the id under the name it knows, and no other session', async () => {
        const { sid } = await dialled();
        await rename(false);
        const again = (as: string) => call(as, 'POST', '/managed/dial', { broker: 'b1', vpn: 'v1', id: ID1 });
        expect(await again(sid)).toMatchObject({ status: 200, json: { smfPath: `/managed/smf/b9~${ID1}/v1` } });
        expect((await again(gw.openSession('viewer', false))).status).toBe(404);
    });

    it('refuses the old path to a session that had not dialled the connection', async () => {
        const { url } = await dialled();
        await rename(false);
        gw.setCookie(gw.openSession('viewer', false));
        expect((await open(url)).events).toEqual([FAILED]);
    });

    it('closes, at the rename, the socket of a session that never dialled and whose rows stay', async () => {
        gw.setCookie(gw.openSession('viewer', false));
        const socket = await open('ws:///managed/smf/b1/v1');
        await rename(false);
        expect(socket.events).toEqual([UP, DOWN]);
    });

    it('opens nothing on the old connection with a row written later for a new one under the old name', async () => {
        const { sid, url } = await dialled();
        await rename(false);
        await admin('PUT', '/managed/connections/b1', b1({ rev: 0, hostname: 'host4', semp: { port: '1943', user: 'mon', pass: 'pw' } }));
        const row = { brokers: 'b1', msgVpns: '*', queues: '*' };
        expect((await admin('PUT', '/managed/users/viewer', { password: '', admin: false, operate: [], readOnly: [row], modules: null, rev: 1 })).status).toBe(200);
        const reach = (vpn: string) => gw.store.smfTarget('viewer', { name: 'b1', id: ID1, since: gw.sessions.dialledAt(sid, ID1) }, vpn);
        expect(reach('v1')).toMatchObject({ id: ID1, user: 'u1' });
        expect(reach('v2')).toBeNull();
        expect((await open(url)).events).toEqual([UP]);
    });

    it.each([
        ['moved to a new connection that took the old name', true, async () => {
            await admin('PUT', '/managed/users/viewer', { password: '', admin: false, operate: [], readOnly: [ROW], modules: null, rev: 2 });
        }],
        ['taken out of the rows and put back', false, async () => {
            await admin('PUT', '/managed/users/viewer', { password: '', admin: false, operate: [], readOnly: [], modules: null, rev: 1 });
            await admin('PUT', '/managed/users/viewer', { password: '', admin: false, operate: [], readOnly: [ROW], modules: null, rev: 2 });
        }],
        ['deleted and added again', false, async () => {
            await admin('DELETE', '/managed/users/viewer?rev=1');
            gw.store.upsertUser({ username: 'viewer', admin: false, operate: [], readOnly: [ROW], modules: null }, 'viewer-password-12');
        }],
    ])('gives nothing under the former name to a user who was %s', async (_what, updateAccess, change) => {
        const { sid } = await dialled();
        const since = gw.sessions.dialledAt(sid, ID1);
        const reached = () => gw.store.smfTarget('viewer', { name: 'b1', id: ID1, since }, 'v1');
        await rename(updateAccess);
        expect(reached()).toMatchObject({ broker: 'b9' });
        await admin('PUT', '/managed/connections/b1', b1({ rev: 0, hostname: 'host4', semp: { port: '1943', user: 'mon', pass: 'pw' } }));
        await change();
        expect(gw.store.profile('viewer', gw.settings.current().modules)!.brokers.map(b => b.broker)).toEqual(['b1']);
        expect(reached()).toBeNull();
    });

    it('refuses a path that is not a connection\'s', async () => {
        await dialled();
        expect((await open('ws:///managed/smf/b1~xyz/v1')).events).toEqual([FAILED]);
    });

    it('gives a user added after the rename nothing under the former name', async () => {
        await rename(false);
        gw.store.upsertUser({ username: 'late', admin: false, operate: [], readOnly: [{ brokers: 'b1', msgVpns: '*', queues: '*' }], modules: null }, 'late-password-12');
        expect(gw.store.smfTarget('late', { name: 'b1', id: ID1, since: 1 }, 'v1')).toBeNull();
    });

    it('keeps a socket opened by name alone with the connection the session dialled', async () => {
        await dialled();
        const socket = await open('ws:///managed/smf/b1/v1');
        await rename(false);
        expect(socket.events).toEqual([UP]);
        expect((await open('ws:///managed/smf/b1/v1')).events).toEqual([FAILED]);
    });

    it('publishes to the same demo queues after a rename, on the socket opened before it and on a new one', async () => {
        const { sid, url } = await dialled();
        const before = await open(url);
        await rename(true);
        const res = await call(sid, 'POST', '/managed/dial', { broker: 'b9', vpn: 'v1', id: ID1 });
        const after = await open(`ws://${res.json.smfPath}`);
        const depth = getQueue('v1', 'q1')!.messages.length;
        for (const { session } of [before, after]) {
            const msg = createMessage();
            msg.setDestination(createTopicDestination('q1/a'));
            session.send(msg);
        }
        expect(getQueue('v1', 'q1')!.messages).toHaveLength(depth + 2);
    });
});

describe('mock-broker/gateway/connid -- a rename and the demo broker', () => {
    it('shows the renamed connection\'s queues, to a connected session and a new one, also beside a new connection under the old name', async () => {
        const { sid } = await dialled();
        const queues = ['q1', 'q2', 'q3'];
        await rename(true);
        expect(await queueNames(sid, `b1~${ID1}`)).toEqual(queues);
        expect(await queueNames(gw.openSession('viewer', false), `b9~${ID1}`)).toEqual(queues);

        const created = await admin('PUT', '/managed/connections/b1', b1({ rev: 0, hostname: 'host4', semp: { port: '1943', user: 'mon', pass: 'pw' } }));
        expect(created.status).toBe(200);
        expect(await queueNames(gw.openSession('admin', false), 'b1')).toEqual(queues);
        expect(await queueNames(sid, `b1~${ID1}`)).toEqual(queues);
    });

    it('answers the Message VPN lookup for a renamed connection', async () => {
        await rename(true);
        const res = await admin('POST', '/managed/connections/vpns', { broker: 'b9', hostname: 'host1', semp: { scheme: 'https', port: '1943', user: 'mon', pass: '' } });
        expect(res).toEqual({ status: 200, json: { vpns: ['v1', 'v2'] } });
    });

    it('keeps a dialled session\'s way through a page reload', async () => {
        const { sid } = await dialled();
        await rename(false);
        const reloaded = createGateway({ seed: contractSeed() });
        reloaded.restore(JSON.parse(JSON.stringify(gw.snapshot())));
        expect(await queueNames(sid, `b1~${ID1}`, reloaded)).toEqual(['q1', 'q2', 'q3']);
    });
});

describe('mock-broker/gateway/connid -- the access rows', () => {
    const userList = async () => (await admin('GET', '/managed/users')).json.users;

    it('moves the rev of the users whose rows name the broker and keeps their sessions', async () => {
        const sid = gw.openSession('viewer', false);
        await rename(true);
        const users = await userList();
        expect(users.find((u: any) => u.username === 'viewer').rev).toBe(2);
        expect(users.find((u: any) => u.username === 'admin')).toMatchObject({ rev: 1, operate: [{ brokers: '*', msgVpns: '*', queues: '*' }] });
        expect(gw.sessions.get(sid)).not.toBeNull();
        expect(gw.store.seqs()).toEqual({ users: 2, connections: 2 });
    });

    it('leaves the users seq when no row names the broker', async () => {
        const res = await admin('PUT', '/managed/connections/b3', {
            rev: 1, rename: { to: 'b7', updateAccess: true }, hostname: 'host3', semp: { port: '1943', user: 'mon', pass: '' },
            client: { port: '1443', msgVpns: [{ name: 'v3', user: 'u3', pass: '' }] },
        });
        expect(res.status).toBe(200);
        expect(gw.store.seqs()).toEqual({ users: 1, connections: 2 });
    });

    it('reads a null rename as none', async () => {
        expect(await admin('PUT', '/managed/connections/b1', b1({ rename: null }))).toEqual({ status: 200, json: { rev: 1 } });
    });
});
