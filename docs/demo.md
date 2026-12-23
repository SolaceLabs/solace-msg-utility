# Demos

This page is for anyone who wants to try the app, or show it, without a broker or a gateway.

Two files attached to every [GitHub Release](https://github.com/SolaceLabs/solace-msg-utility/releases) run the app with nothing else:

| File | Shows | Runs against |
| --- | --- | --- |
| [`demo.html`](#direct-demo-demohtml) | Standalone and Gateway mode: the Direct connection form and every module | A broker inside the page |
| [`provisioned-demo.html`](#provisioned-demo-provisioned-demohtml) | Provisioned mode: the sign-in and the administration pages | A fake gateway and the same broker, inside the page |

What holds for both:

- Open either straight from disk. No server is needed.
- Neither makes a network request, and neither works with a real broker.
- Neither needs `solclient.js`. `jszip.min.js` beside the file is needed only for Queue Browser's ZIP download.
- The About page says what the app is and shows its version. The manual (the Help tab) is in the real app only.

This page covers what the two demos hold, what they accept and what they simulate. For what each module does, see the [User Guide](user-guide.md). For how the demos are built, see [developer-guide.md](developer-guide.md).

---

## Contents

- [Direct demo (`demo.html`)](#direct-demo-demohtml)
  - [Opening the demo](#opening-the-demo)
  - [Connecting](#connecting)
  - [Touring the Direct demo](#touring-the-direct-demo)
  - [The demo topology](#the-demo-topology)
  - [The payload samples queue](#the-payload-samples-queue)
  - [Demo controls](#demo-controls)
  - [What is not in the demo](#what-is-not-in-the-demo)
- [Provisioned demo (`provisioned-demo.html`)](#provisioned-demo-provisioned-demohtml)
  - [Demo accounts](#demo-accounts)
  - [Touring the Provisioned demo](#touring-the-provisioned-demo)
  - [Trying two-factor sign-in](#trying-two-factor-sign-in)
  - [The demo brokers](#the-demo-brokers)
  - [How it differs from a real gateway](#how-it-differs-from-a-real-gateway)
  - [Demo controls](#demo-controls-1)

---

## Direct demo (`demo.html`)

`demo.html` runs the **whole** application against a broker inside the page. It is not a set of canned screens: the broker holds real queues and messages, so actions compose.

- Delete a message and the queue's depth drops.
- Copy a queue and the destination really receives it. Browse it afterwards and the same messages are there.

It never works with a real broker. Anything it does not answer itself fails as if the network were down, and only the demo host connects. A real broker typed into the form is refused, never reached.

### Opening the demo

1. Download `demo.html` from a GitHub Release.
2. Open it directly in a browser.

Nothing is saved: reloading the page starts the demo again from the beginning.

### Connecting

The quick way:

1. Open the **Demo controls** panel at the bottom-right.
2. Pick a Message VPN and press **Fill the connection form**.
3. Press **Connect** on each of the two cards.

By hand: use host **`broker.solace.com`** with any port and any non-empty credentials.

| You type | What happens |
| --- | --- |
| `broker.solace.com` | Both cards connect. |
| Any other hostname | Refused on both cards. |
| A hostname containing `untrust.com` | An untrusted certificate on the messaging connection, so the error path can be shown too. |

**A broker with two addresses.** Press **Fill as an appliance** in the Demo controls:

- It chooses **Appliance** in the **Solace Event Broker Type** card.
- It keeps `broker.solace.com` as the Management Host and types `msg.broker.solace.com` as the Messaging Host.
- The ports and credentials are those of **Fill the connection form**.

The demo's messaging connection accepts any name that contains `broker.solace.com`, so you can type another such name yourself.

`demo.html` is Direct-only. To try the Provisioned sign-in without a gateway, open [`provisioned-demo.html`](#provisioned-demo-provisioned-demohtml).

### Touring the Direct demo

Each step shows one thing. Connect to the Message VPN the step names.

1. **Browse a queue.** In `vpn-prod`, open `Q/ORDER/NEW` in Queue Browser and click a message to see its properties and payload.
2. **See every kind of payload.** In `default`, browse `demo/payload-samples`: text, images, maps, streams and binary data.
3. **Forward to a topic.** In `vpn-prod`, forward a message to the topic `orders/new/uk`. It lands in `Q/ORDER/NEW`, which subscribes to `orders/new/>`.
4. **Copy a queue.** In `vpn-prod`, copy `Q/ORDER/NEW` to `Q/ORDER/ARCHIVE` with Queue Copy, then browse the archive.
5. **Meet a read-only queue and a refused one.** `Q/LOGS/AUDIT` hides Delete and shows the read-only badge. `Q/DENIED` refuses to bind.
6. **Watch a queue change.** In Queue Monitor, turn on Auto-refresh. In Demo controls, press **Publish 120 messages**. The rise is marked at the next poll.
7. **Show a failure.** In Demo controls, use **Connection faults** to fail the next connect or drop a live session.

### The demo topology

| VPN | Queues |
| --- | --- |
| `default` | `test-queue-1`, `test-queue-2`, `Q/EMPTY`, `demo/payload-samples` |
| `vpn-prod` | `Q/ORDER/NEW`, `Q/ORDER/PROCESS`, `Q/ORDER/ARCHIVE`, `Q/LOGS/AUDIT`, `Q/DENIED` |
| `vpn-dev` | `dev-scratch`, `Q/BULK` |
| `vpn-finance` | `payments-Q`, `reports-daily` |

Six of those are shaped to show one thing, not to look realistic:

| Queue | What it shows |
| --- | --- |
| `Q/LOGS/AUDIT` | A read-only queue: Delete is hidden and the read-only badge shows. |
| `Q/DENIED` | A queue that refuses to bind, so the bind error is visible. |
| `Q/EMPTY` | A queue that binds and delivers nothing. |
| `Q/BULK` | Several hundred messages: enough for paging, and for Queue Copy to pace itself. |
| `Q/ORDER/ARCHIVE` | It starts empty and is the natural destination for a Queue Copy. |
| `demo/payload-samples` | One message of each kind the details pane tells apart. See [The payload samples queue](#the-payload-samples-queue). |

**Two messages that exercise payload handling.** The 5th and 6th messages in `test-queue-1` and in `Q/ORDER/PROCESS`:

- **The 5th** is UTF-8 text with non-ASCII characters. It shows decoded in the details pane.
- **The 6th** is a 12-byte binary payload that is not valid UTF-8. The details pane shows the placeholder `[Binary payload, looks like PNG image: 12 bytes]` with the binary type badge. It starts with a PNG's signature but holds no image, so a line says it is not shown.
- The demo hands payloads back the way the real SDK does under its version10 profile (a Latin-1 string, one character per byte). A copy or move stores them byte for byte, so the binary message arrives in the destination unchanged.
- At Small volume (a quarter of the seed) `test-queue-1` keeps both messages, but `Q/ORDER/PROCESS` holds only 4 messages, so it loses both. Use Normal volume or larger to see them there.

**Topic subscriptions.** Queues carry topic subscriptions, so a forward to a topic really reaches the subscribed queues of the connected Message VPN, as on a real broker.

- Connected to `vpn-prod`, publishing to `orders/new/uk` lands in `Q/ORDER/NEW`, because that queue subscribes to `orders/new/>`.
- `test-queue-1` in `default` subscribes to it too, and stays as it was: it is in another Message VPN.

**What Queue Monitor reads.** It reads the demo broker's queue lists from the same store:

| Part | What the demo answers |
| --- | --- |
| Which queues | The queues of the VPNs asked for whose name fits the pattern, where `*` matches any run of characters. A VPN of another broker, or a pattern that fits nothing, gives an empty list. The broker answers a few queues at a time, so a long list arrives over several requests. |
| Spool figures | The queue's real message count and spool usage, and the highest usage it has reached (reported in bytes). |
| Consumers | The number of consumers set for the queue in the demo topology. A queue without one has none. |
| Subscriptions | The number of topic subscriptions the queue holds in the demo topology. |
| Status | **Outgoing only** for a queue set to Publish rejected, **Incoming only** for a bind-denied queue, and **Enabled** for the others. |
| Settings | The same for every demo queue, in the table's optional columns and in the popup: a quota of 5000 MB, the consumer limits, the message handling and the owner (`demo`). **Permission for other users** is **Read-Only** for a read-only queue and **Consume** for the others. |
| One queue, asked for by name | Its figures and settings, its alerts, and one named consumer per bind (`demo-client-1`, `demo-client-2`, ...), each with a fixed connect time and flow ID. |
| Rates | Counted from the last minute of publishes, deletes and Queue activity presses. The current rates cover the last second, and the averages the last minute, per second. They are answered for one queue by name. |
| The popup | Pressing a queue's name opens a popup built from the answers about that one queue and its topic subscriptions. While it is open the table is not read. Publishing or consuming with the panel shows in the popup at its next read, and in the table once the popup closes. |

### The payload samples queue

`demo/payload-samples` holds fourteen small messages, one of each kind of body Queue Browser can show.

- Each message's correlation ID and its `sample` user property name it.
- The queue always holds all fourteen: the volume setting does not change it.

Browse it and select each message in turn:

| Sample | What the details pane offers |
| --- | --- |
| `png-16x16`, `jpeg-16x16`, `gif-1x1`, `webp-16x16` | The image's kind and **Show content**. Press it to see the picture in place of the Content Preview box. |
| `png-too-large` | 33 bytes: only a PNG's signature and the header chunk, which declares 10000 x 10000 pixels (100 megapixels). There is no **Show content**, and a line says why: the app decodes nothing whose header declares more than 40 megapixels, whatever the file's own size. |
| `pdf`, `gzip`, `zip` | The kind. **Show Raw Content** shows the bytes in hex. |
| `elf-header` | "ELF executable or library". It is only the 64-byte header of an executable; nothing in it runs, and the download is named `.bin`. |
| `unknown-bytes` | No kind, since the bytes match no known file type: the placeholder gives the size only. |
| `json-text` | Text. Its publisher's Content-Type is `application/json`, so **Download Content** suggests `.json`. |
| `xml-text` | Text with no Content-Type. It starts with `<?xml`, so **Download Content** suggests `.xml`. |
| `sdt-map` | A map message shown as YAML: every scalar kind, a map inside the map and a stream inside it. |
| `sdt-stream` | A stream message shown as YAML, one `-` line per item, with a map and a stream among the items. |

The scalar kinds in `sdt-map` are text, whole numbers of several sizes, one beyond 2^53 that keeps all its digits, decimals, true or false, bytes, a topic and a queue, and null.

**Downloading a binary sample.** **Download Content** saves the bytes as they are, under the name the kind suggests: `solace-message-<id>.png`, `.pdf`, `.gz`, `.zip`, and `.bin` for the ELF header and the unknown bytes. The binary samples are generated, and none is larger than 600 bytes. The WebP is a plain orange square.

**The one place the demo is not exact: maps and streams.** A real broker holds them in Solace's binary encoding, which the demo cannot produce.

- Their **Download Content** saves a stand-in: a first line reading "SDT demo stand-in (not the Solace SDT encoding)", then the message's contents as JSON.
- The file is named `.bin`, and the size shown is the stand-in's.
- The YAML in the pane is decoded from the same contents, so it is what a real map or stream would show.
- Copy or forward either message and it arrives as a map or stream again, as it would on a real broker.

### Demo controls

A **Demo controls** panel sits at the bottom-right.

- It opens on the first load in a browser tab and stays collapsed after that. Click its header to open or close it.
- Its first line says that nothing leaves the page.
- It tells you what the demo accepts, and it drives the broker live.

**Connection values**

- The accepted host, every Message VPN, and the host that simulates a certificate error. Click any value to copy it.
- Only the host is checked. Usernames, passwords, ports and URL paths are accepted as typed.
- The list is generated from the broker's own topology, so it never disagrees with what the pickers show.
- **Fill the connection form** types the host, a port for each card (`943` for SEMP, `443` for messaging), the VPN you picked and a demo username and password (`demo` / `demo`). Then press **Connect** on each card.
- **Fill as an appliance** does the same for a broker with two hosts.

**Queue state**

- Switch any queue between normal, read-only, bind-denied, empty and publish-rejected. It applies on the next bind.
- **Publish rejected** keeps the queue browsable but refuses every publish to it, including a topic publish that reaches it. The publishing session gets `REJECTED_MESSAGE_ERROR` and nothing is spooled.
- It stays set until you switch the queue back.
- Use it to show a Queue Copy or Move stopping at the broker rejection with the source untouched.

**Queue activity**

- Pick a queue and press **Publish 120 messages** or **Consume 60 messages**.
- Publishing spools generated messages into the queue, as a publisher would. Consuming removes the queue's oldest messages, as a consumer would.
- Either moves the queue's spool and rates, so Queue Monitor shows a change at its next poll.
- Average rates fall back to zero a minute after the last press.
- A queue set to Publish rejected takes no messages.

**Connection faults**

- Fail the next connect, simulate SEMP `401` or `500`, or drop a live session to show the disconnect path.
- The connect failure is one-shot. The SEMP faults stay armed until you clear them.

**Latency and volume**

- Tune the artificial response delay and the seeded message count.
- **Reset demo data** rebuilds everything from scratch.

Nothing is kept between loads: reloading the page reseeds the broker, so a reload is always a clean reset.

### What is not in the demo

The Provisioned sign-in and the administration pages are not part of `demo.html`. The [Provisioned demo](#provisioned-demo-provisioned-demohtml) runs both offline against a fake gateway.

Everything else can be tried in `demo.html`.

---

## Provisioned demo (`provisioned-demo.html`)

`provisioned-demo.html` is Provisioned mode without a gateway or a broker. It runs the real pages against a fake gateway and the demo broker inside the page:

- the Provisioned sign-in and Connections;
- Queue Browser, Queue Copy, Queue Subscriptions and Queue Monitor;
- the five administration pages.

It makes no network request: anything it does not answer itself fails as if the network were down.

To open it, download it from a GitHub Release and open it from disk. It starts on the gateway's sign-in page.

For Provisioned mode itself, see [Provisioned Connections](user-guide.md#provisioned-connections) and [provisioned-mode.md](provisioned-mode.md).

### Demo accounts

| Account | Password | What it shows |
| --- | --- | --- |
| `admin` | `demo-admin-0001` | An administrator: every broker, and the administration pages in the sidebar |
| `operator` | `demo-operator-01` | Operates `orders.*` on `east-prod` / `orders`, reads the rest of `east-prod` and `lab`, never sees `west-dr`; Queue Browser, Queue Copy, Queue Subscriptions and Queue Monitor |
| `viewer` | `demo-viewer-0001` | Reads `east-prod` / `orders` only; no Queue Copy and no Queue Monitor. Queue Subscriptions leaves out `east-prod`'s `payments` VPN |
| `newadmin` | `demo-change-me-01` | An administrator who must change the password before anything else |

- The passwords are fake.
- The **Demo controls** panel lists them too: click one to copy it, or use **Sign in as**.
- The panel opens on the first load in a browser tab, as in `demo.html`.

**`newadmin`** is held to the password page by **Must change password at next sign-in**, a switch of the user form in **User Management**. The fake gateway stores the switch as the real one does: a user saved with it on reaches only the password page at their next sign-in, and their own change turns it off.

### Touring the Provisioned demo

1. **Sign in as `operator`** with **Sign in as** in the Demo controls. Connect to `east-prod` / `orders` and browse `orders.new`.
2. **Sign in as `viewer`** and compare: one Message VPN, read-only, and no Queue Copy or Queue Monitor.
3. **Sign in as `admin`.** The administration pages are in the sidebar. Change a user's entitlements: the change applies at once.
4. **Copy to another VPN** as `operator`:
   1. Connect to `east-prod` / `orders`.
   2. In Queue Copy, press **Another VPN** on the **Copy to** button, pick the `payments` VPN and press **Connect**. The fake gateway hands out the VPN's client credential and the demo broker answers.
   3. Try a queue of `payments` as the destination. The operator may only write to `orders.*` on `east-prod` / `orders`, so the run is refused.
5. **Set up two-factor sign-in:** see [Trying two-factor sign-in](#trying-two-factor-sign-in).
6. **Sign in as `newadmin`** to see a forced password change.

In this demo Queue Copy shows one Destination Connection card in place of the typed destination cards. The Direct demo (`demo.html`) keeps the typed destination cards.

### Trying two-factor sign-in

Two-factor sign-in is always on offer. The demo starts with the setting at *Optional* and nobody enrolled.

Set yourself up:

1. **Sign in as `admin`.**
2. **Press the lock icon** (**Two-factor sign-in**) at the top of the sidebar and enter the password. You reach the enrol page: a grey placeholder where the QR code would be, the secret in groups of four, and "In this demo, open Demo controls > Authenticator for the code."
3. **Open Demo controls > Authenticator.** The account shows as "admin (setting up)", with its current code and the seconds left. Click the code to copy it, type it into the page and confirm.
4. **Note the ten recovery codes.** They appear once. They are real random codes and work once each.
5. **Sign out and sign in again.** The password now leads to the code page, which wants the Authenticator's code (or a recovery code) and refuses a used one until the next step.
6. **Reset it.** In **User Management**, **Reset two-factor** on a row that is On removes it and signs that user out.

The setting, and what it changes:

- **Gateway Settings** holds **Two-factor sign-in (code from an authenticator app)**. Its choices are *Optional*, *Administrators must use it* and *Everyone must use it*.
- With one of the last two, a sign-in of an account without two-factor goes straight to the enrol page.
- **Sign in as** in the panel lands on the code or enrol page when the setting asks for a step.
- The state, including a half-finished sign-in and the last accepted code, carries over a sign-in reload in this tab.

### The demo brokers

| Broker | Message VPN | Queues |
| --- | --- | --- |
| `east-prod` | `orders` | `orders.new`, `orders.process`, `orders.archive` (empty), `audit.orders` (read-only on the broker), `scratch.orders`, `payload-samples` |
| `east-prod` | `payments` | `payments.settled`, `payments.reversal`, `audit.payments` |
| `west-dr` | `orders-dr` | `orders.new`, `orders.replay` (empty) |
| `lab` | `sandbox` | `sandbox.scratch`, `sandbox.bulk` (300 messages) |

- Their hosts end in `.demo.invalid`, a name that never resolves.
- A broker renamed in **Conn. Mgmt** keeps its queues and messages. A connected session stays connected, with or without the access rows following the new name.
- The demo keeps a broker's queues under the name its connection was created with. A new connection under a renamed broker's old name therefore shows the same queues, and the Demo controls list them under that name.
- `lab` is saved as an appliance: Conn. Mgmt lists it with a messaging host of its own (`lab-msg.demo.invalid`) and opens it with **Appliance** chosen.
- `payload-samples` is the same set of messages as `demo/payload-samples` in the Direct demo: see [The payload samples queue](#the-payload-samples-queue). Every account that may browse `east-prod` / `orders` can open it. The operator cannot write to it, because the operator's write rights are `orders.*` only.

### How it differs from a real gateway

**Where things are**

- **Administration is in the sidebar.** The product serves the five administration pages at `/solAdmin`. Here an administrator finds them as sidebar entries.

**State and reloads**

- **Sign-in reloads the page,** as the gateway's redirect does.
- The users, connections, settings, sessions, queues and panel settings carry over in this tab.
- A new tab starts from the beginning, and **Reset demo data** starts over.
- **Changes apply at once,** to the signed-in user too. Change your own password or Administrator flag, or delete your account, and you are signed out. Revoke a user's access and that user's broker connection closes.
- **A damaged saved state does not lock the tab.** If the saved state cannot be loaded, the demo clears it and starts from the beginning. The Demo controls are still there, and a warning shows for 8 seconds: "Saved demo state could not be restored; the demo was reset." A saved state of another version, or one that cannot be read at all, is ignored without a message.
- **Restart gateway** ends every session, ticket and open socket at once. For about 1.5 seconds nothing answers, as with a stopped gateway. Then the page returns to the sign-in. The users, connections, settings and the demo certificate stay.

**Two administrators at once**

- Each user, connection, the settings and the schedule carry a version. A save made from an out-of-date read is refused as in the product, with the same messages: *changed by someone else* with Reload, *deleted by someone else*, a name that already exists, and an import refused after a change since the preview.
- The rules follow the gateway's: a password-only change keeps a record's version, and an import gives every record it imports a new one.
- Nothing else edits the demo's data while a form is open, so you will not normally meet a stale save.

**Two-factor sign-in**

- **The authenticator codes are mock numbers.** The demo does not compute real codes. A code is made from the account's secret and the 30-second step. It is accepted for the step before, this one and the next, and once only, like the gateway's.
- No real authenticator app can produce one. The panel's **Authenticator** shows them.
- The enrol page draws a placeholder in place of a QR code and says where to find the code. Otherwise the pages read as the gateway's do.

**Backup & Restore**

- Export downloads a real backup file, and Import opens it, with the same encryption as the gateway's.
- The backup directory is held in this tab. It carries over a sign-in reload; the schedule does not.
- A saved backup's download icon saves it as held.
- Scheduled backups run only through **Back up now**: the demo keeps no timer.
- **Import a demo backup into the demo only.** The demo's accounts keep plain-text passwords, so its backups do too, and a real gateway refuses those users.

**Certificates**

- **The page holds a demo certificate, not a parsed one.** The fake gateway cannot read a certificate. It accepts PEM that is well formed (the armour lines, and base64 that decodes).
- It describes what it was given with fixed demo values: subject and issuer `CN=demo certificate`, no names, valid from the moment it was added to one year later, self-signed, never expired.
- The fingerprint is the real SHA-256 of the decoded bytes.
- A key is any single `PRIVATE KEY` block, and the pair is taken to match. The page's "does not match" and "expired" refusals therefore never appear.
- It starts with one certificate, both files writable and no trusted CA. An unnamed CA is saved as `demo-certificate.crt`, and a second unnamed one is refused as already existing.
- Its Standard root CAs card lists three demo stand-ins for the list the image carries, trusted while **Trust the standard root CAs** is on in Gateway Settings.
- A replace, add or delete, or that setting, changes what the page shows and nothing else: the demo makes no TLS connection.

**Conn. Mgmt**

- **Retrieve VPNs reads the demo's own brokers.** The lookup answers for a hostname a saved connection names, to that connection's SEMP account, with the Message VPNs the demo broker holds there.
- Any other address cannot be reached, and another username or password is refused, as a broker would refuse it.
- The Demo controls' relay fault makes every broker unreachable to the lookup too.

**Gateway Settings**

- **The messaging connect settings work as in the product:** **Messaging connect retries**, **Messaging connect timeout (seconds)**, **Messaging reconnect retries** and **Wait between messaging reconnects (seconds)** (`session.connectRetries`, `session.connectTimeoutSeconds`, `session.reconnectRetries`, `session.reconnectWaitSeconds`) are checked, saved and handed out with each dial. The demo's messaging connection neither retries nor reconnects by itself, so they change nothing you can see.
- **The audit options are saved, and no audit trail is written.** The page shows the two Audit trail checkboxes (`audit.stdout`, `audit.access`, both off at first) and the `audit.onFailure` choice (`continue` at first), and saves them. The demo keeps no audit log. It has no Audit page, as the real console has none.
- **The client access list** is saved and checked against the demo's own address, `192.0.2.10`, so a list that would lock you out is refused. A saved list is never enforced.

**Request limits, simulated in part**

- The lockouts after wrong passwords, per account and per client, follow the gateway's.
- A request to the gateway's API without a session draws from the request budget (`login.unauthenticatedPerMinute`). Past it, the answer is `429` with the wait.
- A user's dials and broker connections share one window of `session.connectsPerMinute` a minute, and one more answers `429`.
- Both limits start again on a restart, and also on a page reload.

**Not simulated**

| Area | What is missing |
| --- | --- |
| Request limits | The cross-site request check. The request size limit. The limit on concurrent requests. The cap on open sockets (20 per user, 1000 in all), though the Demo controls can make the dial answer `429` whatever the count. The sign-in pages' share of the request budget: in the product every sign-in attempt also draws from it. |
| Storage and recovery | A write that fails (a full disk; a certificate or CA write that fails, `tls_write_failed`). A store file changed on the host (`store_changed_on_disk`). An audit log that cannot be written (`audit_unavailable`, with `audit.onFailure` set to `refuse`). The journal and its recovery after a crash. The demo has no disk. |
| Audit | The audit trail itself, the lines for two-factor events included. |
| TLS | Any TLS connection. |

The Demo controls can still make `config.yaml` read as edited on the host, or as unreadable.

### Demo controls

The panel is the one in `demo.html`, with the Direct connection values replaced by three sections.

**Demo accounts:** every account and password (click to copy), **Sign in as** each, and **Sign out**.

**Authenticator**

- It lists every account that has a two-factor secret, enrolled or being set up (shown as "name (setting up)"), with its current mock code (click to copy) and the seconds left in the step.
- It refreshes every second while it is on the page.
- While nobody has a secret, it says how to get one.

**Gateway events**

| Control | What it does |
| --- | --- |
| **End my session** | Ends the session and closes its broker connections, as a sign-out does. |
| **Expire my session** | Ends the session and leaves the broker connections, as an expiry does. The app notices at its next request, which your next key or click brings within half a minute. |
| **Revoke my VPN access** | Removes every row of the signed-in user. |
| **Clear the sign-in lockout** | Clears it. |
| The relay fault | Makes the broker unreachable (`502`). |
| The dial fault | Makes the dial rate limited (`429`). |
| `config.yaml` | Makes the settings file read as edited on the host, or as unreadable. |
| **TLS files:** *writable* or *read-only* | *Writable* is the start. *Read-only* turns both writable flags off: the Certificates page disables replace, add and delete and says the files are read-only on the gateway host, and the writes answer `409 tls_read_only`, as a read-only mount of `/tls` does. |

**What the two faults look like.** Both show on a Connect, which opens SEMP and messaging together:

| Fault | The card reads |
| --- | --- |
| The relay is down | "SEMP (management): broker not reachable" and "Messaging (client): connected, closed because SEMP failed" |
| The dial is rate limited | "Messaging (client): too many attempts, wait a minute" and "SEMP (management): connected, closed because messaging failed" |

The full texts are in the notification bell. See [Signing in](user-guide.md#signing-in).

**The controls shared with `demo.html`.** **Queue state**, **Queue activity**, **Connection faults** and **Latency and volume** work as in `demo.html`, across every broker. One difference: a SEMP `401` reaches the app as the relay's `502 upstream_auth`, as a broker refusing the gateway's account does, and a Connect shows "SEMP (management): broker refused the gateway's account".
