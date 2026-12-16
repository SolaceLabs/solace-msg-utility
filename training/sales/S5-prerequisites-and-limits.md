# Prerequisites and limits of Solace Message Utility

## What every user needs

- A desktop browser window at least 800 pixels wide. In a narrower window the app shows a "Desktop Only" message.
- In Standalone and Gateway mode: the broker's address, a Message VPN, a client username for messages, and a management (SEMP) account for queue lists, subscriptions and monitoring.
- In Provisioned mode: an account on the gateway, with at least one broker and Message VPN granted to it.

## What the broker needs

- The broker must offer Solace Web Messaging, which carries messages over WebSocket. Its usual port is 1443 for encrypted and 8008 for unencrypted connections.
- The broker must offer SEMP for management data. Its usual port is 1943 for encrypted and 8080 for unencrypted connections.
- The ports of a customer's broker can differ from these defaults.
- In Standalone mode the broker must also allow the app's address through CORS for SEMP. Gateway and Provisioned mode do not need this.

## Network access

- In Standalone mode every user's browser needs a route to the SEMP port and the messaging port of every broker.
- In Gateway and Provisioned mode browsers need a route only to the gateway, on one port. The gateway needs a route to the brokers.
- A reverse proxy in front of the gateway must let WebSocket connections through. If it does not, messaging fails while management still works.

## What Standalone mode needs when a customer hosts the page

- Any web server can serve the files.
- Two JavaScript libraries must lie next to the HTML file: `solclient.js`, version 10.18.3 or newer, and `jszip.min.js`, version 3.10.1 or newer.
- Without `solclient.js` the app starts but cannot open the messaging connection. Without `jszip.min.js` only the ZIP downloads are missing.
- A page opened over HTTPS can use only encrypted connections to a broker (`https` and `wss`), because browsers block unencrypted ones from such a page.
- Opening the HTML file straight from disk is not a real deployment, because management requests fail there. The demos are the exception: they are made to be opened from disk.

## What Gateway and Provisioned mode need

- A host that runs containers, such as Docker, Podman or Kubernetes. The image is built for `linux/amd64` and `linux/arm64`.
- A TLS certificate for the gateway. Without one, the gateway makes a temporary self-signed certificate that is valid for 7 days and is never renewed.
- The certificates of any private authority that signed the brokers' certificates. Brokers with a certificate from a public authority need nothing more.
- A volume for the gateway's data. Without one, the settings, users and connections are lost when the container is replaced.
- For Provisioned mode, a directory for scheduled backups, at least one administrator, and the accounts of each broker.

The gateway container includes both JavaScript libraries, so nothing else has to be downloaded.

## One gateway for each data volume

Two gateways must never share one data volume. On Kubernetes the gateway runs as a single pod. A restart of the gateway signs out every Provisioned user.

## Limits of Queue Browser

- A user can open up to three queues at once.
- The page keeps 100 messages of each queue by default. The user can set the limit from 1 to 10,000.
- The page never keeps more than 32 MiB for each queue. When a limit is reached, the oldest messages leave the page. They stay on the broker.
- The table is a snapshot. A message on the page may already have been consumed by another application.
- A message that the broker does not acknowledge within 30 seconds counts as failed when it is forwarded.
- The broker does not confirm a delete. A message that was not removed shows up again the next time the queue is opened.

## Limits of Queue Copy

- A run copies only the messages that were on the queue when it was checked.
- A run stops at the first error, for example when the destination is full or a permission is missing.
- Queue Copy should not be used on a queue that applications are publishing to or consuming from.
- The destination needs enough free spool, and must accept messages as large as the source's largest message.
- The copying is done by the app in the browser. The page must stay open until the run has ended.
- A move needs permission to consume from the source queue. A copy needs only permission to read it.
- A move cannot be undone, and the broker does not confirm the removal of each message from the source.

## Limits of Queue Subscriptions and Queue Monitor

- Both tables draw at most 500 rows. The user narrows the filters to see the rest.
- With Auto-refresh on, Queue Monitor reads the broker every 30 seconds. It is not a real-time stream.
- Queue Monitor stops reading after 5 minutes without a key press, click or scroll.
- Queue Monitor shows current figures and compares them with the read before. It keeps no longer history, and it sends no alert when a queue fills up.

## Limits of saved connections

- The app keeps one saved set of connection settings in the browser. It has no list of named profiles.
- The saved set belongs to the address the page was opened from and to that one browser.
- Passwords are not saved and must be typed again.

## Limits of Provisioned mode

- By default a session ends after 10 minutes without activity, and at the latest 30 minutes after sign-in. An administrator can raise the second limit to up to a day, for example for long copy runs.
- By default a user may make 20 requests for broker credentials and messaging connections in a minute, counted together. An administrator can change the number.
- Scheduled backups run in UTC. A backup that was missed while the gateway was down is not made up for.
- A backup holds the users, the connections and the settings. It does not hold messages, queues or the audit trail.
- A backup cannot be opened without its passphrase.
