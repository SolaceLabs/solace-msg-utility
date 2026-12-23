import type { DialResponse } from '../../src/core/services/managed-service';

/** The SDK connect settings a gateway with default settings hands out. */
export const SDK_SETTINGS: DialResponse['sdk'] = {
    connectRetries: 1, connectTimeoutMs: 10_000, reconnectRetries: 1, reconnectWaitMs: 3000,
};

/** The gateway's answer to a dial: the VPN's credential, its SMF socket path and the SDK settings. */
export function dialAnswer(broker: string, vpn: string): { ok: true; data: DialResponse } {
    return {
        ok: true,
        data: { smfPath: `/managed/smf/${broker}/${vpn}`, vpn, user: `u-${vpn}`, pass: `pw-${vpn}`, sdk: SDK_SETTINGS },
    };
}
