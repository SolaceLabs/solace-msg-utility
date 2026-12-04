import { describe, it, expect, vi } from 'vitest';
import { QueueDiscoveryModule } from '../../../src/modules/queue-discovery/module';
import { ui as discoveryUi } from '../../../src/modules/queue-discovery/ui.js';
import { createEventBus } from '../../../src/core/event-bus';
import { loadModuleDOM } from '../../helpers/loadModuleDOM';
import type { AppContext, AppState, EventBus } from '../../../src/core/types';
import { completeContext } from '../../helpers/appContext';

function createDiscoveryDOM() {
    // Use the real per-module template so the test DOM can't drift from the
    // HTML that actually ships. Appends to document.body; caller is responsible
    // for cleanup between tests (the existing tests overwrite document.body).
    return loadModuleDOM('queue-discovery');
}

function createTestContext(container: HTMLElement): { ctx: AppContext; eventBus: EventBus; appState: AppState } {
    const eventBus = createEventBus();
    const appState: AppState = {
        activeModuleId: null, isConnected: false, selectedVpn: null,
        solaceConnection: null,
        sempCredentials: {
            user: 'admin', pass: 'admin', baseUrl: 'http://broker:8080',
            protocol: 'http', host: 'broker', port: '8080', urlPath: '',
        },
        isSempConnected: false
    };
    const ctx: AppContext = completeContext({
        container,
        appState,
        eventBus,
        setState: vi.fn((key: keyof AppState, value: any) => { (appState as any)[key] = value; }),
        loadSelf: vi.fn(),
        sempFetch: vi.fn().mockImplementation(async (url: string) => {
            if (url.includes('/queues')) {
                return { ok: true, json: async () => ({ data: [{ queueName: 'test-queue-1' }, { queueName: 'test-queue-2' }] }) };
            }
            return { ok: true, json: async () => ({ data: [{ msgVpnName: 'default' }, { msgVpnName: 'dev' }] }) };
        }),
        copyToClipboard: vi.fn(),
    });
    return { ctx, eventBus, appState };
}

