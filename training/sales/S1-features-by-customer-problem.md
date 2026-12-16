# Features of Solace Message Utility by customer problem

## "We cannot see what is waiting on a queue"

Queue Browser shows the messages on a queue without taking them off it.

- A user can have up to three queues open at once.
- The table shows each message's ID, date and size.
- A click on a message shows its destination, its standard properties, the user properties the publisher set, and its payload.
- Text and XML payloads are shown as text. Map and stream messages are shown as readable YAML.
- PNG, JPEG, GIF and WebP images can be shown as pictures on request. Other binary payloads are named by what their first bytes say they are, for example a PDF document or gzip data, with their size.
- Nothing in a payload is ever opened or run. An HTML or SVG payload is shown only as text.
- The page keeps the latest messages of each queue: 100 by default, and up to 10,000 if the user raises the limit, but never more than 32 MiB for each queue.

## "We need to find one message among many"

The filter of Queue Browser narrows the loaded messages.

- It can match the message ID, the message type, the destination, any standard or user property, text in the body, and a time range.
- The user chooses whether a message must pass any one of the rules or all of them.
- `*` stands for any run of characters in an ID, a destination name or a property value.
- The filter works on the messages the page has loaded. It does not search the messages that were not loaded.

## "A message must be sent again, or sent somewhere else"

Forward in Queue Browser sends a copy of one or more messages.

- The copy can go to a topic, to a queue, or back to the destination the message was first sent to.
- The original message stays on its queue.
- Each message has its own status. A message counts as sent only when the broker has acknowledged it.
- If some messages fail, "Resend failed messages" sends only those again. A message that was acknowledged is not sent twice.
- A forwarded message is a new message that keeps the original's properties. It is always sent in persistent mode, even when the original was a direct message.

## "An unwanted message must be taken off a queue"

Delete in Queue Browser removes one message or several from the queue.

- Delete is offered only on queues where the user's client may remove messages. Queue Browser marks such a queue Read-Write, and any other queue Read-Only.
- A deleted message cannot be brought back.
- The app always asks for confirmation first.

## "We need the message as evidence, or for analysis"

Queue Browser downloads messages in two forms.

- Download Content saves the payload exactly as it is, byte for byte.
- Download Full saves the whole message as JSON, with its properties, destination, timestamp and payload, in a ZIP archive.
- Several messages can be downloaded at once, in one ZIP archive.

## "We have to move a backlog to another queue or another broker"

Queue Copy sends the messages of a queue to another queue or to a topic.

- The destination can be on the same Message VPN, on another Message VPN of the same broker, or on another broker.
- Copy leaves the source queue as it is. Move removes each message from the source after the destination has acknowledged it.
- Before a run, the page checks the source queue and shows its message count, its space in use and its first and last message. With a SEMP connection it also shows the queue's quota and its largest allowed message.
- A run handles only the messages that were on the queue at the time of the check. Messages that arrive later are not part of it.
- A run stops at the first error, so the state stays easy to understand.
- A move cannot be undone. A copy is the safe way to try a run first.
- Queue Copy is not meant for a live queue that applications are still publishing to or consuming from.

## "Which queues receive this topic?"

Queue Subscriptions lists the topic subscriptions of every queue the user may see.

- The user types a topic, and the page shows the queues whose subscriptions match it.
- The match follows Solace's topic rules, including the wildcards `*` and `>`.
- The list can also be narrowed by Message VPN and by queue name.

## "Is a queue backing up, and is anyone consuming from it?"

Queue Monitor shows many queues in one table.

- The columns are messages, spool usage, highest spool usage, number of consumers, and whether the queue accepts and delivers messages.
- The table is read once on request, or every 30 seconds with Auto-refresh on.
- After each read, a number that rose has an up arrow and a number that fell has a down arrow.
- Filters such as `>1000` messages or `>10MB` of spool show only the queues that need attention.
- A click on a queue's name opens its message rates, the clients bound to it, its topic subscriptions and its settings.

## "We do not want to hand out broker passwords"

In Provisioned mode users sign in to the gateway and pick a broker by name.

- The broker's address and credentials are stored on the gateway, encrypted. Users never see or type them.
- Each user can be granted different brokers, Message VPNs and queues.
- Operate lets a user browse, forward and delete messages, and copy into the queue. Read-only lets a user browse and forward, but not delete and not copy into the queue.
- An administrator can also choose which of the four queue pages each user gets.
- Taking a grant away applies at once and closes the broker connections that depended on it.

## "We need to know who did what"

Provisioned mode keeps an audit trail of administrator changes and of sign-ins, including refused ones. Passwords are never written to it. Recording who opened which broker is an extra option and is off by default.

## "Some operators must not read message bodies, or must not copy in bulk"

Each release includes special builds of the app for Standalone and Gateway use.

- `no-payload.html` never shows or exports a message body. Properties, Forward and Delete still work.
- `no-queue-copy.html` is the standard app without Queue Copy.
- `min.html` has only Connections, Queue Browser and About.

In Provisioned mode an administrator can leave Queue Copy out for single users or for everyone, with no special build.

## "Our broker has a self-signed certificate"

In Standalone mode the app opens a helper dialog that explains, step by step, how to trust the broker's certificate in the browser. In Gateway and Provisioned mode browsers never meet the broker's certificate: the gateway checks it.

## "We cannot install software on desktops"

The app is a web page. It needs a desktop browser window at least 800 pixels wide, and nothing is installed on the user's machine.
