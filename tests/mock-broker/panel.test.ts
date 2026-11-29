import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
    DEMO_CREDENTIALS, DEMO_MESSAGING_HOST, DEMO_PORTS, DIRECT_BANNER, DIRECT_PANEL_SEEN_KEY, fillDirectForm, firstVisit, mountControlPanel,
} from '../../src/mock-broker/controls/panel';
import { seed, getQueue, queueRates } from '../../src/mock-broker/broker/store';
import {
    FAULT, MOCK_HOST, QUEUE_STATE, VPNS, resetScenario, scenario,
} from '../../src/mock-broker/fixtures';
import { loadModuleDOM } from '../helpers/loadModuleDOM';

/**
 * The panel is demo-only UI, but the connection reference it renders is the
 * only place a demo user learns which host and VPNs are accepted — so it has to
 * stay derived from the fixtures rather than hand-typed.
 */
beforeEach(() => {
    document.body.innerHTML = '';
    sessionStorage.clear();   // every test mounts on the tab's first load
    resetScenario();
    scenario.latencyMs = 0;
    seed();
    mountControlPanel();
});

const panel = () => document.getElementById('mock-controls')!;
const codes = () => Array.from(panel().querySelectorAll('.mockctl-copy')).map(n => n.textContent);
const selects = (): HTMLSelectElement[] => Array.from(panel().querySelectorAll('select'));
/** The select that offers `value`. */
const selectWith = (value: string) => selects().find(s => s.querySelector(`option[value="${value}"]`))!;
const button = (label: string) => Array.from(panel().querySelectorAll<HTMLButtonElement>('.mockctl-btn')).find(b => b.textContent === label)!;

describe('mock-broker/panel — connection reference', () => {
    it('lists the accepted host and the cert-error host', () => {
        expect(codes()).toContain(MOCK_HOST.OK);
        expect(codes()).toContain(MOCK_HOST.UNTRUSTED);
    });

    it('lists every VPN the broker actually serves', () => {
        // Derived from VPNS, so adding a VPN to the fixtures surfaces it here
        // automatically — the reference cannot drift from the topology.
        VPNS.forEach(v => expect(codes()).toContain(v.name));
    });

    it('copies a value to the clipboard when clicked', () => {
        // tests/setup.ts already installs a non-configurable clipboard stub, so
        // assert against that rather than redefining the property.
        const writeText = navigator.clipboard.writeText as unknown as ReturnType<typeof vi.fn>;

        const host = Array.from(panel().querySelectorAll<HTMLElement>('.mockctl-copy'))
            .find(n => n.textContent === MOCK_HOST.OK)!;
        host.click();

        expect(writeText).toHaveBeenCalledWith(MOCK_HOST.OK);
        expect(host.textContent).toBe('copied');
    });
});