describe('QueueDiscoveryModule', () => {
    it('installs and initializes queue input as disabled', async () => {
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx } = createTestContext(container);
        await QueueDiscoveryModule.install(ctx);

        const queueInput = container.querySelector('#discovery-queue-input') as HTMLInputElement;
        expect(queueInput.disabled).toBe(true);
    });

    it('fetches VPNs when SEMP is already connected', async () => {
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx, appState } = createTestContext(container);
        appState.isSempConnected = true;

        await QueueDiscoveryModule.install(ctx);

        // Wait for async fetchVpns
        await vi.waitFor(() => {
            const vpnList = container.querySelector('#discovery-vpn-list')!;
            expect(vpnList.querySelectorAll('.dropdown-option').length).toBeGreaterThan(0);
        });
    });

    it('renders VPNs incrementally as pages arrive', async () => {
        vi.useFakeTimers();
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx, appState } = createTestContext(container);
        appState.isSempConnected = true;

        // Override sempFetch: page 1 has nextPageUri, page 2 completes the stream.
        (ctx.sempFetch as any).mockReset();
        (ctx.sempFetch as any)
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({
                    data: [{ msgVpnName: 'vpn-b' }, { msgVpnName: 'vpn-a' }],
                    meta: { paging: { nextPageUri: 'http://broker:8080/next' } }
                })
            })
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({ data: [{ msgVpnName: 'vpn-c' }] })
            });

        await QueueDiscoveryModule.install(ctx);

        const vpnList = container.querySelector('#discovery-vpn-list')!;

        // After page 1 renders — 2 sorted options visible before page 2 is fetched.
        await vi.waitFor(() => {
            const opts = Array.from(vpnList.querySelectorAll('.dropdown-option')).map(o => o.textContent);
            expect(opts).toEqual(['vpn-a', 'vpn-b']);
        });

        // Advance the 700ms throttle so page 2 is requested.
        await vi.advanceTimersByTimeAsync(700);

        // After page 2 — all three VPNs present and sorted.
        await vi.waitFor(() => {
            const opts = Array.from(vpnList.querySelectorAll('.dropdown-option')).map(o => o.textContent);
            expect(opts).toEqual(['vpn-a', 'vpn-b', 'vpn-c']);
        });
        vi.useRealTimers();
    });

    it('stops paginating VPNs when a page errors mid-stream', async () => {
        vi.useFakeTimers();
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx, appState } = createTestContext(container);
        appState.isSempConnected = true;

        (ctx.sempFetch as any).mockReset();
        (ctx.sempFetch as any)
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({
                    data: [{ msgVpnName: 'vpn-a' }],
                    meta: { paging: { nextPageUri: 'http://broker:8080/next' } }
                })
            })
            .mockResolvedValueOnce({ ok: false, status: 500, statusText: 'Server Error' });

        await QueueDiscoveryModule.install(ctx);

        const vpnList = container.querySelector('#discovery-vpn-list')!;
        const vpnInput = container.querySelector('#discovery-vpn-input') as HTMLInputElement;

        await vi.waitFor(() => {
            expect(vpnList.querySelectorAll('.dropdown-option').length).toBe(1);
        });

        await vi.advanceTimersByTimeAsync(700);

        // Error surfaces as placeholder; partial list stays rendered.
        await vi.waitFor(() => {
            expect(vpnInput.placeholder).toBe('Error fetching VPNs (HTTP 500 Server Error)');
        });
        expect(vpnList.querySelectorAll('.dropdown-option').length).toBe(1);
        vi.useRealTimers();
    });

    it('fetches VPNs when isSempConnected state changes to true', async () => {
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx, eventBus, appState } = createTestContext(container);

        await QueueDiscoveryModule.install(ctx);

        // Simulate SEMP connection: state changes then event fires (mirrors kernel.setState)
        appState.isSempConnected = true;
        eventBus.emit('app:state-change', { key: 'isSempConnected', value: true });

        await vi.waitFor(() => {
            const vpnInput = container.querySelector('#discovery-vpn-input') as HTMLInputElement;
            expect(vpnInput.placeholder).toBe('Select a Message VPN');
        });
    });

    it('a SEMP disconnect clears the picks, disables Open in Browser, shows the warning and drops the cache', async () => {
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx, eventBus, appState } = createTestContext(container);
        appState.isSempConnected = true;
        await QueueDiscoveryModule.install(ctx);

        const vpnInput = container.querySelector('#discovery-vpn-input') as HTMLInputElement;
        const queueInput = container.querySelector('#discovery-queue-input') as HTMLInputElement;
        const btnCopy = container.querySelector('#btn-copy-config') as HTMLButtonElement;
        await vi.waitFor(() => expect(vpnInput.placeholder).toBe('Select a Message VPN'));
        (container.querySelector('#discovery-vpn-list .dropdown-option') as HTMLElement).click();
        await vi.waitFor(() => expect(queueInput.disabled).toBe(false));
        (container.querySelector('#discovery-queue-list .dropdown-option') as HTMLElement).click();
        expect([vpnInput.value, queueInput.value, btnCopy.disabled]).toEqual(['default', 'test-queue-1', false]);

        appState.isSempConnected = false;
        eventBus.emit('app:state-change', { key: 'isSempConnected', value: false });

        expect(vpnInput.value).toBe('');
        expect(queueInput.value).toBe('');
        expect(queueInput.disabled).toBe(true);
        expect(btnCopy.disabled).toBe(true);
        expect(container.querySelector('#discovery-warning')!.classList.contains('hidden')).toBe(false);
        expect(container.querySelector('#discovery-content')!.classList.contains('hidden')).toBe(true);

        // A reconnect lists the VPNs again rather than reusing the old broker's list.
        const vpnCalls = () => (ctx.sempFetch as any).mock.calls.filter(([url]: [string]) => !url.includes('/queues')).length;
        expect(vpnCalls()).toBe(1);
        appState.isSempConnected = true;
        eventBus.emit('app:state-change', { key: 'isSempConnected', value: true });
        await vi.waitFor(() => expect(vpnCalls()).toBe(2));
    });

    it('ignores non-isSempConnected state changes', async () => {
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx, eventBus, appState } = createTestContext(container);

        await QueueDiscoveryModule.install(ctx);

        // SEMP becomes connected after install without the event, so a handler
        // that reacted to any key would fetch the VPN list on the isConnected change.
        appState.isSempConnected = true;
        eventBus.emit('app:state-change', { key: 'isConnected', value: true });
        await new Promise(r => setTimeout(r, 0));

        expect(ctx.sempFetch).not.toHaveBeenCalled();
    });

    it('cached VPN list is reused — second fetchVpns call does not hit SEMP', async () => {
        // Cache invalidation regression check: if vpnCache stops being read, every
        // selection-change would silently re-fetch the VPN list — a perf regression
        // a user would notice but no test would catch.
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx, eventBus, appState } = createTestContext(container);
        appState.isSempConnected = true;
        await QueueDiscoveryModule.install(ctx);

        // First fetchVpns at install time — populates cache.
        await vi.waitFor(() => {
            expect(container.querySelectorAll('#discovery-vpn-list .dropdown-option').length).toBeGreaterThan(0);
        });
        const callsAfterFirst = (ctx.sempFetch as any).mock.calls.length;
        expect(callsAfterFirst).toBeGreaterThan(0);

        // Re-emit the connected state — exercises the cache-hit early-return.
        // (The Refresh button explicitly clears the cache, so we can't use it; the
        // state-change path is the natural cache-hit trigger in production too,
        // since SEMP can flap connected→disconnected→connected.)
        // Disconnect first to clear the latch on `if (isConnected) fetchVpns()`,
        // but bypass the disconnect handler's cache-invalidation by calling
        // fetchVpns directly via a re-connect that uses cached data on the rebound
        // — except disconnect clears vpnCache. So instead: install with cache pre-populated,
        // then trigger a state-change event with the same value, which still calls
        // fetchVpns and lets the cache hit.
        eventBus.emit('app:state-change', { key: 'isSempConnected', value: true });
        await Promise.resolve(); // flush microtasks; cache hit is synchronous
        const callsAfterCacheHit = (ctx.sempFetch as any).mock.calls.length;
        expect(callsAfterCacheHit).toBe(callsAfterFirst); // no new SEMP calls

        // Dropdown still shows the same VPN list (rendered from cache).
        expect(container.querySelectorAll('#discovery-vpn-list .dropdown-option').length).toBeGreaterThan(0);
    });

    it('cached queue list with empty result shows "No queues" placeholder', async () => {
        // Targets the empty-result branch in the cached fetchQueues path that the
        // user only ever sees if a VPN has no queues. The bug-class to catch:
        // refactoring the placeholder text, dropping the `disabled = true`, or
        // moving the empty-state UI elsewhere — silent UX regression today.
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx, appState } = createTestContext(container);
        appState.isSempConnected = true;

        // Override sempFetch: VPNs return as normal, but queues for 'default' return empty.
        (ctx.sempFetch as any).mockImplementation(async (url: string) => {
            if (url.includes('/queues')) return { ok: true, json: async () => ({ data: [] }) };
            return { ok: true, json: async () => ({ data: [{ msgVpnName: 'default' }] }) };
        });

        await QueueDiscoveryModule.install(ctx);
        await vi.waitFor(() => {
            expect(container.querySelectorAll('#discovery-vpn-list .dropdown-option').length).toBeGreaterThan(0);
        });

        // Select the VPN — first fetchQueues call (network) populates cache with [].
        const vpnOption = container.querySelector('#discovery-vpn-list .dropdown-option') as HTMLElement;
        vpnOption.click();

        // Non-cache empty-result path: value + disabled are set, placeholder stays
        // at 'Select a Queue' (only the cache-hit path clears placeholder — a minor
        // inconsistency in the source, but not what this test guards).
        await vi.waitFor(() => {
            const queueInput = container.querySelector('#discovery-queue-input') as HTMLInputElement;
            expect(queueInput.value).toBe('No queues in Message VPN');
            expect(queueInput.disabled).toBe(true);
        });

        // Re-select the same VPN — cache-hit path. Placeholder is explicitly
        // cleared here, confirming the cache-hit empty-branch ran.
        vpnOption.click();
        await Promise.resolve();
        const queueInput = container.querySelector('#discovery-queue-input') as HTMLInputElement;
        expect(queueInput.value).toBe('No queues in Message VPN');
        expect(queueInput.disabled).toBe(true);
        expect(queueInput.placeholder).toBe('');
    });

    it('refresh VPNs button clears and re-fetches', async () => {
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx } = createTestContext(container);

        await QueueDiscoveryModule.install(ctx);

        const btnRefreshVpns = container.querySelector('#btn-refresh-vpns') as HTMLButtonElement;
        btnRefreshVpns.click();

        await vi.waitFor(() => {
            const vpnList = container.querySelector('#discovery-vpn-list')!;
            expect(vpnList.querySelectorAll('.dropdown-option').length).toBeGreaterThan(0);
        });
    });

    it('refresh queues button fetches queues for selected VPN', async () => {
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx, appState } = createTestContext(container);
        appState.isSempConnected = true;

        await QueueDiscoveryModule.install(ctx);

        // Wait for initial VPN fetch
        await vi.waitFor(() => {
            const vpnList = container.querySelector('#discovery-vpn-list')!;
            expect(vpnList.querySelectorAll('.dropdown-option').length).toBeGreaterThan(0);
        });

        // Select a VPN by clicking on the first option
        const vpnOptions = container.querySelector('#discovery-vpn-list')!.querySelectorAll('.dropdown-option');
        (vpnOptions[0] as HTMLElement).click();

        const queueList = container.querySelector('#discovery-queue-list')!;
        await vi.waitFor(() => {
            expect(queueList.querySelectorAll('.dropdown-option').length).toBe(2);
        });
        const queueCalls = () => (ctx.sempFetch as any).mock.calls
            .filter((c: any[]) => String(c[0]).includes('/msgVpns/default/queues'));
        expect(queueCalls()).toHaveLength(1);

        // Now refresh queues: a second queue fetch for the selected VPN, list re-rendered
        const btnRefreshQueues = container.querySelector('#btn-refresh-queues') as HTMLButtonElement;
        btnRefreshQueues.click();

        await vi.waitFor(() => {
            expect(queueCalls()).toHaveLength(2);
            expect(Array.from(queueList.querySelectorAll('.dropdown-option')).map(o => o.textContent))
                .toEqual(['test-queue-1', 'test-queue-2']);
        });
    });

    it('refresh queues does nothing without selected VPN', async () => {
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx, appState } = createTestContext(container);

        await QueueDiscoveryModule.install(ctx);
        // Connected after install, so no VPN fetch ran; a missing selectedVpn guard
        // would request the queues of a null VPN.
        appState.isSempConnected = true;

        const btnRefreshQueues = container.querySelector('#btn-refresh-queues') as HTMLButtonElement;
        btnRefreshQueues.click();
        await new Promise(r => setTimeout(r, 0));

        expect(ctx.sempFetch).not.toHaveBeenCalled();
    });

    it('copy button emits connection:check-connection', async () => {
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx, eventBus, appState } = createTestContext(container);
        appState.isSempConnected = true;

        const handler = vi.fn();
        eventBus.on('connection:check-connection', handler);

        await QueueDiscoveryModule.install(ctx);

        const vpnInput = container.querySelector('#discovery-vpn-input') as HTMLInputElement;
        await vi.waitFor(() => {
            expect(vpnInput.placeholder).toBe('Select a Message VPN');
        });

        const vpnOptions = container.querySelector('#discovery-vpn-list')!.querySelectorAll('.dropdown-option');
        (vpnOptions[0] as HTMLElement).click();

        const queueInput = container.querySelector('#discovery-queue-input') as HTMLInputElement;
        await vi.waitFor(() => {
            expect(queueInput.disabled).toBe(false);
        });

        const queueOptions = container.querySelector('#discovery-queue-list')!.querySelectorAll('.dropdown-option');
        (queueOptions[0] as HTMLElement).click();

        const btnCopy = container.querySelector('#btn-copy-config') as HTMLButtonElement;
        btnCopy.click();

        expect(handler).toHaveBeenCalledTimes(1);
        expect(handler).toHaveBeenCalledWith({ vpn: 'default', queue: 'test-queue-1' });
    });

    it('copy button warns in a toast when no VPN/queue is selected', async () => {
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const toasts = document.createElement('div');
        toasts.id = 'toast-container';
        document.body.appendChild(toasts);
        const { ctx } = createTestContext(container);

        await QueueDiscoveryModule.install(ctx);

        const btnCopy = container.querySelector('#btn-copy-config') as HTMLButtonElement;
        btnCopy.disabled = false;
        btnCopy.click();

        expect(toasts.querySelector('.toast--warn')!.textContent).toBe('Select a Message VPN and a queue first.');
        expect(globalThis.alert).not.toHaveBeenCalled();
    });

    it('enter key on VPN input triggers refresh', async () => {
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx, appState } = createTestContext(container);
        appState.isSempConnected = true;

        await QueueDiscoveryModule.install(ctx);
        const vpnList = container.querySelector('#discovery-vpn-list')!;
        await vi.waitFor(() => {
            expect(vpnList.querySelectorAll('.dropdown-option').length).toBe(2);
        });
        (ctx.sempFetch as any).mockClear();

        const vpnInput = container.querySelector('#discovery-vpn-input') as HTMLInputElement;
        const ev = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
        vpnInput.dispatchEvent(ev);

        // Refresh drops the VPN cache, so the list is requested again.
        expect(ev.defaultPrevented).toBe(true);
        await vi.waitFor(() => {
            expect((ctx.sempFetch as any).mock.calls.map((c: any[]) => String(c[0])))
                .toEqual([expect.stringContaining('/msgVpns?count=')]);
        });
    });

    it('enter key on queue input triggers refresh', async () => {
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx, appState } = createTestContext(container);
        appState.isSempConnected = true;

        await QueueDiscoveryModule.install(ctx);
        await vi.waitFor(() => {
            expect(container.querySelectorAll('#discovery-vpn-list .dropdown-option').length).toBe(2);
        });
        (container.querySelector('#discovery-vpn-list .dropdown-option') as HTMLElement).click();
        const queueInput = container.querySelector('#discovery-queue-input') as HTMLInputElement;
        await vi.waitFor(() => {
            expect(container.querySelectorAll('#discovery-queue-list .dropdown-option').length).toBe(2);
        });
        (ctx.sempFetch as any).mockClear();

        const ev = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
        queueInput.dispatchEvent(ev);

        // Refresh drops this VPN's queue cache, so its queues are requested again.
        expect(ev.defaultPrevented).toBe(true);
        await vi.waitFor(() => {
            expect((ctx.sempFetch as any).mock.calls.map((c: any[]) => String(c[0])))
                .toEqual([expect.stringContaining('/msgVpns/default/queues')]);
        });
    });

    it('VPN blur clears invalid entry', async () => {
        vi.useFakeTimers();
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx } = createTestContext(container);

        await QueueDiscoveryModule.install(ctx);

        const vpnInput = container.querySelector('#discovery-vpn-input') as HTMLInputElement;
        vpnInput.value = 'nonexistent-vpn';
        vpnInput.dispatchEvent(new Event('blur'));

        vi.advanceTimersByTime(200);
        expect(vpnInput.value).toBe('');
        vi.useRealTimers();
    });

    it('queue blur clears invalid entry', async () => {
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx, appState } = createTestContext(container);
        appState.isSempConnected = true;

        await QueueDiscoveryModule.install(ctx);

        const vpnInput = container.querySelector('#discovery-vpn-input') as HTMLInputElement;
        await vi.waitFor(() => {
            expect(vpnInput.placeholder).toBe('Select a Message VPN');
        });

        const vpnOptions = container.querySelector('#discovery-vpn-list')!.querySelectorAll('.dropdown-option');
        (vpnOptions[0] as HTMLElement).click();

        const queueInput = container.querySelector('#discovery-queue-input') as HTMLInputElement;
        await vi.waitFor(() => {
            expect(queueInput.disabled).toBe(false);
        });

        vi.useFakeTimers();
        queueInput.value = 'nonexistent-queue';
        queueInput.dispatchEvent(new Event('blur'));

        vi.advanceTimersByTime(200);
        expect(queueInput.value).toBe('');
        vi.useRealTimers();
    });

    it('VPN blur does not clear valid entry', async () => {
        vi.useFakeTimers();
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx, appState } = createTestContext(container);
        appState.isSempConnected = true;

        vi.useRealTimers();
        await QueueDiscoveryModule.install(ctx);

        // Wait for VPNs
        await vi.waitFor(() => {
            expect(container.querySelector('#discovery-vpn-list')!.querySelectorAll('.dropdown-option').length).toBeGreaterThan(0);
        });

        vi.useFakeTimers();
        const vpnInput = container.querySelector('#discovery-vpn-input') as HTMLInputElement;
        vpnInput.value = 'default';
        vpnInput.dispatchEvent(new Event('blur'));

        vi.advanceTimersByTime(200);
        expect(vpnInput.value).toBe('default');
        vi.useRealTimers();
    });

    it('shows the VPN fetch error in the VPN input and renders no options', async () => {
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const ctx = createTestContext(container).ctx;
        ctx.appState.isSempConnected = true;
        (ctx.sempFetch as any).mockResolvedValue({
            ok: false,
            statusText: 'Error',
            json: async () => ({})
        });

        await QueueDiscoveryModule.install(ctx);

        // The initial VPN fetch fails
        const vpnInput = container.querySelector('#discovery-vpn-input') as HTMLInputElement;
        await vi.waitFor(() => {
            expect(vpnInput.placeholder).toContain('Error fetching VPNs');
        });
        expect(container.querySelectorAll('#discovery-vpn-list .dropdown-option')).toHaveLength(0);
    });

    it('handles fetchQueues returning empty list', async () => {
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx, appState } = createTestContext(container);
        appState.isSempConnected = true;

        // First call (VPNs) succeeds
        (ctx.sempFetch as any)
            .mockResolvedValueOnce({ ok: true, json: async () => ({ data: [{ msgVpnName: 'test' }] }) })
            // Second call (queues) returns empty
            .mockResolvedValueOnce({ ok: true, json: async () => ({ data: [] }) });

        await QueueDiscoveryModule.install(ctx);

        await vi.waitFor(() => {
            expect(container.querySelector('#discovery-vpn-list')!.querySelectorAll('.dropdown-option').length).toBe(1);
        });

        // Select VPN
        const vpnOption = container.querySelector('#discovery-vpn-list .dropdown-option') as HTMLElement;
        vpnOption.click();

        await vi.waitFor(() => {
            const queueInput = container.querySelector('#discovery-queue-input') as HTMLInputElement;
            expect(queueInput.value).toContain('No queues');
        });
    });

    it('queue blur does nothing when input is disabled', async () => {
        vi.useFakeTimers();
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx } = createTestContext(container);

        vi.useRealTimers();
        await QueueDiscoveryModule.install(ctx);

        vi.useFakeTimers();
        const queueInput = container.querySelector('#discovery-queue-input') as HTMLInputElement;
        queueInput.disabled = true;
        queueInput.value = 'something';
        queueInput.dispatchEvent(new Event('blur'));

        vi.advanceTimersByTime(200);
        // Value should remain since the blur handler returns early
        expect(queueInput.value).toBe('something');
        vi.useRealTimers();
    });

    it('handles fetchQueues with error that has custom message', async () => {
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx, appState } = createTestContext(container);
        appState.isSempConnected = true;

        (ctx.sempFetch as any)
            .mockResolvedValueOnce({ ok: true, json: async () => ({ data: [{ msgVpnName: 'test' }] }) })
            .mockResolvedValueOnce({ ok: false, status: 500, statusText: 'Custom Error' });

        await QueueDiscoveryModule.install(ctx);

        await vi.waitFor(() => {
            expect(container.querySelector('#discovery-vpn-list')!.querySelectorAll('.dropdown-option').length).toBe(1);
        });

        const vpnOption = container.querySelector('#discovery-vpn-list .dropdown-option') as HTMLElement;
        vpnOption.click();

        const queueInput = container.querySelector('#discovery-queue-input') as HTMLInputElement;
        await vi.waitFor(() => {
            expect(queueInput.placeholder).toBe('Error fetching Queues (HTTP 500 Custom Error)');
        });
    });

    it('copy button stays hidden when browser:available is never emitted', async () => {
        // Mirrors a registry without queue-browser: the discovery module installs
        // but no module ever announces availability, so "Open in Browser" must
        // remain hidden. Guards against silent re-introduction of an unconditional
        // reveal in module.ts.
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx } = createTestContext(container);

        await QueueDiscoveryModule.install(ctx);

        const btnCopy = container.querySelector('#btn-copy-config') as HTMLButtonElement;
        expect(btnCopy.classList.contains('hidden')).toBe(true);
    });

    it('copy button reveals when browser:available is emitted', async () => {
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx, eventBus } = createTestContext(container);

        await QueueDiscoveryModule.install(ctx);

        const btnCopy = container.querySelector('#btn-copy-config') as HTMLButtonElement;
        expect(btnCopy.classList.contains('hidden')).toBe(true);

        eventBus.emit('browser:available');

        expect(btnCopy.classList.contains('hidden')).toBe(false);
    });

    it('queue selection enables copy button', async () => {
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx, appState } = createTestContext(container);
        appState.isSempConnected = true;

        await QueueDiscoveryModule.install(ctx);

        const vpnInput = container.querySelector('#discovery-vpn-input') as HTMLInputElement;
        await vi.waitFor(() => {
            expect(vpnInput.placeholder).toBe('Select a Message VPN');
        });

        const vpnOptions = container.querySelector('#discovery-vpn-list')!.querySelectorAll('.dropdown-option');
        (vpnOptions[0] as HTMLElement).click();

        const queueInput = container.querySelector('#discovery-queue-input') as HTMLInputElement;
        await vi.waitFor(() => {
            expect(queueInput.disabled).toBe(false);
        });

        const queueOptions = container.querySelector('#discovery-queue-list')!.querySelectorAll('.dropdown-option');
        (queueOptions[0] as HTMLElement).click();

        const btnCopy = container.querySelector('#btn-copy-config') as HTMLButtonElement;
        expect(btnCopy.disabled).toBe(false);
    });

    it('VPN blur handles empty input', async () => {
        vi.useFakeTimers();
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx } = createTestContext(container);
        await QueueDiscoveryModule.install(ctx);

        const vpnInput = container.querySelector('#discovery-vpn-input') as HTMLInputElement;
        vpnInput.value = '';
        vpnInput.dispatchEvent(new Event('blur'));
        vi.advanceTimersByTime(200);
        expect(vpnInput.value).toBe('');
        vi.useRealTimers();
    });

    it('queue blur does not clear valid queue entry', async () => {
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx, appState } = createTestContext(container);
        appState.isSempConnected = true;

        await QueueDiscoveryModule.install(ctx);

        const vpnInput = container.querySelector('#discovery-vpn-input') as HTMLInputElement;
        await vi.waitFor(() => {
            expect(vpnInput.placeholder).toBe('Select a Message VPN');
        });

        const vpnOptions = container.querySelector('#discovery-vpn-list')!.querySelectorAll('.dropdown-option');
        (vpnOptions[0] as HTMLElement).click();

        const queueInput = container.querySelector('#discovery-queue-input') as HTMLInputElement;
        await vi.waitFor(() => {
            expect(queueInput.disabled).toBe(false);
        });

        const firstQueueOption = container.querySelector('#discovery-queue-list .dropdown-option') as HTMLElement;
        const validQueueName = firstQueueOption.textContent || '';

        vi.useFakeTimers();
        queueInput.value = validQueueName;
        queueInput.dispatchEvent(new Event('blur'));

        vi.advanceTimersByTime(200);
        expect(queueInput.value).toBe(validQueueName);
        vi.useRealTimers();
    });

    it('fetchQueues early-returns when VPN is cleared', async () => {
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx, appState } = createTestContext(container);
        appState.isSempConnected = true;

        await QueueDiscoveryModule.install(ctx);

        // Wait for VPN list to load
        await vi.waitFor(() => {
            expect(container.querySelector('#discovery-vpn-list')!.querySelectorAll('.dropdown-option').length).toBeGreaterThan(0);
        });

        // Select a VPN first
        const vpnOptions = container.querySelector('#discovery-vpn-list')!.querySelectorAll('.dropdown-option');
        (vpnOptions[0] as HTMLElement).click();

        // Wait for queue input to become enabled
        await vi.waitFor(() => {
            const queueInput = container.querySelector('#discovery-queue-input') as HTMLInputElement;
            expect(queueInput.disabled).toBe(false);
        });

        // Now clear the VPN (blur with invalid value triggers selectedVpn = null, which calls fetchQueues)
        vi.useFakeTimers();
        const vpnInput = container.querySelector('#discovery-vpn-input') as HTMLInputElement;
        vpnInput.value = 'invalid-vpn-name';
        vpnInput.dispatchEvent(new Event('blur'));
        vi.advanceTimersByTime(200);

        // After clearing, queue input should be disabled (fetchQueues early-return path)
        const queueInput = container.querySelector('#discovery-queue-input') as HTMLInputElement;
        expect(queueInput.disabled).toBe(true);
        expect(queueInput.value).toBe('');
        vi.useRealTimers();
    });

    it('non-Enter key on VPN input does not trigger refresh', async () => {
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx } = createTestContext(container);
        await QueueDiscoveryModule.install(ctx);

        const vpnInput = container.querySelector('#discovery-vpn-input') as HTMLInputElement;
        const btnRefresh = container.querySelector('#btn-refresh-vpns') as HTMLButtonElement;
        const clickSpy = vi.spyOn(btnRefresh, 'click');

        const ev = new KeyboardEvent('keydown', { key: 'a', cancelable: true });
        vpnInput.dispatchEvent(ev);

        // The `if (e.key === 'Enter')` guard in the inputs' keydown listeners must short-circuit
        // — neither preventDefault nor click() should fire for non-Enter keys.
        expect(clickSpy).not.toHaveBeenCalled();
        expect(ev.defaultPrevented).toBe(false);
        clickSpy.mockRestore();
    });

    it('non-Enter key on queue input does not trigger refresh', async () => {
        const container = createDiscoveryDOM();
        document.body.appendChild(container);
        const { ctx } = createTestContext(container);
        await QueueDiscoveryModule.install(ctx);

        const queueInput = container.querySelector('#discovery-queue-input') as HTMLInputElement;
        const btnRefresh = container.querySelector('#btn-refresh-queues') as HTMLButtonElement;
        const clickSpy = vi.spyOn(btnRefresh, 'click');

        const ev = new KeyboardEvent('keydown', { key: 'a', cancelable: true });
        queueInput.dispatchEvent(ev);

        expect(clickSpy).not.toHaveBeenCalled();
        expect(ev.defaultPrevented).toBe(false);
        clickSpy.mockRestore();
    });

    describe('discovery cache + cancellation', () => {
        it('queue placeholder stays on Loading... until pagination exhausts', async () => {
            const container = createDiscoveryDOM();
            document.body.appendChild(container);
            const { ctx, appState } = createTestContext(container);
            appState.isSempConnected = true;

            // Two queue pages: first with one queue + nextPageUri, then a final page.
            (ctx.sempFetch as any)
                .mockResolvedValueOnce({ ok: true, json: async () => ({ data: [{ msgVpnName: 'default' }] }) })
                .mockResolvedValueOnce({
                    ok: true,
                    json: async () => ({
                        data: [{ queueName: 'q-page-1' }],
                        meta: { paging: { nextPageUri: 'http://broker:8080/page2' } }
                    })
                })
                .mockResolvedValueOnce({ ok: true, json: async () => ({ data: [{ queueName: 'q-page-2' }] }) });

            await QueueDiscoveryModule.install(ctx);

            await vi.waitFor(() => {
                expect(container.querySelector('#discovery-vpn-list')!.querySelectorAll('.dropdown-option').length).toBe(1);
            });
            (container.querySelector('#discovery-vpn-list .dropdown-option') as HTMLElement).click();

            const queueInput = container.querySelector('#discovery-queue-input') as HTMLInputElement;

            // Eventually the second page completes — placeholder flips ONCE at the end.
            await vi.waitFor(() => {
                expect(container.querySelector('#discovery-queue-list')!.querySelectorAll('.dropdown-option').length).toBe(2);
            });
            expect(queueInput.placeholder).toBe('Select a Queue');
        });

        it('caches the queue list — re-selecting same VPN does not re-call sempFetch', async () => {
            const container = createDiscoveryDOM();
            document.body.appendChild(container);
            const { ctx, appState } = createTestContext(container);
            appState.isSempConnected = true;

            await QueueDiscoveryModule.install(ctx);
            await vi.waitFor(() => {
                expect(container.querySelector('#discovery-vpn-list')!.querySelectorAll('.dropdown-option').length).toBeGreaterThan(0);
            });

            // Pick the first VPN, wait for queues to load.
            const vpnOptions = container.querySelector('#discovery-vpn-list')!.querySelectorAll('.dropdown-option');
            (vpnOptions[0] as HTMLElement).click();
            await vi.waitFor(() => {
                expect(container.querySelector('#discovery-queue-list')!.querySelectorAll('.dropdown-option').length).toBe(2);
            });

            const callsAfterFirstSelect = (ctx.sempFetch as any).mock.calls.length;

            // Re-pick the SAME VPN — should hit cache, no new sempFetch.
            (vpnOptions[0] as HTMLElement).click();
            // A fetch, if one were started, calls sempFetch before its first await;
            // a microtask flush lets any such call land.
            for (let i = 0; i < 5; i++) await Promise.resolve();
            expect((ctx.sempFetch as any).mock.calls.length).toBe(callsAfterFirstSelect);

            // Queue dropdown still shows the cached entries.
            expect(container.querySelector('#discovery-queue-list')!.querySelectorAll('.dropdown-option').length).toBe(2);
        });

        it('refresh-queues click invalidates cache for current VPN and refetches', async () => {
            const container = createDiscoveryDOM();
            document.body.appendChild(container);
            const { ctx, appState } = createTestContext(container);
            appState.isSempConnected = true;

            await QueueDiscoveryModule.install(ctx);
            await vi.waitFor(() => {
                expect(container.querySelector('#discovery-vpn-list')!.querySelectorAll('.dropdown-option').length).toBeGreaterThan(0);
            });

            (container.querySelector('#discovery-vpn-list .dropdown-option') as HTMLElement).click();
            await vi.waitFor(() => {
                expect(container.querySelector('#discovery-queue-list')!.querySelectorAll('.dropdown-option').length).toBe(2);
            });
            const callsBefore = (ctx.sempFetch as any).mock.calls.length;

            (container.querySelector('#btn-refresh-queues') as HTMLButtonElement).click();
            await vi.waitFor(() => {
                expect((ctx.sempFetch as any).mock.calls.length).toBeGreaterThan(callsBefore);
            });
        });

        it('older fetchQueues skips cache-write and UI-finalise when superseded after last page', async () => {
            // The post-loop generation check in fetchQueues keeps an older fetch
            // from writing its list into the cache once a newer fetch has started.
            //
            // The race window is narrow: the post-loop check only fires when the gen bump
            // happens AFTER the loop's last successful iteration but BEFORE the
            // for-await's `{done: true}` resolves. The trick used here: spy
            // `ui.renderOptions` so the body's last render call synchronously
            // triggers the refresh-queues click, which calls fetchQueues() → bumps
            // fetchQueuesGen to 2 BEFORE the for-await loop proceeds to its done-check.
            const container = createDiscoveryDOM();
            document.body.appendChild(container);
            const { ctx, appState } = createTestContext(container);
            appState.isSempConnected = true;

            // Sequenced sempFetch: VPNs → 1 VPN, then two pages of queues for it,
            // then for refresh-triggered call #2 return an error so it doesn't cache.
            let queueCalls = 0;
            (ctx.sempFetch as any).mockImplementation(async (url: string) => {
                if (url.includes('/queues')) {
                    queueCalls++;
                    if (queueCalls === 1) {
                        return { ok: true, json: async () => ({
                            data: [{ queueName: 'q1' }],
                            // Matches the real SEMP pagination shape (see queues.json):
                            // the nextPageUri re-uses the /queues endpoint with an opaque
                            // cursor + count. The URL-filter in this mock (/queues check)
                            // dispatches it back to the queue arm, which increments queueCalls.
                            meta: { paging: { nextPageUri: 'http://broker:8080/SEMP/v2/monitor/msgVpns/vpn-a/queues?cursor=opaque-cursor-value&count=100' } }
                        })};
                    }
                    if (queueCalls === 2) {
                        return { ok: true, json: async () => ({
                            data: [{ queueName: 'q2' }]
                        })};
                    }
                    // Refresh-triggered fetch — error response so it doesn't cache.
                    return { ok: false, statusText: 'Simulated mid-flight error' };
                }
                return { ok: true, json: async () => ({ data: [{ msgVpnName: 'vpn-a' }] }) };
            });

            await QueueDiscoveryModule.install(ctx);

            await vi.waitFor(() => {
                expect(container.querySelectorAll('#discovery-vpn-list .dropdown-option').length).toBe(1);
            });

            // The trigger: when ui.renderOptions is invoked with both queues
            // (currentQueueList = ['q1','q2']), synchronously fire the refresh-queues
            // click. That bumps fetchQueuesGen in fetchQueues() BEFORE call #1's
            // for-await loop reaches its post-loop check.
            const queueListEl = container.querySelector('#discovery-queue-list')!;
            const origRenderOptions = discoveryUi.renderOptions;
            let triggered = false;
            const renderSpy = vi.spyOn(discoveryUi, 'renderOptions').mockImplementation(function (this: any, listEl: any, items: any, onSelect: any) {
                origRenderOptions.call(this, listEl, items, onSelect);
                if (!triggered && listEl === queueListEl && Array.isArray(items) && items.length === 2 && items.includes('q2')) {
                    triggered = true;
                    (container.querySelector('#btn-refresh-queues') as HTMLButtonElement).click();
                }
            });

            // Select vpn-a → call #1 of fetchQueues starts (gen=1).
            (container.querySelector('#discovery-vpn-list .dropdown-option') as HTMLElement).click();

            // Wait for the trigger to fire — happens during page-2 body's renderOptions.
            await vi.waitFor(() => { expect(triggered).toBe(true); }, { timeout: 2000 });

            // Wait for both calls to settle (call #2 fails immediately).
            await vi.waitFor(() => {
                // queueCalls = 1 (page1) + 1 (page2) + 1 (refresh-triggered call #2)
                expect(queueCalls).toBeGreaterThanOrEqual(3);
            }, { timeout: 2000 });

            // Call #1 wrote no cache: selecting vpn-a again (which, unlike Refresh,
            // reads the cache first) asks the broker for its queues once more.
            const queueCallsBefore = queueCalls;
            (container.querySelector('#discovery-vpn-list .dropdown-option') as HTMLElement).click();
            await vi.waitFor(() => {
                expect(queueCalls).toBe(queueCallsBefore + 1);
            });

            renderSpy.mockRestore();
        });

        it('drops a page from an older queue fetch once a newer fetch has taken over', async () => {
            // The in-loop generation check in fetchQueues: a Refresh (or a quick VPN
            // switch) starts a newer fetch while the older one still waits for a
            // page; that late page must not merge into the newer list.
            const container = createDiscoveryDOM();
            document.body.appendChild(container);
            const { ctx, appState } = createTestContext(container);
            appState.isSempConnected = true;

            const staleJson = vi.fn(async () => ({ data: [{ queueName: 'stale-queue' }] }));
            let releaseStale!: () => void;
            const stale = new Promise<{ ok: boolean; json: typeof staleJson }>((resolve) => {
                releaseStale = () => resolve({ ok: true, json: staleJson });
            });
            let queueCalls = 0;
            (ctx.sempFetch as any).mockImplementation(async (url: string) => {
                if (url.includes('/queues')) {
                    queueCalls++;
                    if (queueCalls === 1) return stale;
                    return { ok: true, json: async () => ({ data: [{ queueName: 'fresh-queue' }] }) };
                }
                return { ok: true, json: async () => ({ data: [{ msgVpnName: 'vpn-a' }] }) };
            });

            await QueueDiscoveryModule.install(ctx);
            await vi.waitFor(() => {
                expect(container.querySelectorAll('#discovery-vpn-list .dropdown-option').length).toBe(1);
            });

            // Select vpn-a: the first queue fetch starts and waits for its page.
            (container.querySelector('#discovery-vpn-list .dropdown-option') as HTMLElement).click();
            await vi.waitFor(() => { expect(queueCalls).toBe(1); });

            // Refresh starts a newer fetch, which completes at once.
            (container.querySelector('#btn-refresh-queues') as HTMLButtonElement).click();
            const queueList = container.querySelector('#discovery-queue-list')!;
            const shown = () => Array.from(queueList.querySelectorAll('.dropdown-option')).map(o => o.textContent);
            await vi.waitFor(() => { expect(shown()).toEqual(['fresh-queue']); });

            // The older fetch's page arrives late: it is read, then dropped.
            releaseStale();
            await vi.waitFor(() => { expect(staleJson).toHaveBeenCalledTimes(1); });
            await new Promise(resolve => setTimeout(resolve, 0));
            expect(shown()).toEqual(['fresh-queue']);
            expect(queueCalls).toBe(2);
        });

        /** A VPN answer the test releases by hand, and a reader of the shown VPN options. */
        function heldVpnPage(names: string[]) {
            const json = vi.fn(async () => ({ data: names.map(msgVpnName => ({ msgVpnName })) }));
            let release!: () => void;
            const page = new Promise<{ ok: boolean; json: typeof json }>((resolve) => {
                release = () => resolve({ ok: true, json });
            });
            return { page, json, release: () => release() };
        }
        const shownVpns = (container: HTMLElement) =>
            Array.from(container.querySelectorAll('#discovery-vpn-list .dropdown-option'), o => o.textContent);

        it('drops a page from an older VPN fetch once a Refresh has started a newer one', async () => {
            // Refresh (or Enter in the VPN box) while the first VPN fetch waits for
            // its page: the late page must not merge into the newer list.
            const container = createDiscoveryDOM();
            document.body.appendChild(container);
            const { ctx, appState } = createTestContext(container);
            appState.isSempConnected = true;
            const stale = heldVpnPage(['default', 'dev']);
            let vpnCalls = 0;
            (ctx.sempFetch as any).mockImplementation(async () => {
                vpnCalls++;
                if (vpnCalls === 1) return stale.page;
                return { ok: true, json: async () => ({ data: [{ msgVpnName: 'default' }, { msgVpnName: 'dev' }] }) };
            });

            await QueueDiscoveryModule.install(ctx);
            await vi.waitFor(() => { expect(vpnCalls).toBe(1); });
            (container.querySelector('#btn-refresh-vpns') as HTMLButtonElement).click();
            await vi.waitFor(() => { expect(shownVpns(container)).toEqual(['default', 'dev']); });

            stale.release();
            await vi.waitFor(() => { expect(stale.json).toHaveBeenCalledTimes(1); });
            await new Promise(resolve => setTimeout(resolve, 0));
            expect(shownVpns(container)).toEqual(['default', 'dev']);

            // The newer fetch's list is the one cached: served again, it shows no duplicates.
            ctx.eventBus.emit('app:state-change', { key: 'isSempConnected', value: true });
            await new Promise(resolve => setTimeout(resolve, 0));
            expect(vpnCalls).toBe(2);
            expect(shownVpns(container)).toEqual(['default', 'dev']);
        });

        it('an older VPN fetch superseded after its last page leaves the cache and the placeholder to the newer one', async () => {
            // The post-loop generation check: the Refresh lands between the last
            // page and the end of the stream, so only the newer fetch may finish.
            const container = createDiscoveryDOM();
            document.body.appendChild(container);
            const { ctx, appState } = createTestContext(container);
            appState.isSempConnected = true;
            let vpnCalls = 0;
            (ctx.sempFetch as any).mockImplementation(async () => {
                vpnCalls++;
                if (vpnCalls === 1) return { ok: true, json: async () => ({ data: [{ msgVpnName: 'default' }] }) };
                return new Promise(() => {}); // the newer fetch is still waiting
            });
            const vpnListEl = container.querySelector('#discovery-vpn-list')!;
            const origRenderOptions = discoveryUi.renderOptions;
            let triggered = false;
            const renderSpy = vi.spyOn(discoveryUi, 'renderOptions').mockImplementation(function (this: any, listEl: any, items: any, onSelect: any) {
                origRenderOptions.call(this, listEl, items, onSelect);
                if (!triggered && listEl === vpnListEl && items.includes('default')) {
                    triggered = true;
                    (container.querySelector('#btn-refresh-vpns') as HTMLButtonElement).click();
                }
            });

            await QueueDiscoveryModule.install(ctx);
            await vi.waitFor(() => { expect(vpnCalls).toBe(2); });
            await new Promise(resolve => setTimeout(resolve, 0));
            const vpnInput = container.querySelector('#discovery-vpn-input') as HTMLInputElement;
            expect(vpnInput.placeholder).toBe('Loading...');
            renderSpy.mockRestore();
        });

        it('a VPN or queue page that lands after a SEMP disconnect is the old broker\'s: nothing of it is shown or cached', async () => {
            const container = createDiscoveryDOM();
            document.body.appendChild(container);
            const { ctx, appState, eventBus } = createTestContext(container);
            appState.isSempConnected = true;
            const oldVpns = heldVpnPage(['vpn-a', 'gone-vpn']);
            const oldQueue = vi.fn(async () => ({ data: [{ queueName: 'old-queue' }] }));
            let releaseQueue!: () => void;
            let vpnCalls = 0;
            let queueCalls = 0;
            (ctx.sempFetch as any).mockImplementation(async (url: string) => {
                if (url.includes('/queues')) {
                    queueCalls++;
                    if (queueCalls === 1) return new Promise(resolve => { releaseQueue = () => resolve({ ok: true, json: oldQueue }); });
                    return { ok: true, json: async () => ({ data: [{ queueName: 'new-queue' }] }) };
                }
                vpnCalls++;
                if (vpnCalls === 2) return oldVpns.page;
                return { ok: true, json: async () => ({ data: [{ msgVpnName: 'vpn-a' }] }) };
            });
            const connect = (up: boolean) => {
                appState.isSempConnected = up;
                eventBus.emit('app:state-change', { key: 'isSempConnected', value: up });
            };

            // A queue fetch for vpn-a and a VPN Refresh are both in flight when SEMP drops.
            await QueueDiscoveryModule.install(ctx);
            await vi.waitFor(() => { expect(shownVpns(container)).toEqual(['vpn-a']); });
            (container.querySelector('#discovery-vpn-list .dropdown-option') as HTMLElement).click();
            await vi.waitFor(() => { expect(queueCalls).toBe(1); });
            (container.querySelector('#btn-refresh-vpns') as HTMLButtonElement).click();
            await vi.waitFor(() => { expect(vpnCalls).toBe(2); });
            connect(false);
            oldVpns.release();
            releaseQueue();
            await vi.waitFor(() => { expect(oldQueue).toHaveBeenCalledTimes(1); });
            await new Promise(resolve => setTimeout(resolve, 0));

            // Reconnected (perhaps to another broker with a VPN of the same name):
            // both lists are fetched again, not served from what the old pages left.
            connect(true);
            const vpnInput = container.querySelector('#discovery-vpn-input') as HTMLInputElement;
            await vi.waitFor(() => { expect(vpnInput.placeholder).toBe('Select a Message VPN'); });
            expect(vpnCalls).toBe(3);
            expect(shownVpns(container)).toEqual(['vpn-a']);
            (container.querySelector('#discovery-vpn-list .dropdown-option') as HTMLElement).click();
            const shownQueues = () => Array.from(container.querySelectorAll('#discovery-queue-list .dropdown-option'), o => o.textContent);
            await vi.waitFor(() => { expect(shownQueues()).toEqual(['new-queue']); });
            expect(queueCalls).toBe(2);
        });

        it('new access rules drop the picks and caches and list the VPNs again, as after a connect', async () => {
            const container = createDiscoveryDOM();
            document.body.appendChild(container);
            const { ctx, appState, eventBus } = createTestContext(container);
            appState.isSempConnected = true;
            let vpnCalls = 0;
            let queueCalls = 0;
            (ctx.sempFetch as any).mockImplementation(async (url: string) => {
                if (url.includes('/queues')) {
                    queueCalls++;
                    return { ok: true, json: async () => ({ data: [{ queueName: 'q1' }] }) };
                }
                vpnCalls++;
                // The second read, after the change, no longer includes 'secret'.
                const data = vpnCalls === 1 ? [{ msgVpnName: 'open' }, { msgVpnName: 'secret' }] : [{ msgVpnName: 'open' }];
                return { ok: true, json: async () => ({ data }) };
            });

            await QueueDiscoveryModule.install(ctx);
            await vi.waitFor(() => { expect(shownVpns(container)).toEqual(['open', 'secret']); });
            const vpnInput = container.querySelector('#discovery-vpn-input') as HTMLInputElement;
            const queueInput = container.querySelector('#discovery-queue-input') as HTMLInputElement;
            const btnCopy = container.querySelector('#btn-copy-config') as HTMLButtonElement;
            (container.querySelector('#discovery-vpn-list .dropdown-option') as HTMLElement).click();
            await vi.waitFor(() => { expect(queueInput.disabled).toBe(false); });
            (container.querySelector('#discovery-queue-list .dropdown-option') as HTMLElement).click();
            expect(btnCopy.disabled).toBe(false);

            eventBus.emit('rbac:changed');

            expect([vpnInput.value, queueInput.value, queueInput.disabled, btnCopy.disabled]).toEqual(['', '', true, true]);
            await vi.waitFor(() => { expect(shownVpns(container)).toEqual(['open']); });
            expect(vpnCalls).toBe(2);
            // The queue cache went too: picking the VPN again reads its queues.
            (container.querySelector('#discovery-vpn-list .dropdown-option') as HTMLElement).click();
            await vi.waitFor(() => { expect(queueCalls).toBe(2); });
        });

        it('a VPN or queue page that lands after new access rules is the old rules\': nothing of it is shown or cached', async () => {
            const container = createDiscoveryDOM();
            document.body.appendChild(container);
            const { ctx, appState, eventBus } = createTestContext(container);
            appState.isSempConnected = true;
            const oldVpns = heldVpnPage(['open', 'secret']);
            const oldQueue = vi.fn(async () => ({ data: [{ queueName: 'old-queue' }] }));
            let releaseQueue!: () => void;
            let vpnCalls = 0;
            let queueCalls = 0;
            (ctx.sempFetch as any).mockImplementation(async (url: string) => {
                if (url.includes('/queues')) {
                    queueCalls++;
                    if (queueCalls === 1) return new Promise(resolve => { releaseQueue = () => resolve({ ok: true, json: oldQueue }); });
                    return { ok: true, json: async () => ({ data: [{ queueName: 'new-queue' }] }) };
                }
                vpnCalls++;
                if (vpnCalls === 2) return oldVpns.page;
                return { ok: true, json: async () => ({ data: [{ msgVpnName: 'open' }] }) };
            });

            await QueueDiscoveryModule.install(ctx);
            await vi.waitFor(() => { expect(shownVpns(container)).toEqual(['open']); });
            (container.querySelector('#discovery-vpn-list .dropdown-option') as HTMLElement).click();
            await vi.waitFor(() => { expect(queueCalls).toBe(1); });
            (container.querySelector('#btn-refresh-vpns') as HTMLButtonElement).click();
            await vi.waitFor(() => { expect(vpnCalls).toBe(2); });

            // Both reads are in flight when the access rules change.
            eventBus.emit('rbac:changed');
            oldVpns.release();
            releaseQueue();
            await vi.waitFor(() => { expect(oldQueue).toHaveBeenCalledTimes(1); });
            const vpnInput = container.querySelector('#discovery-vpn-input') as HTMLInputElement;
            await vi.waitFor(() => { expect(vpnInput.placeholder).toBe('Select a Message VPN'); });

            expect(vpnCalls).toBe(3);
            expect(shownVpns(container)).toEqual(['open']);
            const shownQueues = () => Array.from(container.querySelectorAll('#discovery-queue-list .dropdown-option'), o => o.textContent);
            // The reset drew the queue list empty, and the late page did not fill it.
            expect(shownQueues()).toEqual(['No items found']);
            (container.querySelector('#discovery-vpn-list .dropdown-option') as HTMLElement).click();
            await vi.waitFor(() => { expect(shownQueues()).toEqual(['new-queue']); });
            expect(queueCalls).toBe(2);
        });

        it('new access rules while SEMP is disconnected read nothing', async () => {
            const container = createDiscoveryDOM();
            document.body.appendChild(container);
            const { ctx, eventBus } = createTestContext(container);
            await QueueDiscoveryModule.install(ctx);

            eventBus.emit('rbac:changed');
            await new Promise(resolve => setTimeout(resolve, 0));

            expect(ctx.sempFetch).not.toHaveBeenCalled();
        });

        it('refresh-vpns click invalidates VPN + queue caches', async () => {
            const container = createDiscoveryDOM();
            document.body.appendChild(container);
            const { ctx, appState } = createTestContext(container);
            appState.isSempConnected = true;

            await QueueDiscoveryModule.install(ctx);

            // Helper: wait until the real VPN data has rendered into the dropdown.
            // The synchronous part of refresh-vpns first writes a "No items found"
            // placeholder, so checking for `.length > 0` is unsafe — match by text.
            const waitForVpnsRendered = () =>
                vi.waitFor(() => {
                    const opts = container.querySelector('#discovery-vpn-list')!.querySelectorAll('.dropdown-option');
                    const labels = Array.from(opts).map(o => o.textContent);
                    expect(labels).toContain('default');
                });

            await waitForVpnsRendered();

            (container.querySelector('#discovery-vpn-list .dropdown-option') as HTMLElement).click();
            await vi.waitFor(() => {
                expect(container.querySelector('#discovery-queue-list')!.querySelectorAll('.dropdown-option').length).toBe(2);
            });
            const callsBefore = (ctx.sempFetch as any).mock.calls.length;

            (container.querySelector('#btn-refresh-vpns') as HTMLButtonElement).click();
            await vi.waitFor(() => {
                // VPN refetch — at minimum the VPN endpoint is called again.
                expect((ctx.sempFetch as any).mock.calls.length).toBeGreaterThan(callsBefore);
            });

            // After refresh, the dropdown briefly shows "No items found" before the
            // real options re-render — wait for the real data, then re-select.
            await waitForVpnsRendered();
            const callsAfterVpnRefresh = (ctx.sempFetch as any).mock.calls.length;
            (container.querySelector('#discovery-vpn-list .dropdown-option') as HTMLElement).click();
            await vi.waitFor(() => {
                expect((ctx.sempFetch as any).mock.calls.length).toBeGreaterThan(callsAfterVpnRefresh);
            });
        });
    });

});
