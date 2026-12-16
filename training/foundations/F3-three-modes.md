# The three modes of Solace Message Utility

Solace Message Utility runs in one of three modes: Standalone, Gateway or Provisioned. The modes differ in three things: where the app is served from, which machine connects to the broker, and who holds the broker's credentials.

The pages for working with messages (Connections, Queue Browser, Queue Copy, Queue Subscriptions and Queue Monitor) exist in all three modes.

| | Standalone | Gateway | Provisioned |
| --- | --- | --- | --- |
| The app is served from | The hosted page, or any web server | The gateway container | The gateway container |
| Who connects to the broker | The user's browser | The gateway | The gateway |
| Who holds the broker credentials | Each user types them | Each user types them | An administrator stores them on the gateway |
| Users sign in to the tool | No | No | Yes |
| Administration console | No | No | Yes |
| The broker must allow CORS | Yes, for SEMP | No | No |
| The browser must trust | Each broker's certificate | The gateway's certificate | The gateway's certificate |
| Demo file that shows it | `demo.html` | `demo.html` | `provisioned-demo.html` |

## Standalone mode

- In Standalone mode the app is a single HTML file. It can be opened from the hosted page on GitHub Pages or served from any web server.
- The user's browser connects straight to the broker, both for management (SEMP) and for messages.
- Each user types the broker's address and their own broker credentials.
- Every user's browser needs a network route to the broker's management and messaging ports.
- The broker must allow the page's address through CORS for SEMP. Messaging runs over WebSocket and needs no CORS setting.
- The browser must trust the broker's certificate. For a self-signed certificate, the app has a helper dialog that explains how to trust it.
- Standalone mode needs no server of the tool's own. It has no sign-in, no administration console and no audit trail.

## Gateway mode

- In Gateway mode a container, the gateway, serves the app over HTTPS and connects to the brokers for the browser.
- Browsers reach only the gateway, on one port, for everything: the page, management and messaging. The container listens on port 9443.
- Each user still types the broker's address and their own broker credentials. The gateway does not store them.
- Browsers need no route to the brokers, and the brokers need no CORS setting.
- Browsers need to trust only the gateway's certificate. The gateway checks each broker's certificate itself.
- Gateway mode has no sign-in and no administration console. Who can reach the gateway is limited with the network, for example a firewall.

## Provisioned mode

- Provisioned mode is Gateway mode with sign-in added. It uses the same container image, with the setting `SMU_CONN_MODES=provisioned`.
- An administrator stores the brokers and their credentials on the gateway, where they are encrypted.
- Users sign in with their own account on the gateway and pick a broker and a Message VPN by name. They never see or type a broker's address or password.
- The administrator grants each user brokers, Message VPNs and queues, either read-only or with permission to operate.
- The administration console is at `/solAdmin` on the gateway and opens for administrators only.
- Provisioned mode adds two-factor sign-in, an audit trail, and encrypted backups of users, connections and settings.
- The management (SEMP) credentials never leave the gateway. When a user connects, the browser receives one broker credential: the client password of the Message VPN the user was granted.
- Provisioned mode is meant for trusted internal networks.

## Offering both ways to connect

The gateway can offer sign-in and the typed connection form side by side, with the setting `SMU_CONN_MODES=both`. This suits mixed audiences or a migration period. In that setup the grants are not binding, because anyone who knows broker credentials can type them into the Direct form. Grants are binding only when the setting is `provisioned`.

## Facts that are easy to mix up

- Gateway mode does not store broker credentials. Only Provisioned mode does.
- Gateway mode and Provisioned mode are not two products. They are one container image with a different setting.
- Standalone mode is not an offline mode: the browser needs a network route to a broker. The files that work offline are the two demos.
- The container's default is Gateway mode. Provisioned mode has to be switched on.
- In Provisioned mode the gateway enforces which brokers and Message VPNs a user reaches. The limits on single queues are applied by the app in the browser.
