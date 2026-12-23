import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ConnectionsModule } from '../../../src/modules/connections/module';
import { ui } from '../../../src/modules/connections/ui.js';
import { config } from '../../../src/modules/connections/config.js';
import { createEventBus } from '../../../src/core/event-bus';
import { createManagedProfile } from '../../../src/core/services/managed-profile';
import { INPUT_DEBOUNCE_MS } from '../../../src/core/timing';
import { DEFAULT_CONN_CONFIG } from '../../../src/core/connections/conn-modes';
import { DEFAULT_CONNECT_TIMEOUT_MS, MAX_MESSAGES_PER_QUEUE } from '../../../src/core/connections/defaults';
import { logger } from '../../../src/core/logger';
import { createSolaceMock } from '../../setup';
import { loadModuleDOM } from '../../helpers/loadModuleDOM';
import type { AppContext, AppState, EventBus } from '../../../src/core/types';
import { completeContext } from '../../helpers/appContext';
import { answerConfirm } from '../../helpers/confirmDialog';
import type { ConnectionConfig } from '../../../src/core/connections/types';

/** A saved config with fields missing, which applyConfig tolerates. */
const asConfig = (c: object) => c as ConnectionConfig;

function createConnectionsDOM() {
    // Load the real connections template so the test DOM matches what ships.
    return loadModuleDOM('connections');
}

function createTestContext(container: HTMLElement): { ctx: AppContext; eventBus: EventBus; appState: AppState } {
    const eventBus = createEventBus();
    const appState: AppState = {
        activeModuleId: null, isConnected: false, selectedVpn: null,
        solaceConnection: null, sempCredentials: null, isSempConnected: false
    };
    const ctx: AppContext = completeContext({
        container,
        appState,
        eventBus,
        setState: vi.fn((key: keyof AppState, value: any) => { (appState as any)[key] = value; }),
        loadSelf: vi.fn(),
        sempFetch: vi.fn(),
        managedProfile: createManagedProfile(),
        copyToClipboard: vi.fn(),
    });
    return { ctx, eventBus, appState };
}

/** The minimum valid Direct Solace form: host, port, VPN and username. */
function fillSolaceForm(container: HTMLElement, vpn = 'default') {
    (container.querySelector('#conn-host') as HTMLInputElement).value = 'broker.test';
    (container.querySelector('#solace-port') as HTMLInputElement).value = '8080';
    (container.querySelector('#solace-vpn') as HTMLInputElement).value = vpn;
    (container.querySelector('#solace-username') as HTMLInputElement).value = 'admin';
}

/** A #toast-container, so a test can read the toasts shown. */
function toastContainer(): HTMLElement {
    const c = document.createElement('div');
    c.id = 'toast-container';
    document.body.appendChild(c);
    return c;
}

/** Answer the open VPN-switch question (the core confirm dialog); returns the question asked. */
const answerSwitch = answerConfirm;

/** The typed handler solace-client registered on the n-th session for `event` (the first registration). */
function sessionHandler(event: string, n = 0): (...args: any[]) => void {
    const session = (window as any).solace.SolclientFactory.createSession.mock.results[n].value;
    return session.on.mock.calls.find((c: any[]) => c[0] === event)[1];
}

