/**
 * Connection Management Module (managed/RBAC variant, admin-only).
 *
 * CRUD over the gateway's connection store (`/managed/connections`), on the
 * gateway session cookie. Admin-only via
 * `isModuleVisible` (the id maps to `'admin'` in rbac.ts's MODULE_REQUIREMENTS); the kernel
 * re-renders on `rbac:changed`, on which this module reloads its list.
 *
 * Broker passwords are sent as typed, over TLS; the gateway keeps them in its
 * encrypted connections file and never sends them back. The list response
 * omits them, so editing a connection with blank password fields keeps the
 * stored ones. The list filters as you type in its search box (`matchContains`
 * on broker or either hostname: contains, case-insensitive, `*` = any run),
 * from the last load without a refetch. The form's broker type decides whether
 * a connection has one hostname or, for an appliance, a messaging hostname of
 * its own (`src/core/connections/broker-hosts.ts`): a connection saved as an
 * appliance opens as one, also when both hostnames are the same. Each address
 * may end in a URL path, for a broker behind a reverse proxy: it is sent with
 * a leading slash and no trailing one (`normalizeUrlPath`), and left out when
 * blank. Its box shows only for a path: until one is added the row ends in a
 * small "+ URL path" button (`src/core/optional-field.ts`). Imports only from
 * `src/core/*` and its own service.
 *
 * A saved connection can be renamed: the form's name box stays open, and while
 * the name differs from the saved one it offers to write the new name into the
 * user access rows that name the broker exactly, and lists the users who lose
 * or gain access (`rename-access.ts`, over `GET /managed/users`, read once for
 * each opened form). The save is addressed to the saved name and carries the
 * new one as `rename`.
 *
 * Retrieve VPNs fills the Message VPN list from the broker: the gateway reads
 * the broker's Message VPN names over SEMP with the form's SEMP details
 * (`POST /managed/connections/vpns`), and each name the list does not hold yet
 * gets a row. The client username and password of a row are still typed.
 *
 * Every listed connection carries a `rev`. The form keeps the rev of the record
 * it opened (0 for a new connection) and a save sends it; the 200 answer
 * carries the new rev. A delete sends the rev of its row. When someone else got
 * there first the gateway answers `stale` (a dialog with a Reload button, which
 * reloads the list and closes the form) or `not_found` (the connection was
 * deleted meanwhile: a message and the reloaded list), see
 * `src/core/admin-conflict.ts`.
 */
import { required, setError } from '../../core/dom';
import { createGate, gateOnAdminSession } from '../../core/components/module-gate';
import { createRowList, renderAdminRows } from '../../core/components/row-list';
import { confirmDialog } from '../../core/components/confirm-dialog';
import { showToast } from '../../core/toast';
import { escapeHtml, matchContains, normalizeUrlPath, sempUsernameOk, clientUsernameError } from '../../core/utils';
import { logger } from '../../core/logger';
import { handleConflict } from '../../core/admin-conflict';
import { reportManagedFailure } from '../../core/services/managed-api';
import { createBrokerHosts, BROKER_HOSTS_TEXT } from '../../core/connections/broker-hosts';
import { createSegmented } from '../../core/segmented';
import { createOptionalField } from '../../core/optional-field';
import { createConnMgmtService, type ManagedConnRecord } from './service';
import { renameAccess, type AccessUser } from './rename-access';
import type { AppContext } from '../../core/types';

const VPN_FIELDS = [
    { key: 'name', placeholder: 'vpn name', label: 'Message VPN' },
    { key: 'user', placeholder: 'username', label: 'Client username' },
    { key: 'pass', placeholder: 'password (blank = keep)', type: 'password' as const, label: 'Client password' },
];

/** Why the form refuses a SEMP username (sempUsernameOk). */
const SEMP_USERNAME_RULE = 'SEMP username may be up to 32 characters: letters, digits, - and _.';

/** A connection's host as the list shows it: an appliance names its messaging host too. */
const hostCell = (c: ManagedConnRecord): string =>
    (c.client.hostname ? `${c.hostname} (messaging: ${c.client.hostname})` : c.hostname);