describe('mock-broker/panel -- guidance', () => {
    it('says at its top that nothing leaves the page', () => {
        const first = panel().querySelector('.mockctl-body')!.firstElementChild!;
        expect([first.className, first.textContent]).toEqual(['mockctl-banner', DIRECT_BANNER]);
    });

    it('opens on the tab\'s first load only, and the header still toggles it', () => {
        expect(panel().classList.contains('mockctl-open')).toBe(true);
        expect(sessionStorage.getItem(DIRECT_PANEL_SEEN_KEY)).toBe('1');
        panel().querySelector<HTMLButtonElement>('.mockctl-header')!.click();
        expect(panel().classList.contains('mockctl-open')).toBe(false);

        document.body.innerHTML = '';
        mountControlPanel();   // a reload in the same tab
        expect(panel().classList.contains('mockctl-open')).toBe(false);
    });

    it('treats every load as the first when the storage refuses, so the guidance still shows', () => {
        // The prototype of the sessionStorage in use, not the global Storage:
        // from Node 25 the runtime has Web Storage of its own, and which one a
        // test sees depends on the Node version.
        const refused = vi.spyOn(Object.getPrototypeOf(sessionStorage), 'getItem').mockImplementation(() => { throw new Error('denied'); });
        try {
            expect([firstVisit('k'), firstVisit('k')]).toEqual([true, true]);
        } finally {
            refused.mockRestore();
        }
    });

    it('types the demo host, a port for each card, the chosen VPN and the demo credentials into the Direct form, as a visitor would', () => {
        const form = loadModuleDOM('connections');
        document.body.appendChild(form);
        const typed: string[] = [];
        const changed: string[] = [];
        form.addEventListener('input', e => typed.push((e.target as HTMLElement).id));
        form.addEventListener('change', e => changed.push((e.target as HTMLElement).id));
        const pressed: (string | undefined)[] = [];
        form.addEventListener('click', e => pressed.push((e.target as HTMLElement).dataset.brokerType));
        const vpnPick = selectWith(VPNS[0].name);
        vpnPick.value = 'vpn-prod';
        vpnPick.dispatchEvent(new Event('change'));

        button('Fill the connection form').click();

        const ids = ['conn-host', 'semp-port', 'semp-username', 'semp-password', 'solace-port', 'solace-vpn', 'solace-username', 'solace-password'];
        const { username, password } = DEMO_CREDENTIALS;
        expect(ids.map(id => form.querySelector<HTMLInputElement>(`#${id}`)!.value))
            .toEqual([MOCK_HOST.OK, DEMO_PORTS.semp, username, password, DEMO_PORTS.messaging, 'vpn-prod', username, password]);
        expect([typed, changed]).toEqual([ids, ids]);
        expect(pressed).toEqual(['software']);
    });

    it('fills an appliance: it presses Appliance and types a messaging host of its own, one the demo connects to', () => {
        const form = loadModuleDOM('connections');
        document.body.appendChild(form);
        const typed: string[] = [];
        form.addEventListener('input', e => typed.push((e.target as HTMLElement).id));
        const pressed: (string | undefined)[] = [];
        form.addEventListener('click', e => pressed.push((e.target as HTMLElement).dataset.brokerType));

        button('Fill as an appliance').click();

        expect(pressed).toEqual(['appliance']);
        expect(typed.slice(0, 2)).toEqual(['conn-host', 'solace-host']);
        expect(['conn-host', 'solace-host'].map(id => form.querySelector<HTMLInputElement>(`#${id}`)!.value))
            .toEqual([MOCK_HOST.OK, DEMO_MESSAGING_HOST]);
        // The emulator's messaging connection takes any name that holds the demo host.
        expect(DEMO_MESSAGING_HOST).toContain(MOCK_HOST.OK);
        expect(DEMO_MESSAGING_HOST).not.toBe(MOCK_HOST.OK);
    });

    it('fails loudly when the Direct form is not on the page', () => {
        expect(() => fillDirectForm('default')).toThrow('Required element missing: #conn-host');
    });
});