describe('ConnectionsModule', () => {
    let container: HTMLElement;

    beforeEach(() => {
        const solaceMock = createSolaceMock();
        (window as any).solace = solaceMock;
        container = createConnectionsDOM();
        document.body.appendChild(container);
    });

    it('loads saved config on install', async () => {
        const savedCfg = {
            host: 'saved.test',
            solace: { protocol: 'ws', port: '9090', vpn: 'saved-vpn', user: 'saved-user', authMode: 'basic' },
            semp: { protocol: 'https', port: '1234', user: 'semp-user' }
        };
        vi.spyOn(config, 'load').mockReturnValue(asConfig(savedCfg));

        const { ctx } = createTestContext(container);
        await ConnectionsModule.install(ctx);

        const host = container.querySelector('#conn-host') as HTMLInputElement;
        expect(host.value).toBe('saved.test');
    });

    // applyConfig guards each top-level field individually
    // so a corrupted/partial localStorage blob — manual user edit, browser-extension
    // write, future cross-version migration — doesn't crash install with a TypeError
    // on `cfg.solace.protocol` etc. The two tests below exercise the falsy branches.
    it('applyConfig with sparse object (host only) does not throw on missing solace/semp', async () => {
        vi.spyOn(config, 'load').mockReturnValue({ host: 'broker.test' } as any);
        const port = container.querySelector('#solace-port') as HTMLInputElement;
        const sempUser = container.querySelector('#semp-username') as HTMLInputElement;
        const portBefore = port.value;
        const sempUserBefore = sempUser.value;

        const { ctx } = createTestContext(container);
        await ConnectionsModule.install(ctx);

        const host = container.querySelector('#conn-host') as HTMLInputElement;
        expect(host.value).toBe('broker.test');
        // The missing solace/semp branches were skipped — fields untouched.
        expect(port.value).toBe(portBefore);
        expect(sempUser.value).toBe(sempUserBefore);
    });

    it('applyConfig with sparse object (solace.vpn only) does not throw on missing host/semp', async () => {
        vi.spyOn(config, 'load').mockReturnValue({ solace: { vpn: 'sparse-vpn' } } as any);
        const host = container.querySelector('#conn-host') as HTMLInputElement;
        const sempUser = container.querySelector('#semp-username') as HTMLInputElement;
        const hostBefore = host.value;
        const sempUserBefore = sempUser.value;

        const { ctx } = createTestContext(container);
        await ConnectionsModule.install(ctx);

        const vpn = container.querySelector('#solace-vpn') as HTMLInputElement;
        expect(vpn.value).toBe('sparse-vpn');
        // The missing host + semp branches were skipped — fields untouched.
        expect(host.value).toBe(hostBefore);
        expect(sempUser.value).toBe(sempUserBefore);
    });

    it('save button saves config to localStorage and shows a toast', async () => {
        // Ensure the toast container exists (injected by src/index.html in prod;
        // our module test DOM only has the connections template).
        if (!document.getElementById('toast-container')) {
            const c = document.createElement('div');
            c.id = 'toast-container';
            document.body.appendChild(c);
        }

        const { ctx } = createTestContext(container);
        await ConnectionsModule.install(ctx);

        const btnSave = container.querySelector('#btn-save-config') as HTMLButtonElement;
        btnSave.click();

        expect(localStorage.setItem).toHaveBeenCalledWith('solace_utility_config', expect.stringMatching(/^OBF1:/));
        const toast = document.querySelector('#toast-container .toast.toast--ok');
        expect(toast).not.toBeNull();
        expect(toast!.textContent).toMatch(/saved/i);
    });

    it('save button shows error toast when config.save returns false', async () => {
        if (!document.getElementById('toast-container')) {
            const c = document.createElement('div');
            c.id = 'toast-container';
            document.body.appendChild(c);
        }

        vi.spyOn(config, 'save').mockReturnValue(false);

        const { ctx } = createTestContext(container);
        await ConnectionsModule.install(ctx);

        const btnSave = container.querySelector('#btn-save-config') as HTMLButtonElement;
        btnSave.click();

        const errorToast = document.querySelector('#toast-container .toast.toast--error');
        expect(errorToast).not.toBeNull();
        expect(errorToast!.textContent).toMatch(/failed/i);
        // No success toast should have been added.
        expect(document.querySelector('#toast-container .toast.toast--ok')).toBeNull();
    });

    describe('client name identifier validation', () => {
        // Covers the >100-char branch and the save-button early-return
        // on invalid clientNameId. Without either check an over-length or
        // invalid identifier would reach the SDK and fail late at connect
        // time with a generic broker error instead of the inline UI message.
        it('blocks save and shows inline error when clientNameId exceeds 100 characters', async () => {
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            const input = container.querySelector('#solace-client-name-id') as HTMLInputElement;
            const errEl = container.querySelector('#solace-client-name-id-error') as HTMLElement;
            input.value = 'a'.repeat(101);

            const saveSpy = vi.spyOn(config, 'save');
            const btnSave = container.querySelector('#btn-save-config') as HTMLButtonElement;
            btnSave.click();

            expect(errEl.textContent).toBe('Must not exceed 100 characters.');
            expect(input.classList.contains('is-invalid')).toBe(true);
            // Early-return at the >100-char validation path must skip the save.
            expect(saveSpy).not.toHaveBeenCalled();
            saveSpy.mockRestore();
        });

        it('clears the is-invalid class and error text eagerly on the first input event after a failure', async () => {
            // Covers the truthy branch of the `classList.contains('is-invalid')`
            // guard in the field's input listener -- the user-facing "red border clears as
            // soon as I start correcting" behavior. The save-button >100-char
            // test above installs the invalid state; this test installs it
            // via blur (the second site that adds is-invalid) and then drives
            // the input handler to clear it.
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            const input = container.querySelector('#solace-client-name-id') as HTMLInputElement;
            const errEl = container.querySelector('#solace-client-name-id-error') as HTMLElement;

            // Install invalid state via the blur path (>100 chars triggers
            // validateClientNameId's overlength branch on blur).
            input.value = 'a'.repeat(101);
            input.dispatchEvent(new Event('blur'));
            expect(input.classList.contains('is-invalid')).toBe(true);
            expect(errEl.textContent).toBe('Must not exceed 100 characters.');

            // First input event after the error: truthy branch fires, class
            // and error text are cleared eagerly so the user doesn't see a
            // stuck red border while correcting.
            input.value = 'a'.repeat(50);
            input.dispatchEvent(new Event('input'));
            expect(input.classList.contains('is-invalid')).toBe(false);
            expect(errEl.textContent).toBe('');
        });
    });

    // The provisioned and destination connections take the constant; the
    // Direct form's box repeats it in the template.
    it('starts the Connect Timeout box at the default connect timeout', async () => {
        const { ctx } = createTestContext(container);
        await ConnectionsModule.install(ctx);
        expect((container.querySelector('#sol-connect-timeout') as HTMLInputElement).value).toBe(String(DEFAULT_CONNECT_TIMEOUT_MS));
    });

    // HTML cannot import the constant: both forms' Max Messages inputs repeat it.
    it.each(['#sol-max-messages', '#managed-max-messages'])('caps %s at the largest message cap', (selector) => {
        document.body.replaceChildren(); // jsdom looks an id up in the document, where the Direct form has it too
        const input = loadModuleDOM('connections', 'managed').querySelector(selector) as HTMLInputElement;
        expect(input.getAttribute('max')).toBe(String(MAX_MESSAGES_PER_QUEUE));
    });

    describe('max-messages cap validation', () => {
        it('persists a valid integer value to localStorage on Save (without emitting — Connect is the only emitter)', async () => {
            vi.useFakeTimers();
            const { ctx, eventBus } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            const received: number[] = [];
            eventBus.on('config:max-messages-changed', ({ value }) => received.push(value));

            const input = container.querySelector('#sol-max-messages') as HTMLInputElement;
            input.value = '250';

            const btnSave = container.querySelector('#btn-save-config') as HTMLButtonElement;
            btnSave.click();

            // Save persists but does NOT emit — the cap only takes effect at Connect.
            expect(received).toEqual([]);
            // Decode via config.load() rather than JSON.parse — storage is OBF1-encoded.
            const storedValue = (localStorage.setItem as any).mock.calls.at(-1)[1];
            (localStorage.getItem as any).mockReturnValue(storedValue);
            const saved = config.load()!;
            expect(saved.solace.maxMessagesPerQueue).toBe(250);
            vi.useRealTimers();
        });

        it('blocks save and shows inline error when value is non-integer', async () => {
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            const input = container.querySelector('#sol-max-messages') as HTMLInputElement;
            const errBox = container.querySelector('#sol-max-messages-error') as HTMLElement;
            input.value = '3.5';

            const calls = (localStorage.setItem as any).mock.calls.length;
            const btnSave = container.querySelector('#btn-save-config') as HTMLButtonElement;
            btnSave.click();

            expect((localStorage.setItem as any).mock.calls.length).toBe(calls);
            expect(input.classList.contains('is-invalid')).toBe(true);
            expect(errBox.textContent).toMatch(/whole number/i);
        });

        it('blocks save and shows inline error when value exceeds 10000', async () => {
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            const input = container.querySelector('#sol-max-messages') as HTMLInputElement;
            const errBox = container.querySelector('#sol-max-messages-error') as HTMLElement;
            input.value = '10001';

            const calls = (localStorage.setItem as any).mock.calls.length;
            const btnSave = container.querySelector('#btn-save-config') as HTMLButtonElement;
            btnSave.click();

            expect((localStorage.setItem as any).mock.calls.length).toBe(calls);
            expect(input.classList.contains('is-invalid')).toBe(true);
            expect(errBox.textContent).toMatch(/10000/);
        });

        it('blocks save for empty or zero or negative values', async () => {
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            const input = container.querySelector('#sol-max-messages') as HTMLInputElement;
            const btnSave = container.querySelector('#btn-save-config') as HTMLButtonElement;

            for (const bad of ['', '0', '-5', 'abc']) {
                (localStorage.setItem as any).mockClear();
                input.value = bad;
                btnSave.click();
                expect((localStorage.setItem as any).mock.calls.length).toBe(0);
                expect(input.classList.contains('is-invalid')).toBe(true);
            }
        });

        it('debounces input validation and clears inline error after the debounce window', async () => {
            vi.useFakeTimers();
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            const input = container.querySelector('#sol-max-messages') as HTMLInputElement;
            const errBox = container.querySelector('#sol-max-messages-error') as HTMLElement;

            // Put the input in an invalid state via blur (synchronous — blur runs validate immediately).
            input.value = '10001';
            input.dispatchEvent(new Event('blur'));
            expect(input.classList.contains('is-invalid')).toBe(true);

            // Typing a valid value schedules validation; not yet committed.
            input.value = '500';
            input.dispatchEvent(new Event('input'));
            expect(input.classList.contains('is-invalid')).toBe(true);
            expect(errBox.textContent).not.toBe('');

            // After the debounce window, validation runs and clears the error.
            vi.advanceTimersByTime(INPUT_DEBOUNCE_MS);
            expect(input.classList.contains('is-invalid')).toBe(false);
            expect(errBox.textContent).toBe('');

            vi.useRealTimers();
        });

        it('a second input event before the debounce window cancels the prior timer', async () => {
            // The validation reads the field when its timer fires, so a timer
            // that survived would validate the latest value early. Typing a valid
            // value and then an invalid one shows it: no error may appear at the
            // first timer's deadline, only one window after the second keystroke.
            vi.useFakeTimers();
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            const input = container.querySelector('#sol-max-messages') as HTMLInputElement;
            const errBox = container.querySelector('#sol-max-messages-error') as HTMLElement;

            input.value = '500';
            input.dispatchEvent(new Event('input'));
            vi.advanceTimersByTime(100);
            input.value = '10001';
            input.dispatchEvent(new Event('input'));

            // Past the first timer's deadline, before the second's.
            vi.advanceTimersByTime(INPUT_DEBOUNCE_MS - 50);
            expect(input.classList.contains('is-invalid')).toBe(false);
            expect(errBox.textContent).toBe('');

            vi.advanceTimersByTime(50);
            expect(input.classList.contains('is-invalid')).toBe(true);
            expect(errBox.textContent).toBe(`Must not exceed ${MAX_MESSAGES_PER_QUEUE}.`);

            vi.useRealTimers();
        });

        it('blur cancels a pending input-debounce timer and validates immediately', async () => {
            vi.useFakeTimers();
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            const input = container.querySelector('#sol-max-messages') as HTMLInputElement;
            const errBox = container.querySelector('#sol-max-messages-error') as HTMLElement;

            // Start with an invalid+blurred state.
            input.value = '10001';
            input.dispatchEvent(new Event('blur'));
            expect(input.classList.contains('is-invalid')).toBe(true);

            // Type a valid value — schedules debounced validation.
            input.value = '500';
            input.dispatchEvent(new Event('input'));
            expect(input.classList.contains('is-invalid')).toBe(true);  // not committed yet

            // Blur before the debounce fires — must cancel the timer and run validate now.
            input.dispatchEvent(new Event('blur'));
            expect(input.classList.contains('is-invalid')).toBe(false);
            expect(errBox.textContent).toBe('');

            // The field stays valid once the debounce window has passed.
            vi.advanceTimersByTime(INPUT_DEBOUNCE_MS * 2);
            expect(input.classList.contains('is-invalid')).toBe(false);

            vi.useRealTimers();
        });

        it('loads saved maxMessagesPerQueue into the input on install', async () => {
            const savedCfg = {
                host: 'x', solace: { maxMessagesPerQueue: 1500 }, semp: {}
            };
            vi.spyOn(config, 'load').mockReturnValue(asConfig(savedCfg));
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);
            const input = container.querySelector('#sol-max-messages') as HTMLInputElement;
            expect(input.value).toBe('1500');
        });

        it('emits config:max-messages-changed on Connect click from the live input value (no Save required)', async () => {
            const { ctx, eventBus } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            const received: number[] = [];
            eventBus.on('config:max-messages-changed', ({ value }) => received.push(value));

            // Populate the required fields + edit cap in modal without saving.
            (container.querySelector('#conn-host') as HTMLInputElement).value = 'broker.test';
            (container.querySelector('#solace-port') as HTMLInputElement).value = '8080';
            (container.querySelector('#solace-vpn') as HTMLInputElement).value = 'default';
            (container.querySelector('#solace-username') as HTMLInputElement).value = 'admin';
            (container.querySelector('#sol-max-messages') as HTMLInputElement).value = '42';

            const btnSolace = container.querySelector('#btn-solace-connect') as HTMLButtonElement;
            btnSolace.click();

            expect(received).toEqual([42]);
        });

        it('does not emit on Connect when cap input is invalid', async () => {
            const { ctx, eventBus } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            const received: number[] = [];
            eventBus.on('config:max-messages-changed', ({ value }) => received.push(value));

            (container.querySelector('#conn-host') as HTMLInputElement).value = 'broker.test';
            (container.querySelector('#solace-port') as HTMLInputElement).value = '8080';
            (container.querySelector('#solace-vpn') as HTMLInputElement).value = 'default';
            (container.querySelector('#solace-username') as HTMLInputElement).value = 'admin';
            (container.querySelector('#sol-max-messages') as HTMLInputElement).value = '99999';

            const btnSolace = container.querySelector('#btn-solace-connect') as HTMLButtonElement;
            btnSolace.click();

            expect(received).toEqual([]);
        });
    });

    it('load button loads config from localStorage', async () => {
        vi.useFakeTimers();
        const savedCfg = { host: 'loaded.test', solace: { vpn: 'loaded-vpn' }, semp: {} };
        vi.spyOn(config, 'load').mockReturnValue(asConfig(savedCfg));

        const { ctx } = createTestContext(container);
        await ConnectionsModule.install(ctx);

        const btnLoad = container.querySelector('#btn-load-config') as HTMLButtonElement;
        btnLoad.click();

        const host = container.querySelector('#conn-host') as HTMLInputElement;
        expect(host.value).toBe('loaded.test');
        vi.useRealTimers();
    });

    it('reset button clears all fields', async () => {
        vi.useFakeTimers();
        const { ctx } = createTestContext(container);
        await ConnectionsModule.install(ctx);

        // Pre-populate URL Paths so we can prove the reset reaches both —
        // the fields default to empty in the template, so a no-op reset would
        // pass the assertion vacuously. Opened as a user would, so the reset
        // must also close them.
        const solUrlPath = container.querySelector('#solace-url-path') as HTMLInputElement;
        const sempUrlPath = container.querySelector('#semp-url-path') as HTMLInputElement;
        (container.querySelector('#btn-solace-url-path-add') as HTMLButtonElement).click();
        (container.querySelector('#btn-semp-url-path-add') as HTMLButtonElement).click();
        solUrlPath.value = '/solace';
        sempUrlPath.value = '/api';

        const btnReset = container.querySelector('#btn-reset-form') as HTMLButtonElement;
        btnReset.click();

        const host = container.querySelector('#conn-host') as HTMLInputElement;
        expect(host.value).toBe('');
        const vpn = container.querySelector('#solace-vpn') as HTMLInputElement;
        expect(vpn.value).toBe('');
        expect(solUrlPath.value).toBe('');
        expect(sempUrlPath.value).toBe('');
        expect(urlPathOpen()).toEqual({ solace: false, semp: false });
        vi.useRealTimers();
    });

    /** Whether each card's URL Path field is open (core/optional-field.ts). */
    const urlPathOpen = () => ({
        solace: container.querySelector('#solace-url-path-field')!.classList.contains('is-open'),
        semp: container.querySelector('#semp-url-path-field')!.classList.contains('is-open'),
    });

    // URL Path round-trip: save persists what the user typed, applyConfig
    // restores it on install. These two halves together prove a user's path
    // survives a browser refresh — the only behaviour that matters.
    describe('URL Path persistence', () => {
        it('save persists both Solace and SEMP URL paths into the saved config', async () => {
            if (!document.getElementById('toast-container')) {
                const c = document.createElement('div');
                c.id = 'toast-container';
                document.body.appendChild(c);
            }

            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            (container.querySelector('#solace-url-path') as HTMLInputElement).value = '/solace';
            (container.querySelector('#semp-url-path') as HTMLInputElement).value = '/api';

            const btnSave = container.querySelector('#btn-save-config') as HTMLButtonElement;
            btnSave.click();

            // Decode via config.load() — storage is OBF1-encoded.
            const storedValue = (localStorage.setItem as any).mock.calls.at(-1)[1];
            (localStorage.getItem as any).mockReturnValue(storedValue);
            const saved = config.load()!;
            expect(saved.solace.urlPath).toBe('/solace');
            expect(saved.semp.urlPath).toBe('/api');
        });

        it('applyConfig populates URL Path inputs from saved config on install', async () => {
            const savedCfg = {
                host: 'broker.test',
                solace: { urlPath: '/solace' },
                semp: { urlPath: '/api' }
            };
            vi.spyOn(config, 'load').mockReturnValue(asConfig(savedCfg));

            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            const solUrlPath = container.querySelector('#solace-url-path') as HTMLInputElement;
            const sempUrlPath = container.querySelector('#semp-url-path') as HTMLInputElement;
            expect(solUrlPath.value).toBe('/solace');
            expect(sempUrlPath.value).toBe('/api');
            // A path in use is never hidden behind "+ URL path".
            expect(urlPathOpen()).toEqual({ solace: true, semp: true });
        });

        it('a user who clears the URL Path saves an empty path and connects without one', async () => {
            (globalThis.fetch as any).mockResolvedValue({ ok: true, status: 200 });
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            // The URL Path field is left empty.
            (container.querySelector('#semp-url-path') as HTMLInputElement).value = '';
            (container.querySelector('#conn-host') as HTMLInputElement).value = 'broker.test';
            (container.querySelector('#semp-protocol') as HTMLSelectElement).value = 'https';
            (container.querySelector('#semp-port') as HTMLInputElement).value = '943';
            (container.querySelector('#semp-username') as HTMLInputElement).value = 'admin';
            (container.querySelector('#semp-password') as HTMLInputElement).value = 'admin';

            (container.querySelector('#btn-save-config') as HTMLButtonElement).click();
            const storedValue = (localStorage.setItem as any).mock.calls.at(-1)[1];
            (localStorage.getItem as any).mockReturnValue(storedValue);
            expect(config.load()!.semp.urlPath).toBe('');

            (container.querySelector('#btn-semp-connect') as HTMLButtonElement).click();
            await vi.waitFor(() => {
                expect(ctx.setState).toHaveBeenCalledWith('sempCredentials', expect.objectContaining({
                    baseUrl: 'https://broker.test:943',
                    urlPath: '',
                }));
            });
        });

        it('applyConfig leaves the field empty and closed when the saved config has no path', async () => {
            const savedCfg = {
                host: 'broker.test',
                solace: { urlPath: '' },
                semp: {}
            };
            vi.spyOn(config, 'load').mockReturnValue(asConfig(savedCfg));

            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            expect((container.querySelector('#solace-url-path') as HTMLInputElement).value).toBe('');
            expect((container.querySelector('#semp-url-path') as HTMLInputElement).value).toBe('');
            expect(urlPathOpen()).toEqual({ solace: false, semp: false });
        });

        it('Load All Config closes a field the user opened when the saved config has no path', async () => {
            const load = vi.spyOn(config, 'load').mockReturnValue(null as any);
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);
            (container.querySelector('#btn-semp-url-path-add') as HTMLButtonElement).click();
            expect(urlPathOpen().semp).toBe(true);

            load.mockReturnValue(asConfig({ host: 'broker.test', semp: { urlPath: '' } }));
            (container.querySelector('#btn-load-config') as HTMLButtonElement).click();
            expect(urlPathOpen()).toEqual({ solace: false, semp: false });
        });
    });

    it('solace connect button validates and connects', async () => {
        const { ctx } = createTestContext(container);
        await ConnectionsModule.install(ctx);

        // Real template ships empty inputs; populate to satisfy validation.
        (container.querySelector('#conn-host') as HTMLInputElement).value = 'broker.test';
        (container.querySelector('#solace-port') as HTMLInputElement).value = '8080';
        (container.querySelector('#solace-vpn') as HTMLInputElement).value = 'default';
        (container.querySelector('#solace-username') as HTMLInputElement).value = 'admin';

        const btnSolace = container.querySelector('#btn-solace-connect') as HTMLButtonElement;
        btnSolace.click();

        expect((window as any).solace.SolclientFactory.createSession).toHaveBeenCalledWith(expect.objectContaining({
            url: expect.stringContaining('broker.test:8080'),
            vpnName: 'default',
            userName: 'admin',
        }));
    });

    it('solace connect button disconnects when connected', async () => {
        // Realistic flow: connect (UP_NOTICE fires bridging onConnected) → click
        // again to disconnect → SDK DISCONNECTED fires bridging onDisconnected.
        // The factory never reaches into AppState directly -- state writes
        // happen exclusively through bridging hooks fired from real SDK
        // lifecycle events.
        const { ctx, appState } = createTestContext(container);
        await ConnectionsModule.install(ctx);

        (container.querySelector('#conn-host') as HTMLInputElement).value = 'broker.test';
        (container.querySelector('#solace-port') as HTMLInputElement).value = '8080';
        (container.querySelector('#solace-vpn') as HTMLInputElement).value = 'default';
        (container.querySelector('#solace-username') as HTMLInputElement).value = 'admin';

        const btnSolace = container.querySelector('#btn-solace-connect') as HTMLButtonElement;
        btnSolace.click();

        const sessionMock = (window as any).solace.SolclientFactory.createSession.mock.results[0].value;
        const upHandler = sessionMock.on.mock.calls.find((c: any[]) => c[0] === 'UP_NOTICE')[1];
        upHandler();
        expect(appState.isConnected).toBe(true);

        btnSolace.click();
        expect(sessionMock.disconnect).toHaveBeenCalled();

        const discHandler = sessionMock.on.mock.calls.find((c: any[]) => c[0] === 'DISCONNECTED')[1];
        discHandler();
        expect(ctx.setState).toHaveBeenCalledWith('isConnected', false);
    });

    it('solace Connect stays disabled while the connect is in flight, and comes back when the attempt ends', async () => {
        const { ctx } = createTestContext(container);
        await ConnectionsModule.install(ctx);
        fillSolaceForm(container);
        const btnSolace = container.querySelector('#btn-solace-connect') as HTMLButtonElement;

        btnSolace.click();
        expect([btnSolace.disabled, btnSolace.textContent]).toEqual([true, 'Connecting...']);
        btnSolace.click();   // a disabled button takes no click
        expect((window as any).solace.SolclientFactory.createSession).toHaveBeenCalledTimes(1);

        sessionHandler('CONNECT_FAILED_ERROR')({ infoStr: 'refused' });
        expect([btnSolace.disabled, btnSolace.textContent]).toEqual([false, 'Connect']);
    });

    it('solace connect fails validation with empty host', async () => {
        const { ctx } = createTestContext(container);
        await ConnectionsModule.install(ctx);
        (window as any).solace.SolclientFactory.createSession.mockClear();

        const host = container.querySelector('#conn-host') as HTMLInputElement;
        host.value = '';
        const btnSolace = container.querySelector('#btn-solace-connect') as HTMLButtonElement;
        btnSolace.click();

        expect(host.classList.contains('is-invalid')).toBe(true);
        expect((window as any).solace.SolclientFactory.createSession).not.toHaveBeenCalled();
    });

    it('semp connect button validates and connects', async () => {
        const { ctx } = createTestContext(container);
        (globalThis.fetch as any).mockResolvedValue({ ok: true, status: 200 });

        await ConnectionsModule.install(ctx);

        (container.querySelector('#conn-host') as HTMLInputElement).value = 'broker.test';
        (container.querySelector('#semp-port') as HTMLInputElement).value = '943';
        (container.querySelector('#semp-username') as HTMLInputElement).value = 'admin';
        (container.querySelector('#semp-password') as HTMLInputElement).value = 'admin';

        const btnSemp = container.querySelector('#btn-semp-connect') as HTMLButtonElement;
        btnSemp.click();

        await vi.waitFor(() => {
            expect(ctx.setState).toHaveBeenCalledWith('isSempConnected', true);
        });
    });

    it('semp connect button disconnects when connected', async () => {
        const { ctx, appState } = createTestContext(container);
        await ConnectionsModule.install(ctx);

        appState.isSempConnected = true;
        const btnSemp = container.querySelector('#btn-semp-connect') as HTMLButtonElement;
        btnSemp.click();

        expect(ctx.setState).toHaveBeenCalledWith('isSempConnected', false);
    });

    it('semp validation fails with empty fields', async () => {
        const { ctx } = createTestContext(container);
        await ConnectionsModule.install(ctx);
        (globalThis.fetch as any).mockClear();

        const sempUser = container.querySelector('#semp-username') as HTMLInputElement;
        sempUser.value = '';
        const sempPass = container.querySelector('#semp-password') as HTMLInputElement;
        sempPass.value = '';

        const btnSemp = container.querySelector('#btn-semp-connect') as HTMLButtonElement;
        btnSemp.click();

        expect(sempUser.classList.contains('is-invalid')).toBe(true);
        expect(globalThis.fetch).not.toHaveBeenCalled();
    });

    it('listens for connection events and updates input state', async () => {
        const { ctx, eventBus } = createTestContext(container);
        await ConnectionsModule.install(ctx);

        // install() calls ui.updateInputState once -- clear that
        // baseline so the assertion sees only the four event-driven invocations.
        const updateSpy = vi.spyOn(ui, 'updateInputState');

        eventBus.emit('client:connected', { session: {} });
        eventBus.emit('client:disconnected');
        eventBus.emit('semp:connected');
        eventBus.emit('semp:disconnected');

        expect(updateSpy).toHaveBeenCalledTimes(4);
        updateSpy.mockRestore();
    });

    it('handles connection:check-connection when not connected', async () => {
        const { ctx, eventBus } = createTestContext(container);
        await ConnectionsModule.install(ctx);
        fillSolaceForm(container);

        const browseHandler = vi.fn();
        eventBus.on('browser:browse-queue', browseHandler);

        eventBus.emit('connection:check-connection', { vpn: 'target-vpn', queue: 'target-queue' });
        expect(ctx.loadSelf).toHaveBeenCalled();
        // The connect to the requested VPN started: the form carries it.
        expect((container.querySelector('#solace-vpn') as HTMLInputElement).value).toBe('target-vpn');
        expect((window as any).solace.SolclientFactory.createSession).toHaveBeenCalledTimes(1);

        // The module's own session coming up finishes the switch.
        eventBus.emit('client:connected', { session: {} });
        expect(browseHandler).toHaveBeenCalledWith({ queue: 'target-queue' });
    });

    it('handles connection:check-connection when connected different VPN (user confirms)', async () => {
        const { ctx, eventBus, appState } = createTestContext(container);
        await ConnectionsModule.install(ctx);

        appState.isConnected = true;
        const vpnInput = container.querySelector('#solace-vpn') as HTMLInputElement;
        vpnInput.value = 'old-vpn';

        eventBus.emit('connection:check-connection', { vpn: 'new-vpn', queue: 'test-queue' });

        expect(await answerSwitch(true)).toBe('Current VPN is "old-vpn". Switch to "new-vpn"?');
        // Event-driven handoff: simulate the SDK's teardown signal.
        eventBus.emit('client:disconnected');
        // The VPN input reflects the requested target.
        expect(vpnInput.value).toBe('new-vpn');
    });

    it('enter key on solace inputs triggers connect', async () => {
        const { ctx } = createTestContext(container);
        await ConnectionsModule.install(ctx);

        (container.querySelector('#conn-host') as HTMLInputElement).value = 'broker.test';
        (container.querySelector('#solace-port') as HTMLInputElement).value = '8080';
        (container.querySelector('#solace-vpn') as HTMLInputElement).value = 'default';
        (container.querySelector('#solace-username') as HTMLInputElement).value = 'admin';

        const vpnInput = container.querySelector('#solace-vpn') as HTMLInputElement;
        vpnInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));

        expect((window as any).solace.SolclientFactory.createSession).toHaveBeenCalled();
    });

    it('enter key on semp inputs triggers connect', async () => {
        const { ctx } = createTestContext(container);
        (globalThis.fetch as any).mockResolvedValue({ ok: true, status: 200 });

        await ConnectionsModule.install(ctx);

        // validateSemp returns before any fetch unless the SEMP fields are filled.
        (container.querySelector('#conn-host') as HTMLInputElement).value = 'broker.test';
        (container.querySelector('#semp-port') as HTMLInputElement).value = '943';
        (container.querySelector('#semp-username') as HTMLInputElement).value = 'admin';
        const sempPass = container.querySelector('#semp-password') as HTMLInputElement;
        sempPass.value = 'admin';
        (globalThis.fetch as any).mockClear();
        sempPass.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));

        await vi.waitFor(() => expect(globalThis.fetch).toHaveBeenCalledWith(
            expect.stringContaining('/SEMP/v2/monitor/msgVpns'), expect.anything()));
    });

    it('non-Enter key does not trigger connect', async () => {
        const { ctx } = createTestContext(container);
        await ConnectionsModule.install(ctx);

        (window as any).solace.SolclientFactory.createSession.mockClear();
        const vpnInput = container.querySelector('#solace-vpn') as HTMLInputElement;
        vpnInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
        expect((window as any).solace.SolclientFactory.createSession).not.toHaveBeenCalled();
    });

    it('solace validation fails with invalid port', async () => {
        const { ctx } = createTestContext(container);
        await ConnectionsModule.install(ctx);
        (window as any).solace.SolclientFactory.createSession.mockClear();

        const port = container.querySelector('#solace-port') as HTMLInputElement;
        port.value = 'abc';
        const btnSolace = container.querySelector('#btn-solace-connect') as HTMLButtonElement;
        btnSolace.click();
        expect(port.classList.contains('is-invalid')).toBe(true);
        expect((window as any).solace.SolclientFactory.createSession).not.toHaveBeenCalled();
    });

    it('solace validation fails with empty vpn', async () => {
        const { ctx } = createTestContext(container);
        await ConnectionsModule.install(ctx);
        (window as any).solace.SolclientFactory.createSession.mockClear();

        const vpn = container.querySelector('#solace-vpn') as HTMLInputElement;
        vpn.value = '';
        const btnSolace = container.querySelector('#btn-solace-connect') as HTMLButtonElement;
        btnSolace.click();
        expect(vpn.classList.contains('is-invalid')).toBe(true);
        expect((window as any).solace.SolclientFactory.createSession).not.toHaveBeenCalled();
    });

    it('solace validation fails with empty user', async () => {
        const { ctx } = createTestContext(container);
        await ConnectionsModule.install(ctx);
        (window as any).solace.SolclientFactory.createSession.mockClear();

        const user = container.querySelector('#solace-username') as HTMLInputElement;
        user.value = '';
        const btnSolace = container.querySelector('#btn-solace-connect') as HTMLButtonElement;
        btnSolace.click();
        expect(user.classList.contains('is-invalid')).toBe(true);
        expect((window as any).solace.SolclientFactory.createSession).not.toHaveBeenCalled();
    });

    it('refuses a client username the broker refuses, with the reason, before any connect', async () => {
        const { ctx } = createTestContext(container);
        await ConnectionsModule.install(ctx);
        fillSolaceForm(container);
        const createSession = (window as any).solace.SolclientFactory.createSession;
        createSession.mockClear();
        const user = container.querySelector('#solace-username') as HTMLInputElement;
        const btnSolace = container.querySelector('#btn-solace-connect') as HTMLButtonElement;
        const errorText = () => (container.querySelector('#solace-connect-error') as HTMLElement).textContent;

        user.value = 'app*';
        btnSolace.click();
        expect(user.classList.contains('is-invalid')).toBe(true);
        expect(errorText()).toBe('Client username must not contain ? or *.');
        expect(createSession).not.toHaveBeenCalled();

        // Spaces and any other printable ASCII are a broker's to accept.
        user.value = 'app user';
        btnSolace.click();
        expect(user.classList.contains('is-invalid')).toBe(false);
        expect(errorText()).toBe('');
        expect(createSession).toHaveBeenCalledTimes(1);
    });

    it('holds an OAuth2 access token in the username field to no client username rule', async () => {
        const { ctx } = createTestContext(container);
        await ConnectionsModule.install(ctx);
        fillSolaceForm(container);
        const createSession = (window as any).solace.SolclientFactory.createSession;
        createSession.mockClear();
        (container.querySelector('#solace-auth-mode [data-auth-mode="oauth"]') as HTMLButtonElement).click();
        const user = container.querySelector('#solace-username') as HTMLInputElement;
        user.value = 'eyJ' + 'a'.repeat(300) + '*';

        (container.querySelector('#btn-solace-connect') as HTMLButtonElement).click();
        expect(user.classList.contains('is-invalid')).toBe(false);
        expect(createSession).toHaveBeenCalledTimes(1);
    });

    it('semp validation fails with invalid port', async () => {
        const { ctx } = createTestContext(container);
        await ConnectionsModule.install(ctx);
        (globalThis.fetch as any).mockClear();

        const port = container.querySelector('#semp-port') as HTMLInputElement;
        port.value = '-1';
        const btnSemp = container.querySelector('#btn-semp-connect') as HTMLButtonElement;
        btnSemp.click();
        expect(port.classList.contains('is-invalid')).toBe(true);
        expect(globalThis.fetch).not.toHaveBeenCalled();
    });

    it('semp validation fails with empty host', async () => {
        const { ctx } = createTestContext(container);
        await ConnectionsModule.install(ctx);
        (globalThis.fetch as any).mockClear();

        const host = container.querySelector('#conn-host') as HTMLInputElement;
        host.value = '';
        const btnSemp = container.querySelector('#btn-semp-connect') as HTMLButtonElement;
        btnSemp.click();
        expect(host.classList.contains('is-invalid')).toBe(true);
        expect(globalThis.fetch).not.toHaveBeenCalled();
    });

    it('applyConfig handles config with advanced settings', async () => {
        const savedCfg = {
            host: 'saved.test',
            solace: {
                protocol: 'ws', port: '9090', vpn: 'test', user: 'test',
                authMode: 'oauth',
                connectRetries: 5, connectTimeout: 20000,
                reconnectRetries: 10, reconnectWait: 5000
            },
            semp: { protocol: 'https', port: '8080', user: 'semp-user' }
        };
        vi.spyOn(config, 'load').mockReturnValue(asConfig(savedCfg));

        const { ctx } = createTestContext(container);
        await ConnectionsModule.install(ctx);

        expect((container.querySelector('#sol-connect-retries') as HTMLInputElement).value).toBe('5');
        expect((container.querySelector('#sol-connect-timeout') as HTMLInputElement).value).toBe('20000');
        expect((container.querySelector('#sol-reconnect-retries') as HTMLInputElement).value).toBe('10');
        expect((container.querySelector('#sol-reconnect-wait') as HTMLInputElement).value).toBe('5000');
    });

    it('applyConfig with null config does nothing', async () => {
        (localStorage.getItem as any).mockReturnValue(null);
        const host = container.querySelector('#conn-host') as HTMLInputElement;
        const hostBefore = host.value;
        const port = container.querySelector('#solace-port') as HTMLInputElement;
        const portBefore = port.value;

        const { ctx } = createTestContext(container);
        await ConnectionsModule.install(ctx);

        // Proves install's `if (cfg)` guard short-circuited — input
        // values were never overwritten by a missing-config applyConfig call.
        expect(host.value).toBe(hostBefore);
        expect(port.value).toBe(portBefore);
    });

    it('load button does nothing if no saved config', async () => {
        if (!document.getElementById('toast-container')) {
            const c = document.createElement('div');
            c.id = 'toast-container';
            document.body.appendChild(c);
        }
        const toastContainer = document.getElementById('toast-container')!;

        const { ctx } = createTestContext(container);
        await ConnectionsModule.install(ctx);

        const host = container.querySelector('#conn-host') as HTMLInputElement;
        const hostBefore = host.value;

        (localStorage.getItem as any).mockReturnValue(null);
        const btnLoad = container.querySelector('#btn-load-config') as HTMLButtonElement;
        btnLoad.click();

        // Both applyConfig and showToast should be short-circuited by the `if (c)` guard.
        expect(host.value).toBe(hostBefore);
        expect(toastContainer.querySelector('.toast')).toBeNull();
    });

    it('connection:check-connection auto-connect that fails ends the switch: the reason stays on the form, a warning toast, the user can retry', async () => {
        const toasts = toastContainer();
        const { ctx, eventBus } = createTestContext(container);
        await ConnectionsModule.install(ctx);
        fillSolaceForm(container);
        const browseHandler = vi.fn();
        eventBus.on('browser:browse-queue', browseHandler);

        eventBus.emit('connection:check-connection', { vpn: 'target-vpn', queue: 'q1' });
        sessionHandler('CONNECT_FAILED_ERROR')({ infoStr: 'Connection error: refused' });

        // The hook's message, help link included, is not written over.
        const errorEl = container.querySelector('#solace-connect-error') as HTMLElement;
        expect(errorEl.textContent).toContain('Connection Failed: Connection error: refused');
        expect(errorEl.querySelector('a')).toBeTruthy();
        expect(toasts.querySelector('.toast--warn')!.textContent)
            .toBe('Could not switch to VPN "target-vpn": Connection Failed: Connection error: refused');

        // The abandoned switch never finishes, and the next request runs.
        eventBus.emit('client:connected', { session: {} });
        expect(browseHandler).not.toHaveBeenCalled();
        eventBus.emit('connection:check-connection', { vpn: 'target-vpn', queue: 'q1' });
        expect((window as any).solace.SolclientFactory.createSession).toHaveBeenCalledTimes(2);
    });

    it('connection:check-connection fails at once, with the reason, when the Direct form does not validate', async () => {
        const toasts = toastContainer();
        const { ctx, eventBus } = createTestContext(container);
        await ConnectionsModule.install(ctx);
        // The template's default host is valid; an emptied one is not.
        (container.querySelector('#conn-host') as HTMLInputElement).value = '';

        eventBus.emit('connection:check-connection', { vpn: 'target-vpn', queue: 'q1' });

        expect((container.querySelector('#conn-host') as HTMLInputElement).classList.contains('is-invalid')).toBe(true);
        expect((container.querySelector('#solace-connect-error') as HTMLElement).textContent)
            .toBe('Fix the highlighted fields in the connection form, then connect again.');
        expect(toasts.querySelector('.toast--warn')!.textContent).toContain('Could not switch to VPN "target-vpn"');
        expect((window as any).solace.SolclientFactory.createSession).not.toHaveBeenCalled();
    });

    it('connection:check-connection refuses a request while the user\'s own connect is in flight (the auto-connect race)', async () => {
        const toasts = toastContainer();
        const { ctx, eventBus } = createTestContext(container);
        await ConnectionsModule.install(ctx);
        fillSolaceForm(container, 'mine');
        (container.querySelector('#btn-solace-connect') as HTMLButtonElement).click();
        (ctx.loadSelf as any).mockClear();

        eventBus.emit('connection:check-connection', { vpn: 'other-vpn', queue: 'q1' });

        expect(toasts.querySelector('.toast--warn')!.textContent).toBe('A connection attempt is in progress. Try again once it has finished.');
        expect((container.querySelector('#solace-vpn') as HTMLInputElement).value).toBe('mine');
        expect((window as any).solace.SolclientFactory.createSession).toHaveBeenCalledTimes(1);
        expect(ctx.loadSelf).not.toHaveBeenCalled();
    });

    it('connection:edit-requested navigates the user to the connections form', async () => {
        const { ctx, eventBus } = createTestContext(container);
        await ConnectionsModule.install(ctx);

        (ctx.loadSelf as any).mockClear();
        eventBus.emit('connection:edit-requested');
        expect(ctx.loadSelf).toHaveBeenCalledTimes(1);
    });

    // ====================================================================
    // Bridging: factory hooks → UI updates + AppState writes + bus emits.
    // The broker-side factories live in
    // src/core/services/ and are pure (no AppContext, no UI). The connections
    // module wires lifecycle hooks that route factory events into global
    // state, the event bus, and the connections form's UI. These tests
    // exercise that bridging by driving the SDK-mock events that the factory
    // forwards into the hooks.
    // ====================================================================
    describe('Solace bridging hooks', () => {
        async function setupConnectedFlow() {
            const { ctx, appState, eventBus } = createTestContext(container);
            await ConnectionsModule.install(ctx);
            (container.querySelector('#conn-host') as HTMLInputElement).value = 'broker.test';
            (container.querySelector('#solace-port') as HTMLInputElement).value = '8080';
            (container.querySelector('#solace-vpn') as HTMLInputElement).value = 'default';
            (container.querySelector('#solace-username') as HTMLInputElement).value = 'admin';
            const btnSolace = container.querySelector('#btn-solace-connect') as HTMLButtonElement;
            btnSolace.click();
            const sessionMock = (window as any).solace.SolclientFactory.createSession.mock.results[0].value;
            return { ctx, appState, eventBus, btnSolace, sessionMock };
        }

        function findHandler(sessionMock: any, event: string): Function {
            return sessionMock.on.mock.calls.find((c: any[]) => c[0] === event)[1];
        }

        it('onConnected → setState(isConnected=true), setState(selectedVpn), setState(solaceConnection), emit client:connected, button to Disconnect', async () => {
            const { ctx, appState, eventBus, btnSolace, sessionMock } = await setupConnectedFlow();
            const connectedHandler = vi.fn();
            eventBus.on('client:connected', connectedHandler);

            findHandler(sessionMock, 'UP_NOTICE')();

            expect(ctx.setState).toHaveBeenCalledWith('isConnected', true);
            expect(ctx.setState).toHaveBeenCalledWith('selectedVpn', 'default');
            // The new solaceConnection AppState slot carries connection details
            // (including the password the user entered, captured at click time)
            // so cross-module consumers (queue-copy) can prefill forms and
            // surface the source-side password mirror.
            expect(ctx.setState).toHaveBeenCalledWith('solaceConnection', expect.objectContaining({
                host: expect.any(String),
                vpn: 'default',
                pass: expect.any(String),
            }));
            // A software or cloud broker: nothing marks the session as an appliance's.
            expect(appState.solaceConnection).not.toHaveProperty('appliance');
            expect(appState.isConnected).toBe(true);
            expect(connectedHandler).toHaveBeenCalledWith(expect.objectContaining({ session: expect.any(Object) }));
            expect(btnSolace.textContent).toBe('Disconnect');
            expect(btnSolace.classList.contains('btn-danger')).toBe(true);
            expect(btnSolace.classList.contains('btn-primary')).toBe(false);
        });

        it('onDisconnected (via SDK DISCONNECTED) → setState false, clears solaceConnection, emit client:disconnected, button to Connect', async () => {
            const { ctx, eventBus, btnSolace, sessionMock } = await setupConnectedFlow();
            findHandler(sessionMock, 'UP_NOTICE')();
            const disconnectedHandler = vi.fn();
            eventBus.on('client:disconnected', disconnectedHandler);

            findHandler(sessionMock, 'DISCONNECTED')();

            expect(ctx.setState).toHaveBeenCalledWith('isConnected', false);
            expect(ctx.setState).toHaveBeenCalledWith('selectedVpn', null);
            expect(ctx.setState).toHaveBeenCalledWith('solaceConnection', null);
            expect(disconnectedHandler).toHaveBeenCalled();
            expect(btnSolace.textContent).toBe('Connect');
            expect(btnSolace.classList.contains('btn-primary')).toBe(true);
            expect(btnSolace.classList.contains('btn-danger')).toBe(false);
        });

        it('onConnectFailed with "Connection error" surfaces a helpUrl link to the SEMP base', async () => {
            const { btnSolace, sessionMock } = await setupConnectedFlow();
            // Populate SEMP form so the help URL builder has values to read.
            (container.querySelector('#semp-protocol') as HTMLSelectElement).value = 'https';
            (container.querySelector('#semp-port') as HTMLInputElement).value = '1943';
            (container.querySelector('#semp-url-path') as HTMLInputElement).value = '/api';

            findHandler(sessionMock, 'CONNECT_FAILED_ERROR')({ infoStr: 'Connection error to host' });

            const errorEl = container.querySelector('#solace-connect-error') as HTMLElement;
            expect(errorEl.textContent).toContain('Connection Failed');
            expect(errorEl.textContent).toContain('Connection error to host');
            expect(errorEl.querySelector('a')).toBeTruthy();
            expect(btnSolace.textContent).toBe('Connect');
        });

        it('onConnectFailed without "Connection error" leaves the helpUrl link absent', async () => {
            const { sessionMock } = await setupConnectedFlow();
            findHandler(sessionMock, 'CONNECT_FAILED_ERROR')({ infoStr: 'Auth failed' });

            const errorEl = container.querySelector('#solace-connect-error') as HTMLElement;
            expect(errorEl.querySelector('a')).toBeNull();
        });

        it('onError with "Certificate" message surfaces a helpUrl link', async () => {
            const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
            (window as any).solace.SolclientFactory.createSession.mockImplementation(() => {
                throw new Error('Certificate Not Trusted');
            });

            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);
            (container.querySelector('#conn-host') as HTMLInputElement).value = 'broker.test';
            (container.querySelector('#solace-port') as HTMLInputElement).value = '8080';
            (container.querySelector('#solace-vpn') as HTMLInputElement).value = 'default';
            (container.querySelector('#solace-username') as HTMLInputElement).value = 'admin';
            (container.querySelector('#semp-port') as HTMLInputElement).value = '1943';

            (container.querySelector('#btn-solace-connect') as HTMLButtonElement).click();

            const errorEl = container.querySelector('#solace-connect-error') as HTMLElement;
            expect(errorEl.textContent).toContain('Certificate');
            expect(errorEl.querySelector('a')).toBeTruthy();
            consoleSpy.mockRestore();
        });

        it('onError without "Certificate" leaves the helpUrl link absent', async () => {
            const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
            (window as any).solace.SolclientFactory.createSession.mockImplementation(() => { throw new Error('generic error'); });

            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);
            (container.querySelector('#conn-host') as HTMLInputElement).value = 'broker.test';
            (container.querySelector('#solace-port') as HTMLInputElement).value = '8080';
            (container.querySelector('#solace-vpn') as HTMLInputElement).value = 'default';
            (container.querySelector('#solace-username') as HTMLInputElement).value = 'admin';

            (container.querySelector('#btn-solace-connect') as HTMLButtonElement).click();

            const errorEl = container.querySelector('#solace-connect-error') as HTMLElement;
            expect(errorEl.querySelector('a')).toBeNull();
            consoleSpy.mockRestore();
        });

        it('onError when window.solace is undefined surfaces "Solace API not loaded"', async () => {
            (window as any).solace = undefined;
            const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);
            (container.querySelector('#conn-host') as HTMLInputElement).value = 'broker.test';
            (container.querySelector('#solace-port') as HTMLInputElement).value = '8080';
            (container.querySelector('#solace-vpn') as HTMLInputElement).value = 'default';
            (container.querySelector('#solace-username') as HTMLInputElement).value = 'admin';

            (container.querySelector('#btn-solace-connect') as HTMLButtonElement).click();

            const errorEl = container.querySelector('#solace-connect-error') as HTMLElement;
            expect(errorEl.textContent).toContain('Solace API not loaded');
            consoleSpy.mockRestore();
        });
    });

    describe('SEMP bridging hooks', () => {
        async function setupSempInstall() {
            const { ctx, appState, eventBus } = createTestContext(container);
            await ConnectionsModule.install(ctx);
            (container.querySelector('#conn-host') as HTMLInputElement).value = 'broker.test';
            (container.querySelector('#semp-port') as HTMLInputElement).value = '943';
            (container.querySelector('#semp-username') as HTMLInputElement).value = 'admin';
            (container.querySelector('#semp-password') as HTMLInputElement).value = 'admin';
            return { ctx, appState, eventBus };
        }

        it('onConnected (200) → setState sempCredentials, isSempConnected, emit semp:connected, button → Disconnect, clear input errors', async () => {
            (globalThis.fetch as any).mockResolvedValue({ ok: true, status: 200 });
            const { ctx, eventBus } = await setupSempInstall();

            // Mark inputs invalid first so we can verify they get cleared.
            const sempUser = container.querySelector('#semp-username') as HTMLInputElement;
            const sempPass = container.querySelector('#semp-password') as HTMLInputElement;
            sempUser.classList.add('is-invalid');
            sempPass.classList.add('is-invalid');

            const sempConnectedHandler = vi.fn();
            eventBus.on('semp:connected', sempConnectedHandler);

            const btnSemp = container.querySelector('#btn-semp-connect') as HTMLButtonElement;
            btnSemp.click();

            await vi.waitFor(() => {
                expect(ctx.setState).toHaveBeenCalledWith('isSempConnected', true);
            });
            expect(ctx.setState).toHaveBeenCalledWith('sempCredentials', expect.objectContaining({
                user: 'admin', pass: 'admin', baseUrl: 'https://broker.test:943'
            }));
            expect(sempConnectedHandler).toHaveBeenCalled();
            expect(btnSemp.textContent).toBe('Disconnect');
            expect(sempUser.classList.contains('is-invalid')).toBe(false);
            expect(sempPass.classList.contains('is-invalid')).toBe(false);
        });

        it('onAuthFailed (401) → 401-specific error text, no helpUrl link', async () => {
            (globalThis.fetch as any).mockResolvedValue({ ok: false, status: 401, statusText: 'Unauthorized' });
            await setupSempInstall();

            (container.querySelector('#btn-semp-connect') as HTMLButtonElement).click();

            await vi.waitFor(() => {
                const errorEl = container.querySelector('#semp-connect-error') as HTMLElement;
                expect(errorEl.textContent).toBe('Authentication Failed (401). Check username/password.');
            });
        });

        it('onError (500) → status-code error text, no helpUrl link', async () => {
            (globalThis.fetch as any).mockResolvedValue({ ok: false, status: 500, statusText: 'Internal Server Error' });
            await setupSempInstall();

            (container.querySelector('#btn-semp-connect') as HTMLButtonElement).click();

            await vi.waitFor(() => {
                const errorEl = container.querySelector('#semp-connect-error') as HTMLElement;
                expect(errorEl.textContent).toContain('500 Internal Server Error');
                expect(errorEl.querySelector('a')).toBeNull();
            });
        });

        it('onError isNetworkError ("Failed to fetch") → error text + helpUrl link + CORS hint', async () => {
            (globalThis.fetch as any).mockRejectedValue(new Error('Failed to fetch'));
            await setupSempInstall();

            (container.querySelector('#btn-semp-connect') as HTMLButtonElement).click();

            await vi.waitFor(() => {
                const errorEl = container.querySelector('#semp-connect-error') as HTMLElement;
                expect(errorEl.textContent).toMatch(/^SEMP Network Error: Failed to fetch/);
                expect(errorEl.querySelector('a')).toBeTruthy();
                // Same trigger surfaces both cert-trust and CORS as possible causes.
                expect(errorEl.textContent).toContain('(or CORS)');
            });
        });

        it('onError generic exception ("Timeout") → error text without helpUrl link', async () => {
            (globalThis.fetch as any).mockRejectedValue(new Error('Timeout'));
            await setupSempInstall();

            (container.querySelector('#btn-semp-connect') as HTMLButtonElement).click();

            await vi.waitFor(() => {
                const errorEl = container.querySelector('#semp-connect-error') as HTMLElement;
                expect(errorEl.textContent).toBe('SEMP Network Error: Timeout');
                expect(errorEl.querySelector('a')).toBeNull();
            });
        });

        it('onDisconnected → setState false, emit semp:disconnected, button → Connect', async () => {
            (globalThis.fetch as any).mockResolvedValue({ ok: true, status: 200 });
            const { ctx, appState, eventBus } = await setupSempInstall();

            const btnSemp = container.querySelector('#btn-semp-connect') as HTMLButtonElement;
            btnSemp.click();
            await vi.waitFor(() => expect(appState.isSempConnected).toBe(true));

            const sempDisconnectedHandler = vi.fn();
            eventBus.on('semp:disconnected', sempDisconnectedHandler);

            // Click again — appState.isSempConnected is true → triggers disconnect path.
            btnSemp.click();
            await vi.waitFor(() => {
                expect(ctx.setState).toHaveBeenCalledWith('isSempConnected', false);
            });
            expect(ctx.setState).toHaveBeenCalledWith('sempCredentials', null);
            expect(sempDisconnectedHandler).toHaveBeenCalled();
            expect(btnSemp.textContent).toBe('Connect');
        });

        it('button finally block re-enables button and resets text after a 401 failure', async () => {
            (globalThis.fetch as any).mockResolvedValue({ ok: false, status: 401, statusText: 'Unauthorized' });
            await setupSempInstall();

            const btnSemp = container.querySelector('#btn-semp-connect') as HTMLButtonElement;
            btnSemp.click();

            await vi.waitFor(() => {
                expect(btnSemp.disabled).toBe(false);
                expect(btnSemp.innerHTML).toBe('Connect');
            });
        });

        it('button finally block sets text to "Disconnect" when a connect succeeded', async () => {
            (globalThis.fetch as any).mockResolvedValue({ ok: true, status: 200 });
            await setupSempInstall();

            const btnSemp = container.querySelector('#btn-semp-connect') as HTMLButtonElement;
            btnSemp.click();

            await vi.waitFor(() => {
                expect(btnSemp.disabled).toBe(false);
                expect(btnSemp.innerHTML).toBe('Disconnect');
            });
        });
    });

    // The SEMP account must meet the broker's account rules before any
    // request: the Basic header is plain ASCII, built one way for the probe and
    // for every later request (core/utils.ts basicAuthHeader).
    describe('SEMP account rules', () => {
        async function fillSemp(user: string, pass: string) {
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);
            (globalThis.fetch as any).mockClear();   // the /hosted probe at install
            (container.querySelector('#conn-host') as HTMLInputElement).value = 'broker.test';
            (container.querySelector('#semp-port') as HTMLInputElement).value = '943';
            (container.querySelector('#semp-username') as HTMLInputElement).value = user;
            (container.querySelector('#semp-password') as HTMLInputElement).value = pass;
            (container.querySelector('#btn-semp-connect') as HTMLButtonElement).click();
            return ctx;
        }
        const invalid = (sel: string) => (container.querySelector(sel) as HTMLElement).classList.contains('is-invalid');
        const sempError = () => (container.querySelector('#semp-connect-error') as HTMLElement).textContent;

        it('rejects a non-ASCII SEMP password inline before any request', async () => {
            await fillSemp('admin', 'p\u00e4sswort\u20ac');
            expect(globalThis.fetch).not.toHaveBeenCalled();
            expect(sempError()).toBe('SEMP password may contain only printable ASCII characters: no spaces or accented letters.');
            expect([invalid('#semp-password'), invalid('#semp-username')]).toEqual([true, false]);
        });

        it('rejects a SEMP username outside the rules inline before any request', async () => {
            await fillSemp('ops.admin', 'secret');
            expect(globalThis.fetch).not.toHaveBeenCalled();
            expect(sempError()).toBe('SEMP username may contain only letters, digits, - and _ (A-Z, a-z, 0-9, -, _).');
            expect([invalid('#semp-username'), invalid('#semp-password')]).toEqual([true, false]);
        });

        it('takes a SEMP username with - and _', async () => {
            (globalThis.fetch as any).mockResolvedValue({ ok: true, status: 200 });
            await fillSemp('ops-admin_2', 'secret');
            expect(invalid('#semp-username')).toBe(false);
            const btnSemp = container.querySelector('#btn-semp-connect') as HTMLButtonElement;
            await vi.waitFor(() => expect(btnSemp.innerHTML).toBe('Disconnect'));
        });

        it('resets the SEMP button when the kernel tears SEMP down on a 401', async () => {
            (globalThis.fetch as any).mockResolvedValue({ ok: true, status: 200 });
            const ctx = await fillSemp('admin', 'admin');
            const btnSemp = container.querySelector('#btn-semp-connect') as HTMLButtonElement;
            await vi.waitFor(() => expect(btnSemp.innerHTML).toBe('Disconnect'));

            // What kernel.ts sempFetch does on a 401: state cleared, then the event.
            ctx.setState('isSempConnected', false);
            ctx.setState('sempCredentials', null);
            ctx.eventBus.emit('semp:disconnected');

            expect(btnSemp.textContent).toBe('Connect');
            expect(btnSemp.classList.contains('btn-primary')).toBe(true);
            expect(btnSemp.classList.contains('btn-danger')).toBe(false);
            // A click connects again (it is not taken as a disconnect).
            (globalThis.fetch as any).mockClear();
            btnSemp.click();
            await vi.waitFor(() => expect(globalThis.fetch).toHaveBeenCalledWith(
                'https://broker.test:943/SEMP/v2/monitor/msgVpns?count=1', expect.anything()));
        });
    });

    // Client Name Identifier — autofill on install, validation, persistence,
    // and connect-time composition into the SDK `clientName` session property
    // as `SolMsgUtil/YYYYMMDDHHMMSS/{identifier}`.
    describe('Client Name Identifier', () => {
        it('autofills the identifier input with a generated UUID when no saved value exists', async () => {
            (localStorage.getItem as any).mockReturnValue(null);
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            const input = container.querySelector('#solace-client-name-id') as HTMLInputElement;
            // UUID v4 shape — 8-4-4-4-12 hex with dashes.
            expect(input.value).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/);
        });

        it('preserves a saved identifier on install instead of overwriting with a fresh UUID', async () => {
            vi.spyOn(config, 'load').mockReturnValue({
                host: 'x', solace: { clientNameId: 'my-saved-id' }, semp: {}
            } as any);
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            const input = container.querySelector('#solace-client-name-id') as HTMLInputElement;
            expect(input.value).toBe('my-saved-id');
        });

        it('rejects empty identifier on Connect and blocks the SDK call', async () => {
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            (container.querySelector('#conn-host') as HTMLInputElement).value = 'broker.test';
            (container.querySelector('#solace-port') as HTMLInputElement).value = '8080';
            (container.querySelector('#solace-vpn') as HTMLInputElement).value = 'default';
            (container.querySelector('#solace-username') as HTMLInputElement).value = 'admin';
            const input = container.querySelector('#solace-client-name-id') as HTMLInputElement;
            input.value = '';

            (window as any).solace.SolclientFactory.createSession.mockClear();
            (container.querySelector('#btn-solace-connect') as HTMLButtonElement).click();

            expect(input.classList.contains('is-invalid')).toBe(true);
            expect((window as any).solace.SolclientFactory.createSession).not.toHaveBeenCalled();
        });

        it('rejects disallowed characters (e.g. spaces) and blocks the SDK call; typing a correction clears the error', async () => {
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            (container.querySelector('#conn-host') as HTMLInputElement).value = 'broker.test';
            (container.querySelector('#solace-port') as HTMLInputElement).value = '8080';
            (container.querySelector('#solace-vpn') as HTMLInputElement).value = 'default';
            (container.querySelector('#solace-username') as HTMLInputElement).value = 'admin';
            const input = container.querySelector('#solace-client-name-id') as HTMLInputElement;
            // Space is not in the allowed set (alphanumerics + !@#$%^&*-=_+/.,).
            input.value = 'has space';

            (window as any).solace.SolclientFactory.createSession.mockClear();
            (container.querySelector('#btn-solace-connect') as HTMLButtonElement).click();

            const errBox = container.querySelector('#solace-client-name-id-error') as HTMLElement;
            expect(input.classList.contains('is-invalid')).toBe(true);
            expect(errBox.textContent).toBe('Allowed: letters, digits, and !@#$%^&*-=_+/.,');
            expect((window as any).solace.SolclientFactory.createSession).not.toHaveBeenCalled();

            // The first keystroke of a correction clears the error; full
            // validation waits for the next blur.
            input.value = 'has';
            input.dispatchEvent(new Event('input'));
            expect(input.classList.contains('is-invalid')).toBe(false);
            expect(errBox.textContent).toBe('');
        });

        it('accepts the full allowed symbol set without flagging an error', async () => {
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            const input = container.querySelector('#solace-client-name-id') as HTMLInputElement;
            input.value = 'AaZz09!@#$%^&*-=_+/.,';
            input.dispatchEvent(new Event('blur'));

            expect(input.classList.contains('is-invalid')).toBe(false);
        });

        it('persists the identifier to localStorage on Save', async () => {
            if (!document.getElementById('toast-container')) {
                const c = document.createElement('div');
                c.id = 'toast-container';
                document.body.appendChild(c);
            }
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            const input = container.querySelector('#solace-client-name-id') as HTMLInputElement;
            input.value = 'saved-client-id';

            (container.querySelector('#btn-save-config') as HTMLButtonElement).click();

            const storedValue = (localStorage.setItem as any).mock.calls.at(-1)[1];
            (localStorage.getItem as any).mockReturnValue(storedValue);
            const saved = config.load()!;
            expect(saved.solace.clientNameId).toBe('saved-client-id');
        });

        it('Reset regenerates a fresh UUID rather than blanking the identifier', async () => {
            vi.useFakeTimers();
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            const input = container.querySelector('#solace-client-name-id') as HTMLInputElement;
            const before = input.value;
            // Reset must replace, not clear — a blank field would immediately
            // fail validation on the next Connect.
            (container.querySelector('#btn-reset-form') as HTMLButtonElement).click();
            const after = input.value;

            expect(after).not.toBe('');
            expect(after).not.toBe(before);
            expect(after).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/);
            vi.useRealTimers();
        });

        it('composes SDK clientName as SolMsgUtil/YYYYMMDDHHMMSS/{identifier} at Connect time', async () => {
            // Pin the clock so the asserted timestamp segment is deterministic.
            vi.useFakeTimers();
            vi.setSystemTime(new Date(2026, 4, 17, 14, 30, 25)); // 2026-05-17 14:30:25 local

            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            (container.querySelector('#conn-host') as HTMLInputElement).value = 'broker.test';
            (container.querySelector('#solace-port') as HTMLInputElement).value = '8080';
            (container.querySelector('#solace-vpn') as HTMLInputElement).value = 'default';
            (container.querySelector('#solace-username') as HTMLInputElement).value = 'admin';
            (container.querySelector('#solace-client-name-id') as HTMLInputElement).value = 'abc-123';

            (container.querySelector('#btn-solace-connect') as HTMLButtonElement).click();

            const propsObj = (window as any).solace.SessionProperties.mock.results[0].value;
            expect(propsObj.clientName).toBe('SolMsgUtil/20260517143025/abc-123');

            vi.useRealTimers();
        });

        it('Enter inside the settings modal does NOT trigger Connect (identifier lives with other advanced fields)', async () => {
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            (container.querySelector('#conn-host') as HTMLInputElement).value = 'broker.test';
            (container.querySelector('#solace-port') as HTMLInputElement).value = '8080';
            (container.querySelector('#solace-vpn') as HTMLInputElement).value = 'default';
            (container.querySelector('#solace-username') as HTMLInputElement).value = 'admin';

            (window as any).solace.SolclientFactory.createSession.mockClear();
            const input = container.querySelector('#solace-client-name-id') as HTMLInputElement;
            input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));

            // Modal-bound fields shouldn't dismiss the modal AND start a connect —
            // matches the existing convention for sol-connect-retries etc.
            expect((window as any).solace.SolclientFactory.createSession).not.toHaveBeenCalled();
        });

        it('blur trims surrounding whitespace and writes the trimmed value back to the input', async () => {
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            const input = container.querySelector('#solace-client-name-id') as HTMLInputElement;
            input.value = '   padded-id   ';
            input.dispatchEvent(new Event('blur'));

            // Surrounding whitespace is stripped — DOM reflects what the SDK gets.
            expect(input.value).toBe('padded-id');
            expect(input.classList.contains('is-invalid')).toBe(false);
        });

        it('blur autofills a fresh UUID when the value is empty or whitespace-only', async () => {
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            const input = container.querySelector('#solace-client-name-id') as HTMLInputElement;
            input.value = '     ';
            input.dispatchEvent(new Event('blur'));

            // Whitespace collapses to '' → regenerate rather than leave the
            // user staring at an empty field with an error.
            expect(input.value).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/);
            expect(input.classList.contains('is-invalid')).toBe(false);
        });

        it('forwards a trimmed identifier to the SDK clientName even when blur was skipped (Enter path)', async () => {
            vi.useFakeTimers();
            vi.setSystemTime(new Date(2026, 4, 17, 14, 30, 25));

            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            (container.querySelector('#conn-host') as HTMLInputElement).value = 'broker.test';
            (container.querySelector('#solace-port') as HTMLInputElement).value = '8080';
            (container.querySelector('#solace-vpn') as HTMLInputElement).value = 'default';
            (container.querySelector('#solace-username') as HTMLInputElement).value = 'admin';
            const input = container.querySelector('#solace-client-name-id') as HTMLInputElement;
            input.value = '  trim-me  ';

            // Press Enter directly on a different field — bypasses the blur on
            // the identifier input, but the Connect handler must still trim.
            (container.querySelector('#solace-vpn') as HTMLInputElement)
                .dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));

            const propsObj = (window as any).solace.SessionProperties.mock.results[0].value;
            expect(propsObj.clientName).toBe('SolMsgUtil/20260517143025/trim-me');

            vi.useRealTimers();
        });
    });

    // The connections module probes `/hosted` once at install and publishes the
    // verdict as AppState.connConfig.hosted, its one home. A 200 response with
    // body "true" is hosted; anything else is direct-connection mode.
    describe('/hosted probe at install', () => {
        // Answers `fetch('/hosted', ...)` with a custom response and every other
        // URL with `{ok: true, status: 200}`. tests/setup.ts resets fetch to a
        // bare vi.fn() before each test, so each stub sets its own implementation.
        function stubHostedFetch(hostedResponse: any) {
            (globalThis.fetch as any).mockImplementation((url: string, _init?: RequestInit) => {
                if (url === '/hosted') return Promise.resolve(hostedResponse);
                return Promise.resolve({ ok: true, status: 200 });
            });
        }

        it('enables hosted mode when /hosted returns 200 with body "true"', async () => {
            stubHostedFetch({ ok: true, status: 200, text: () => Promise.resolve('true') });
            const { ctx, appState } = createTestContext(container);
            await ConnectionsModule.install(ctx);
            expect(appState.connConfig?.hosted).toBe(true);
        });

        it('keeps direct mode when /hosted returns 200 with body "false"', async () => {
            stubHostedFetch({ ok: true, status: 200, text: () => Promise.resolve('false') });
            const { ctx, appState } = createTestContext(container);
            await ConnectionsModule.install(ctx);
            expect(appState.connConfig?.hosted).toBe(false);
        });

        it('keeps direct mode when /hosted returns 404 (standalone deployment)', async () => {
            stubHostedFetch({ ok: false, status: 404, text: () => Promise.resolve('Not Found') });
            const { ctx, appState } = createTestContext(container);
            await ConnectionsModule.install(ctx);
            expect(appState.connConfig?.hosted).toBe(false);
        });
    });

    describe('inconclusive /hosted probe', () => {
        const noticeHidden = () => (container.querySelector('#conn-probe-notice') as HTMLElement).classList.contains('hidden');

        it('a conclusive no-gateway (404) shows no notice', async () => {
            (globalThis.fetch as any).mockResolvedValue({ ok: false, status: 404, text: () => Promise.resolve('') });
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);
            expect(noticeHidden()).toBe(true);
        });

        it('a 5xx keeps the app standalone (not hosted, Direct form wired) and shows the notice; Retry reloads the page', async () => {
            vi.spyOn(console, 'warn').mockImplementation(() => { });
            (globalThis.fetch as any).mockResolvedValue({ ok: false, status: 502, text: () => Promise.resolve('') });
            const { ctx, appState } = createTestContext(container);
            const reload = vi.fn();
            await ConnectionsModule.install(ctx, { reload });

            expect(appState.connConfig).toEqual({ ...DEFAULT_CONN_CONFIG, hosted: false });
            expect(noticeHidden()).toBe(false);
            expect(container.querySelector('#conn-probe-notice')!.textContent).toContain('Could not check whether this page is served by the gateway.');
            expect(reload).not.toHaveBeenCalled();
            (container.querySelector('#btn-conn-probe-retry') as HTMLButtonElement).click();
            expect(reload).toHaveBeenCalledTimes(1);
        });

        it('a network error shows the notice, and Retry without an injected reload calls window.location.reload', async () => {
            vi.spyOn(console, 'warn').mockImplementation(() => { });
            (globalThis.fetch as any).mockRejectedValue(new TypeError('Failed to fetch'));
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);
            expect(noticeHidden()).toBe(false);

            const original = window.location;
            const reload = vi.fn();
            Object.defineProperty(window, 'location', { value: { reload }, writable: true, configurable: true });
            try {
                (container.querySelector('#btn-conn-probe-retry') as HTMLButtonElement).click();
            } finally {
                Object.defineProperty(window, 'location', { value: original, writable: true, configurable: true });
            }
            expect(reload).toHaveBeenCalledTimes(1);
        });
    });

    // This is the Release entry: Direct only, whatever the gateway advertises.
    // The Managed tab ships only in provisioned.html (module.managed.ts), covered by
    // tests/modules/connections/module.managed.test.ts.
    describe('Direct-only entry', () => {
        function stubHosted(json: any) {
            (globalThis.fetch as any).mockImplementation((url: string) => {
                if (url === '/hosted') return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(json)) });
                return Promise.resolve({ ok: true, status: 200 });
            });
        }

        it('publishes a Direct-only connConfig and warns when the gateway offers Provisioned sign-in', async () => {
            // The Direct bundle served by a Provisioned gateway (a build mounted over the app's files):
            // queue-copy derives its destination choices from connConfig, so it
            // must not offer a provisioned mode no session in this bundle can back.
            stubHosted({ hosted: true, connModes: 'provisioned', defaultConn: 'provisioned' });
            const warn = vi.spyOn(logger, 'warn');
            const { ctx, appState } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            expect(appState.connConfig).toEqual({ connModes: 'direct', defaultConn: 'direct', hosted: true });
            expect(warn).toHaveBeenCalledWith(expect.stringContaining('Serve provisioned.html'));
        });

        it('publishes the same Direct-only connConfig, without a warning, for a Direct gateway', async () => {
            stubHosted({ hosted: true, connModes: 'direct', defaultConn: 'direct' });
            const warn = vi.spyOn(logger, 'warn');
            const { ctx, appState } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            expect(appState.connConfig).toEqual({ connModes: 'direct', defaultConn: 'direct', hosted: true });
            expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('Serve provisioned.html'));
        });
    });

    // In hosted mode, the helpUrl link in connection-error toasts is
    // suppressed because the broker is internal and the user can't reach
    // its TLS endpoint to accept a self-signed cert. The verdict comes from
    // the install-time /hosted probe (AppState.connConfig.hosted).
    describe('helpUrl suppression in hosted mode', () => {
        it('omits the helpUrl link on Solace onConnectFailed when hosted', async () => {
            (globalThis.fetch as any).mockImplementation((url: string) => Promise.resolve(url === '/hosted'
                ? { ok: true, status: 200, text: () => Promise.resolve(JSON.stringify({ hosted: true, connModes: 'direct', defaultConn: 'direct' })) }
                : { ok: true, status: 200 }));
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            (container.querySelector('#conn-host') as HTMLInputElement).value = 'broker.test';
            (container.querySelector('#solace-port') as HTMLInputElement).value = '8080';
            (container.querySelector('#solace-vpn') as HTMLInputElement).value = 'default';
            (container.querySelector('#solace-username') as HTMLInputElement).value = 'admin';
            (container.querySelector('#solace-password') as HTMLInputElement).value = 'pw';
            (container.querySelector('#semp-protocol') as HTMLSelectElement).value = 'https';
            (container.querySelector('#semp-port') as HTMLInputElement).value = '1943';
            (container.querySelector('#semp-url-path') as HTMLInputElement).value = '/api';

            (container.querySelector('#btn-solace-connect') as HTMLButtonElement).click();

            // Drive the typed handler (the FIRST registration for this event).
            // The connections module also registers a generic debug listener
            // LAST in a for-loop, so `_handlers[CONNECT_FAILED_ERROR]` would
            // point at the debug listener — we want the typed onConnectFailed
            // bridge here.
            const sessionMock = (window as any).solace.SolclientFactory.createSession.mock.results[0].value;
            const typedHandler = sessionMock.on.mock.calls.find((c: any[]) => c[0] === 'CONNECT_FAILED_ERROR')[1];
            typedHandler({ infoStr: 'Connection error: refused' });

            const errorEl = container.querySelector('#solace-connect-error') as HTMLElement;
            expect(errorEl.textContent).toMatch(/Connection error: refused/);
            // No anchor — the help link was suppressed because broker is internal.
            expect(errorEl.querySelector('a')).toBeNull();
            // CORS hint sits in the same branch as the help link, so it's suppressed too.
            expect(errorEl.textContent).not.toContain('(or CORS)');
        });
    });

    // Hosted mode publishes the user-typed protocol/host/port/urlPath on
    // sempCredentials alongside the gateway-prefixed baseUrl so downstream
    // UI (queue-copy) can display the real broker the user reached for.
    describe('sempCredentials structured fields', () => {
        it('publishes protocol/host/port/urlPath alongside baseUrl on SEMP onConnected', async () => {
            (globalThis.fetch as any).mockResolvedValue({ ok: true, status: 200 });

            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            (container.querySelector('#conn-host') as HTMLInputElement).value = 'broker.test';
            (container.querySelector('#semp-protocol') as HTMLSelectElement).value = 'https';
            (container.querySelector('#semp-port') as HTMLInputElement).value = '943';
            (container.querySelector('#semp-url-path') as HTMLInputElement).value = '/api';
            (container.querySelector('#semp-username') as HTMLInputElement).value = 'admin';
            (container.querySelector('#semp-password') as HTMLInputElement).value = 'admin';

            (container.querySelector('#btn-semp-connect') as HTMLButtonElement).click();

            await vi.waitFor(() => {
                expect(ctx.setState).toHaveBeenCalledWith('sempCredentials', expect.objectContaining({
                    user: 'admin', pass: 'admin',
                    baseUrl: 'https://broker.test:943/api',
                    protocol: 'https', host: 'broker.test', port: '943', urlPath: '/api',
                }));
            });
        });
    });

    // Without the gateway an https page cannot open ws:// or http:// (mixed
    // content): the plain options are hidden, and a saved plain scheme moves to
    // TLS with a warning, as its port is most likely the plain one. Behind the
    // gateway every scheme stays.
    describe('plain schemes on an https page', () => {
        let originalLocation: Location;
        const saved = {
            host: 'broker.test',
            solace: { protocol: 'ws', port: '8008' },
            semp: { protocol: 'http', port: '8080' },
        };

        beforeEach(() => {
            originalLocation = window.location;
            Object.defineProperty(window, 'location', {
                value: { protocol: 'https:', host: 'app.example', origin: 'https://app.example' },
                writable: true,
                configurable: true,
            });
            const toasts = document.createElement('div');
            toasts.id = 'toast-container';
            document.body.appendChild(toasts);
            vi.spyOn(config, 'load').mockReturnValue(asConfig(saved));
        });
        afterEach(() => {
            Object.defineProperty(window, 'location', { value: originalLocation, writable: true, configurable: true });
        });

        const select = (id: string) => container.querySelector<HTMLSelectElement>(id)!;
        const option = (id: string, value: string) => select(id).querySelector<HTMLOptionElement>(`option[value="${value}"]`)!;

        it('hides ws:// and http:// and moves the saved ones to TLS, with a warning, without the gateway', async () => {
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            expect([select('#solace-protocol').value, select('#semp-protocol').value]).toEqual(['wss', 'https']);
            const port = (id: string) => container.querySelector<HTMLInputElement>(id)!.value;
            expect([port('#solace-port'), port('#semp-port')]).toEqual(['8008', '8080']); // left for the user to check
            expect(option('#solace-protocol', 'ws').hidden).toBe(true);
            expect(option('#semp-protocol', 'http').hidden).toBe(true);
            const toast = document.querySelector('#toast-container .toast.toast--warn');
            expect(toast?.textContent).toContain('ws:// is now wss:// and http:// is now https://');
            expect(toast?.textContent).toContain('Check the port');
        });

        it('keeps the saved ws:// and http://, without a warning, behind the gateway', async () => {
            (globalThis.fetch as any).mockImplementation((url: string) => Promise.resolve(url === '/hosted'
                ? { ok: true, status: 200, text: () => Promise.resolve(JSON.stringify({ hosted: true, connModes: 'direct', defaultConn: 'direct' })) }
                : { ok: true, status: 200 }));
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);

            expect([select('#solace-protocol').value, select('#semp-protocol').value]).toEqual(['ws', 'http']);
            expect(option('#solace-protocol', 'ws').hidden).toBe(false);
            expect(option('#semp-protocol', 'http').hidden).toBe(false);
            expect(document.querySelector('#toast-container .toast.toast--warn')).toBeNull();
        });
    });

    // One host for a software or cloud broker. An appliance has a management
    // host (the SEMP card's box) and a messaging host (the Messaging card's);
    // tests/core/connections/broker-hosts.test.ts covers the control itself.
    describe('broker type and hosts', () => {
        const input = (sel: string) => container.querySelector(sel) as HTMLInputElement;
        const button = (sel: string) => container.querySelector(sel) as HTMLButtonElement;
        const typeButton = (type: 'software' | 'appliance') => button(`#conn-broker-type [data-broker-type="${type}"]`);
        const invalid = (sel: string) => input(sel).classList.contains('is-invalid');
        const createSession = () => (window as any).solace.SolclientFactory.createSession;
        /** Where the Certificate Trust Helper would send the user, read by pressing the link under the failed connect. */
        function trustUrl(): string | null {
            (container.querySelector('#solace-connect-error a') as HTMLAnchorElement).click();
            return container.querySelector('#ssl-trust-url-text')!.textContent;
        }

        /** A valid appliance form: its management host in the SEMP card, its messaging host in the Messaging card. */
        function fillAppliance(): void {
            typeButton('appliance').click();
            input('#conn-host').value = 'mgmt.test';
            input('#solace-host').value = 'msg.test';
            input('#solace-port').value = '8080';
            input('#solace-vpn').value = 'default';
            input('#solace-username').value = 'admin';
            input('#semp-port').value = '943';
            input('#semp-username').value = 'admin';
            input('#semp-password').value = 'admin';
        }

        it('connects an appliance\'s messaging to its messaging host and its SEMP to its management host', async () => {
            (globalThis.fetch as any).mockResolvedValue({ ok: true, status: 200 });
            const { ctx, appState } = createTestContext(container);
            await ConnectionsModule.install(ctx);
            fillAppliance();

            button('#btn-solace-connect').click();
            expect(createSession().mock.calls[0][0].url).toBe('wss://msg.test:8080');
            sessionHandler('UP_NOTICE')();
            expect(appState.solaceConnection!.host).toBe('msg.test');
            // Other modules learn the type from the session: the two hosts may be the same.
            expect(appState.solaceConnection!.appliance).toBe(true);

            button('#btn-semp-connect').click();
            await vi.waitFor(() => expect(appState.sempCredentials?.host).toBe('mgmt.test'));
            expect(appState.sempCredentials!.baseUrl).toBe('https://mgmt.test:943');
        });

        it('checks the host of the card that connects: an appliance\'s messaging host for messaging, its management host for SEMP', async () => {
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);
            fillAppliance();
            input('#solace-host').value = 'not a host';
            input('#conn-host').value = '';

            button('#btn-solace-connect').click();
            expect([invalid('#solace-host'), invalid('#conn-host')]).toEqual([true, false]);
            expect(createSession()).not.toHaveBeenCalled();

            // The management host is SEMP's to check, not messaging's.
            input('#solace-host').value = 'msg.test';
            button('#btn-solace-connect').click();
            expect([invalid('#solace-host'), invalid('#conn-host')]).toEqual([false, false]);
            expect(createSession()).toHaveBeenCalledTimes(1);

            button('#btn-semp-connect').click();
            expect(invalid('#conn-host')).toBe(true);
        });

        it('drops the marks of a failed check when the broker type changes', async () => {
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);
            input('#conn-host').value = '';
            button('#btn-solace-connect').click();
            expect(invalid('#conn-host')).toBe(true);

            typeButton('appliance').click();
            expect([invalid('#conn-host'), invalid('#solace-host')]).toEqual([false, false]);
        });

        it('locks the broker type with either connection, the one host with either, and each host of an appliance with its own', async () => {
            const { ctx, eventBus, appState } = createTestContext(container);
            await ConnectionsModule.install(ctx);
            const locks = () => [typeButton('appliance').disabled, input('#conn-host').disabled, input('#solace-host').disabled];
            // One host: the Messaging card's box only shows it.
            expect(locks()).toEqual([false, false, true]);

            appState.isSempConnected = true;
            eventBus.emit('semp:connected');
            expect(locks()).toEqual([true, true, true]);

            appState.isSempConnected = false;
            eventBus.emit('semp:disconnected');
            typeButton('appliance').click();
            expect(locks()).toEqual([false, false, false]);

            appState.isConnected = true;
            eventBus.emit('client:connected', { session: {} });
            expect(locks()).toEqual([true, false, true]);
        });

        it('saves an appliance\'s two hosts and loads them back as an appliance; a config with one host loads as Software / Cloud', async () => {
            toastContainer();
            const save = vi.spyOn(config, 'save').mockReturnValue(true);
            const load = vi.spyOn(config, 'load').mockReturnValue(null);
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);
            fillAppliance();
            const shown = () => [
                typeButton('appliance').getAttribute('aria-pressed'),
                input('#conn-host').value, input('#solace-host').value, input('#solace-host').disabled,
            ];

            button('#btn-save-config').click();
            const saved = save.mock.calls[0][0] as ConnectionConfig;
            expect([saved.host, saved.messagingHost]).toEqual(['mgmt.test', 'msg.test']);

            load.mockReturnValue(asConfig({ host: 'one.test' }));
            button('#btn-load-config').click();
            expect(shown()).toEqual(['false', 'one.test', 'one.test', true]);

            load.mockReturnValue(saved);
            button('#btn-load-config').click();
            expect(shown()).toEqual(['true', 'mgmt.test', 'msg.test', false]);
        });

        it('Reset Form returns to Software / Cloud with no host', async () => {
            toastContainer();
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);
            fillAppliance();
            input('#solace-host').classList.add('is-invalid');

            button('#btn-reset-form').click();
            expect(typeButton('software').getAttribute('aria-pressed')).toBe('true');
            expect([input('#conn-host').value, input('#solace-host').value, invalid('#solace-host')]).toEqual(['', '', false]);
        });

        it('connects SEMP on Enter in the SEMP card\'s host, and messaging on Enter in an appliance\'s messaging host', async () => {
            (globalThis.fetch as any).mockResolvedValue({ ok: true, status: 200 });
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);
            fillAppliance();
            (globalThis.fetch as any).mockClear();

            input('#conn-host').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
            await vi.waitFor(() => expect(globalThis.fetch).toHaveBeenCalledWith(
                expect.stringContaining('https://mgmt.test:943/SEMP/v2/monitor/msgVpns'), expect.anything()));
            expect(createSession()).not.toHaveBeenCalled();

            input('#solace-host').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
            expect(createSession().mock.calls[0][0].url).toBe('wss://msg.test:8080');
        });

        // The link opens the SEMP address whatever the broker type, as
        // "onConnectFailed with \"Connection error\" surfaces a helpUrl link to the SEMP base" above holds for one host.
        it('sends an appliance\'s Trust Certificate link to its management address, not its messaging one', async () => {
            const { ctx } = createTestContext(container);
            await ConnectionsModule.install(ctx);
            fillAppliance();

            button('#btn-solace-connect').click();
            sessionHandler('CONNECT_FAILED_ERROR')({ infoStr: 'Connection error to host' });
            expect(trustUrl()).toBe('https://mgmt.test:943');
        });
    });

});
