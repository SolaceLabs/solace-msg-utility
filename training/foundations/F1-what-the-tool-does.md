# What Solace Message Utility does, and for whom

## What it is

Solace Message Utility is a browser-based tool for looking at and handling the messages on Solace PubSub+ event brokers.

The whole app is one self-contained HTML page. It runs in the user's browser, and nothing is installed on the user's machine.

The app connects to a broker that already exists. It is not a broker, and it is not a message archive: messages stay on the broker's queues, and the app keeps the ones it has loaded only in the browser's memory.

The app works with Solace software brokers, Solace cloud brokers and Solace appliances.

The app can act on messages: it can forward, delete, copy and move them. It does not change the broker's configuration: it only reads management data, and it never creates or edits a queue, a Message VPN or an account on the broker.

## Who uses it

- Developers use it to check that an application published the right message, with the right properties and the right payload.
- Testers use it to confirm that a message arrived on a queue, and to send a message again.
- Support teams use it to find a message that caused a problem, read it, and then forward, move or delete it.
- Operators use it to watch queues and to move waiting messages from one queue to another.
- Administrators decide who may use the tool and which brokers, Message VPNs and queues each person may reach. Administrators exist only in Provisioned mode.

## What people do with it

- Browse a queue: read the waiting messages without taking them off the queue.
- Inspect a message: its standard properties, its user properties and its payload.
- Filter messages by ID, type, destination, property, body text or time.
- Forward a message to a topic, to a queue, or to the destination it was first sent to.
- Delete a message from a queue.
- Download a message's payload, or the whole message as JSON.
- Copy or move the messages of a queue to another queue or to a topic, on the same broker or on another broker.
- Search the topic subscriptions of the queues, to find out which queues receive a topic.
- Watch message counts, spool usage and consumers of many queues in one live table.
- In Provisioned mode, manage users, brokers, access rights, gateway settings, certificates and backups.

## The pages of the app

The sidebar of the app has one entry for each page.

- **Connections** opens the connections to the broker. The four pages that work with queues depend on it.
- **Queue Browser** shows the messages on a queue and lets the user filter, forward, delete and download them. It needs the client connection.
- **Queue Copy** copies or moves the messages of one queue to another queue or to a topic. It needs the client connection. A SEMP connection is optional there: it adds queue lists to pick from and a faster, fuller check before a run.
- **Queue Subscriptions** lists the topic subscriptions of the queues. It needs the SEMP connection.
- **Queue Monitor** shows the figures of many queues in one table. It needs the SEMP connection.
- **About** shows the version of the app. Its Help tab holds the built-in manual, with an illustrated chapter for each page.

Until the connection a page needs is up, that page shows "Connection Required".

In Provisioned mode there is also an administration app at the address `/solAdmin` on the gateway. Its pages are User Management, Connection Management, Gateway Settings, Certificates, and Backup & Restore.

## The two connections to a broker

The app uses two separate connections to a broker.

- The client connection carries messages. The app uses it to read, forward, delete, copy and move them. It uses Solace Web Messaging, which runs over WebSocket.
- The SEMP connection reads the broker's management data, such as which queues exist, how full they are and which topics they subscribe to.

Each connection has its own account. The client connection signs in with a client username of one Message VPN, or with OAuth2 tokens. The SEMP connection signs in with a management account.

In Standalone and Gateway mode the two connections are independent: a user can open either one, or both, in any order. In Provisioned mode one press of Connect opens both together, and the user is connected only when both are up.

Two indicators at the foot of the sidebar, Client and SEMP, are green when their connection is up and red when it is not.

## Where it comes from

- The project is on GitHub at github.com/SolaceLabs/solace-msg-utility.
- It is licensed under the GNU General Public License version 3.
- A hosted copy of the newest release is always at https://solacelabs.github.io/solace-msg-utility/.
- Two demo files, `demo.html` and `provisioned-demo.html`, run the app with no broker and no network connection.
