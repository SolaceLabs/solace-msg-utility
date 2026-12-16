# Running the two offline demos

## What the demos are

Solace Message Utility has two demo files. `demo.html` shows Standalone and Gateway mode. `provisioned-demo.html` shows Provisioned mode.

- Both files are attached to every GitHub Release of the project.
- Both open straight from disk in a browser. They need no server, no broker and no gateway.
- Neither demo makes a network request, so a demo works on a laptop with no network connection.
- Neither demo can connect to a real broker. A real broker's address typed into `demo.html` is refused.
- Both demos run the real app against a simulated broker inside the page, so actions have real effects: after a delete the queue holds fewer messages, and after a copy the messages are on the destination queue.
- The built-in manual (the Help tab of the About page) is not in the demos. It is only in the real app.
- ZIP downloads in a demo need the file `jszip.min.js` next to the demo file. Everything else works without it.

## The Demo controls panel

A panel named Demo controls sits at the bottom right of both demos. It opens by itself the first time the demo is loaded in a browser tab.

- It lists the values the demo accepts, and a click copies a value.
- Queue state switches a queue between normal, read-only, bind-denied, empty and publish-rejected, to show how the app reacts.
- Queue activity publishes 120 messages to a queue, or consumes 60 from it, so that Queue Monitor shows a change.
- Connection faults make the next connect fail, simulate a SEMP error, or drop a live connection.
- Reset demo data puts the demo back to its starting state.

## demo.html: Standalone and Gateway mode

**Connecting.** The broker host is `broker.solace.com`, with any port and any user name and password that are not empty. The button "Fill the connection form" in Demo controls fills everything in. After that, press Connect on each of the two cards, SEMP and Messaging.

**Showing an appliance.** "Fill as an appliance" fills the form for a broker with two addresses.

**Showing a certificate problem.** A host name that contains `untrust.com` simulates a broker whose certificate the browser does not trust.

**The data.** The demo broker has four Message VPNs: `default`, `vpn-prod`, `vpn-dev` and `vpn-finance`. Some queues show one thing in particular:

- `Q/LOGS/AUDIT` in `vpn-prod` is read-only, so Delete is not offered.
- `Q/DENIED` in `vpn-prod` refuses to open, which shows an error message.
- `Q/ORDER/ARCHIVE` in `vpn-prod` starts empty and is a good destination for a copy.
- `Q/BULK` in `vpn-dev` holds several hundred messages.
- `demo/payload-samples` in `default` holds fourteen messages, one for each kind of payload the app can show.

**Starting again.** Reloading the page resets `demo.html` completely. Nothing is saved.

## provisioned-demo.html: Provisioned mode

The demo starts on the gateway's sign-in page. It has four accounts, and Demo controls can sign in as each of them.

- `admin` (password `demo-admin-0001`) is an administrator who reaches every broker and sees the administration pages.
- `operator` (password `demo-operator-01`) can operate the queues named `orders.*` in the Message VPN `orders` of the broker `east-prod`, can read others, and does not see the broker `west-dr` at all.
- `viewer` (password `demo-viewer-0001`) can only read, on one Message VPN, and has no Queue Copy and no Queue Monitor.
- `newadmin` (password `demo-change-me-01`) is an administrator who must choose a new password before anything else.

The passwords are not real credentials. They work only in the demo.

The demo has three brokers: `east-prod`, `west-dr` and `lab`. The broker `lab` is set up as an appliance.

In the demo the administration pages are entries in the sidebar. In the real product they are a separate app at `/solAdmin`.

Changes made in this demo last while its browser tab is open, also after a page reload. A new tab starts from the beginning.

## Things worth showing

- Browsing: open a queue in Queue Browser, click a message, and show its properties and payload. `demo/payload-samples` shows text, images, maps and binary data.
- A safe copy: in `demo.html`, connect to `vpn-prod`, copy `Q/ORDER/NEW` to `Q/ORDER/ARCHIVE`, and then browse the archive to show that the messages arrived.
- Topic delivery: in `vpn-prod`, forward a message to the topic `orders/new/uk`. It arrives in `Q/ORDER/NEW`, because that queue subscribes to `orders/new/>`.
- Monitoring: turn on Auto-refresh in Queue Monitor, press "Publish 120 messages" in Demo controls, and show the marked rise at the next read.
- Different access for different people: sign in to `provisioned-demo.html` as `operator`, then as `viewer`, and compare the brokers, the queues and the pages each one gets.
- Administration: sign in as `admin` and change a user's entitlements. The change applies at once.
- Two-factor sign-in: sign in as `admin`, press the lock icon in the sidebar, and use the code from the Authenticator section of Demo controls.

## What the demos do not simulate

- The two-factor codes are mock numbers. A real authenticator app cannot produce them, and the demo shows a placeholder instead of a QR code.
- No audit trail is written, although the audit settings can be changed.
- The list of allowed client addresses is saved but not enforced.
- The Certificates page shows demo certificates. The demo makes no TLS connection.
- Scheduled backups run only when "Back up now" is pressed.
- A demo shows nothing about speed or capacity, because there is no real broker and no network behind it.
- The demos are for showing and learning the product. They are not for handling real messages.