/**
 * What the form says when the broker turns a Retrieve VPNs away. The stock
 * lines for these two codes are worded for a user of a saved connection.
 */
const LOOKUP_FAILURES: Readonly<Record<string, string>> = {
    upstream_auth: 'The broker refused the SEMP username and password, or that account may not read its Message VPNs.',
    upstream_unavailable: "The gateway could not reach the broker's SEMP address, or the broker's answer was not a list of Message VPNs. The gateway's log has the cause.",
};

/** What Retrieve VPNs says once the broker has answered: the rows it added, of the Message VPNs the broker listed. */
function retrievedText(added: number, listed: number): string {
    if (listed === 0) return 'The broker listed no Message VPN for this SEMP account.';
    if (added === 0) return 'Every Message VPN the broker listed is already in the list.';
    return added === 1
        ? 'Added 1 Message VPN. Fill in its client username and password.'
        : `Added ${added} Message VPNs. Fill in their client usernames and passwords.`;
}

/** What an empty VPN list means, shown in its place. */
export const NO_VPNS = 'None: no user can reach this broker until it lists a Message VPN.';

export const ConnectionManagementModule = {
    name: 'Conn. Mgmt',
    id: 'connection-management',
    icon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="2" width="20" height="8" rx="2"></rect><rect x="2" y="14" width="20" height="8" rx="2"></rect><line x1="6" y1="6" x2="6.01" y2="6"></line><line x1="6" y1="18" x2="6.01" y2="18"></line></svg>',

    async install(app: AppContext) {
        const { container, eventBus } = app;

        const els = {
            listView: required<HTMLElement>(container, '#conn-mgmt-list-view'),
            rows: required<HTMLElement>(container, '#conn-mgmt-rows'),
            listError: required<HTMLElement>(container, '#conn-mgmt-list-error'),
            search: required<HTMLInputElement>(container, '#conn-mgmt-search'),
            btnRefresh: required<HTMLButtonElement>(container, '#btn-conn-mgmt-refresh'),
            btnAdd: required<HTMLButtonElement>(container, '#btn-conn-mgmt-add'),

            formView: required<HTMLElement>(container, '#conn-mgmt-form-view'),
            formTitle: required<HTMLElement>(container, '#conn-mgmt-form-title'),
            broker: required<HTMLInputElement>(container, '#conn-mgmt-broker'),
            rename: required<HTMLElement>(container, '#conn-mgmt-rename'),
            renameAccess: required<HTMLInputElement>(container, '#conn-mgmt-rename-access'),
            renameAffected: required<HTMLElement>(container, '#conn-mgmt-rename-affected'),
            brokerType: required<HTMLElement>(container, '#conn-mgmt-broker-type'),
            hostname: required<HTMLInputElement>(container, '#conn-mgmt-hostname'),
            hostnameLabel: required<HTMLElement>(container, '#lbl-conn-mgmt-hostname'),
            clientHostname: required<HTMLInputElement>(container, '#conn-mgmt-client-hostname'),
            clientHostnameHint: required<HTMLElement>(container, '#conn-mgmt-client-hostname-hint'),
            sempScheme: required<HTMLElement>(container, '#conn-mgmt-semp-scheme'),
            sempPort: required<HTMLInputElement>(container, '#conn-mgmt-semp-port'),
            sempPath: required<HTMLInputElement>(container, '#conn-mgmt-semp-path'),
            sempPathField: required<HTMLElement>(container, '#conn-mgmt-semp-path-field'),
            btnSempPathAdd: required<HTMLButtonElement>(container, '#btn-conn-mgmt-semp-path-add'),
            btnSempPathClear: required<HTMLButtonElement>(container, '#btn-conn-mgmt-semp-path-clear'),
            sempUser: required<HTMLInputElement>(container, '#conn-mgmt-semp-user'),
            sempPass: required<HTMLInputElement>(container, '#conn-mgmt-semp-pass'),
            sempPassHint: required<HTMLElement>(container, '#conn-mgmt-semp-pass-hint'),
            clientScheme: required<HTMLElement>(container, '#conn-mgmt-client-scheme'),
            clientPort: required<HTMLInputElement>(container, '#conn-mgmt-client-port'),
            clientPath: required<HTMLInputElement>(container, '#conn-mgmt-client-path'),
            clientPathField: required<HTMLElement>(container, '#conn-mgmt-client-path-field'),
            btnClientPathAdd: required<HTMLButtonElement>(container, '#btn-conn-mgmt-client-path-add'),
            btnClientPathClear: required<HTMLButtonElement>(container, '#btn-conn-mgmt-client-path-clear'),
            vpnRows: required<HTMLElement>(container, '#conn-mgmt-vpn-rows'),
            btnAddVpn: required<HTMLButtonElement>(container, '#btn-conn-mgmt-add-vpn'),
            btnRetrieveVpns: required<HTMLButtonElement>(container, '#btn-conn-mgmt-retrieve-vpns'),
            btnSave: required<HTMLButtonElement>(container, '#btn-conn-mgmt-save'),
            btnCancel: required<HTMLButtonElement>(container, '#btn-conn-mgmt-cancel'),
            formError: required<HTMLElement>(container, '#conn-mgmt-form-error'),
        };

        const service = createConnMgmtService();
        // TLS is the first choice of each scheme, so it is the one an empty form starts on.
        const sempScheme = createSegmented<'https' | 'http'>(els.sempScheme, { attr: 'data-scheme', choices: ['https', 'http'] });
        const clientScheme = createSegmented<'wss' | 'ws'>(els.clientScheme, { attr: 'data-scheme', choices: ['wss', 'ws'] });
        // Each address row's URL path opens on demand; sync after any write in code.
        const urlPaths = [
            createOptionalField({ wrap: els.sempPathField, input: els.sempPath, add: els.btnSempPathAdd, clear: els.btnSempPathClear }),
            createOptionalField({ wrap: els.clientPathField, input: els.clientPath, add: els.btnClientPathAdd, clear: els.btnClientPathClear }),
        ];
        const syncUrlPaths = () => urlPaths.forEach(f => f.sync());
        const hosts = createBrokerHosts({
            typeGroup: els.brokerType,
            host: els.hostname,
            hostLabel: els.hostnameLabel,
            messagingHost: els.clientHostname,
            messagingHint: els.clientHostnameHint,
        }, {
            text: { ...BROKER_HOSTS_TEXT, hostLabel: { software: 'Hostname', appliance: 'Management hostname' } },
        });
        const vpnList = createRowList(els.vpnRows, VPN_FIELDS, { empty: NO_VPNS });
        const gate = createGate(container, {
            id: 'conn-mgmt-gate',
            title: 'Administrator Sign-in Required',
            message: 'Sign in as an administrator to manage connections.',
        });

        // null = adding a connection; otherwise the broker being edited.
        let editing: string | null = null;
        // The rev of the record the form opened: 0 when adding.
        let editingRev = 0;
        // Connections from the last list load, and the VPNs the edited
        // connection has a stored password for (none when adding).
        let conns: ManagedConnRecord[] = [];
        let storedVpns = new Set<string>();
        // Counts each time the form closes, so an answer that arrives after
        // that is dropped: it belongs to a form no longer on show.
        let formShown = 0;
        // The users' access rows for the rename block: not asked for until the
        // block first shows for the open form.
        let access: AccessUser[] | 'unasked' | 'loading' | 'failed' = 'unasked';

        function showView(view: 'list' | 'form'): void {
            gate.hide();
            if (view !== 'form') forgetPasswords();
            els.listView.classList.toggle('hidden', view !== 'list');
            els.formView.classList.toggle('hidden', view !== 'form');
        }
        function showGate(): void {
            forgetPasswords();
            els.listView.classList.add('hidden');
            els.formView.classList.add('hidden');
            gate.show();
        }
        /** A hidden form keeps no typed password, SEMP or VPN: Cancel, a save, a sign-out or a 401. */
        function forgetPasswords(): void {
            formShown++;
            els.sempPass.value = '';
            vpnList.clear();
        }

        /** The loaded connections the search box matches (broker or either hostname), or a row saying why there are none. */
        function renderList(): void {
            const query = els.search.value.trim();
            const shown = conns.filter(c => matchContains(c.broker, query) || matchContains(hostCell(c), query));
            renderAdminRows(els.rows, shown, conns.length, query, {
                plural: 'connections',
                noun: 'connection',
                classPrefix: 'conn-mgmt',
                cells: c => `<td>${escapeHtml(c.broker)}</td><td>${escapeHtml(hostCell(c))}</td>`,
                label: c => c.broker,
                onEdit: openEdit,
                onDelete: c => void removeConn(c.broker, c.rev),
            });
        }

        // Gate the module on an admin session: non-admin (or not-logged-in) sees
        // the gate; an admin sees the list and it (re)loads. Called at install and
        // on an rbac:changed that changes the session (login / logout / self-demote).
        const applyGate = gateOnAdminSession(app, {
            onNoAdmin: showGate,
            onAdmin: () => {
                showView('list');
                void loadList();
            },
        });

        async function loadList(): Promise<void> {
            setError(els.listError, null);
            const res = await service.listConnections();
            if (!res.ok) {
                reportManagedFailure(res, eventBus, msg => setError(els.listError, msg));
                return;
            }
            conns = res.data.connections;
            renderList();
        }

        /** The lines of the rename block that say who the new name affects. */
        function affectedLines(from: string, to: string): string[] {
            if (access === 'failed') return ['The affected users could not be read. You can still save.'];
            if (typeof access === 'string') return ['Reading which users are affected...'];
            const { loses, gains } = renameAccess(access, from, to, els.renameAccess.checked);
            const lines: string[] = [];
            if (loses.length) lines.push(`Lose access on new connects: ${loses.join(', ')}`);
            if (gains.length) lines.push(`Gain access on new connects: ${gains.join(', ')}`);
            return lines.length ? lines : ["No one's access changes."];
        }

        /** Show the rename block while the name of the edited connection differs from the saved one. */
        function renderRename(): void {
            const name = els.broker.value.trim();
            const from = editing;
            const renaming = from !== null && name !== '' && name !== from;
            els.rename.classList.toggle('hidden', !renaming);
            if (!renaming) return;
            if (access === 'unasked') void loadAccess();
            const lines = affectedLines(from, name);
            // Written only on a change, so the live region is not read out on every key.
            const said = [...els.renameAffected.children].map(p => p.textContent);
            if (lines.join('\n') === said.join('\n')) return;
            els.renameAffected.replaceChildren(...lines.map(line => {
                const p = document.createElement('p');
                p.className = 'm-0';
                p.textContent = line;
                return p;
            }));
        }

        async function loadAccess(): Promise<void> {
            const shown = formShown;
            access = 'loading';
            const res = await service.listAccess();
            if (shown !== formShown) return; // the form was closed meanwhile
            if (res.ok) {
                access = res.data.users;
            } else {
                access = 'failed';
                // The block says it itself; an ended session still signs out.
                reportManagedFailure(res, eventBus, () => {});
            }
            renderRename();
        }

        /** Put the rename block back to how a newly opened form has it. */
        function resetRename(): void {
            access = 'unasked';
            els.renameAccess.checked = true;
            els.renameAffected.replaceChildren();
            renderRename();
        }

        function openCreate(): void {
            editing = null;
            editingRev = 0;
            storedVpns = new Set();
            els.formTitle.textContent = 'Add connection';
            els.broker.value = '';
            resetRename();
            hosts.write({ host: '' });
            sempScheme.set('https');
            els.sempPort.value = '';
            els.sempPath.value = '';
            els.sempUser.value = '';
            els.sempPass.value = '';
            els.sempPassHint.textContent = '';
            clientScheme.set('wss');
            els.clientPort.value = '';
            els.clientPath.value = '';
            syncUrlPaths();
            vpnList.clear();
            setError(els.formError, null);
            showView('form');
        }

        function openEdit(c: ManagedConnRecord): void {
            editing = c.broker;
            editingRev = c.rev;
            storedVpns = new Set(c.client.msgVpns.map(v => v.name));
            els.formTitle.textContent = `Edit connection "${c.broker}"`;
            els.broker.value = c.broker;
            resetRename();
            hosts.write({ host: c.hostname, messagingHost: c.client.hostname });
            sempScheme.set(c.semp.scheme === 'http' ? 'http' : 'https');
            els.sempPort.value = c.semp.port;
            els.sempPath.value = c.semp.urlPath ?? '';
            els.sempUser.value = c.semp.user;
            els.sempPass.value = '';
            els.sempPassHint.textContent = '(leave blank to keep current)';
            clientScheme.set(c.client.scheme === 'ws' ? 'ws' : 'wss');
            els.clientPort.value = c.client.port;
            els.clientPath.value = c.client.urlPath ?? '';
            syncUrlPaths();
            vpnList.clear();
            c.client.msgVpns.forEach(v =>
                vpnList.addRow({ name: v.name, user: v.user, pass: '' }),
            );
            setError(els.formError, null);
            showView('form');
        }

        /** The SEMP URL path as a save and a lookup send it: with its leading slash, left out when there is none. */
        function sempPathPart(): { urlPath?: string } {
            const urlPath = normalizeUrlPath(els.sempPath.value);
            return urlPath ? { urlPath } : {};
        }

        async function saveForm(): Promise<void> {
            const name = els.broker.value.trim();
            if (!name) {
                setError(els.formError, 'Broker name is required.');
                return;
            }
            // Early check; the gateway refuses it too (exists) when the list is out of date.
            if (name !== editing && conns.some(c => c.broker === name)) {
                setError(els.formError, `Connection "${name}" already exists. Use Edit to change it.`);
                return;
            }
            // An appliance names both hostnames; the gateway checks what they hold.
            const hostname = els.hostname.value.trim();
            const clientHostname = hosts.type() === 'appliance' ? els.clientHostname.value.trim() : '';
            if (hosts.type() === 'appliance' && !clientHostname) {
                setError(els.formError, 'Messaging hostname is required for an appliance. Choose Software / Cloud for a broker with one hostname.');
                return;
            }
            // A blank password keeps the stored one, matched by VPN name. A name
            // with none stored is a row that was added, and it saves with an
            // empty password -- unless a stored VPN's name has gone from the
            // list in the same save: that reads as a rename, and the password
            // stays with the name it was stored under.
            const rows = vpnList.readRows();
            const named = new Set(rows.map(r => r.name));
            const nameGone = [...storedVpns].some(name => !named.has(name));
            const unkept = nameGone ? rows.find(r => r.name && !r.pass && !storedVpns.has(r.name)) : undefined;
            if (unkept) {
                setError(els.formError, `VPN "${unkept.name}" has no stored password to keep. Enter its password, or save the removal of the other VPN first to add this one with none.`);
                return;
            }
            // Usernames a broker refuses; the gateway refuses them too.
            const sempUser = els.sempUser.value.trim();
            if (!sempUsernameOk(sempUser)) {
                setError(els.formError, SEMP_USERNAME_RULE);
                return;
            }
            for (const r of rows) {
                const problem = clientUsernameError(r.user);
                if (problem) {
                    setError(els.formError, `VPN "${r.name}": ${problem}`);
                    return;
                }
            }
            els.btnSave.disabled = true;
            setError(els.formError, null);
            try {
                // A URL path is sent with its leading slash and no trailing one;
                // the gateway checks what it holds.
                const clientPath = normalizeUrlPath(els.clientPath.value);
                // A blank password is sent blank: the gateway keeps the stored one.
                const connection: ManagedConnRecord = {
                    rev: editingRev,
                    // A save is addressed to the name the connection has now.
                    broker: editing ?? name,
                    hostname,
                    semp: {
                        scheme: sempScheme.value(),
                        port: els.sempPort.value.trim(),
                        ...sempPathPart(),
                        user: sempUser,
                        pass: els.sempPass.value,
                    },
                    client: {
                        // A messaging hostname marks an appliance, also when it is the management one.
                        ...(clientHostname ? { hostname: clientHostname } : {}),
                        scheme: clientScheme.value(),
                        port: els.clientPort.value.trim(),
                        ...(clientPath ? { urlPath: clientPath } : {}),
                        msgVpns: rows.map(r => ({ name: r.name, user: r.user, pass: r.pass })),
                    },
                };
                const res = editing !== null && name !== editing
                    ? await service.saveConnection(connection, { to: name, updateAccess: els.renameAccess.checked })
                    : await service.saveConnection(connection);
                if (!res.ok) {
                    if (res.code === 'exists') {
                        setError(els.formError, `Connection "${name}" already exists. Use Edit to change it.`);
                        return;
                    }
                    if (await handleConflict(res, 'This connection', () => applyGate())) return;
                    reportManagedFailure(res, eventBus, msg => setError(els.formError, msg));
                    return;
                }
                editingRev = res.data.rev;
                showToast('Connection saved', 'ok');
                applyGate(); // back to the list, reloaded
            } finally {
                els.btnSave.disabled = false;
            }
        }

        /**
         * Retrieve VPNs: the gateway reads the Message VPNs of the broker the
         * form describes, over SEMP, and each one the list does not name yet
         * gets a row with its name. Rows already there stay as they are. A
         * blank SEMP password stands for the stored one, which the gateway
         * uses only for a saved connection whose address, URL path and
         * account are unchanged; otherwise it asks for the password.
         */
        async function retrieveVpns(): Promise<void> {
            const shown = formShown;
            setError(els.formError, null);
            els.btnRetrieveVpns.disabled = true;
            const res = await service.lookupVpns({
                broker: editing ?? '',
                hostname: els.hostname.value.trim(),
                semp: {
                    scheme: sempScheme.value(), port: els.sempPort.value.trim(), ...sempPathPart(),
                    user: els.sempUser.value.trim(), pass: els.sempPass.value,
                },
            });
            els.btnRetrieveVpns.disabled = false;
            if (shown !== formShown) return; // the form was closed meanwhile
            if (!res.ok) {
                const said = LOOKUP_FAILURES[res.code];
                if (said) setError(els.formError, said);
                else reportManagedFailure(res, eventBus, msg => setError(els.formError, msg));
                return;
            }
            const named = new Set(vpnList.readRows().map(r => r.name));
            const added = res.data.vpns.filter(name => !named.has(name));
            added.forEach(name => vpnList.addRow({ name }));
            showToast(retrievedText(added.length, res.data.vpns.length), 'ok');
        }

        async function removeConn(broker: string, rev: number): Promise<void> {
            if (!(await confirmDialog(`Delete connection "${broker}"?`, { confirmLabel: 'Delete' }))) return;
            const res = await service.deleteConnection(broker, rev);
            if (!res.ok) {
                if (await handleConflict(res, 'This connection', loadList)) return;
                reportManagedFailure(res, eventBus, msg => showToast(msg, 'error'));
                return;
            }
            showToast('Connection deleted', 'ok');
            await loadList();
        }

        els.btnAdd.addEventListener('click', openCreate);
        els.btnRefresh.addEventListener('click', () => applyGate());
        els.search.addEventListener('input', renderList);
        els.broker.addEventListener('input', renderRename);
        els.renameAccess.addEventListener('change', renderRename);
        els.btnSave.addEventListener('click', () => void saveForm());
        els.btnCancel.addEventListener('click', () => showView('list'));
        els.btnAddVpn.addEventListener('click', () => vpnList.addRow());
        els.btnRetrieveVpns.addEventListener('click', () => void retrieveVpns());

        applyGate(); // gate until an admin session exists; load the list when it does
        logger.info('Connection Management Module Setup Complete');
    },
};