describe('mock-broker/panel — levers', () => {
    it.each([QUEUE_STATE.READ_ONLY, QUEUE_STATE.PUBLISH_REJECTED])('applies the %s queue state to the selected queue', (state) => {
        const queuePick = selectWith('vpn-prod/Q/ORDER/NEW');
        const statePick = selectWith(state);
        queuePick.value = 'vpn-prod/Q/ORDER/NEW';
        queuePick.dispatchEvent(new Event('change'));
        statePick.value = state;
        statePick.dispatchEvent(new Event('change'));

        expect(scenario.queueState.get('vpn-prod/Q/ORDER/NEW')).toBe(state);
    });

    it('reseeds the store when the volume changes', () => {
        const before = getQueue('vpn-prod', 'Q/ORDER/NEW')!.messages.length;
        const volumePick = selects().find(s => s.querySelector('option[value="5"]'))!;
        volumePick.value = '5';
        volumePick.dispatchEvent(new Event('change'));

        expect(getQueue('vpn-prod', 'Q/ORDER/NEW')!.messages.length).toBeGreaterThan(before);
    });

    it('shows the levers a restored scenario holds, so an armed fault can be cleared', () => {
        // The managed demo restores the scenario across its sign-in reload,
        // before the panel mounts (src/mock-broker/boot.managed.ts).
        document.body.innerHTML = '';
        scenario.fault = FAULT.SEMP_ERROR;
        scenario.volume = 5;
        mountControlPanel();
        const faultPick = selects().find(s => s.querySelector(`option[value="${FAULT.SEMP_ERROR}"]`))!;
        const volumePick = selects().find(s => s.querySelector('option[value="5"]'))!;
        expect([faultPick.value, volumePick.value]).toEqual([FAULT.SEMP_ERROR, '5']);

        faultPick.value = FAULT.NONE;
        faultPick.dispatchEvent(new Event('change'));
        expect(scenario.fault).toBe(FAULT.NONE);
    });

    it('Reset restores every lever and rebuilds the data', () => {
        const queue = () => getQueue('vpn-prod', 'Q/ORDER/NEW')!;
        const seeded = queue().messages.length;
        expect(seeded).toBeGreaterThan(0);
        const faultPick = selectWith(FAULT.SEMP_ERROR);
        const volumePick = selectWith('5');
        const statePick = selectWith(QUEUE_STATE.BIND_DENIED);
        const latency = panel().querySelector<HTMLInputElement>('.mockctl-range')!;
        const latencyLabel = panel().querySelector('.mockctl-value')!;

        // Every lever moved through its own control, and the queue emptied.
        latency.value = '900';
        latency.dispatchEvent(new Event('input'));
        faultPick.value = FAULT.SEMP_ERROR;
        faultPick.dispatchEvent(new Event('change'));
        volumePick.value = '5';
        volumePick.dispatchEvent(new Event('change'));
        const queuePick = selectWith('default/test-queue-1');
        queuePick.value = 'default/test-queue-1';
        queuePick.dispatchEvent(new Event('change'));
        statePick.value = QUEUE_STATE.BIND_DENIED;
        statePick.dispatchEvent(new Event('change'));
        queue().messages.length = 0;
        expect([scenario.latencyMs, scenario.fault, scenario.volume, scenario.queueState.get('default/test-queue-1')])
            .toEqual([900, FAULT.SEMP_ERROR, 5, QUEUE_STATE.BIND_DENIED]);

        button('Reset demo data').click();

        expect([scenario.latencyMs, scenario.fault, scenario.volume]).toEqual([120, FAULT.NONE, 1]);
        expect(scenario.queueState.get('default/test-queue-1')).toBe(QUEUE_STATE.NORMAL);
        expect([latency.value, latencyLabel.textContent, faultPick.value, volumePick.value, statePick.value])
            .toEqual(['120', '120 ms', FAULT.NONE, '1', QUEUE_STATE.NORMAL]);
        expect(queue().messages).toHaveLength(seeded);
    });
});

describe('mock-broker/panel -- queue activity', () => {
    /** The picker of the Queue activity section: the second queue list, after Queue state's. */
    const activityPick = () => selects().filter(s => s.querySelector('option[value="vpn-dev/Q/BULK"]'))[1];
    const pickQueue = (value: string) => {
        activityPick().value = value;
        activityPick().dispatchEvent(new Event('change'));
    };

    it('publishes to the queue it starts on and consumes from it', () => {
        const q = getQueue('default', 'test-queue-1')!;
        const depth = q.messages.length;

        button('Publish 120 messages').click();
        expect(q.messages).toHaveLength(depth + 120);
        expect(queueRates(q).rx).toBe(120);

        button('Consume 60 messages').click();
        expect(q.messages).toHaveLength(depth + 60);
        expect(queueRates(q).tx).toBe(60);
    });

    it('acts on the picked queue, whose name holds slashes, and on no other', () => {
        const bulk = getQueue('vpn-dev', 'Q/BULK')!;
        const other = getQueue('default', 'test-queue-1')!;
        const [bulkDepth, otherDepth] = [bulk.messages.length, other.messages.length];
        pickQueue('vpn-dev/Q/BULK');

        button('Publish 120 messages').click();
        button('Consume 60 messages').click();

        expect(bulk.messages).toHaveLength(bulkDepth + 60);
        expect(other.messages).toHaveLength(otherDepth);
    });

    it('spools nothing into a queue set to Publish rejected, and says so in the hint', () => {
        scenario.queueState.set('vpn-dev/Q/BULK', QUEUE_STATE.PUBLISH_REJECTED);
        const bulk = getQueue('vpn-dev', 'Q/BULK')!;
        const depth = bulk.messages.length;
        pickQueue('vpn-dev/Q/BULK');

        button('Publish 120 messages').click();

        expect(bulk.messages).toHaveLength(depth);
        expect(panel().textContent).toContain('A queue set to Publish rejected takes no messages.');
    });
});
