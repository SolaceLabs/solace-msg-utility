// @ts-nocheck -- checkJs backlog (JSDoc types for this file are pending; remove this line once they are in).
import { isValidHost, isValidPort } from '../../core/utils';
import { required, attachBackdropClose, openModal } from '../../core/dom';
import { createSegmented } from '../../core/segmented';

/** @type {any} */
export const ui = {};

(function () {
    let elements = {};

    ui.getElements = function () {
        return elements;
    };

    ui.cacheElements = function (container) {
        elements.container = container;

        // Broker type and its two host boxes (core/connections/broker-hosts.ts) -- required.
        elements.elBrokerType = required(container, '#conn-broker-type');
        elements.elBrokerTypeHint = required(container, '#conn-broker-type-hint');
        elements.elHost = required(container, '#conn-host');
        elements.lblHost = required(container, '#lbl-conn-host');
        elements.elSolHost = required(container, '#solace-host');
        elements.elSolHostHint = required(container, '#solace-host-hint');
        elements.btnSave = required(container, '#btn-save-config');
        elements.btnLoad = required(container, '#btn-load-config');
        elements.btnReset = required(container, '#btn-reset-form');

        // Solace Inputs — required.
        elements.elSolProtocol = required(container, '#solace-protocol');
        elements.elSolPort = required(container, '#solace-port');
        elements.elSolUrlPath = required(container, '#solace-url-path');
        elements.elSolUrlPathField = required(container, '#solace-url-path-field');
        elements.btnSolUrlPathAdd = required(container, '#btn-solace-url-path-add');
        elements.btnSolUrlPathClear = required(container, '#btn-solace-url-path-clear');
        elements.elSolVpn = required(container, '#solace-vpn');
        elements.elSolUser = required(container, '#solace-username');
        elements.elSolPass = required(container, '#solace-password');
        elements.elSolClientNameId = required(container, '#solace-client-name-id');
        elements.elSolClientNameIdError = required(container, '#solace-client-name-id-error');
        elements.btnSolace = required(container, '#btn-solace-connect');
        // Basic or OAuth2: the pressed button of the control (core/segmented.ts).
        elements.authMode = createSegmented(required(container, '#solace-auth-mode'), {
            attr: 'data-auth-mode',
            choices: ['basic', 'oauth'],
            onChange: () => ui.updateAuthUI(),
        });
        elements.lblSolUser = container.querySelector('#lbl-solace-username');
        elements.lblSolPass = container.querySelector('#lbl-solace-password');

        // SEMP Inputs — required.
        elements.elSempProtocol = required(container, '#semp-protocol');
        elements.elSempPort = required(container, '#semp-port');
        elements.elSempUrlPath = required(container, '#semp-url-path');
        elements.elSempUrlPathField = required(container, '#semp-url-path-field');
        elements.btnSempUrlPathAdd = required(container, '#btn-semp-url-path-add');
        elements.btnSempUrlPathClear = required(container, '#btn-semp-url-path-clear');
        elements.elSempUser = required(container, '#semp-username');
        elements.elSempPass = required(container, '#semp-password');
        elements.btnSemp = required(container, '#btn-semp-connect');

        // Feedback — required.
        elements.elSolError = required(container, '#solace-connect-error');
        elements.elSempError = required(container, '#semp-connect-error');

        // Advanced — required.
        elements.btnSettings = required(container, '#btn-solace-settings');
        elements.elSettingsModal = required(container, '#solace-settings-modal');
        elements.btnCloseSettings = required(container, '#btn-cancel-settings');
        elements.btnSettingsX = required(container, '#btn-settings-close');
        elements.elConnectRetries = required(container, '#sol-connect-retries');
        elements.elConnectTimeout = required(container, '#sol-connect-timeout');
        elements.elReconnectRetries = required(container, '#sol-reconnect-retries');
        elements.elReconnectWait = required(container, '#sol-reconnect-wait');
        elements.elMaxMessages = required(container, '#sol-max-messages');
        elements.elMaxMessagesError = required(container, '#sol-max-messages-error');

        // SSL Modal — required.
        elements.elSslModal = required(container, '#ssl-trust-modal');
        elements.elSslLink = required(container, '#ssl-trust-link');
        elements.elSslUrlText = required(container, '#ssl-trust-url-text');
        elements.elCorsOriginText = required(container, '#cors-origin-text');
        elements.btnCloseSsl = required(container, '#btn-close-ssl-modal');
    };

    ui.initEvents = function () {
        const els = elements;
        els.btnSettings.addEventListener('click', () => openModal(els.elSettingsModal));
        els.btnCloseSettings.addEventListener('click', () => els.elSettingsModal.close());
        els.btnSettingsX.addEventListener('click', () => els.elSettingsModal.close());
        els.btnCloseSsl.addEventListener('click', () => els.elSslModal.close());
        attachBackdropClose(els.elSettingsModal);
        attachBackdropClose(els.elSslModal);
    };

    ui.showConnectError = function (el, msg, helpUrl) {
        if (msg) {
            el.textContent = msg;
            el.className = 'invalid-feedback';
            el.style.display = 'block';
            el.style.color = 'var(--status-error)';

            if (helpUrl) {
                const span = document.createElement('span');
                span.textContent = ' ⚠️ ';
                const link = document.createElement('a');
                link.href = '#';
                link.textContent = 'Trust Certificate?';
                link.className = 'error-help-link';
                link.style.marginLeft = '0.25rem';
                link.style.color = 'var(--status-error)';
                link.style.fontWeight = 'bold';
                link.style.textDecoration = 'underline';
                link.title = 'Open broker URL to manually accept certificate (or CORS)';

                link.addEventListener('click', (e) => {
                    e.preventDefault();
                    ui.openSslModal(helpUrl);
                });

                const corsHint = document.createTextNode(' (or CORS)');

                el.appendChild(span);
                el.appendChild(link);
                el.appendChild(corsHint);
            }
        } else {
            el.textContent = '';
            el.style.display = 'none';
        }
    };

    ui.showError = function (el, show) {
        if (show) el.classList.add('is-invalid');
        else el.classList.remove('is-invalid');
    };

    ui.showFeedback = function (btn, text) {
        btn.textContent = text;
    };

    ui.openSslModal = function (url) {
        const els = elements;
        els.elSslLink.href = url;
        els.elSslUrlText.textContent = url;
        els.elCorsOriginText.textContent = globalThis.location.origin;
        openModal(els.elSslModal);
    };

    ui.getAuthMode = function () {
        return elements.authMode.value();
    };

    // A mode the control does not offer (a saved config from elsewhere) changes nothing.
    ui.setAuthMode = function (mode) {
        elements.authMode.set(mode);
        ui.updateAuthUI();
    };

    ui.updateAuthUI = function () {
        const els = elements;
        const mode = ui.getAuthMode();
        if (mode === 'oauth') {
            els.lblSolUser.textContent = 'Access Token';
            els.lblSolPass.textContent = 'ID Token';
        } else {
            els.lblSolUser.textContent = 'Username';
            els.lblSolPass.textContent = 'Password';
        }
    };

    // CRITICAL: Matches global state logic to disable inputs
    // Accepts appState parameter — no window.App references.
    // The broker type and the host boxes are locked by module.ts, with the
    // same two facts (BrokerHosts.lock).
    ui.updateInputState = function (appState) {
        const isSempConnected = appState.isSempConnected;
        const isSolaceConnected = appState.isConnected;
        const els = elements;

        // Solace Fields
        els.elSolProtocol.disabled = isSolaceConnected;
        els.elSolPort.disabled = isSolaceConnected;
        els.elSolUrlPath.disabled = isSolaceConnected;
        els.btnSolUrlPathAdd.disabled = isSolaceConnected;
        els.btnSolUrlPathClear.disabled = isSolaceConnected;
        els.elSolVpn.disabled = isSolaceConnected;
        els.elSolUser.disabled = isSolaceConnected;
        els.elSolPass.disabled = isSolaceConnected;
        els.authMode.setDisabled(isSolaceConnected);
        // Settings modal stays openable while connected so the user can review
        // the values that took effect — each field inside is disabled below
        // so nothing can be edited mid-session.
        els.elConnectRetries.disabled = isSolaceConnected;
        els.elConnectTimeout.disabled = isSolaceConnected;
        els.elReconnectRetries.disabled = isSolaceConnected;
        els.elReconnectWait.disabled = isSolaceConnected;
        els.elMaxMessages.disabled = isSolaceConnected;
        els.elSolClientNameId.disabled = isSolaceConnected;

        // SEMP Fields
        els.elSempUser.disabled = isSempConnected;
        els.elSempPass.disabled = isSempConnected;
        els.elSempProtocol.disabled = isSempConnected;
        els.elSempPort.disabled = isSempConnected;
        els.elSempUrlPath.disabled = isSempConnected;
        els.btnSempUrlPathAdd.disabled = isSempConnected;
        els.btnSempUrlPathClear.disabled = isSempConnected;
    };

    // Delegate to core/utils
    ui.isValidHost = isValidHost;
    ui.isValidPort = isValidPort;

})();
