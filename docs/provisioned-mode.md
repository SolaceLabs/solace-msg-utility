# Provisioned Mode

Provisioned mode is for teams whose users should not handle broker credentials. Users sign in to the gateway with their own account and see only the brokers and Message VPNs an administrator granted them. They never see or type a broker's address or password.

This page is for the people who run a Provisioned gateway: operators who deploy and configure it, and administrators who look after its users and connections.

It covers:

- what to prepare, how to start the gateway and what to do on the first day;
- every setting and its recommended value;
- two-factor sign-in, certificates, backup and restore;
- the files the gateway keeps, and the audit trail;
- what the security model does and does not guarantee;
- what to do when the gateway will not start or a user cannot connect.

It does not cover:

- the screens of the admin console, click by click: see [user-guide.md](user-guide.md#administration);
- the image, its mounts, its variables and the network: see [deployment.md](deployment.md#the-container). Provisioned mode is the same container image as Gateway mode with one setting changed, so all of that applies here too;
- the design of the gateway: see [architecture.md](architecture.md).

---

## Contents

- [When to use it](#when-to-use-it)
- [How it works](#how-it-works)
- [Before you start](#before-you-start)
- [Start it](#start-it)
  - [The first day](#the-first-day)
- [Configure](#configure)
  - [Connection modes](#connection-modes)
  - [Sessions and sign-in](#sessions-and-sign-in)
  - [Who can reach the gateway](#who-can-reach-the-gateway)
  - [What users may open](#what-users-may-open)
  - [Audit settings](#audit-settings)
  - [Environment variables](#environment-variables)
- [Two-factor sign-in](#two-factor-sign-in)
  - [Choosing a mode](#choosing-a-mode)
  - [Setting it up](#setting-it-up)
  - [Signing in with a code](#signing-in-with-a-code)
  - [Recovery codes](#recovery-codes)
  - [A lost phone](#a-lost-phone)
  - [The gateway's clock](#the-gateways-clock)
  - [Backups and two-factor](#backups-and-two-factor)
- [Administer](#administer)
  - [Two administrators at once](#two-administrators-at-once)
- [Certificates from the console](#certificates-from-the-console)
  - [Letting the console manage them](#letting-the-console-manage-them)
  - [Locking them](#locking-them)
  - [What applies at once](#what-applies-at-once)
  - [Restart gateway](#restart-gateway)
  - [Paths come from the environment](#paths-come-from-the-environment)
- [Back up and restore](#back-up-and-restore)
- [Stored files and recovery](#stored-files-and-recovery)
- [Audit trail](#audit-trail)
- [Security model](#security-model)
  - [What the gateway enforces](#what-the-gateway-enforces)
  - [What it does not enforce](#what-it-does-not-enforce)
- [Security checklist](#security-checklist)
- [Troubleshooting](#troubleshooting)
  - [The gateway refuses to start](#the-gateway-refuses-to-start)
  - [The console refuses a change](#the-console-refuses-a-change)
  - [Every user's code is refused](#every-users-code-is-refused)
  - [A user's Connect fails](#a-users-connect-fails)

---

## When to use it

Choose Provisioned mode when:

- several people need the tool, and you would rather not hand each of them broker passwords;
- different people should see different brokers, VPNs or queues;
- you want one place to grant and revoke access.

Stay with Gateway mode when every user already has their own broker credentials and should be able to use them freely.

To see it without deploying anything, open `provisioned-demo.html` from any Release: see [demo.md](demo.md#provisioned-demo-provisioned-demohtml).

---

## How it works

1. **An administrator adds the brokers.** For each broker they enter its address, a SEMP account the gateway uses to read it, and a client username and password for each Message VPN. These live only on the gateway, encrypted.
2. **The administrator adds users** and grants each one brokers, VPNs and queues, either read-only or with permission to operate (delete, move, copy into).
3. **A user signs in** at the gateway and picks a broker and VPN from the ones they were granted. The gateway connects to the broker for them.
4. **Signing out**, an expired session, or an administrator revoking access closes the user's broker connections.

What the browser gets:

- **Management data** passes through the gateway, which uses its own SEMP account and filters what the user may see. The SEMP credentials never reach the browser.
- **To open a messaging connection**, the browser is given the client password of a VPN the user is granted, and nothing else.

Because the browser receives a VPN's client password while it is connected, give each VPN a client username scoped to what its users may do: see the [security checklist](#security-checklist).

**Queue Copy's destination** follows the primary connection. A Provisioned user has no manual destination and cannot type a broker address, and the gateway checks the destination against the user's grants like the primary. What the user sees is in [user-guide.md](user-guide.md).

---

## Before you start

| You need | Why |
| --- | --- |
| Docker with Compose | The ready-made deployment is a compose file. `docker run` and Kubernetes work too. |
| A host your users' browsers can reach on the port you publish (`<port>:9443`) | Browsers connect only to the gateway. |
| A route from that host to each broker's SEMP and messaging ports | The gateway connects to the brokers. [Network requirements](deployment.md#network-requirements) lists every connection. |
| On each broker, a SEMP account for the gateway: read-only, and scoped to what its users may see | The gateway reads the broker with it, and a user can read whatever it can. |
| For each Message VPN, a client username with the least access its users need | A signed-in browser receives its password. |
| The CA of your brokers' certificates, if it is a private one | The gateway verifies every broker. |
| A password for the first administrator, 12 to 128 characters | You sign in with it first. |
| Two people who will be administrators | A second administrator can reset the first one's two-factor sign-in. A lone administrator who loses both the phone and the recovery codes gets back in only by restoring the users from a backup: see [A lost phone](#a-lost-phone). |

---

## Start it

1. **Get [`compose.provisioned.yaml`](../docker/compose.provisioned.yaml).** Download it from the assets of the [GitHub Release](https://github.com/SolaceLabs/solace-msg-utility/releases) you are deploying (`SHA256SUMS.txt` on the same Release verifies it), or use `docker/` in a checkout of that release's tag.
2. **Beside it, put the first administrator's password** in a file named `admin-password`, and make the directory for scheduled backups. Give both to the gateway's user only:

   ```bash
   chmod 400 admin-password && sudo chown 65532 admin-password
   mkdir -p backup && chmod 700 backup && sudo chown 65532 backup
   ```

   Left to Docker, the backup directory would be root's and take no backups.

3. **Start it**, pinning the release:

   ```bash
   SMU_VERSION=4.0.0 docker compose -f compose.provisioned.yaml up -d
   ```

4. **Open `https://<host>:9443/`** and sign in as `admin` with that password.
5. **Open the admin console** at `https://<host>:9443/solAdmin`, and go on with [The first day](#the-first-day).

**The first administrator's password**

- It must have 12 to 128 characters.
- A password from the file stays the administrator's until someone changes it (**Change password** in the sidebar). Keep the file as you would any credential.
- **Without the file, or with a password outside 12 to 128 characters**, the gateway generates a password for `admin` and prints it **once** in its log (`docker compose logs gateway`). A rejected password is named by its variable in a warning, never shown.
- A generated password must be changed at the first sign-in, and nothing else works until it is.
- Lost it before signing in? Delete `users.yaml` and restart.

**Using `docker run` instead**

```bash
docker run -d -p 9443:9443 \
  --read-only --cap-drop ALL --security-opt no-new-privileges=true \
  -e SMU_CONN_MODES=provisioned \
  -e SMU_ADMIN_PASSWORD_FILE=/run/secrets/admin-password \
  -v "$PWD/admin-password:/run/secrets/admin-password:ro" \
  -v "$PWD/backup:/backup" \
  -v solace-data:/data \
  -v solace-tls:/tls \
  ghcr.io/solacelabs/solace-msg-utility:4.0.0
```

Two mounts matter, and the compose file has both:

- **`/backup`, a host directory** prepared as in step 2. Without it the scheduled backups are written inside the container. The Backup & Restore page still looks healthy, but recreating the container (an upgrade) deletes them.
- **`/data`, a named volume.** It keeps the users, the connections, the settings, the store key and the audit trail across a restart, an upgrade and a new container. Without it they go with the container, and the next one starts with a new `admin` and nothing else.

**On Kubernetes:** run one pod with three PersistentVolumeClaims, for `/data`, `/tls` and `/backup`, and the first administrator's password in a Secret mounted at `/run/secrets`. The manifest is in [Kubernetes](deployment.md#kubernetes).

### The first day

Do these in order, in the admin console. Each step links to where it is explained.

1. **Install your own certificate** on the **Certificates** page. The gateway's first certificate is self-signed, valid for 7 days and never renewed. See [Certificates from the console](#certificates-from-the-console).
2. **Add your private CA**, if your brokers use one, on the same page.
3. **Add a broker** in **Conn. Mgmt**: its address, the SEMP account and each VPN's client credentials. See [Adding a connection](user-guide.md#adding-a-connection).
4. **Add a second administrator**, then your users, in **User Mgmt.**, and grant each one brokers, VPNs and queues. See [Adding a user](user-guide.md#adding-a-user) and [Entitlements](user-guide.md#entitlements).
5. **Check what a user gets** before you tell them. See [Testing what a user gets](user-guide.md#testing-what-a-user-gets).
6. **Schedule backups** on **Backup & Restore**, with a passphrase you keep apart from the backups. See [Back up and restore](#back-up-and-restore).
7. **Limit who can reach the gateway** on **Gateway Settings**. See [Who can reach the gateway](#who-can-reach-the-gateway).
8. **Ask everyone to set up two-factor sign-in**, then make it mandatory. See [Two-factor sign-in](#two-factor-sign-in).
9. **Go through the [security checklist](#security-checklist).**

---

## Configure

- An administrator changes the gateway's settings on the admin console's **Gateway Settings** page. They apply at once.
- The gateway keeps them in `/data/config.yaml`, a file it writes itself. Never write or edit it by hand.
- To carry settings to another deployment, or to bring them back, use [Back up and restore](#back-up-and-restore).

The tables below name each setting by its key. That is the name the gateway's log and the audit trail give a setting saved on that page. The page's own labels are in [user-guide.md](user-guide.md#gateway-settings).

### Connection modes

| `SMU_CONN_MODES` | What users see | Recommended |
| --- | --- | --- |
| `provisioned` | Sign-in only | **Yes.** Grants are binding: no one reaches a broker they were not given. |
| `both` | Sign-in, plus the Direct form for typing broker details | Only for mixed audiences or a migration period. Anyone can connect through the Direct form with credentials they happen to know, outside their grants. |
| `direct` | The Direct form only | This is Gateway mode: no sign-in and no admin console. |

- `SMU_DEFAULT_CONN` (`direct` or `provisioned`) picks which tab opens first under `both`.
- The Gateway Settings page switches between `provisioned` and `both`. It does not offer `direct`, and an import refuses it too.

**Leaving Provisioned mode** turns the admin console off with it, so it is a fresh start of the settings:

1. Export a backup, if you want to keep the users and connections.
2. Stop the gateway.
3. Remove `/data/config.yaml`.
4. Set `SMU_CONN_MODES=direct` and start the gateway. It writes its settings from the variables again and runs in Gateway mode.

The stores stay on the volume, unread. See [Starting the settings again](#stored-files-and-recovery).

### Sessions and sign-in

All of these are on the Gateway Settings page and apply at once. No environment variable seeds them.

| Key | Default | Range | What it is | Recommended |
| --- | --- | --- | --- | --- |
| `session.idleMinutes` | `10` | | A session ends after this long without a request. | Keep. |
| `session.absoluteMinutes` | `30` | Up to `1440` (a day) | A session ends this long after sign-in, whatever its user does. | Keep, or raise for long copy jobs. |
| `session.connectsPerMinute` | `20` | `1` to `1000` | Credential requests (the dial that gives the browser a VPN's password) plus messaging sockets a user may open in a minute. | Keep. Raise it for a user whose work opens many connections, or when the messaging retries below need it. |
| `session.connectRetries` | `1` | `0` to `10` | How many more times a browser tries a messaging connect that fails. | Keep. |
| `session.connectTimeoutSeconds` | `10` | `1` to `60` | How long one messaging connect try may take. | Keep. Raise it for a slow network path to a broker. |
| `session.reconnectRetries` | `1` | `0` to `100` | How many times a browser tries to get a dropped messaging connection back. | Keep. To ride out a broker fail-over, raise it together with the wait. |
| `session.reconnectWaitSeconds` | `3` | `1` to `60` | The pause between two reconnect tries. | Keep. Lengthen it before adding many reconnect tries. |
| `login.maxFailures` | `5` | | Wrong passwords or codes allowed for one account before sign-in for it slows down. | Keep. |
| `login.perClient` | `true` | `true`, `false` | Also counts failures per client address. | Keep on. See below. |
| `login.clientMaxFailures` | `10` | `1` to `1000` | Wrong passwords or codes allowed from one client address, across all accounts, before sign-in slows down for that address. Ignored while `login.perClient` is off. | Keep. |
| `login.resetMinutes` | `15` | `1` to `1440` | A failure count is forgotten after this many minutes without a new failure. | Keep. |
| `login.backoffSeconds` | `30` | | The first wait. It doubles with each further failure. | Keep. |
| `login.maxBackoffSeconds` | `900` | | The longest wait. | Keep. |
| `login.unauthenticatedPerMinute` | `60` | | Requests without a session, and sign-in attempts, that one client may make in a minute. | Keep, unless many users share one address (a NAT or proxy you have not listed in `access.trustedProxies`). |
| `login.passwordMinLength` | `12` | `12` to `128` | The shortest password a user may set. | Raise it if your policy asks for more. It applies at the next password change; stored passwords keep working. |
| `login.twoFactorMinutes` | `10` | `1` to `60` | How long a sign-in that passed the password waits for its two-factor step. A shorter value also ends sign-ins already waiting. | Keep. |
| `login.twoFactor` | `optional` | `optional`, `admins`, `mandatory` | Who must use two-factor sign-in. | `optional` while people set up, then `mandatory`; at least `admins`. See [Two-factor sign-in](#two-factor-sign-in). |

**Messaging retries and the connect limit**

- The four messaging settings apply to every Provisioned session from its next connect.
- Every connect and reconnect try counts against `session.connectsPerMinute`, so more retries need a higher limit. Otherwise a user's own reconnects use up the limit and the next try is refused.
- One connect and its reconnects can use, in a minute: 1, plus the smaller of (1 + `connectRetries` + `reconnectRetries`) and (60 / `reconnectWaitSeconds`, rounded up, plus 1).
- A save whose figure is above `session.connectsPerMinute` is refused. With all four at their defaults there is no such check.
- Example: `connectRetries` 1, `reconnectRetries` 30 and a 3-second wait need a limit of at least 22. A 5-second wait needs 14, which the default of 20 covers.
- The limit is shared by everything one user connects, so leave room above the figure.

**How the idle limit counts**

- While its user is at work in the page (a key, a click or a tap, the wheel) the app sends a request, at most every 30 seconds. The limit therefore counts time away from the page.
- A Queue Monitor table with Auto-refresh on, or the popup of one queue, polls through the relay. Every request to `/managed/`, the relay's included, resets the timer.
- The monitor stops polling 5 minutes after the user's last input, so such a session stays active for up to 5 minutes after it.
- The absolute limit still applies.

**When to turn `login.perClient` off**

- With it on, guesses spread over many usernames from one address are caught.
- Turn it off only where every user reaches the gateway from one address (a NAT or proxy you cannot fix). With it on, one person's typos would then slow everyone down. See [Client addresses behind Docker and proxies](deployment.md#client-addresses-behind-docker-and-proxies).
- With it off, failures are counted per account only.

**How failures are counted**

- A wrong code at the two-factor step counts as a wrong password and brings the same waits.
- Failures are counted per account against `login.maxFailures`, and per client address (IPv6 by its /64) against `login.clientMaxFailures`, unless `login.perClient` is off.
- A key that reaches its limit waits. Each further failure doubles the wait, up to `login.maxBackoffSeconds`.
- A successful sign-in clears that account's count and never the client's. The client's count only ages out after `login.resetMinutes`, so signing in to your own account does not erase guesses made against others from the same address.
- Every sign-in attempt, right or wrong, draws from the client's request budget (`login.unauthenticatedPerMinute`), also from a browser that already has a session. A script cannot try passwords faster than that, however the failures are counted.

> The waits apply to the account as well as the client. Someone guessing at a known username can keep that user waiting for up to `login.maxBackoffSeconds`. The access list below, or a VPN in front of the gateway, is the answer.

### Who can reach the gateway

| Key | Default | Recommended |
| --- | --- | --- |
| `access.allow` | `[]` (everyone) | Your users' networks, for example `[10.0.0.0/8]`. |
| `access.trustedProxies` | `[]` | The address of your reverse proxy, if there is one, so the gateway sees each user's own address. |

- The page refuses a list that would lock out your own browser.
- A client outside the list gets a bare `403`. The gateway's log names its address (`client denied by access list`, at `warn`).

### What users may open

| Key | Default | Recommended |
| --- | --- | --- |
| `modules.offered` | `[queue-browser, queue-copy, queue-subscription-explorer, queue-monitor]` | All four, with the two exceptions below. |
| `modules.userDefault` | `all` | `all` for a small team; `none` if each user should get modules explicitly on their account. |

Leave a module out of `modules.offered` when:

- **no one should copy or move messages:** drop `queue-copy`;
- **facts about VPNs a user is not granted must stay hidden from them:** drop `queue-subscription-explorer` (queue and topic names) or `queue-monitor` (queue statistics, settings and owners, and the names of the clients bound to a queue). See the [security checklist](#security-checklist).

A deployment whose list is shorter keeps it. Add a module in Gateway Settings to offer it.

### Audit settings

| Key | Default | Recommended |
| --- | --- | --- |
| `audit.stdout` | `false` | `true` if a log shipper reads the container's output and should carry the audit lines too. The file is written either way. Seeded by `SMU_SHOW_AUDIT`. |
| `audit.access` | `false` | Leave off unless you need to know who opened which broker. It adds a line for every dial, socket and SEMP relay request, which is a high volume. No environment variable. |
| `audit.onFailure` | `continue` | `continue`, unless losing an audit record is worse for you than refusing changes. Then `refuse`. No environment variable. |

- All three are on the Gateway Settings page. `audit.onFailure` is the switch between **Carry on** and **Refuse changes**, under the two audit switches.
- They apply at the next audited event, with no restart.
- What `refuse` stops, and what it needs from your monitoring, is under [If a line cannot be written](#audit-trail).

### Environment variables

Every variable, its default and when it is read is in [Settings](deployment.md#settings) in the deployment guide. These are the values to use for Provisioned mode:

| Variable | Default | Recommended |
| --- | --- | --- |
| `SMU_CONN_MODES` | `direct` | `provisioned` |
| `SMU_ADMIN_PASSWORD_FILE` | unset | A secret file, as in the compose file. Its password is the administrator's until someone changes it: no change is forced. |
| `SMU_ADMIN_PASSWORD` | unset | Avoid. An environment value is visible to anyone who can inspect the container, so a password given this way must be changed at the first sign-in. Set this or `SMU_ADMIN_PASSWORD_FILE`, not both. |
| `SMU_SHOW_AUDIT` | `false` | `true` if a log shipper should carry the audit lines. It seeds `audit.stdout`. |

What to remember:

- **The variables seed `config.yaml` at the first start only.** After that the file wins, and a differing value is reported in the log.
- **The two password variables are never written to `config.yaml`.** They are read only when the gateway creates the first administrator.
- **The three TLS path variables** are read at every start: see [Paths come from the environment](#paths-come-from-the-environment).
- **The stores are not settings.** They always live at `/data/users.yaml`, `/data/connections.yaml` and `/data/store.key`, and you move data with Backup & Restore.
- **Some names are refused or ignored**, such as `HOSTED`, `CONN_MODES`, `ADMIN_PASSWORD` and `USERS_FILE`: see [Variables and keys the gateway refuses or ignores](deployment.md#variables-and-keys-the-gateway-refuses-or-ignores).

---

## Two-factor sign-in

Two-factor sign-in asks for a second proof after the password: a six-digit code from an authenticator app on the user's phone.

- Any app that makes standard time-based codes (TOTP, RFC 6238) will do.
- It covers every way in: the app's sign-in and `/solAdmin`.
- It cannot be switched off. Every user can set it up, and the setting decides who must.
- Only an administrator can take it away from a user.

### Choosing a mode

One setting, `login.twoFactor`, decides who must use it. It is on the Gateway Settings page (the select **Two-factor sign-in (code from an authenticator app)**). There is no environment variable.

| Value | Who is asked | Use it |
| --- | --- | --- |
| `optional` | Users who have set it up are asked for a code. Nobody has to set it up. | The default. While people enrol. |
| `admins` | The same, and an administrator without it must set it up at the next sign-in. | The least you should run once enrolment is done. |
| `mandatory` | Everyone who has set it up is asked for a code, and everyone else must set it up at the next sign-in. | **Recommended** as the end state. |

When a change applies:

- The setting is read at each sign-in, so a change applies to the next one, with no restart.
- A session already open is not asked again.

**Recommended rollout**

1. Run `optional` while people enrol. Enrol the administrators first.
2. Tell people before you tighten it: under `admins` and `mandatory` a user without two-factor cannot reach the app until it is set up.
3. Switch to `mandatory`. If you cannot move everyone, use at least `admins`, because administrators edit grants, the access list and sign-in itself.
4. Keep at least two administrators, and tell everyone to keep their recovery codes safe: see [A lost phone](#a-lost-phone).

**It cannot be turned off for everyone**

- There is no value for it, and no switch on the host.
- Settings that do not hold the key (a backup without `login.twoFactor`, for example) read as `optional`.
- Any other value, `off` included, is refused. Gateway Settings and an import answer `422`. A gateway whose settings hold one does not start, naming the key, the value and the three to choose from.

### Setting it up

**When the mode requires it**, the sign-in goes on to **Set up two-factor sign-in** after the password:

1. The page shows a QR code, the same key as text, and a field for the six-digit code.
2. The user scans the code with the authenticator app and types the code the app shows. Spaces and hyphens are taken out, as at sign-in.
3. **Turn on two-factor sign-in** finishes the sign-in.
4. The next page, **Recovery codes**, shows [ten codes](#recovery-codes) once.

No session exists before step 3, so a user who stops there is not signed in.

**Under `optional`, or to set it up again**, a signed-in user opens **Two-factor sign-in**: the lock icon at the top of the sidebar, in the app and in `/solAdmin`. The link is always there.

- The page asks for the password, and for a current code or a recovery code when two-factor is already on. Then it shows the new QR code.
- Setting it up again replaces the secret and all recovery codes at once. Use it for a new phone or a lost one.
- Setting up, or setting up again, ends the user's other sessions. The browser doing it stays signed in.

A user cannot turn two-factor off. Only an administrator can reset it: see [A lost phone](#a-lost-phone).

### Signing in with a code

After a correct password the gateway shows **Two-factor sign-in**: "Enter the 6-digit code from your authenticator app, or one of your recovery codes."

- No session exists until the code passes.
- The gateway keeps the half-finished sign-in for `login.twoFactorMinutes` (10 by default; see [Sessions and sign-in](#sessions-and-sign-in)). **Start again** goes back to the password.
- A code may be typed with spaces or hyphens ("123 456" or "123-456"). Once they are taken out, six digits are a code from the app.
- A wrong code answers "The code is not correct." and counts as a failed sign-in, with the same waits as a wrong password.
- A code works once. A code at or below the last step accepted for that user is refused, so wait for the app's next code. The gateway keeps that step in memory only, and forgets it at a restart.
- With a forced password change, the two-factor step comes first. The password page follows.

### Recovery codes

- Each user gets ten at setup, shown once, as `XXXX-XXXX-XXXX-XXXX`.
- Each works one time, typed in the same **Code** field. Anything that is not six digits (spaces and hyphens aside) is read as a recovery code. Case and hyphens do not matter.
- The gateway stores only a hash of each.
- The audit line of a sign-in with one says how many are left.
- Setting up again makes ten new ones and voids the rest.
- Tell users to keep them somewhere other than the phone.

### A lost phone

**The user has a recovery code.** They sign in with it, then open **Two-factor sign-in** and set it up again with the password and another recovery code.

**The user has none.** An administrator resets it:

1. Open **User Management** and find the user. The **Two-factor** column says On.
2. Press **Reset two-factor** on the row and confirm.

What the reset does:

- The user's sessions and half-finished sign-ins end.
- The next sign-in needs only the password under `optional`, and goes to set-up under `admins` (administrators) or `mandatory`.
- It does not change the password and does not show anyone the old secret.

**A lone administrator** has no one to reset them. They sign in with a recovery code, then set it up again.

If the codes are gone too, nothing in the console can help. The gateway has no switch on the host that turns two-factor off or skips it: `login.twoFactor` has no `off`, and a stopped gateway cannot reset a user. The one way back that the gateway supports starts the users store again:

1. **Stop the gateway. Move `users.yaml` out of `/data`** (keep it; do not delete it). Leave `connections.yaml`, `backup.yaml` and `store.key` where they are. Have a backup file ready, with its passphrase: a saved one from `/backup`, or an exported one.
2. **Start the gateway.** With no `users.yaml` it creates the first administrator, named `admin`, again.
   - Its password is the one in `SMU_ADMIN_PASSWORD` or `SMU_ADMIN_PASSWORD_FILE`, if that is set and meets the policy. Otherwise the gateway logs a generated one, once, as a warning (see [Start it](#start-it)).
   - The connections and the settings are untouched. Every session ends with the restart.
3. **Sign in as `admin`.** Change the password if the gateway asks. It does for a generated password and for one from `SMU_ADMIN_PASSWORD`. If `login.twoFactor` is `admins` or `mandatory`, set two-factor up on this account too.
4. **Create a second administrator** under a name that is not in the backup, for example `recovery`.
5. **Open Backup & Restore**, choose the backup, preview it, and import the users with **Merge**.
   - **Replace** would remove `recovery` and sign you out with nobody to reset the locked administrator.
   - If the locked account is itself named `admin`, **Merge** replaces the new `admin` with it, which is why step 4 matters.
   - The import brings every user back as the backup holds them, the locked administrator's two-factor included. It does not unlock anything by itself.
6. **Sign in as `recovery`.** Choose a new password when asked, and set up two-factor if the mode asks.
7. **Open User Management**, press **Reset two-factor** on the locked administrator and confirm.
8. **Sign in as that administrator** with the password, set two-factor up again, and delete `recovery`.

What this costs:

- Every user, password, grant and two-factor change made after the backup was written is lost, and so is every user created since. A user the backup does not hold must be created again.
- A backup made before the administrator first set two-factor up brings them back without it, which also ends the lock.
- **With no backup at all the users cannot be brought back.** The moved `users.yaml` can only be opened by this gateway, and it still holds the locked administrator. Enter the users again in User Management.
- The audit trail is not touched.

So keep the recovery codes where you can find them, and keep two administrators. A lost phone is then a **Reset two-factor** click and never this.

### The gateway's clock

Codes come from the time.

- The gateway accepts the code of the current 30-second step and of the step on each side. A clock that is up to about 30 seconds out still works.
- Beyond that every code is refused, the right ones too.
- Keep the gateway's host synchronised (NTP). A container uses its host's clock. Phones set their own.
- If every user is refused at once, compare the gateway host's time with a trusted clock before anything else.

### Backups and two-factor

- A backup carries each user's two-factor secret and the hashes of the unused recovery codes, inside the passphrase-sealed file.
- Treat the file and its passphrase as you do broker credentials. With both, someone holds the secrets that make the codes.
- An import restores two-factor as the file holds it, and nothing else. It replaces a user with the file's record, so a user whose record in the file has no two-factor ends up without it.
- **Preview** lists a user whose two-factor differs as changed.
- Users whose two-factor an import adds, removes or replaces are signed out.
- A backup that holds no `login.twoFactor` reads as `optional`. Importing its settings with **Replace** sets the mode to `optional`, which is looser than `mandatory`, so check the mode afterwards.

---

## Administer

The admin console is at `https://<host>:9443/solAdmin`, for administrator accounts only. Its pages, click by click, are in [user-guide.md](user-guide.md#administration). This section gives the facts an operator needs.

| Page | What it is for | In the user guide |
| --- | --- | --- |
| **User Management** | Add users, reset passwords, make someone an administrator, grant brokers, VPNs and queues, reset two-factor | [User Mgmt.](user-guide.md#user-mgmt) |
| **Connection Management** | Add brokers, their SEMP account and their VPNs' client credentials | [Conn. Mgmt](user-guide.md#conn-mgmt) |
| **Gateway Settings** | The settings under [Configure](#configure), broker trust, and **Restart gateway** | [Gateway Settings](user-guide.md#gateway-settings) |
| **Certificates** | The gateway's own certificate and the CAs it trusts for brokers | [Certificates](user-guide.md#certificates) |
| **Backup & Restore** | Export the configuration, import one, and schedule backups | [Backup & Restore](user-guide.md#backup--restore) |

What holds for every page:

- Changes apply at once, certificates included.
- Revoking a user's access closes their broker connections.
- A restart signs everyone out.
- Every change to a user, a connection or the settings is logged at `info`, with the administrator's name and what changed (never a password). The record to keep is the [audit trail](#audit-trail): it is always written, whatever `LOG_LEVEL` says.

**User Management**

- A grant can use `*` wildcards, for example queues `orders.*`.
- **Must change password at next sign-in** holds a user's next sign-in to the password page until they set a new password. It is on for a new user, shows what is saved on an edit, and only an administrator moves it.
- **Allow message forwarding** decides whether Queue Browser shows the user **Forward**.
  - It is on for every user until an administrator switches it off, administrators' own accounts included.
  - Queue Copy is separate: a user who may open it can still send with it.
  - A change shows when the user's page next reads the account: on **Refresh**, on a reload or at the next sign-in. It ends no session.
  - It hides the buttons and blocks nothing on the broker (see [What it does not enforce](#what-it-does-not-enforce)).
- The **Two-factor** column shows On or Off. **Reset two-factor** on an On row removes it (see [A lost phone](#a-lost-phone)). A save never carries or clears it.

**Connection Management**

- **Retrieve VPNs** has the gateway read the broker's Message VPN names over SEMP, with the SEMP details in the form, and adds a row for each one not listed yet.
- **Broker type.** **Software / Cloud** has one hostname. **Appliance** answers SEMP on its management hostname and messaging on another: the form then takes both, and a connection saved as an appliance stays one.
- **URL path.** For a broker behind a reverse proxy, each address takes a URL path, added with the row's **+ URL path** button: the path the proxy serves that broker's SEMP, or its messaging socket, under. The gateway puts it in front of every request it sends to that broker.
- **Passwords.** Leave a password blank to keep the stored one.
- **Rename.** A connection's **Broker name** can be changed on edit; its stored passwords go with it.
  - **Update user access rows that name this broker** (a switch, on at first) writes the new name into every access row whose broker is exactly the old name. Pattern rows are never rewritten. The page lists who loses and who gains access.
  - Connected users stay connected, and can go on switching the Message VPN and opening Queue Copy destinations. The new name shows once their page reads their account again: at the next sign-in, or on a reload.
  - A session connected before the rename keeps the Message VPNs it could reach under the former name until it signs out or its session ends, unless the user's rows no longer grant them.
  - The old name can be given to another connection. No session that is already open reaches that one through the rename.
- **Scheme.** The gateway reaches each broker over TLS (`https` for SEMP, `wss` for messaging), so the ports are the broker's TLS ports. A connection with no scheme, or a blank one, uses TLS. Each side is set on its own, in Add or Edit connection.

> Pick the plain scheme (`http` for SEMP, `ws` for messaging) only for a broker on a trusted network that does not serve TLS on that port. The gateway then reaches it unencrypted, and the SEMP and SMF credentials cross that hop in clear text.

**Gateway Settings**

- Under Access, the line "Your address as the gateway sees it" says whether the address is the TCP peer or came from `X-Forwarded-For` through a trusted proxy.
- If it shows your proxy's address in place of yours, see [Client addresses behind Docker and proxies](deployment.md#client-addresses-behind-docker-and-proxies).

### Two administrators at once

Each user, each connection, the settings and the backup schedule carry a version. The console reads it with the record and sends it back with a save.

- **If someone else saved the same thing after you opened it, your save is refused, not merged.** The console says it was changed by someone else since you opened it and offers **Reload**. Reload shows the current values and you redo your edit.
- **If someone deleted it meanwhile**, the console says so and returns to the list.
- **The unit is the whole record.** Two administrators changing different fields of one user cannot both save: the second reloads and repeats the edit.
- Two changes to different users, or to a user and a connection, both go through.

A few details:

- **A name that already exists.** Adding a user or connection whose name exists is refused by the gateway (`exists`), whoever got there first.
- **Two-factor.** Setting it up for the first time, or an administrator's reset, moves the user's version. Setting it up again, or using a recovery code, does not. An administrator's save never overwrites a user's two-factor.
- **A user's own password change** does not make an administrator's open form stale, unless it flips the forced-change flag. The administrator's save does not overwrite that new password: a blank password on a save means "keep what is stored now".
- **Import is checked the same way.** **Preview** notes the version of each list and of the settings it saw. **Import** is refused ("The gateway's data changed since the preview. Run the preview again.") if a section you are importing has changed since, even by one password change. Skipped sections are not compared. Preview again and choose again.
- **Order.** Changes are applied one at a time, in the order the gateway receives them, so the gateway's own state is always whole.

---

## Certificates from the console

The admin console's **Certificates** page shows:

- the gateway's own certificate (subject, names, issuer, validity, SHA-256 fingerprint);
- every trusted broker CA file;
- the standard root CAs the image carries.

It can replace the certificate and add or delete CA files. **Whether it may is decided by the mount, not by a setting:** the gateway can change these files only where it can write them.

### Letting the console manage them

Mount `/tls` writable, which a named volume is (`tls:/tls` in `compose.provisioned.yaml`, `-v solace-tls:/tls` with `docker run`). The gateway then offers every action.

**Replace certificate**

- It takes a certificate file and a key file, or pasted PEM. The certificate may carry its chain, leaf first.
- The gateway verifies them first: the certificate holds only certificate blocks, the key is exactly one private key, the pair matches, the certificate is valid now, and its key is one browsers can use.
- **Keys browsers can use:** RSA of at least 2048 bits, or ECDSA on P-256 or P-384. An ECDSA P-521 or Ed25519 certificate is refused, because Chrome and Edge cannot complete a handshake with it. A replacement is served at once, so it would lock you out of this page.
- A refusal names the field and the reason, and nothing is written.
- The page shows what will be installed and asks you to confirm.
- The two files are written together as one change (key `0600`, certificate `0644`), so a crash never leaves half a pair.

**Add CA certificate**

- It takes a file or pasted PEM, and an optional file name: `.crt` or `.pem`, letters, digits, `.`, `_`, `-`, up to 64 characters. Left empty, the file is named after the certificate's subject.
- It accepts certificates only. A private key is refused.
- It never overwrites an existing file (`exists`).

**Delete**

- It removes one CA file from the trust directory, after a confirmation.
- It can remove any file the page lists, including one placed on the host under a name the console would not write.
- Only entries directly in the directory are touched. A link is removed, never the file it points at.

**What the page shows:** each subject and issuer as `openssl` prints them, every attribute in the certificate's order (`CN=..., O=..., emailAddress=...`), and the certificate's names one per line.

Rules that hold for all three:

- **Mount the directory, not a single file.** The certificate and its key must sit in one directory to be replaced from the console. A bind-mounted file cannot be swapped, and the replace fails with `tls_write_failed`, nothing changed.
- **The private key is read from the request only.** It is never echoed, logged, audited or put in an error.
- **Each change is audited** (`tls.certificate.replace`, `tls.trust.add`, `tls.trust.remove`; see [Audit trail](#audit-trail)). The line names the subject and expiry or the file name, never the key.

**A certificate browsers cannot use, placed on the host,** is still served: the gateway does not second-guess files you put there. The start logs a warning naming why, and every browser connection then fails, with the gateway logging `tls: peer doesn't support any of the certificate's signature algorithms`. To get back in, do one of these, then restart the gateway:

- put a usable pair in `/tls`;
- delete `tls.crt` and `tls.key` there, which makes the gateway create a new self-signed pair.

### Locking them

To keep certificates out of the console's hands, mount `/tls` read-only (`:ro`).

- The page still shows the certificate and the CA files, and says that the files are read-only on the gateway host.
- **Replace certificate**, **Add CA certificate** and **Delete** are disabled. A request that tries anyway is refused with `409 tls_read_only`.
- Certificates then change on the host: replace the files and restart the container.

The same happens when the certificate and its key sit in two different directories. The certificate then cannot be replaced, though CAs still can if their directory is writable.

A write that fails for another reason (a full disk, a permission problem) is `500 tls_write_failed`: nothing changed, and the cause is in the gateway's log.

### What applies at once

Every TLS change takes effect with no restart:

| Change | When it takes effect |
| --- | --- |
| A new certificate | Connections to the gateway made from then on present it. A browser's connection is closed within a second or so once no request runs on it, so reloading the page shows the new certificate. Nobody is signed out, no running request is cut, and open messaging sockets carry on until they close. |
| A CA added or deleted | The next connection to a broker uses the new list. Idle connections to brokers are closed so the next request handshakes under it; requests and sockets in use carry on. |
| **Trust the standard root CAs** on Gateway Settings (`tls.standardRoots`, on by default) | On Save, and on a backup import, in the same way: idle connections to brokers close, and the next one verifies with or without them. |
| **Skip broker certificate checks (insecure)** on Gateway Settings (`tls.insecureSkipVerify`) | On Save, and on a backup import. The gateway logs a warning whenever it turns on. |

- Deleting the CA a broker relies on makes new connections to that broker fail to verify at once. Adding it back makes them work.
- The standard roots themselves come with the image. The console lists them and cannot change them.
- A file you drop into the trust directory by hand is read at the next start, or at the next add or delete from the console.
- A restart is needed only for the three path variables.

### Restart gateway

**Restart gateway**, in the **Gateway** card at the foot of Gateway Settings, makes the gateway start its own program again in place.

What happens:

1. The console asks for confirmation.
2. The gateway writes the audit line `gateway.restart` and answers `202`.
3. It shuts down as it does for `SIGTERM`. Requests in flight are given up to 10 seconds, and any still open then are cut. The stores and the audit log close.
4. It starts itself again with the same arguments and environment. The container keeps running, so its mounts and name stay.
5. The console says it is restarting, waits for the gateway to answer again and goes to the sign-in. If nothing answers within a minute it says so.

What it costs: every user and administrator is signed out, and open broker connections and sockets close.

When to use it:

- You rarely need it: settings, certificates and trusted CAs apply without one.
- Use it when the console says a file was changed on the host (see [Stored files and recovery](#stored-files-and-recovery)).
- It is not refused while `audit.onFailure` is `refuse` and the audit log is failing.
- It restarts with the environment the container already has. A changed variable (the three TLS paths included) still needs the container recreated.

If the gateway cannot start itself again, it logs `gateway restart failed` with the cause and exits with status 1. The platform's restart policy (`restart: unless-stopped` in the compose files) brings it back.

### Paths come from the environment

- The certificate, its key and the trust directory are set by `SMU_SSL_CERTFILE`, `SMU_SSL_CERTKEYFILE` and `SMU_SSL_TRUSTDIR`, never by `config.yaml` or the settings page.
- A request that names one is refused (`400 bad_request`), and no path appears in any answer.
- Changing one means recreating the container.
- The defaults are in [Settings](deployment.md#settings). What happens to a `config.yaml` that still holds `tls.certFile`, `tls.keyFile` or `tls.trustDir` is in [Variables and keys the gateway refuses or ignores](deployment.md#variables-and-keys-the-gateway-refuses-or-ignores).

---

## Back up and restore

The admin console's **Backup & Restore** page keeps copies of the configuration: the users, the connections and the settings.

**What a backup holds**

| In the backup | Not in the backup |
| --- | --- |
| The users, with their password hashes (never the passwords) | The audit trail |
| Their two-factor secrets and recovery-code hashes (see [Backups and two-factor](#backups-and-two-factor)) | The file paths (`tls.certFile`, `tls.keyFile`, `tls.trustDir`), which belong to each host |
| The connections, with their SEMP and VPN credentials | The certificates and CA files |
| The gateway settings | Messages and queues, which live on the brokers |

- A backup is one JSON file, encrypted with AES-256-GCM under a key derived from a passphrase (PBKDF2-SHA256, 600,000 iterations, the cost of a user password).
- It does not use the store key, so it restores on any deployment.
- **Without the passphrase it cannot be opened.** Keep the passphrase somewhere other than the backups.

**Export**

**Export** downloads a backup to the browser, encrypted with the passphrase you type for it (12 to 128 characters).

**Scheduled backups**

The gateway writes them itself, into `/backup` in the container: the image has no cron. The path is fixed; no setting moves it.

1. Mount a host directory at `/backup` to keep them outside the container:

   ```bash
   mkdir -p backup && chmod 700 backup && sudo chown 65532 backup
   # compose.provisioned.yaml mounts it: - ./backup:/backup
   # docker run: -v "$PWD/backup:/backup"
   ```

2. On the page, choose how often, how many files to keep, and the passphrase.

| On the page | What it does |
| --- | --- |
| How often | Hourly at a minute, daily at a time, weekly on a day, or monthly on a day. All in UTC. A month without the chosen day backs up on its last day. |
| How many to keep | After each backup the gateway deletes the oldest beyond that number, and only files it named (`smu-backup-<UTC time>.json`). |
| Passphrase | The gateway keeps a key derived from it, encrypted with the store key in `backup.yaml` beside the stores, so it can write backups unattended. It never stores the passphrase. |
| **Back up now** | Writes one at once. |
| A saved backup's download icon | Saves the file as the gateway wrote it, to keep a copy off the host. It opens with the schedule's passphrase. |
| Next and last backup | Shown on the page, with the reason when `/backup` cannot be written to. Most often the host directory is not owned by UID `65532`. |

What else to know:

- **A backup missed while the gateway was down is not caught up.**
- A backup is written as `smu-backup-<UTC time>.partial` and renamed to `.json` only once all of it is on disk. Anything that copies `*.json` from the directory therefore never takes a half-written file.
- A `.partial` that a crash or a full disk left behind is deleted by the next run.
- Each backup is logged at `info`, each failure at `error`.

**Import**

1. Choose an uploaded file or one of the saved backups, and give the passphrase it was made with.
2. Press **Preview**. It lists, for each section, what the import would add, change and remove.
3. Choose per section:

   | Section | Choices |
   | --- | --- |
   | Users | **Skip**, **Merge** (add the file's users and replace those with the same name; keep the rest), **Replace** (exactly the file's users) |
   | Connections | **Skip**, **Merge**, **Replace**, by broker name |
   | Settings | **Skip**, **Replace** (the file paths stay this deployment's own) |

4. Press **Import**.

What the gateway does:

- **It checks everything before it writes anything.** An import that would leave no administrator is refused. Imported settings get the same checks as a save on Gateway Settings: an access list that would lock you out, or `connModes: direct`, is refused.
- **The chosen sections are written together as one change.** If any file cannot be written, none is changed and the page reports `store_write_failed`, so nothing was imported.
- **If the data changed after the preview**, the import is refused and you preview again: see [Two administrators at once](#two-administrators-at-once).
- **Users removed, or whose password, administrator flag or two-factor changed, are signed out**, you included. The page warns you before you import.
- A backup that lacks one of the settings (`login.passwordMinLength`, say) imports its default.
- An import reports nothing about restarts.

**Moving a deployment**

1. Export a backup, or copy a file from `/backup`.
2. Start the new gateway and sign in with its bootstrap admin.
3. Import with **Replace**.

The imported users sign in with their old passwords.

---

## Stored files and recovery

The gateway keeps its state in a few files on the `/data` volume:

| File | Holds | Sealed with the store key |
| --- | --- | --- |
| `users.yaml` | The users | Yes |
| `connections.yaml` | The brokers and their credentials | Yes |
| `backup.yaml` | The backup schedule | Yes |
| `config.yaml` | The settings | No, plain |
| `store.key` | The key itself | |
| `audit.log` | The audit trail | No |

They are the gateway's. **None of them is meant to be written or edited by hand.** Change users, connections and settings in the console, carry them between deployments with [Back up and restore](#back-up-and-restore), and do not copy a file in or out while the gateway runs.

**Every write is one change.** A save changes its files together or not at all: one file for a user, three for an import.

- The data directory may briefly hold a journal file called `txn`, `<name>.bak` copies of the files being replaced, and `.tmp-*` files.
- **Do not keep your own `config.yaml.bak`, `users.yaml.bak`, `connections.yaml.bak` or `backup.yaml.bak` in `/data`.** The gateway overwrites or deletes those names.

**A write that fails** (a full disk, a read-only volume, a permissions problem) is rolled back at once. The console shows `store_write_failed`, nothing changed, and the cause is in the gateway's log. Fix the cause and save again.

**After a crash or power loss.** The gateway settles any change that was in flight before it reads anything else at start. No action is needed.

- **The change had not finished:** the gateway puts back the previous files, as if the change had never happened, and logs a warning. The administrator whose save was lost gets no answer; saving again works.
- **The change had finished:** the new files stand. A retry of the same save is refused as changed by someone else, which is the cue to reload.
- **The journal `txn` is unreadable** (damaged, or it names something it should not): the gateway stops the start and says so rather than guess. Restore `/data` from your volume backup, or import a backup into a fresh volume.

**Changed on disk.** Before each write the gateway checks that the file on disk is still the one it last read or wrote.

- If a file was changed behind its back (a store file replaced, or `config.yaml` altered on the host), the save is refused with `store_changed_on_disk` or `config_changed_on_disk`, and the console says the gateway must be restarted.
- The refusal stays for that file, on every later save, until the restart. Restarting loads what is on disk.
- Reads keep working from memory meanwhile, so the console may show data that does not match the file.
- This is a safeguard, not a way to change settings.

**Versions.** The gateway numbers every change it writes to a sealed file (`seq`), and keeps for each user and each connection the number of its last change (`rev`). These are the versions behind [Two administrators at once](#two-administrators-at-once).

- An audit entry shows the file's `seq` in `wrote`.
- At start the gateway refuses to run if any `rev` is zero or above its file's `seq`, which means a file restored from somewhere else. It says which.
- A backup does not carry versions: an import gives every record in the sections it imports a fresh one.
- How the numbers move is in [architecture.md](architecture.md#the-single-writer).

**Starting the settings again.** Use this to get past a start the gateway refuses over its settings, or to leave Provisioned mode.

1. Stop the gateway.
2. Remove `/data/config.yaml`.
3. Check that `SMU_CONN_MODES` still names the mode you want: it decides the mode of the new file.
4. Start the gateway. It writes the file again from the variables and the built-in defaults.
5. Set the settings on Gateway Settings, or import them from a backup (Settings: **Replace**).

What it resets: every setting made in the console is back at its default until you set it again. The access list is empty (everyone), two-factor is `optional`, and the session and sign-in limits are the defaults. The users, the connections and the backup schedule are not touched.

---

## Audit trail

The gateway keeps a record of who did what, apart from its log.

- It is written in Provisioned mode only, always, and is never filtered by `LOG_LEVEL`.
- It answers questions such as who deleted a user, who changed the access list, whose sign-ins were refused, and which address they came from.
- It is for people to read and for a log shipper to collect. The gateway never reads it back, and nothing is rebuilt from it.

**What is recorded.** Each event is one line, in a category:

| Category | Recorded | Actions |
| --- | --- | --- |
| `admin` | Always | `user.create`, `user.update`, `user.delete`, `user.twofactor.reset`, `connection.create`, `connection.update`, `connection.delete`, `settings.update`, `backup.export`, `backup.import`, `schedule.set`, `schedule.remove`, `tls.certificate.replace`, `tls.trust.add`, `tls.trust.remove`, `gateway.restart` |
| `auth` | Always | `signin`, `signout`, `password.change`, `twofactor.enrol`, `lockout` |
| `access` | Only while `audit.access` is `true` | `dial`, `smf.open`, `smf.close`, `relay`, `vpns.lookup` |

What some of the actions mean:

| Action | Meaning |
| --- | --- |
| `tls.trust.add`, `tls.trust.remove` | The target is the CA file name. The message names the certificate's subject and expiry, never the key. |
| `password.change` | A user's own change, a forced one included. |
| `twofactor.enrol` | A user set two-factor up, or set it up again. |
| `lockout` | The sign-in throttle starts refusing an account or a client. |
| `dial` | A VPN credential was issued. |
| `smf.open`, `smf.close` | The gateway's socket to a broker. |
| `relay` | Each SEMP request through the gateway. |
| `vpns.lookup` | An administrator's **Retrieve VPNs** in Conn. Mgmt. The target is the address the gateway asked. It is written after the read: `ok` on an answer, and `refused` with `upstream_auth` or `upstream_unavailable` when the broker did not give one. |

A rename is a `connection.update` whose target is the old name. The message says the new name and whether the access rows were updated, and `changed` names `name` and the access of each user whose rows were rewritten, for example `admin updated connection b1 (renamed to b9, access rows updated): name, access of viewer`.

**Refusals are recorded as well**, with `outcome` `refused` and the code the gateway answered:

| Code | What was refused |
| --- | --- |
| `invalid` | A user form that did not validate |
| `forbidden` | A request by someone who is not an administrator |
| `last_admin` | Removing the last administrator |
| `not_found` | An unknown name |
| `stale` | A save made from an out-of-date version |
| `store_changed_on_disk`, `config_changed_on_disk` | A save to a file changed outside the gateway |
| `store_write_failed` | A write that failed and was rolled back |
| `audit_unavailable` | A change refused because the audit log is down |
| `bad_credentials` | A wrong password |
| `bad_code` | A wrong two-factor code at sign-in or set-up |
| `throttled` | A throttled sign-in |

**Three things are not recorded:**

- a forged cross-site form post, which is refused before the form is read, so no account is known;
- the refused access events: a denied dial, socket or relay request. (A Retrieve VPNs the broker did not answer is recorded, as above.)
- a backup run, download or preview.

**What is never recorded.**

- No password or password hash.
- No store key or backup key, and no backup passphrase.
- No session cookie or token.
- No VPN client or SEMP credential.
- No two-factor secret, recovery code or typed code.
- No settings value: only the names of the keys changed.
- No backup file content.

Where an entry says what changed, it names the parts (`password`, `grants`, `vpn prod`, `modules.userDefault`), never what they were set to.

> **One exception.** The account a refused sign-in tried is kept as typed. A password typed into the **Username** field by mistake is therefore recorded in `target`. Change that password.

**Where it is.**

- `/data/audit.log`, mode `0600`, owned by the gateway's user (UID `65532`), appended one JSON object per line.
- The gateway cannot start in Provisioned mode if it cannot open the file, and says why. Check that `/data` is writable by UID `65532`.
- Gateway mode writes none.

| Field | Holds |
| --- | --- |
| `time` | When the gateway wrote the line, RFC 3339, UTC |
| `actor` | The user who acted; empty for a sign-in that failed and for a lockout, where no one is signed in |
| `client` | The client address, as the access list sees it (behind a trusted proxy, the address from `X-Forwarded-For`) |
| `action` | One of the actions above |
| `target` | What it was done to: a user, a connection, a `broker/vpn`, a broker, or the account a sign-in tried (cut to 64 bytes). Left out when there is none |
| `outcome` | `ok` or `refused` |
| `code` | The refusal or error code. Left out for `ok` |
| `changed` | The names of the parts changed. Left out when there are none |
| `wrote` | On an `ok` entry that changed a store file: one element per file written, `{"file": "users.yaml", "seq": 43}` (`config.yaml` has no `seq`). Left out otherwise |
| `msg` | The event as a sentence |

```json
{"time":"2026-11-12T09:30:01Z","actor":"alice","client":"10.1.2.3","action":"user.update","target":"bob","outcome":"ok","changed":["vpn prod"],"wrote":[{"file":"users.yaml","seq":43}],"msg":"alice updated user bob: vpn prod"}
{"time":"2026-11-12T09:31:40Z","actor":"","client":"10.1.2.9","action":"signin","target":"bob","outcome":"refused","code":"bad_credentials","msg":"sign-in refused for bob: bad credentials"}
```

**Rotation.** The gateway rotates the file itself, by size. There is no logrotate in the image, and none is needed.

- A write that would take `audit.log` past 10 MB first renames it to `audit.log.1`, moving `.1` to `.2` and so on up to `audit.log.50`. The oldest beyond that is deleted.
- The trail therefore holds at most about 510 MB: the current file and 50 rotated ones.
- If a rotation fails (a file cannot be renamed), the gateway logs an error and keeps writing to the current file, which then grows past 10 MB until the cause is fixed.

**A copy on standard output.** Off by default.

- Set `SMU_SHOW_AUDIT=true` for the first start, or `audit.stdout` on Gateway Settings later.
- Each line is then also written, unchanged, to the container's standard output. The gateway's own log goes to standard error, so a shipper can take the audit stream alone.
- The copy never holds up the gateway. If standard output cannot keep up, lines are dropped from that copy only and a warning counts them. The audit file keeps every line.

**Broker access.** `audit.access` adds the `access` category.

- Expect one line for each dial, two for each SMF socket (open and close), and one for every SEMP request the app makes through the gateway. That is a steady stream while someone browses queues.
- Turn it on when you need to show who opened which broker, and plan for the rotation to cover less time.

**If a line cannot be written.** The change that was already made stands: the gateway never undoes it because the line was lost. What happens next is yours to choose with `audit.onFailure`.

With `continue` (the default):

- For every lost record the gateway logs an error, `AUDIT RECORD LOST`, in its own log (standard error). The line holds the fields of the entry (who, what, when, never a secret) and the cause, so the record can be rebuilt from the log.
- Requests carry on, and the next event tries the file again.

With `refuse`, while the last audit write failed:

- **Refused**, with `503 audit_unavailable`, before anything is checked or written: every change to users, connections, settings or the backup schedule, and every certificate replacement and trusted-CA add or delete.
- **Not refused:** sign-outs, reads, **Restart gateway** and a normal sign-in, which writes nothing.
- **Refused sign-in steps:** the ones that write. These are a recovery code, a forced password change and a forced two-factor set-up.
- A recovery code refused this way shows on the code page: "The gateway cannot record changes right now, so it cannot accept a recovery code. Sign in with the code from your authenticator app, or try again later." The status is `503`, the audit code is `audit_unavailable`, and the code is not used up.
- An administrator whose only second factor is a recovery code therefore cannot sign in while the audit log is failing.
- The one change that met the failure stands. Every change after it is refused, one that was already waiting included.
- The gateway does not exit, because a restart does not cure a full disk.
- **The first audit write that succeeds ends the refusal.** A refused change tries to write its own audit line. Once the log is writable again, the next refused attempt writes it and ends the refusal, and the attempt after that goes through.

**Recommendation.**

- Keep `continue` for most deployments, and ship the gateway's standard error to a log store you watch for `AUDIT RECORD LOST`.
- Choose `refuse` when your policy says no administrative change may happen without a record. Use it only with something watching the gateway's log for `AUDIT RECORD LOST`.
- With `refuse`, also alert on free space for the `/data` volume. A full disk is the usual cause, and the console stops accepting changes until you free it.

**Keep it.** The audit trail is not part of a backup, and a backup restore does not bring it back.

- Copy `/data/audit.log` and `/data/audit.log.*` off the volume: a scheduled copy, or a shipper reading the standard output copy.
- Keep the copies for as long as your policy and any dispute need. The 510 MB cap can be a few weeks on a busy deployment.
- Anyone who can read the volume can read the trail, and it names users and client addresses. Give the copies the same care as the gateway's logs.
- The gateway's user can also rewrite the file. For evidence you must rely on, ship it off the host as it is written.

---

## Security model

This section says what the gateway checks and what it leaves to you, so you can decide whether Provisioned mode fits your network. It is written for operators and security reviewers.

Provisioned mode is meant for **trusted internal** networks.

### What the gateway enforces

**Broker and VPN access**

- SEMP and messaging reach a broker only for a signed-in user entitled to it: for SEMP, to any of its VPNs; for messaging, to that VPN.
- An unknown broker or VPN, and one the user is not entitled to, get the same `404`.
- Grants are read from the store on every request, so an edit applies at once.
- After a connection is renamed, a session that was connected to it keeps the Message VPNs it could reach under the former name until it signs out or ends, unless the user's rows no longer grant them. Every other session is judged by the current name only.

**Sessions**

- A session is 32 random bytes in the `__Host-smu-session` cookie (`Secure`, `HttpOnly`, `SameSite=Lax`, no `Domain`, no `Max-Age`).
- It ends on idle or absolute timeout (`session.*`), sign-out, or a restart: the table is in memory.
- Only a user's own input in the page keeps a session from idling, and nothing extends the absolute limit.
- A change to the account drops every session of that user: password, administrator flag, deletion or two-factor.

**Passwords**

- Stored as PBKDF2-SHA256 hashes (600,000 iterations, a salt per user) and compared in constant time. An unknown user costs the same as a wrong password.
- Length is `login.passwordMinLength` (12 by default) to 128 characters, wherever a user password is set: an administrator creating or resetting one, a user changing their own, the forced change, and the bootstrap administrator's password from the environment.
- A raised minimum applies at the next password change. Stored passwords keep working.
- A backup passphrase keeps the fixed rule of 12 to 128 characters.
- The bootstrap administrator has no built-in password. A generated one, or one from `SMU_ADMIN_PASSWORD`, must be changed at the first sign-in before anything else is reachable. One from the file `SMU_ADMIN_PASSWORD_FILE` names stays until someone changes it.
- An administrator can ask the same of any user with **Must change password at next sign-in**, which applies from that user's next sign-in.

**Guessing**

- Wrong passwords and wrong two-factor codes are counted per account and per client, with waits that double: see [Sessions and sign-in](#sessions-and-sign-in).
- A blocked attempt is refused before the password is checked, and sign-ins for one account are checked one at a time.
- Every request without a session, and every sign-in attempt, draws from a per-client budget (`login.unauthenticatedPerMinute`).
- The tables are capped, so a flood of new names costs the attacker a `429`, not the gateway its memory.

**Cross-site requests**

- A change request from another site is refused (`403 cross_origin`; the sign-in forms say "Request refused").
- The relay refuses a cross-site read too, and the messaging socket needs an `Origin` that names this gateway over `https`.
- The half-finished sign-in's cookie is `SameSite=Strict`.
- The sign-in pages are served with `Cache-Control: no-store`, `nosniff` and a Content-Security-Policy that allows no script and only their own stylesheet.
- The app's pages run only their own scripts and stylesheet, connect only to the gateway, and cannot be framed by another site.

**Request size**

- The session is checked before any body is read.
- Every gateway request body is capped at 64 KiB. A backup import and its preview carry a backup file and are capped at 8 MiB.
- Unknown fields and trailing data are rejected.
- A relayed SEMP v1 request is capped at 1 MiB.
- A form, JSON or SEMP v1 body that has not arrived whole within 30 seconds is refused (`400`), so a client that sends its body slowly cannot hold the gateway.

**A connection's URL path**

- It is typed by an administrator and joined into the URLs the gateway builds for that broker.
- It may hold only path parts of letters, digits and `. _ ~ -`, each after a `/`, never `.` or `..`. It therefore cannot add a query or an escape, and cannot leave its own prefix.
- A save, a backup import and a **Retrieve VPNs** all refuse any other.

**The SEMP relay**

- Read-only by rule: `GET` and `HEAD` under `/SEMP/v2/`, and `POST /SEMP` only when the body is one `<rpc>` holding one `<show>` command. Everything else is `403 read_only`.
- Of the browser's headers only `Accept` reaches the broker, so the session cookie never does.
- The gateway adds the user's address: see [Client addresses behind Docker and proxies](deployment.md#client-addresses-behind-docker-and-proxies).
- Of the broker's headers, only a short list comes back, never `Set-Cookie`.
- At most 16 relayed requests per user run at once.

**Messaging sockets**

- Opened only for an entitled user.
- At most `session.connectsPerMinute` (20 by default) dials and socket opens per user per minute, and at most 20 open sockets per user and 1000 in all. One more answers `429 rate_limited` with `Retry-After`, and a warning in the gateway's log. Messaging connect and reconnect tries count against the first limit ([Sessions and sign-in](#sessions-and-sign-in)).
- The gateway forwards bytes to the broker with the VPN's stored credential.
- The socket closes when the user's session is revoked, or their access to that broker or VPN is.

**The Message VPN lookup**

- **Retrieve VPNs** in Conn. Mgmt is for administrators only.
- The gateway sends SEMP reads for the Message VPN list to the hostname, port and URL path in the form, with the form's SEMP account. It follows no redirect and passes on only Message VPN names.
- A blank password stands for the stored one only for a saved connection whose hostname, scheme, port, URL path and username are unchanged. A stored credential therefore never goes to an address the form changed.

**Broker credentials**

- SEMP credentials stay on the gateway.
- The one credential the browser receives is the client password of a VPN the user is granted, from `dial`. It is masked in every gateway log line.
- A Provisioned session holds no other.

**The Direct relay**

- Under `provisioned` it answers `404`.
- Under `both` it works, and it strips the gateway's own cookies from what it forwards, so a Direct connection to any host never carries a gateway session.

**Stored files**

- The users, connections and backup-schedule files are sealed whole with AES-256-GCM under the store key, with the file's role in the authenticated header, so one file cannot stand in for another.
- Backups use a key derived from their own passphrase (PBKDF2-SHA256, 600,000 iterations).
- See [Stored files and recovery](#stored-files-and-recovery).

**Transport**

- The gateway serves TLS 1.2 or later only.
- It reaches brokers over TLS unless a connection's scheme says `http` or `ws`.
- The trusted broker CAs, the standard root CAs and **Skip broker certificate checks (insecure)** are described in [Certificates from the console](#certificates-from-the-console).

**What is written down:** every administrator change and every sign-in is in the [audit trail](#audit-trail), never with a secret in it.

**Code that ships:** the Release bundles carry no Provisioned UI and no gateway call. The build checks that on the built files.

### What it does not enforce

Each of these has a line in the [security checklist](#security-checklist).

**Queue rules are not a security boundary.**

- The gateway checks the broker and the VPN, not the queue.
- The per-queue patterns and the read-only rows filter what the app shows, refuse a bind to a queue the user may not use, and withhold Delete. But they run in the browser.
- A messaging session can do whatever the VPN's client username allows. The rows do not cover sending: **Forward**, offered on read-only queues too, publishes to any topic or queue the broker accepts, and Queue Copy copies or moves to any topic the broker accepts.
- **Allow message forwarding**, off for a user, takes **Forward** out of their Queue Browser. The user still holds the VPN's client username, so it does not stop them from sending with another tool.
- The broker's client profile and ACL profile for that username are what limit it. User Management says so on the Entitlements card.

**An administrator can make the gateway contact any address.**

- Saving a connection already does. **Retrieve VPNs** does it before a save, and its answer tells an administrator whether a SEMP service answers there and accepts an account.
- Keep the gateway on a network where that is acceptable, and turn on `audit.access` to have each lookup recorded.

**The relay reads whatever the SEMP account can see.**

- A user granted one VPN on a broker can read, through the relay, every VPN that broker's stored SEMP account can.
- The gateway rewrites no SEMP response. The app narrows the lists, so a user with the browser's developer tools sees the rest.
- Give each audience its own broker entry and a SEMP account scoped to it.

**The password a user is given works outside the app.** An entitled user receives their VPN's client password and can use it against the broker from anywhere that reaches it. Keep the brokers' own ports off networks users can reach.

**Offered modules are a menu, not a lock.**

- `modules.offered` and a user's module list decide what the app shows. They do not stop a user from sending the same read requests to the relay.
- **Queue Subscriptions** reads every queue's subscriptions on the connected broker, across all its VPNs, and narrows them to the user's queues in the browser.
- **Queue Monitor** reads the queue names, statistics (spool, number of topic subscriptions, consumers), settings and owners of each VPN the user ticks, and narrows the rows in the browser. A queue's popup also shows the message rates, the names of the clients bound to the queue and its topic subscriptions.
- Leave them out where queue and topic names, or queue figures, must stay hidden between teams.

**A messaging socket outlives the session's timeouts.** It closes on revocation (sign-out, a change to the account, loss of the grant), not when the session idles out or reaches its absolute limit.

**The session cookie is a bearer credential** while the session lives. TLS and the access list protect it. The gateway cannot tell its owner from someone who copied it.

**`SMU_CONN_MODES=both` bypasses all of this.** The Direct tab accepts any credentials the user can type. Only `provisioned` makes the grants hold.

**A lockout can be used against a known user.** Failures count against the account as well as the client, so someone guessing a known username keeps that user waiting. Restrict who reaches the gateway.

**The store key opens the stores.** A stolen `users.yaml` or `connections.yaml` is useless without `/data/store.key`. With both, the stores open.

**The audit trail is only as good as the gateway's user.** The gateway's user can rewrite its own audit file. Ship the lines off the host if you need evidence you can rely on.

**Administrators are trusted.** They edit grants, the access list, sign-in settings and, with a writable `/tls`, the certificate and the trusted CAs.

---

## Security checklist

Provisioned mode is meant for **trusted internal** networks. Before exposing it, go through this list. The reasons are under [What it does not enforce](#what-it-does-not-enforce).

**Connection mode and network**

- [ ] `SMU_CONN_MODES=provisioned`, unless you really need the Direct form beside it.
- [ ] `access.allow` restricts who can reach the gateway, and your reverse proxy is listed in `access.trustedProxies`.
- [ ] The brokers' own ports are off the networks your users can reach.

**On the brokers**

- [ ] Each broker has a read-only SEMP account for the gateway, scoped to what its users may see.
- [ ] Each VPN has a client username with the least access its users need. Its client profile says whether it may send guaranteed messages or create queues. Its ACL profile says where it may publish and subscribe.
- [ ] Teams that must be kept apart have their own broker entry, with its own SEMP account.

**Modules**

- [ ] `queue-subscription-explorer` is offered only where queue and topic names may be seen across teams.
- [ ] `queue-monitor` is offered only where queue figures, bound client names and queue owners may be seen across teams.

**Accounts and sign-in**

- [ ] Two-factor sign-in is `mandatory`, or at least `admins`. The gateway's clock is right. See [Two-factor sign-in](#two-factor-sign-in).
- [ ] There are at least two administrators, and their accounts are treated as privileged.
- [ ] The `admin` password is looked after:
  - a generated one, or one from `SMU_ADMIN_PASSWORD`, must be changed at the first sign-in (the gateway insists). Remove `SMU_ADMIN_PASSWORD` from the environment afterwards;
  - one from the secret file stays in force. Keep that file readable by the gateway's user only, as in [Start it](#start-it), or change the password once you are signed in.
- [ ] **Must change password at next sign-in** is on when you set someone else's password, so that the password they go on using is one only they know. It starts on for a new user. On an edit, typing a password does not turn it on.

**Keys, backups and certificates**

- [ ] The store key is kept apart from the stores where you can. Its path is fixed at `/data/store.key`, so mount a volume or secret there. It is not what restores a lost deployment: the scheduled backups are.
- [ ] Backup passphrases are secret, and apart from the backups. A backup holds every broker credential, every password hash and every two-factor secret. `/backup` is readable by the gateway's UID only.
- [ ] You have decided who may change certificates. A writable `/tls` lets any administrator replace the gateway's certificate and trust a new CA, which is then trusted for every broker the gateway reaches. Mount `/tls` read-only where certificate changes should stay with the host: see [Locking them](#locking-them).
- [ ] Private keys stay out of chat and tickets. The console never shows a key again once it is uploaded.
- [ ] You have decided whether to trust the standard root CAs:
  - with them on (the default), any public CA on Mozilla's list can vouch for a broker's name;
  - where your brokers use a private CA, turn **Trust the standard root CAs** off on Gateway Settings, so that only the CA files you add are trusted;
  - to trust the CAs the host trusts in place of Mozilla's list, see [Trusting the host's CA store](deployment.md#trusting-the-hosts-ca-store).

**Records**

- [ ] The audit trail is copied off the volume on a schedule (`/data/audit.log*`), and kept as long as your policy needs. It is not in backups. See [Audit trail](#audit-trail).

---

## Troubleshooting

### The gateway refuses to start

It says which file and why.

**The stores and their key do not match**

| Message | Fix |
| --- | --- |
| The key is missing beside an existing store (or `backup.yaml`) | Restore the key, or delete the store files and `backup.yaml` to start over, then import a backup. |
| The key is unreadable, or not 64 hex characters | Restore the right file. `EACCES` means UID `65532` cannot read it. On a fresh volume with no stores, remove it and the gateway makes a new key at the next start. If you supply the key yourself as a mounted secret, make one with `head -c 32 /dev/urandom \| xxd -p -c 64`. |
| A store file is not encrypted | Plain stores are not read. Delete them and enter the users and connections again, or import a backup. |
| A store cannot be decrypted, or is damaged | The wrong key, or a damaged store. Restore the matching pair from a backup. |

A key file other users can read is only warned about, because Docker secrets are mounted `0444`.

**Other refusals at start**

| Message | Cause | Fix |
| --- | --- | --- |
| `login.twoFactor` has an invalid value | The settings hold a value other than `optional`, `admins` or `mandatory`. `off` is not a value. | Start the settings again: see [Stored files and recovery](#stored-files-and-recovery). |
| A user's two-factor secret or recovery code is malformed | `users.yaml` was damaged or replaced. The message names the user and the rule, never the value. | Restore the matching file from your volume backup. |
| `connModes=... offers Provisioned sign-in but hosted is false` | Provisioned mode needs the gateway to carry the broker connections. | Remove `SMU_HOSTED=false`. |
| `invalid config file ... field ... not found` | The settings hold a key the gateway does not know (`managed`, for example). | Start the settings again: see [Stored files and recovery](#stored-files-and-recovery). |
| `TLS directory recovery failed` | A certificate replacement was interrupted and its journal in the certificate's directory cannot be read. The start stops rather than load a pair that may be half written. | The log names the file and the cause. Restore the certificate and key from your copy. |
| `config.yaml holds TLS paths that differ ...` | A `config.yaml` names TLS paths, which are not read. This is a warning: the gateway starts. | Set `SMU_SSL_CERTFILE`, `SMU_SSL_CERTKEYFILE` or `SMU_SSL_TRUSTDIR` instead. The next settings save drops the keys. See [Paths come from the environment](#paths-come-from-the-environment). |
| `data directory recovery failed`, or "the transaction journal ... is damaged" | A change was interrupted and the journal cannot be read, so the gateway cannot tell which change it was. | Restore the directory from your volume backup. For `/data`, importing a backup into a fresh volume also works: start the gateway on an empty `/data`, sign in with its bootstrap administrator and import with **Replace**. |
| A record's `rev` is above its file's `seq`, or is zero | The store file is from another deployment, or was edited. | Restore the matching file from your volume backup, or delete the stores and import a backup. |
| `read backup schedule ...`, or `backup schedule ...: ...; delete it and set the schedule again` | `backup.yaml` cannot be opened with this key, or is damaged. | Delete it, start the gateway, and set the schedule again on Backup & Restore. The backups already in `/backup` are not affected. |

### The console refuses a change

The console words these refusals in plain text, and the gateway's log has the cause of each.

| The console says | The gateway's code | What it means |
| --- | --- | --- |
| A data file was edited on the gateway host since the gateway loaded it (and the same for the settings file) | `store_changed_on_disk`, `config_changed_on_disk` | Nothing for that file saves until a restart. See [Stored files and recovery](#stored-files-and-recovery). |
| The gateway could not write its data files, so nothing was changed | `store_write_failed` | The write failed and was rolled back. Fix the cause (a full disk, a permission) and save again. |
| The gateway cannot write its audit log and is set to refuse changes | `audit_unavailable` | `audit.onFailure` is `refuse` and the audit log is failing. See [Audit trail](#audit-trail). |
| The certificate or trust files are read-only on the host | `tls_read_only` | `/tls` is mounted read-only, or the certificate and key are in two directories. See [Locking them](#locking-them). |
| The gateway could not write its certificate or trust files | `tls_write_failed` | Rolled back; the old files stand. The cause is a full disk, a permission problem, or a single-file bind mount of the certificate. The log says which. |

### Every user's code is refused

If right codes are refused too, the gateway's clock is out by more than about 30 seconds: see [The gateway's clock](#the-gateways-clock).

### A user's Connect fails

A provisioned Connect opens two connections: SEMP (management) through the relay, and Messaging (client) through a socket. It succeeds only when both are up.

How to read the card:

- It shows one line for each connection that failed: "SEMP (management): ..." and "Messaging (client): ...".
- It shows "connected, closed because ... failed" for the one that came up and was closed again.
- Messaging is tried even when SEMP failed, so two lines usually point at one cause. Compare them.
- The full text of each failure is in the user's notification bell and the app's log. The gateway's log has its side.

| Reason on the card | Gateway code | What to check |
| --- | --- | --- |
| broker not reachable (or "timed out") | `upstream_unavailable`, or no answer in time | The connection's hostname, port, scheme and URL path. The network path from the gateway to the broker. The broker's TLS certificate against the trusted CAs ([Certificates from the console](#certificates-from-the-console)). |
| broker refused the gateway's account | `upstream_auth` | The SEMP username and password stored on the connection (or the VPN's client credential) still work on the broker. Edit the connection in the console. |
| not available to your account | `forbidden`, `not_found` | The user's rows for that broker and VPN, and that the connection and VPN still exist. The gateway answers the same for an unknown and an unentitled name. |
| too many attempts, wait a minute | `rate_limited` | The user hit `session.connectsPerMinute` or the open-socket limit ([What the gateway enforces](#what-the-gateway-enforces)). |
| gateway not reachable | `network` | The user's browser cannot reach the gateway (proxy, network, restart). |
| the gateway could not complete it | `server_error`, `bad_response` | The gateway's log has the cause. |

Three more things to know:

- An appliance has a hostname for SEMP and another for messaging. A broker behind a reverse proxy has a URL path for each.
- A reason that is none of these is the broker's or the SDK's own text when it is short (for example a refused client login), and "failed, details in the log" when it is long.
- A user whose session ended is returned to Sign in and sees no connect error.
