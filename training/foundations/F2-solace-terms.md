# Solace terms used with Solace Message Utility

## Brokers and Message VPNs

**Event broker.** An event broker receives messages from the applications that publish them and delivers them to the applications that consume them. Publishers and consumers connect to the broker, not to each other.

**Kinds of Solace broker.** A Solace PubSub+ broker can be software that a customer runs, a cloud service, or an appliance, which is dedicated hardware. A software or cloud broker answers management and messaging on one host. An appliance answers management on one address and messaging on another.

**Message VPN.** A Message VPN (Message Virtual Private Network) divides one broker into separate messaging domains. Each Message VPN has its own clients, its own queues and its own topics. A client connection belongs to exactly one Message VPN. A message published in one Message VPN reaches only the clients and queues of that Message VPN, unless a bridge links it to another one. A Message VPN is not a network VPN: it separates messages, it does not encrypt network traffic.

**Bridge.** A bridge links two Message VPNs, on one broker or on two, so that messages can pass between them.

## Messages

**Message.** A message has two parts: its properties, which describe it, and its payload, which is the data it carries.

**Standard properties.** Standard properties are defined by Solace. Examples are the delivery mode, the time to live, the priority, the correlation ID and the reply-to destination.

**User properties.** User properties, also called application properties, are keys and values that the publisher chose and added.

**Message types.** A payload can be text, binary, a map or a stream. A map holds named fields. A stream holds fields in order, without names.

**Message ID.** The broker gives each guaranteed message an ID when it stores it. Solace Message Utility shows it as the Message ID.

**Correlation ID.** A correlation ID is a value the publisher sets so that related messages can be matched, for example a request and its reply.

**Direct message.** A direct message is delivered without being stored on the broker and without an acknowledgement. It can be lost, for example when the consumer is not connected.

**Guaranteed message.** A guaranteed message is stored on the broker until a consumer acknowledges it. Its delivery mode is persistent or non-persistent.

**Acknowledgement.** An acknowledgement confirms that a message was received. The broker acknowledges a guaranteed message to the publisher once it has stored it. A consumer acknowledges it to the broker once it has handled it, and the broker then removes it from the queue.

**Time to live (TTL).** The time to live is how long a message may wait before it expires. A queue applies it only when it is set to respect TTL.

**Dead message queue (DMQ).** A dead message queue is a queue that collects messages which expired or were redelivered too many times. Only messages marked as eligible for a dead message queue are moved there; others are discarded.

## Topics and queues

**Topic.** A topic is the address a publisher puts on a message. It is written as levels separated by slashes, for example `orders/new/uk`. A topic does not have to be created on the broker before it is used, and a topic does not store messages.

**Topic subscription.** A topic subscription says which topics a client or a queue wants to receive.

**Wildcards in a subscription.** `*` stands for exactly one level: `orders/*` matches `orders/new` but not `orders/new/uk`. `>` stands for one or more levels and is used only as the last level: `orders/>` matches `orders/new` and `orders/new/uk`, but not `orders`.

**Queue.** A queue stores guaranteed messages until a consumer takes them.

**A queue with topic subscriptions.** A queue can subscribe to topics. A message published to a topic is stored in every queue of that Message VPN that subscribes to the topic, so one published message can land in several queues.

**Sending to a queue or to a topic.** A message sent to a queue goes to that one queue. A message sent to a topic goes to every subscriber of the topic.

**Message spool.** The message spool is the broker's storage for the messages on its queues. Spool usage is the space a queue's messages take up now.

**Spool quota.** The spool quota is the largest amount of spool a queue may use. A queue that has reached its quota cannot store more messages.

**Maximum message size.** Each queue has a limit on the size of one message. A larger message is refused.

**Incoming and outgoing.** A queue can be switched to accept messages or not, which Solace calls ingress, and to deliver messages or not, which Solace calls egress. Solace Message Utility shows the two switches as Incoming and Outgoing.

## Reading from a queue

**Consumer.** A consumer is an application that takes messages off a queue.

**Bind.** A client binds to a queue to start receiving its messages.

**Browsing.** Browsing reads the messages on a queue, from the oldest to the newest, without removing them. Consuming takes messages off the queue; browsing does not. If a consumer is working on the same queue, it can take a message before the browser sees it.

**Exclusive queue.** On an exclusive queue only one consumer receives messages at a time. If it disconnects, the next one takes over.

**Non-exclusive queue.** On a non-exclusive queue several consumers share the messages, which the broker hands out in turn.

**Queue owner.** A queue can have an owner, which is a client username. The owner always has full access to the queue.

**Queue permission.** The permission of a queue says what clients other than the owner may do. From least to most, the levels are:

- No-Access: the client cannot open the queue.
- Read-Only: the client can browse messages but not remove them.
- Consume: the client can browse and remove messages.
- Modify-Topic: as Consume, and the client can change the queue's topic subscriptions.
- Delete: as Modify-Topic, and the client can delete the queue itself.

## Accounts and access on the broker

**Client username.** A client username is the account an application uses to connect for messaging. It belongs to one Message VPN.

**Client profile.** A client profile is a set of rules for the client usernames that use it, for example whether they may send guaranteed messages or create queues.

**ACL profile.** An ACL (access control list) profile decides which clients may connect to the Message VPN and which topics they may publish and subscribe to.

**SEMP account.** A SEMP account is a management account of the broker. It is a different account from a client username.

**Client name.** A client name identifies one connection on the broker. Connections made by Solace Message Utility have client names that start with `SolMsgUtil/`, followed by the time of the connect and an identifier, so an administrator can recognize them in the broker's tools.

## Protocols and network terms

**SEMP.** SEMP (Solace Element Management Protocol) is the broker's management interface. SEMP v2 is a REST API that uses JSON. SEMP v1 is the older form and uses XML. Solace Message Utility uses both, and only to read.

**SMF.** SMF (Solace Message Format) is Solace's own protocol for messaging between clients and brokers.

**Solace Web Messaging.** Solace Web Messaging lets a web page exchange messages with a broker over WebSocket. An address that starts with `wss://` is encrypted, and one that starts with `ws://` is not.

**CORS.** CORS (Cross-Origin Resource Sharing) is a browser rule. A web page may call a server on another address only if that server allows the page's address. A broker must therefore allow the app's address for SEMP when the browser calls the broker itself. WebSocket messaging is not subject to CORS.

**Self-signed certificate.** A self-signed certificate was not issued by an authority that browsers trust, so a browser refuses the connection until someone tells it to trust the certificate.

## Terms of the tool itself

**Gateway.** The gateway is the tool's own server. It is delivered as a container image, serves the app, and connects to the brokers on behalf of the browsers.

**Direct connection.** In a Direct connection the user types the broker's address and credentials.

**Provisioned connection.** In a Provisioned connection the user signs in to the gateway and picks from the brokers and Message VPNs an administrator granted.

**Entitlement.** An entitlement, also called a grant, gives a user access to named brokers, Message VPNs and queues, at one of two levels: Operate or Read-only.
