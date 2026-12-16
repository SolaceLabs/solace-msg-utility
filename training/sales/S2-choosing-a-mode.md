# Choosing a mode for a customer

Solace Message Utility runs in Standalone, Gateway or Provisioned mode. The features for working with messages are the same, so the choice depends on the customer's network and on who may hold broker credentials.

## Questions that decide the mode

**Can every user's browser reach the brokers?** If it cannot, Standalone mode does not work. Gateway and Provisioned mode do, because only the gateway needs a route to the brokers.

**Can the brokers allow the app through CORS?** If the broker team does not want to change the CORS setting, Standalone mode cannot use SEMP. Gateway and Provisioned mode need no CORS setting on the broker.

**May each user hold broker credentials?** If yes, Standalone or Gateway mode is enough. If no, the customer needs Provisioned mode, where an administrator stores the credentials.

**Should different people reach different brokers or Message VPNs?** Only Provisioned mode has accounts and grants. In Standalone and Gateway mode, what a user can reach depends only on the broker credentials that user has.

**Can the customer run a container?** Gateway and Provisioned mode need the container image, on Docker, Podman or Kubernetes. Standalone mode needs only a web page.

**Does the customer need a record of who signed in and what administrators changed?** Only Provisioned mode keeps an audit trail.

## When Standalone mode fits

- The users' browsers can already reach the brokers.
- Each user has their own broker credentials.
- The customer wants to start at once, with no server to run. The hosted page is at https://solacelabs.github.io/solace-msg-utility/. The broker must allow that address through CORS, and it must offer encrypted ports, because the hosted page uses HTTPS.
- The customer wants to host the page inside its own network. Any web server can serve the files.

Standalone mode does not fit when browsers have no route to the brokers, or when broker passwords must not be handed out.

## When Gateway mode fits

- The brokers are in a network zone that desktops cannot or should not reach.
- The customer wants one HTTPS address in front of all brokers.
- The customer does not want to change CORS on the brokers, or to make every browser trust every broker's certificate.
- Every user already has broker credentials and may use them freely.

Gateway mode does not fit when the customer needs sign-in, different access for different people, or an audit trail. Gateway mode has no accounts: anyone who can reach the gateway can use it with broker credentials they know.

## When Provisioned mode fits

- Several people need the tool, and the customer would rather not give each of them broker passwords.
- Different people should see different brokers, Message VPNs or queues.
- The customer wants one place to grant and to revoke access.
- The customer wants two-factor sign-in or an audit trail.

Provisioned mode needs more from the customer than the other modes: someone must act as administrator, add the brokers and users, and look after certificates and backups. It is meant for trusted internal networks, not for the open internet.

## When to offer both ways to connect

The setting `both` shows the sign-in and the typed connection form side by side. It suits a customer with mixed audiences, or one that is moving from typed credentials to sign-in. While it is on, the grants can be bypassed: a person who knows broker credentials can type them into the form. A customer that needs binding grants must use the setting `provisioned`.

## What each mode asks of the customer

- Standalone: a broker that browsers can reach, a CORS setting on the broker, and broker credentials for each user.
- Gateway: a host for one container, a TLS certificate for the gateway, network access from the gateway to the brokers, and broker credentials for each user.
- Provisioned: everything Gateway mode needs from the host and the network, plus storage for the gateway's data, a directory for backups, an administrator, a management (SEMP) account for each broker, and a client username for each Message VPN.

## Example customers

- A developer wants to look at a queue today, on a broker the laptop can already reach, with the developer's own credentials. Standalone mode fits, with the hosted page.
- A bank keeps its brokers in a zone that desktops cannot reach, and each support engineer has broker credentials. Gateway mode fits.
- Twelve support staff need the tool, and the customer does not want to hand out broker passwords. Provisioned mode fits.
- The orders team must not reach the payments team's messages. Provisioned mode fits, with a different Message VPN granted to each team.
- The broker team refuses to change the CORS setting. Gateway mode fits, or Provisioned mode if sign-in is also needed.
- A customer is not allowed to run containers. Standalone mode fits, because it is only a web page.
- A customer wants to see the tool before preparing any broker. The two demo files fit, because they need no broker and no server.

## Changing the mode later

Gateway mode and Provisioned mode use the same container image, so a customer can start with Gateway mode and turn Provisioned mode on later without another product. Standalone files and the container also come from the same release, so the app looks the same in each mode.
