# Security questions about Solace Message Utility

## Where are broker credentials kept?

- In Standalone and Gateway mode each user types their own broker credentials. The gateway does not store them.
- In Provisioned mode an administrator stores them on the gateway. The file is encrypted with AES-256-GCM.
- In Provisioned mode the management (SEMP) credentials never leave the gateway.
- In Provisioned mode the browser receives one broker credential when a user connects: the client password of the Message VPN the user was granted. The app does not show it, but it is in the browser while the user is connected.

## What does the app save in the browser?

- A user can save the connection form. The app saves one set of settings: addresses, ports, user names and options.
- Passwords are never saved.
- The saved settings are disguised, not encrypted. Anyone who can use the same browser profile can read them.
- With OAuth2 sign-in the access token is saved with the other settings, so it should not be saved on a shared computer.

## How do users sign in to a Provisioned gateway?

- Users sign in on the gateway's own page with an account an administrator created.
- Passwords have 12 to 128 characters. An administrator can raise the minimum.
- The gateway stores only a hash of each password (PBKDF2-SHA256 with 600,000 iterations).
- After repeated wrong passwords the gateway makes the account and the client address wait, and the wait doubles with each further failure. By default the wait starts after 5 failures for an account and 10 for a client address.
- A session ends after 10 minutes without activity and at the latest 30 minutes after sign-in. Both are defaults that an administrator can change.
- Being an administrator gives no access to a broker by itself. An administrator needs grants like any other user.

## Is there two-factor sign-in?

- Yes, in Provisioned mode, with a six-digit code from any standard authenticator app (TOTP).
- It can be optional, required for administrators, or required for everyone. The default is optional. It cannot be switched off for the whole gateway.
- Each user gets ten recovery codes, shown once. Each works one time.
- Only an administrator can reset a user's two-factor sign-in.

## Can users change the broker through the tool?

- In Provisioned mode the gateway passes on management (SEMP) reads only. Any request that would change the broker is refused.
- Users can act on messages: forward, delete, copy and move. Delete, copy into a queue and move out of a queue need the Operate level on that queue.

## Is the traffic encrypted?

- The gateway serves HTTPS only, with TLS 1.2 or later.
- In Provisioned mode the gateway connects to brokers over TLS, unless an administrator chose an unencrypted scheme for a connection.
- In Gateway mode each user chooses an encrypted or an unencrypted connection to the broker.
- The gateway checks every broker's certificate. The check can be turned off, which is for lab use only.

## What is recorded?

- Provisioned mode always records administrator changes and sign-ins, including refused ones, with the user, the time, the client address and the result.
- Passwords, codes, keys and the values of settings are not recorded. The user name of a refused sign-in is recorded as it was typed, so a password typed into the Username field by mistake would be.
- Recording which user opened which broker is an option, and is off by default.
- The audit trail is kept in files of 10 MB, up to about 500 MB in all. It is not part of a backup, so a customer who must keep it longer copies it elsewhere.

## How is the container protected?

- The gateway runs as a user without root rights.
- The container image holds no shell.
- The supplied Compose files give the container a read-only file system, no Linux capabilities and no way to gain privileges.
- Image tags are published only after the image has passed a vulnerability scan.

## Can a message harm the user's browser?

- The app never opens or runs anything in a payload. HTML and SVG payloads are shown only as text.
- Each page carries a Content-Security-Policy, so the browser runs only the app's own scripts and the two libraries it needs.
- When a gateway serves the app, the page may connect only to the gateway, and no other site can show the app inside a frame.

## What does Provisioned mode not protect against?

These limits are documented, and a customer should know them before choosing Provisioned mode.

- Queue limits are not a security boundary. The gateway enforces the broker and the Message VPN. The app applies the limits on single queues in the browser.
- Forwarding to topics and queues is not limited by the entitlements. The broker's ACL profile for the client username decides where messages may be sent.
- The client password a user's browser receives also works outside the app. Brokers' own ports should therefore stay off the networks users are on.
- A user who is granted one Message VPN can, with the browser's developer tools, read whatever the stored SEMP account can read on that broker.
- The choice of pages a user gets is a menu, not a lock.
- With the setting `both`, anyone who knows broker credentials can bypass the grants.
- Administrators are trusted. They can change access, sign-in rules and certificates.
- Provisioned mode is meant for trusted internal networks.

## What should a customer set up for a secure deployment?

- Use the setting `provisioned`, not `both`.
- Give the gateway a read-only SEMP account on each broker, limited to what its users may see.
- Give each Message VPN a client username with the least access its users need.
- If two teams must be kept apart, give each its own Message VPN, and its own broker entry with its own SEMP account.
- Require two-factor sign-in, at least for administrators, and keep at least two administrators.
- Limit which client addresses may reach the gateway.
- Replace the temporary certificate that the gateway makes at its first start.
- Keep backup passphrases secret and apart from the backups. A backup holds every broker credential.
- Copy the audit trail to another system on a schedule.
