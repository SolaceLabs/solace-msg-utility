# Deployment Guide

This guide is for operators who run the prebuilt app: from GitHub Pages, on a web server, or from the container image.

It covers:

- which mode to choose, and what each mode needs from your network;
- how to start each mode;
- the container: its image, mounts, settings, certificates and logs;
- running it in production, updating it, and what to check when something fails.

It does not cover:

- Provisioned mode's sign-in, users, backups and audit trail: see [provisioned-mode.md](provisioned-mode.md);
- the two offline demos: see [demo.md](demo.md);
- building from source: see [developer-guide.md](developer-guide.md).

---

## Contents

- [Choosing a mode](#choosing-a-mode)
- [Network requirements](#network-requirements)
  - [CORS](#cors)
  - [TLS/SSL](#tlsssl)
- [Standalone mode](#standalone-mode)
  - [GitHub Pages (zero install)](#github-pages-zero-install)
  - [Self-host the static files](#self-host-the-static-files)
  - [Embed in Solace Broker Web UI](#embed-in-solace-broker-web-ui)
  - [Local file (dev exploration only)](#local-file-dev-exploration-only)
  - [From the container](#from-the-container)
- [Vendor libraries](#vendor-libraries)
  - [solclient.js](#solclientjs)
  - [jszip.min.js](#jszipminjs)
  - [When a library is missing or too old](#when-a-library-is-missing-or-too-old)
- [Gateway mode](#gateway-mode)
  - [Quick start](#quick-start)
  - [After the first start](#after-the-first-start)
- [Provisioned mode](#provisioned-mode)
- [The container](#the-container)
  - [Image and tags](#image-and-tags)
  - [Mounts](#mounts)
  - [Settings](#settings)
  - [Variables and keys the gateway refuses or ignores](#variables-and-keys-the-gateway-refuses-or-ignores)
  - [TLS and trusted CAs](#tls-and-trusted-cas)
  - [Trusting the host's CA store](#trusting-the-hosts-ca-store)
  - [Kubernetes](#kubernetes)
  - [In production](#in-production)
  - [Behind a reverse proxy](#behind-a-reverse-proxy)
  - [Client addresses behind Docker and proxies](#client-addresses-behind-docker-and-proxies)
  - [Serving your own build](#serving-your-own-build)
  - [Logs](#logs)
- [Updating](#updating)
- [Troubleshooting](#troubleshooting)
- [Files you can download](#files-you-can-download)

---

## Choosing a mode

The app runs in one of three modes. They differ in where the app is served from, who connects to the broker, and who holds the broker's credentials.

| | Standalone | Gateway | Provisioned |
| --- | --- | --- | --- |
| Served from | GitHub Pages, any web server, the broker's web UI | the container image | the container image |
| Connects to the broker | the browser | the gateway, for the browser | the gateway, for the browser |
| Broker credentials | each user types them | each user types them | an administrator stores them; users sign in |
| You run | nothing, or a web server | one container | one container, with an administrator |
| How to start | [Standalone mode](#standalone-mode) | [Quick start](#quick-start) | [provisioned-mode.md](provisioned-mode.md#start-it) |
| Try it offline | `demo.html` | `demo.html` | `provisioned-demo.html` |

- **Standalone** needs nothing but a browser that can reach your broker, and a broker that allows CORS for SEMP.
- **Gateway** puts one HTTPS endpoint in front of your brokers: browsers reach and trust only the gateway.
- **Provisioned** adds sign-in on top of Gateway mode: users never see or type a broker's address or password.

One image serves both container modes: Gateway mode by default, Provisioned mode when you set `SMU_CONN_MODES`.

The demos need no broker and no network: see [demo.md](demo.md).

---

## Network requirements

Which connections the app makes depends on the mode. The figure shows them with the broker's usual TLS ports; your broker's ports may differ.

![Network connections in each mode. Standalone: the browser loads the page from a web server, then connects straight to the broker for SEMP on 1943 and messaging on 1443. Gateway and Provisioned: the browser connects only to the gateway, on the port published for its 9443, and the gateway connects to the broker for SEMP on 1943 and messaging on 1443.](../images/network.svg)

| Mode | From | To | Port (broker default) | Carries |
| --- | --- | --- | --- | --- |
| Standalone | Browser | The web server that serves the page | That server's own (443 for GitHub Pages) | The page and the two vendor libraries |
| Standalone | Browser | Broker, SEMP | 1943 (`https`) or 8080 (`http`) | Management |
| Standalone | Browser | Broker, messaging | 1443 (`wss`) or 8008 (`ws`) | Messages, over WebSocket |
| Gateway, Provisioned | Browser | Gateway | `<port>:9443`: the host port you publish, mapped to the container's 9443 (`https`, with `wss` on the same port) | Everything: the page, sign-in, SEMP and messaging |
| Gateway, Provisioned | Gateway | Broker, SEMP | 1943 (`https`) or 8080 (`http`) | Management |
| Gateway, Provisioned | Gateway | Broker, messaging | 1443 (`wss`) or 8008 (`ws`) | Messages, over WebSocket |

**Standalone**

- The page comes from GitHub Pages, any web server, the broker's own web UI, or the container with `SMU_HOSTED=false`.
- After that the browser connects to each broker itself. Every user's browser needs a route to the broker's SEMP and messaging ports.
- The broker must allow CORS for SEMP: see [CORS](#cors).

**Gateway mode**

- The browser sends every request to the page's own origin: the page, SEMP and the messaging WebSocket all go to the gateway on one port.
- The gateway connects to the host, port and scheme each user types in the connection form: `https` and `wss`, or `http` and `ws`.
- Open the gateway's port to your users, and the brokers' ports to the gateway.
- Browsers need no route to a broker, and brokers need no CORS setting.
- Gateway mode has no client access list. Limit who can reach the gateway with your network.

**Provisioned mode**

- As Gateway mode, but the gateway connects to the brokers an administrator saved.
- Each saved connection uses TLS (`https` for SEMP, `wss` for messaging) unless an administrator gave it the plain scheme (`http`, `ws`).
- An appliance has one hostname for SEMP and another for messaging.
- **Retrieve VPNs** on the admin console also reads a broker's SEMP from the gateway.
- Under `SMU_CONN_MODES=provisioned` a browser reaches a broker only through a signed-in session. Keep the brokers' own ports off the networks your users are on: see [Security model](provisioned-mode.md#security-model).
- The client access list (`access.allow`) limits which addresses may reach the gateway.

**The published port, or a proxy in front**

- The container listens on 9443. You publish it on a host port of your choice (`-p <port>:9443`, a Kubernetes Service, an ingress).
- Browsers use that one port for everything, because every path is relative to the page's origin.
- A reverse proxy or ingress in front of the gateway must pass WebSocket upgrades, or messaging fails while SEMP still works. See [Behind a reverse proxy](#behind-a-reverse-proxy).

### CORS

If the Solace broker and the web app are served from different origins, the broker must allow CORS for SEMP requests from the page's origin.

- WebSocket connections are not subject to CORS.
- Behind the gateway, the broker needs no CORS setting.

### TLS/SSL

- **Standalone:** the browser must trust each broker's certificate for `wss://` and `https://`. For a self-signed certificate, the app's SSL Trust dialog (on the Connections page) guides the user through trusting it.
- **Gateway and Provisioned:** browsers trust only the gateway's certificate. The gateway checks each broker's certificate against the CAs it trusts: see [TLS and trusted CAs](#tls-and-trusted-cas).

---

## Standalone mode

The app talks to your broker directly from the browser. There is no proxy in this path, so your broker must be:

- **reachable** from wherever the browser runs;
- **set to allow CORS** for SEMP requests from the page's origin.

The app has no environment variables and no config file of its own in this mode: everything is set in the UI. A user can save one set of connection settings. It is kept in the browser's `localStorage`, so it belongs to that browser and to the origin (scheme, host and port) the page was opened from.

### GitHub Pages (zero install)

1. On the broker, allow CORS for SEMP from `https://solacelabs.github.io`.
2. Open <https://solacelabs.github.io/solace-msg-utility/> in a browser.

The hosted page always serves the newest release. It is redeployed once that release's GitHub Release is published, and a fix released for an older version leaves it as it is.

The hosted page is HTTPS, so the app offers only `https://` and `wss://` connections there: a browser blocks unencrypted connections from an HTTPS page.

### Self-host the static files

This is the simplest deployment without Docker.

1. **Download `index.html`** from a [GitHub Release](https://github.com/SolaceLabs/solace-msg-utility/releases). The newest is always at a stable URL. Keep `-f`, so a failed download is an error instead of a saved error page:

   ```bash
   curl -fLO https://github.com/SolaceLabs/solace-msg-utility/releases/latest/download/index.html
   ```

   `SHA256SUMS.txt` on the same Release verifies the file.

2. **Put the two vendor libraries beside it.** They are not Release assets. Take them from the `dist` branch of this repo, or from the sources under [Vendor libraries](#vendor-libraries):

   ```text
   your-server/
     index.html         # the app
     solclient.js       # Solace's JavaScript messaging API
     jszip.min.js       # JSZip
   ```

3. **Serve the folder** with any static HTTP server:

   ```bash
   # Node.js
   npx http-server .

   # Python
   python -m http.server 8000

   # Nginx, Apache, IIS -- just point the document root to the folder
   ```

4. **Allow CORS on the broker** for the origin you serve the page from, then open the served URL in a browser.

A Release also carries other variants of the page, such as one without Queue Copy: see [Files you can download](#files-you-can-download).

**The page's own security policy.** Each page carries a Content-Security-Policy:

- It runs only its own scripts and the two vendor libraries beside it.
- It may connect to any `http`, `https`, `ws` or `wss` address, because a broker can be anywhere.
- If your web server adds a `Content-Security-Policy` header, the browser enforces both. A header can narrow the page but never widen it.
- Keep a header to what the page leaves open, such as `frame-ancestors`, or a `connect-src` that names your brokers. A header that limits scripts or styles stops the page.
- Do not edit a page. Its policy names its scripts by their hashes, and an edited script does not run.

### Embed in Solace Broker Web UI

Some Solace broker deployments allow hosting custom web pages. Place the three files (`index.html` and the two vendor libraries) in the broker's web server directory.

### Local file (dev exploration only)

You can open `index.html` directly in a browser via `file:///...`, but **SEMP calls fail** under the `file://` origin because of CORS. This is a debugging shortcut, not a deployment path: use a local HTTP server for actual use.

### From the container

The image can also serve the files alone. Set `SMU_HOSTED=false` at the first start:

- The container serves the app over HTTPS and nothing else. Its relay paths answer `403`.
- Browsers connect to brokers themselves, as with any web server.
- The page is HTTPS, so the app offers only `wss://` and `https://`.

Provisioned mode needs `SMU_HOSTED` left at its default, `true`.

---

## Vendor libraries

The app loads two external scripts. They are not bundled into the HTML.

| File | What it is | Needed for | Lowest version |
| --- | --- | --- | --- |
| `solclient.js` | The Solace PubSub+ Web Messaging API for JavaScript, which carries the WebSocket traffic to the brokers | Any broker connection | 10.18.3 |
| `jszip.min.js` | A library that creates ZIP files in the browser | Queue Browser's ZIP download | 3.10.1 |

- **Self-hosting:** put both next to every HTML file you host. The same two files serve every variant.
- **The image:** already includes both, with their licence files under `licenses/`. `provisioned.html` uses them too.
- **`solAdmin.html`** uses neither, so `/solAdmin` needs neither file.

The app tries each file in two places, in this order, and the first one that loads wins:

1. The same directory as the HTML (for example `solclient.js` next to `index.html`).
2. A sibling `js/` subfolder (for example `js/solclient.js`).

Only these two names are tried. Rename a debug build to `solclient.js`; a file named `solclient-debug.js` is not loaded.

### solclient.js

**Where to get it:**

- The `dist` branch of this repo
- The [Solace Developer Portal](https://solace.com/downloads/)
- The [Solace Customer Portal](https://products.solace.com/) > Products > APIs > Javascript
- The Solace PubSub+ broker's built-in web interface (typically `http://<broker>:8080/`)
- NPM: `npm install solclientjs`, then copy `node_modules/solclientjs/lib-browser/solclient.js`, the browser build

**Version:** 10.18.3 or newer is enforced. The app checks the version after the file loads.

### jszip.min.js

**Where to get it:**

- The `dist` branch of this repo
- CDN: `https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js`
- NPM: `npm install jszip`, then copy `node_modules/jszip/dist/jszip.min.js`
- <https://stuk.github.io/jszip/>

**Version:** 3.10.1 or newer is enforced.

### When a library is missing or too old

The app still starts. A banner at the top of the page says what is wrong.

| Situation | What the user sees |
| --- | --- |
| `solclient.js` is still loading | The banner "Loading the Solace library...". It goes when the library has loaded. A **Connect** pressed meanwhile waits for it, up to 30 seconds. |
| `solclient.js` has not loaded after 30 seconds | The banner "The Solace library did not finish loading. Check that solclient.js is next to this page." **Connect** reports the missing library on the connection card. |
| `solclient.js` is older than 10.18.3 | An "Outdated Library" banner. **Connect** reports the version error on the connection card and opens no session. |
| `solclient.js` reports no version at all | It cannot be checked, so it is allowed, with a warning in the browser console. |
| A file named `solclient.js` is not the Solace library | It is treated as not found, and the `js/` location is tried. |
| `jszip.min.js` is missing, or older than 3.10.1 | ZIP download stays disabled. Every other feature works. |

Nothing but a broker connection needs `solclient.js`: the rest of the page works without it.

---

## Gateway mode

The image serves the app over HTTPS and connects to your brokers for it. Browsers reach and trust only the gateway, never the brokers. Users type their broker's details, as in Standalone mode.

You need:

- Docker with Compose (or plain `docker run`, or [Kubernetes](#kubernetes));
- a host your users' browsers can reach on the port you publish;
- a route from that host to your brokers' SEMP and messaging ports.

The gateway listens on `:9443` in the container and runs as UID `65532`.

### Quick start

1. **Get [`compose.gateway.yaml`](../docker/compose.gateway.yaml).** Download it from the [GitHub Release](https://github.com/SolaceLabs/solace-msg-utility/releases) you deploy (`SHA256SUMS.txt` on the same Release verifies it), or use `docker/` in a checkout of that release's tag.
2. **Start it** from the folder that holds the file. `SMU_VERSION` is required: it pins the release.

   ```bash
   SMU_VERSION=4.0.0 docker compose -f compose.gateway.yaml up -d
   ```

3. **Open <https://localhost:9443/>**, or `https://<host>:9443/` from another machine.
4. **Accept the certificate warning, once you have checked it.** With no certificate of your own, the gateway makes a self-signed one at its first start and logs its SHA-256 fingerprint. Compare the fingerprint your browser shows with the one in the log:

   ```bash
   docker compose -f compose.gateway.yaml logs gateway
   ```

5. **Connect to a broker** on the Connections page, with the broker's address and your credentials.

The compose file is locked down: non-root, a read-only root filesystem, no Linux capabilities.

**With `docker run` instead.** The flags after `-p` do what the compose file does: a read-only root filesystem (the gateway writes only `/data` and `/tls`, which are volumes), every Linux capability dropped, and no gaining of privileges.

```bash
docker run --rm -p 9443:9443 \
  --read-only --cap-drop ALL --security-opt no-new-privileges=true \
  -v solace-data:/data \
  -v solace-tls:/tls \
  ghcr.io/solacelabs/solace-msg-utility:4.0.0
```

### After the first start

| Do this | Why | Where |
| --- | --- | --- |
| Install your own certificate | The self-signed one is valid for 7 days and is never renewed | [The gateway's own certificate](#tls-and-trusted-cas) |
| Add your private CA, if your brokers use one | The gateway verifies every broker's certificate | [Brokers' certificates](#tls-and-trusted-cas) |
| Check the variables before the first start | They are read at the first start only | [Settings](#settings) |
| Limit who can reach the gateway | Gateway mode has no client access list | Your firewall, or a reverse proxy |
| Set up a health check, and a proxy if you use one | The image declares no health check | [In production](#in-production) |
| Pin a full version | `latest` moves with every new release | [Image and tags](#image-and-tags) |

---

## Provisioned mode

Users sign in and get only the brokers and Message VPNs an administrator granted.

- It is the same image, started with `SMU_CONN_MODES=provisioned`.
- Everything under [The container](#the-container) applies to it too.
- The ready-made deployment is [`docker/compose.provisioned.yaml`](../docker/compose.provisioned.yaml).
- How to start it, how to configure it and the recommended values are in [provisioned-mode.md](provisioned-mode.md).

---

## The container

This part applies to Gateway mode and to Provisioned mode alike: one image runs both.

### Image and tags

`ghcr.io/solacelabs/solace-msg-utility` serves every container mode.

- **Platforms:** `linux/amd64` and `linux/arm64`.
- **Tags of each release:** `:<major>.<minor>.<patch>`, `:<major>.<minor>` and `:<major>`.
- **`:latest`** moves only to the highest release, so a fix released for an older version leaves it.
- **In production, pin a full version** (`:4.0.0`), not `:4.0`, `:4` or `:latest`.
- **Digest:** the Release notes quote the image's digest.
- **Scanned:** a tag only ever moves to an image that passed the vulnerability scan.

The image is built `FROM scratch`: it has no shell and no package manager. It runs as UID `65532`.

**Licences.** The image includes `solclient.js` and `jszip.min.js` with their licences. It also carries the licence notices of the Go code compiled into the gateway, and of the standard root CA list. All of them sit under `/SolaceMsgUtility/licenses/`:

| Folder | Component | Licence |
| --- | --- | --- |
| `solclientjs/` | Solace's JavaScript messaging API | Solace's licence agreement, in the folder |
| `jszip/` | JSZip | JSZip's licence, in the folder |
| `go/` | Go | BSD-3-Clause |
| `gopkg.in-yaml.v3/` | `gopkg.in/yaml.v3` | Apache-2.0 and MIT, with its `NOTICE` |
| `rsc.io-qr/` | `rsc.io/qr` | BSD-3-Clause |
| `ca-certificates/` | The standard root CA list | MPL-2.0 |

### Mounts

| Path | Holds | Mount |
| --- | --- | --- |
| `/data` | `config.yaml`, the gateway's settings, in every mode. In Provisioned mode also the encrypted `users.yaml`, `connections.yaml` and `backup.yaml`, the key `store.key`, and the audit trail `audit.log` with its rotated `audit.log.1` to `.50`. | A named volume. Always. |
| `/tls` | `tls.crt` and `tls.key`, the gateway's own certificate, and `trust/`, the CAs it trusts for broker connections. | A named volume, or a host directory. See [TLS and trusted CAs](#tls-and-trusted-cas). |
| `/backup` | Provisioned mode only: the scheduled backups, each encrypted with its own passphrase. | A host directory owned by UID `65532`. See [Back up and restore](provisioned-mode.md#back-up-and-restore). |
| `/etc/ssl/certs/ca-certificates.crt` | The standard root CAs the image carries, read-only. | Optional: the host's CA bundle in its place. See [Trusting the host's CA store](#trusting-the-hosts-ca-store). |
| `/SolaceMsgUtility` | The bundles the gateway serves (`index.html`, `provisioned.html`, `solAdmin.html`), the two vendor libraries, and the licences. | Optional: your own build. See [Serving your own build](#serving-your-own-build). |
| `/gateway` | The version-stamped gateway binary, the entrypoint. | Never. |

**The `/data` volume**

- Mount a named volume, as the compose files do (`-v solace-data:/data` with `docker run`). The data then survives a restart, an upgrade and a new container.
- **Without a volume the data lives in the container.** Removing the container (`docker run --rm`, an upgrade, a pod moved to another node) deletes it. Provisioned mode then starts again with no users, no connections and a new `admin`.
- **Give each gateway its own volume.** Two gateways must never share one.
- 1 GiB is enough. The audit trail takes up to about 510 MB of it.

**The `/tls` directory**

- Mounted writable, an administrator can replace the certificate and add or delete CA files from the admin console (Provisioned mode).
- Mounted read-only, the console only shows them.

**Named volumes or host directories**

- Prefer named volumes: they take the image's UID `65532` ownership.
- A bind-mounted host directory must already be owned by UID `65532`, or hold its files ready so the gateway never needs to write.

### Settings

> **Variables are read at the first start only.** After that the gateway's own settings file wins, and a changed variable is only reported in the log. See [Changing a variable after the first start](#settings).

How it works:

- The gateway keeps its settings in `/data/config.yaml`, a file it writes itself. Never write or edit it by hand.
- **At the first start**, when the file does not exist, the gateway writes it from the variables below. A path it cannot write stops the start.
- **At every later start** the file wins. The gateway logs a warning for every variable that differs from it.
- **A value the gateway cannot use stops the start**, naming the key and the value. For the variables that take `true` or `false`, any other value does.
- Every gateway variable except `LOG_LEVEL` carries the `SMU_` prefix.

**The variables**

| Variable | Default | Values | Read | What it does |
| --- | --- | --- | --- | --- |
| `SMU_HOSTED` | `true` | `true`, `false` | First start | `true`: the gateway carries the app's broker connections (Gateway and Provisioned mode). `false`: it serves the files only, and browsers connect to brokers themselves. See [From the container](#from-the-container). |
| `SMU_CONN_MODES` | `direct` | `direct`, `provisioned`, `both` | First start | Which connection tabs the app offers. `direct` is Gateway mode. `provisioned` and `both` are Provisioned mode: see [Connection modes](provisioned-mode.md#connection-modes). |
| `SMU_DEFAULT_CONN` | `direct` | `direct`, `provisioned` | First start | Which tab opens first under `both`. |
| `SMU_SSL_STANDARD_ROOTS` | `true` | `true`, `false` | First start | `true`: the gateway also trusts the standard root CAs the image carries when it verifies a broker. `false`: it trusts only the CA files in the trust directory. The `tls.standardRoots` setting. |
| `SMU_SSL_SKIP_CERT_VERIFY` | `false` | `true`, `false` | First start | `true`: the gateway does not verify brokers' certificates, and logs a warning whenever this turns on. Lab use only. The `tls.insecureSkipVerify` setting. |
| `SMU_SHOW_AUDIT` | `false` | `true`, `false` | First start | Provisioned mode: `true` also copies each audit line to standard output. The `audit.stdout` setting. See [Audit trail](provisioned-mode.md#audit-trail). |
| `LOG_LEVEL` | `warn` | `debug`, `info`, `warn`, `error` | First start | How much the gateway logs. The `logLevel` setting. See [Logs](#logs). |
| `SMU_SSL_CERTFILE` | `/tls/tls.crt` | A path | Every start | The gateway's certificate. |
| `SMU_SSL_CERTKEYFILE` | `/tls/tls.key` | A path | Every start | The certificate's private key. |
| `SMU_SSL_TRUSTDIR` | `/tls/trust` | A path | Every start | The directory of CA files the gateway trusts for brokers. |
| `SMU_ADMIN_PASSWORD_FILE` | unset | A path | When the gateway creates the first administrator | Provisioned mode: a file that holds the first administrator's password. Never written to `config.yaml`. See [Start it](provisioned-mode.md#start-it). |
| `SMU_ADMIN_PASSWORD` | unset | A password | When the gateway creates the first administrator | Provisioned mode: the same, as a value. Avoid it: see [provisioned-mode.md](provisioned-mode.md#environment-variables). |

Three notes on the table:

- **The three path variables** are not settings. `config.yaml` has no key for them and the admin console shows no field for them. Changing one takes a new start of the container with the new value.
- **`SMU_VERSION`** is not a gateway variable. The compose files read it to choose the image tag, and refuse to start without it.
- **In Provisioned mode** an administrator changes the settings on the admin console's Gateway Settings page, where they apply at once. See [Configure](provisioned-mode.md#configure).

**Setting a variable**

With `docker run`, add `-e` before the image name:

```bash
docker run --rm -p 9443:9443 \
  --read-only --cap-drop ALL --security-opt no-new-privileges=true \
  -e LOG_LEVEL=info \
  -v solace-data:/data \
  -v solace-tls:/tls \
  ghcr.io/solacelabs/solace-msg-utility:4.0.0
```

With a compose file, add a line under the gateway service's `environment:`:

```yaml
    environment:
      LOG_LEVEL: info
```

**Changing a variable after the first start**

In Provisioned mode, do not change variables: an administrator changes the settings on Gateway Settings, and carries them between deployments with [Back up and restore](provisioned-mode.md#back-up-and-restore).

In Gateway mode:

1. Stop the gateway.
2. Remove `/data/config.yaml`. A volume that has only ever run Gateway mode holds nothing else, so removing the volume does the same:

   ```bash
   docker compose -f compose.gateway.yaml down
   docker volume rm solace-msg-utility_data
   ```

3. Set the variable and start the gateway. It writes the file again from the variables.

> A volume that has run Provisioned mode also holds the users, the connections, the store key and the audit trail. Remove only the file there, never the volume: see [Stored files and recovery](provisioned-mode.md#stored-files-and-recovery).

**Settings without a variable**

- The client access list and the trusted reverse proxies have no variable. An administrator sets them on Gateway Settings, in Provisioned mode.
- Gateway mode has no page to set them on. Limit who can reach a Gateway-mode gateway with your network: a firewall, or a reverse proxy in front of it.
- A list the gateway's settings already hold is enforced in either mode.

### Variables and keys the gateway refuses or ignores

The names below are not settings. The gateway handles each one the same way every time.

| Name | What happens | What to do |
| --- | --- | --- |
| One of the nine unprefixed variables in the next table | **Refused.** The start stops with one error that lists each one found and the name to use instead, never a value. | Set the `SMU_` name with the same value. |
| `CONFIG_FILE` naming a file other than `/data/config.yaml` | **Refused.** The start stops and the log names where `config.yaml` lives. | Move the file to `/data/config.yaml` and remove the variable. Naming that same file only logs a warning. |
| `APP_DIR` (variable) or `appDir` (key) | **Ignored**, with a warning. A settings save from the console drops the key from the file. | To serve your own build, mount it at `/SolaceMsgUtility`: see [Serving your own build](#serving-your-own-build). |
| `USERS_FILE`, `CONNECTIONS_FILE`, `STORE_KEY_FILE` (variables), `usersFile`, `connectionsFile` (keys) | **Ignored**, with a warning. The key is dropped the next time the gateway writes the file. The stores and the key are always `/data/users.yaml`, `/data/connections.yaml` and `/data/store.key`. | To move data, use [Back up and restore](provisioned-mode.md#back-up-and-restore). |
| `tls.certFile`, `tls.keyFile`, `tls.trustDir` in `config.yaml` | **Ignored.** One warning at start names each whose value differs from the path in use. The next settings save drops them. A backup that holds them imports, and they are ignored there too. | Set `SMU_SSL_CERTFILE`, `SMU_SSL_CERTKEYFILE` and `SMU_SSL_TRUSTDIR` instead. |
| Any other unknown key, an empty `config.yaml`, a version other than `1`, or a value out of range | **Refused.** The start stops, naming the key and the value. | Remove the file so the gateway writes it again from the variables. In Provisioned mode the settings made in the console then start again at their defaults: see [Stored files and recovery](provisioned-mode.md#stored-files-and-recovery). |

The nine unprefixed variables, and the name to use for each:

| Refused | Use |
| --- | --- |
| `SSL_CERT_FILE` | `SMU_SSL_CERTFILE` |
| `SSL_KEY_FILE` | `SMU_SSL_CERTKEYFILE` |
| `SSL_TRUST_DIR` | `SMU_SSL_TRUSTDIR` |
| `SSL_INSECURE_SKIP_VERIFY` | `SMU_SSL_SKIP_CERT_VERIFY` |
| `HOSTED` | `SMU_HOSTED` |
| `CONN_MODES` | `SMU_CONN_MODES` |
| `DEFAULT_CONN` | `SMU_DEFAULT_CONN` |
| `ADMIN_PASSWORD` | `SMU_ADMIN_PASSWORD` |
| `ADMIN_PASSWORD_FILE` | `SMU_ADMIN_PASSWORD_FILE` |

They are refused, not ignored, for a reason: Go itself reads `SSL_CERT_FILE` as its CA bundle, so an unprefixed name would silently replace the gateway's trust pool.

### TLS and trusted CAs

The gateway deals with two kinds of certificate:

| Certificate | Who checks it | Where it is kept |
| --- | --- | --- |
| The gateway's own | Your users' browsers | `/tls/tls.crt` and `/tls/tls.key` |
| Each broker's | The gateway | The CAs it trusts: the standard root CAs in the image, and the files in `/tls/trust/` |

**The gateway's own certificate**

- Put yours at `/tls/tls.crt` and `/tls/tls.key`.
- **With neither file**, the gateway makes a self-signed **bootstrap** pair (`CN=localhost`, valid **7 days**) at its first start, and logs its SHA-256 fingerprint.
- The bootstrap pair is a convenience for the first sign-in only. It is never renewed, and once it expires browsers refuse it. Put your own certificate in place before then.
- **A pair that does not load stops the start.** So does half a pair (only the key, or only the certificate): the gateway never writes over a file it did not make. Add the missing file, or remove the one that is there.
- Every start warns (at `warn`, with the date) about a certificate that has expired or expires within 30 days, the bootstrap pair included.

To install your own certificate in Gateway mode:

1. Beside the compose file, make a `tls` directory that holds `tls.crt` and `tls.key`, readable by the gateway's user:

   ```bash
   mkdir -p tls/trust
   cp /path/to/your.crt tls/tls.crt
   cp /path/to/your.key tls/tls.key
   chmod 600 tls/tls.key && sudo chown -R 65532 tls
   ```

2. In the compose file, mount that directory in place of the named volume, read-only:

   ```yaml
       volumes:
         - ./tls:/tls:ro
   ```

   With `docker run`, use `-v "$PWD/tls:/tls:ro"` in place of `-v solace-tls:/tls`.

3. Start the gateway again. Gateway mode has no admin console, so these files change on the host and take a restart.

In Provisioned mode an administrator replaces the certificate on the admin console's **Certificates** page, with no restart: see [Certificates from the console](provisioned-mode.md#certificates-from-the-console).

**Brokers' certificates**

- The gateway verifies every broker it connects to.
- **Public CAs need nothing.** The image carries the standard root CAs (Mozilla's list, as Alpine packages it) at `/etc/ssl/certs/ca-certificates.crt`, and trusts them while `SMU_SSL_STANDARD_ROOTS` (the `tls.standardRoots` setting) is `true`, the default.
- That list is the one the release was built with. It changes only with a new image, unless you mount the host's list in its place: see [Trusting the host's CA store](#trusting-the-hosts-ca-store).
- **Every other CA goes in `/tls/trust/`**, as a `*.crt` or `*.pem` file: a private CA, or a public root when the standard roots are off.
- The directory is read at start, and again after every add or delete made from the admin console. A file you drop in by hand is picked up at the next start, or at the next add or delete.
- `SMU_SSL_SKIP_CERT_VERIFY=true` turns verification off. Lab use only.

**The three paths**

- `SMU_SSL_CERTFILE`, `SMU_SSL_CERTKEYFILE` and `SMU_SSL_TRUSTDIR` are read at every start. Their defaults are in [Settings](#settings).
- A `config.yaml` that holds `tls.certFile`, `tls.keyFile` or `tls.trustDir` still starts: see [Variables and keys the gateway refuses or ignores](#variables-and-keys-the-gateway-refuses-or-ignores).

### Trusting the host's CA store

To trust the CAs the host trusts (its distribution's list, and any private CA its administrator added), mount the host's CA bundle read-only over the image's, at `/etc/ssl/certs/ca-certificates.crt`. The path is fixed; no variable moves it.

The gateway then uses the host's list in place of the image's:

- It is read at every start, the admin console's **Restart gateway** included. A change on the host (a new private CA, an updated list) applies at the next start.
- It counts only while `SMU_SSL_STANDARD_ROOTS` (`tls.standardRoots`) is `true`, the default. The CA files in `/tls/trust/` are trusted as well.
- The file must be PEM certificates, readable by UID `65532`. The hosts' own bundles are both.
- A file the gateway cannot read, or one with no certificate in it, does not stop the start. The start log says so, and only `/tls/trust/` is trusted.
- In Provisioned mode the Certificates page lists what was read, in its **Standard root CAs** card, and reports the same problem there.

Where the host keeps its bundle:

| Host | Bundle |
| --- | --- |
| Debian, Ubuntu, Alpine | `/etc/ssl/certs/ca-certificates.crt` |
| RHEL, Fedora, Rocky, AlmaLinux, Amazon Linux | `/etc/pki/tls/certs/ca-bundle.crt` |
| openSUSE, SLES | `/etc/ssl/ca-bundle.pem` |
| macOS, Windows (Docker Desktop) | No single file. Export the CAs you need into one PEM file and mount that. |

With `docker run`, use `--mount`: it stops with an error when the host file does not exist, where `-v` creates a directory in its place.

```bash
docker run --rm -p 9443:9443 \
  --read-only --cap-drop ALL --security-opt no-new-privileges=true \
  -v solace-data:/data \
  -v solace-tls:/tls \
  --mount type=bind,src=/etc/ssl/certs/ca-certificates.crt,dst=/etc/ssl/certs/ca-certificates.crt,readonly \
  ghcr.io/solacelabs/solace-msg-utility:4.0.0
```

With `compose.gateway.yaml` or `compose.provisioned.yaml`, add an entry to the gateway service's `volumes:`:

```yaml
      - type: bind
        source: /etc/ssl/certs/ca-certificates.crt
        target: /etc/ssl/certs/ca-certificates.crt
        read_only: true
        bind:
          create_host_path: false
```

Use your host's path from the table as `src` or `source`.

### Kubernetes

Run the gateway as one pod with its volumes on PersistentVolumeClaims, so its data survives a restart, a redeploy and a move to another node.

The example below runs Provisioned mode. For Gateway mode, leave out the lines marked Provisioned mode only.

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: solace-msg-utility-data
spec:
  accessModes: [ReadWriteOnce]
  resources:
    requests:
      storage: 1Gi
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: solace-msg-utility-tls
spec:
  accessModes: [ReadWriteOnce]
  resources:
    requests:
      storage: 1Gi
---
# Provisioned mode only: the scheduled backups. Where you can, give this claim
# another storage class or snapshot policy than the data claim.
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: solace-msg-utility-backup
spec:
  accessModes: [ReadWriteOnce]
  resources:
    requests:
      storage: 1Gi
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: solace-msg-utility
spec:
  replicas: 1                # one gateway per data volume
  strategy:
    type: Recreate           # the old pod lets go of the volumes before the new one starts
  selector:
    matchLabels:
      app: solace-msg-utility
  template:
    metadata:
      labels:
        app: solace-msg-utility
    spec:
      automountServiceAccountToken: false
      hostNetwork: false
      securityContext:
        runAsNonRoot: true
        runAsUser: 65532
        runAsGroup: 65532
        fsGroup: 65532       # makes the volumes writable for the gateway's user
        fsGroupChangePolicy: OnRootMismatch
        seccompProfile:
          type: RuntimeDefault
      containers:
        - name: gateway
          image: ghcr.io/solacelabs/solace-msg-utility:4.0.0
          ports:
            - containerPort: 9443
          env:
            - name: LOG_LEVEL
              value: warn
            # Provisioned mode only: the next two.
            - name: SMU_CONN_MODES
              value: provisioned
            - name: SMU_ADMIN_PASSWORD_FILE
              value: /run/secrets/admin-password
          securityContext:
            privileged: false
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop: [ALL]
          readinessProbe:
            httpGet:
              path: /hosted
              port: 9443
              scheme: HTTPS
          livenessProbe:
            httpGet:
              path: /hosted
              port: 9443
              scheme: HTTPS
            periodSeconds: 30
          volumeMounts:
            - name: data
              mountPath: /data
            - name: tls
              mountPath: /tls
            # Provisioned mode only: the next two.
            - name: backup
              mountPath: /backup
            - name: admin-password
              mountPath: /run/secrets
              readOnly: true
      volumes:
        - name: data
          persistentVolumeClaim:
            claimName: solace-msg-utility-data
        - name: tls
          persistentVolumeClaim:
            claimName: solace-msg-utility-tls
        # Provisioned mode only: the next two.
        - name: backup
          persistentVolumeClaim:
            claimName: solace-msg-utility-backup
        - name: admin-password
          secret:
            secretName: solace-msg-utility-admin
            defaultMode: 0440
---
apiVersion: v1
kind: Service
metadata:
  name: solace-msg-utility
spec:
  selector:
    app: solace-msg-utility
  ports:
    - port: 9443
      targetPort: 9443
```

**The first administrator's password** (Provisioned mode)

1. Put the password in a file, as in [Start it](provisioned-mode.md#start-it).
2. Make the Secret from it before you apply the manifest:

   ```bash
   kubectl create secret generic solace-msg-utility-admin --from-file=admin-password=./admin-password
   ```

**One pod per volume**

- Keep `replicas: 1` and `strategy: Recreate`. Nothing stops two gateways writing one `/data`, and a rolling update would run two for a while.
- Where your storage offers `ReadWriteOncePod`, use it in place of `ReadWriteOnce`: the cluster then refuses a second pod too.

**The probes**

- They read `/hosted`, which answers `200` while the gateway serves the app.
- The kubelet does not check the certificate.
- In Provisioned mode, if you set a client access list, allow the nodes' addresses, as for any prober.
- With `SMU_HOSTED=false`, `/hosted` answers `404`. Probe `/` there.

**Your own certificate**

- The `tls` claim starts empty, and the gateway makes its 7-day bootstrap certificate there. In Provisioned mode an administrator replaces it on the Certificates page.
- To manage it in Kubernetes instead, mount a `kubernetes.io/tls` Secret at `/tls`, read-only, in place of the claim. Its keys are `tls.crt` and `tls.key`, the names the gateway reads. The Certificates page then shows it with its actions off.
- For broker CAs from a private CA, mount a ConfigMap of PEM files (each key ending in `.crt` or `.pem`) at another path, and point `SMU_SSL_TRUSTDIR` at it.
- The gateway reads them at start, so a renewed Secret takes a pod restart.

**Exposing it**

- The gateway serves HTTPS itself. An ingress in front must connect to it over HTTPS (or pass TLS through) and allow WebSocket upgrades: see [Behind a reverse proxy](#behind-a-reverse-proxy).
- To keep browsers' addresses for the access list and the sign-in limits, see [Client addresses behind Docker and proxies](#client-addresses-behind-docker-and-proxies).

**Upgrading:** change the image tag and apply. The pod is replaced and the claims carry the data over.

### In production

**Health check**

- The image has no shell, so it declares no `HEALTHCHECK`. Probe `https://<host>:9443/hosted` from outside, with the certificate pinned or verification off.
- In Provisioned mode, a client access list must allow the prober.

| `/hosted` answers | Meaning |
| --- | --- |
| `200` | The gateway serves the app. |
| `503` | The app bundle cannot be served, for example because a mounted build went away. |
| `404` | `SMU_HOSTED=false`: the container serves files only. Probe `/` instead. |

**What the gateway serves at each path**

| Path | Gateway mode | Provisioned mode |
| --- | --- | --- |
| `/` | `index.html` | `provisioned.html` |
| `/solAdmin` | `404` | `solAdmin.html`, for administrators only |
| `/solAdmin/` | `404` | `308` to `/solAdmin` |
| `/login` | `404` | The sign-in page |
| `solAdmin.html` or `provisioned.html`, asked for by name | `404` | `404` |
| A directory without an `index.html`, such as `/licenses/` | `404`, never a listing | `404`, never a listing |
| Any other unknown path, or a missing file | `404` | `404` |

- An unknown path is never redirected, so a browser cannot keep a redirect for a path the gateway serves later.
- In Provisioned mode the session gate answers first: a visitor without a session is sent to `/login` whatever the path.

**Response headers**

- With the app pages (`/`, `/solAdmin`) the gateway sends a Content-Security-Policy on top of the page's own: `frame-ancestors 'none'; connect-src 'self'`. No other site can frame the app, and the page connects only to the gateway.
- It sends `Referrer-Policy: no-referrer` with the app pages, and `X-Content-Type-Options: nosniff` with every file.
- A reverse proxy may add headers, but must pass these through.

**Stopping and restarting**

- On `SIGTERM` the gateway finishes requests in flight for up to 10 seconds.
- A restart signs every Provisioned user out.
- In Provisioned mode an administrator can press **Restart gateway** on Gateway Settings. The gateway shuts down as for `SIGTERM` and starts again in the same container, so the container and its volumes stay. See [Restart gateway](provisioned-mode.md#restart-gateway).

### Behind a reverse proxy

A reverse proxy or ingress in front of the gateway must:

1. **Connect to the gateway over HTTPS**, or pass TLS through. The gateway serves HTTPS only.
2. **Pass the original `Host` header through.**
3. **Allow WebSocket upgrades.** Without them messaging fails while SEMP still works.
4. **Pass the request path through as it came.** In nginx, use a `proxy_pass` with no path after the address. One with a path decodes `%2F`, and a Message VPN or queue whose name holds a `/` then cannot be reached.
5. **Pass the gateway's response headers through** (see [In production](#in-production)).

In Provisioned mode, also list the proxy under Trusted reverse proxies on Gateway Settings (`access.trustedProxies`), so the gateway sees each client's own address: see [Client addresses behind Docker and proxies](#client-addresses-behind-docker-and-proxies).

### Client addresses behind Docker and proxies

The gateway uses each client's address for three things:

- the access list (`access.allow`);
- the count of failed sign-ins per client;
- the per-client budget for requests without a session (`login.*`).

When something between the browsers and the gateway hides their addresses, every user looks like that one address. The access list can then only allow or deny all of them, and one user's failed sign-ins slow everyone down.

**Which modes this matters for**

- The failure count and the request budget exist only in Provisioned mode. That is also where an administrator sets the access list and the trusted proxies, on Gateway Settings.
- A Gateway-mode gateway whose settings hold no access list uses the address only in its log and in what it tells the brokers.

**Where the gateway takes the address from**

- From the TCP connection.
- Unless that connection comes from a proxy listed in `access.trustedProxies`. Then it takes the rightmost address in `X-Forwarded-For` that is not itself a listed proxy.

**What the brokers are told**

- Every SEMP request and messaging socket the gateway relays carries the client's address in `X-Forwarded-For` and in the `Forwarded` header (`for=192.0.2.10`; an IPv6 address as `for="[2001:db8::1]"`).
- An address the gateway could not read is sent as `Forwarded: for=unknown`, with no `X-Forwarded-For`.
- Whatever the browser sent in `Forwarded`, `X-Forwarded-For`, `X-Forwarded-Host` or `X-Forwarded-Proto` is dropped, so a browser cannot name another address to a broker.

**What each setup shows the gateway**

| In front of the gateway | The gateway sees | What to do |
| --- | --- | --- |
| A reverse proxy (nginx, Traefik, a load balancer) | The proxy's address | List the proxy's address, or its network, in `access.trustedProxies`, and have it set `X-Forwarded-For`. |
| Docker on a Linux host, forwarding the port through its firewall rules | Each browser's address | Nothing. |
| Docker or Podman with `--network host` | Each browser's address | Nothing. |
| Docker Desktop (Mac, Windows) | One address for every client | Publish the port another way, or see the note below the table. |
| Rootless Docker with its builtin port driver | One address for every client | The same. |
| Docker's userland proxy (`docker-proxy`) | One address, such as the bridge gateway `172.17.0.1`, for connections to `localhost` on the host, and for every connection when Docker does not manage the host's firewall rules | The same. |
| Rootful Podman (netavark's firewall rules) | Each browser's address | Nothing. |
| Rootless Podman on a bridge network, which is what the compose files create | One address, that of its `rootlessport` forwarder | The same. |
| Rootless Podman with `--network pasta` | The addresses of connections that come from other machines | Nothing. |
| A Kubernetes Service with the default `externalTrafficPolicy: Cluster` | Possibly a node's address | Set `externalTrafficPolicy: Local` on a `LoadBalancer` or `NodePort` Service. |
| A Kubernetes ingress controller | The controller's address | List its pods' addresses or network in `access.trustedProxies`, and have it set `X-Forwarded-For`. |

Two rules for `access.trustedProxies`:

- **Never list a range browsers can connect from.** A listed address can claim to be any client.
- **Do not list Docker's or Podman's forwarding address** to work around a hidden address. No `X-Forwarded-For` comes through these, so nothing changes, and anything else on that network could then claim to be any client.

For a deployment that cannot keep the addresses, turn off `login.perClient`, so one user's failed sign-ins do not slow everyone down: see [Sessions and sign-in](provisioned-mode.md#sessions-and-sign-in).

**How to check** (Provisioned mode)

1. Open the admin console's Gateway Settings page. Under Access it shows one line: "Your address as the gateway sees it: `<ip>`".
2. Read how the line ends:

   | Ending | Meaning |
   | --- | --- |
   | `(the TCP peer)` | The gateway took the connection's own address. |
   | `(from X-Forwarded-For, sent by the trusted proxy <peer>)` | A proxy listed in `access.trustedProxies` decided it. |
   | `unknown` | The connection came from `<peer>` and its `X-Forwarded-For` header could not be read. |

3. If the line shows a proxy's or Docker's address (for example `172.17.0.1`) in place of your own, every user looks like that address. Fix it as in the table above, then reload the page: the line should show your address.

The log helps too:

- With `LOG_LEVEL=info` each request line names the client.
- When the last 50 sign-ins all came from one private address, the gateway logs a warning that says so.

### Serving your own build

Mount your build over `/SolaceMsgUtility`. The mount may be read-only, and the path is not configurable.

The mount must hold:

- the bundle the mode serves: `index.html` in Gateway mode, `provisioned.html` in Provisioned mode;
- `solAdmin.html` for the admin console, in Provisioned mode;
- both vendor libraries beside them.

Two rules:

- Use the bundles as the build wrote them. Each bundle's policy names its scripts by their hashes, so an edited bundle does not run.
- Without the mode's bundle the gateway does not start, and the log names the file.

### Logs

The gateway logs to standard error, one `key=value` line per event. `LOG_LEVEL` sets the level (the `logLevel` setting, which in Provisioned mode changes live on Gateway Settings).

| Level | What it logs |
| --- | --- |
| `error` | Something failed and needs attention: a start that cannot proceed, a request the gateway could not serve, a failed backup. A handler that crashed is answered `500` and logged here, with its stack trace on the same line. |
| `warn` | A recoverable problem: a denied client, a burst of failed sign-ins, a broker the relay could not reach, a full throttle table, a setting that is ignored. |
| `info` | What happened: each request (with the resolved client and the signed-in user), sign-ins, dials, every administrator's change to users, connections and settings, backups written, imports and exports. |
| `debug` | Traces. |

What a line holds:

- Each line names its `component` and what it concerns (`user`, `client`, `broker`, `vpn`, `path`, `target`).
- **No password or key is ever logged.** The one exception is the first administrator's generated password, logged once, in Provisioned mode: see [Start it](provisioned-mode.md#start-it).
- One line, `gateway starting`, is written at every level. It holds the version, the mode, the files, the access list, the trusted proxies, the TLS settings and, in Provisioned mode, the sign-in and session limits the gateway runs with.

Provisioned mode also keeps an [audit trail](provisioned-mode.md#audit-trail) of who did what, in `/data/audit.log`. It is apart from this log and is never filtered by `LOG_LEVEL`. `SMU_SHOW_AUDIT=true` copies it to standard output.

The rules a log line follows are in [developer-guide.md](developer-guide.md#logging-standard).

---

## Updating

**GitHub Pages:** nothing to do. It is redeployed with each newest release.

**Self-host:**

1. Download the new `index.html` from the latest [GitHub Release](https://github.com/SolaceLabs/solace-msg-utility/releases). `SHA256SUMS.txt` on the same Release verifies it.
2. Replace the file on your server.

`solclient.js` and `jszip.min.js` need updating only if you want a newer version of those libraries.

**Container:**

1. Before you update, check the deployment's variables against [Variables and keys the gateway refuses or ignores](#variables-and-keys-the-gateway-refuses-or-ignores).
2. Change the tag and recreate the container, from the folder that holds the compose file:

   ```bash
   SMU_VERSION=4.0.1 docker compose -f compose.gateway.yaml up -d
   ```

   With `docker run`, start the new container with the same `-v` options. On Kubernetes, change the image tag: see [Kubernetes](#kubernetes).

What to expect:

- The volumes carry `/data` and `/tls` into the new container.
- A restart signs every Provisioned user out.
- Provisioned mode uses the same tags.
- A container with no `SMU_HOSTED` connects to brokers for the browsers. Put your brokers' private CAs in `/tls/trust/` first, or set `SMU_HOSTED=false` to serve the files only.

---

## Troubleshooting

Problems of a Provisioned gateway (sign-in, the stores, the admin console) are in [provisioned-mode.md](provisioned-mode.md#troubleshooting).

| Symptom | Cause | What to do |
| --- | --- | --- |
| The browser warns about the certificate at the first open | The gateway made its self-signed bootstrap certificate | Compare the fingerprint with the one in the gateway's log, then install your own certificate: see [TLS and trusted CAs](#tls-and-trusted-cas). |
| Browsers refuse the gateway about a week after the first start | The bootstrap certificate is valid for 7 days and is never renewed | Install your own certificate. Or remove `tls.crt` and `tls.key` from `/tls` and restart: the gateway makes a new self-signed pair. |
| The start stops and names the certificate or its key | The pair does not load, or only one of the two files is there | Add the missing file, or remove the one that is there. |
| The start stops and lists names such as `HOSTED` or `SSL_CERT_FILE` | Unprefixed variables are refused | Use the `SMU_` names: see [Variables and keys the gateway refuses or ignores](#variables-and-keys-the-gateway-refuses-or-ignores). |
| The start stops and names a key and a value | A value the gateway cannot use | Correct the variable, or see the same section for a key in `config.yaml`. |
| The start stops because `/data/config.yaml` cannot be written | `/data` is not writable by UID `65532` | Use a named volume, or give the host directory to UID `65532`. |
| A changed variable has no effect, and the log warns that it differs | After the first start the settings file wins | See [Changing a variable after the first start](#settings). |
| The settings, users or connections are gone after an upgrade | No volume was mounted at `/data` | Mount a named volume: see [Mounts](#mounts). |
| A broker connection fails on the broker's certificate | The gateway does not trust the CA that signed it | Put the CA in `/tls/trust/`. In Gateway mode, restart the gateway. |
| SEMP works but messaging does not, behind a proxy | The proxy does not pass WebSocket upgrades | See [Behind a reverse proxy](#behind-a-reverse-proxy). |
| A Message VPN or queue with a `/` in its name cannot be reached, behind nginx | A `proxy_pass` with a path decodes `%2F` | Use a `proxy_pass` with no path after the address. |
| Every broker connection answers `403` | `SMU_HOSTED=false`: the container serves files only | Leave `SMU_HOSTED` at `true` for Gateway mode. |
| A health probe gets `404` or `503` | See the table under [In production](#in-production) | |
| Every user seems to come from one address | A proxy or the port forwarding hides the browsers' addresses | See [Client addresses behind Docker and proxies](#client-addresses-behind-docker-and-proxies). |
| The page shows "The Solace library did not finish loading" | `solclient.js` is not next to a self-hosted page | See [Vendor libraries](#vendor-libraries). |

---

## Files you can download

Every [GitHub Release](https://github.com/SolaceLabs/solace-msg-utility/releases) carries:

- six HTML files, each self-contained for the app code (CSS and JS inlined);
- the two ready-made deployments of the image, `compose.gateway.yaml` ([Gateway mode](#gateway-mode)) and `compose.provisioned.yaml` ([provisioned-mode.md](provisioned-mode.md#start-it));
- `SHA256SUMS.txt` over every file.

| File | Variant | Use |
| --- | --- | --- |
| `index.html` | Standard (default) | Production: every module (Connections, Queue Browser, Queue Copy, Queue Subscriptions, Queue Monitor). |
| `min.html` | Minimal | Connections and Queue Browser only. A smaller bundle where copy, move, the subscription browser and the queue monitor are not needed. |
| `no-payload.html` | No-payload | Standard, except that Queue Browser never shows or exports a message body. For deployments where operators must not see message bodies. |
| `no-queue-copy.html` | No Queue Copy | Standard, minus Queue Copy. For deployments where operators may browse and forward but never bulk-copy between queues. |
| `demo.html` | Standard plus demo broker | Interactive demo: see [demo.md](demo.md#direct-demo-demohtml). |
| `provisioned-demo.html` | Provisioned, admin pages and demo gateway | Provisioned mode with no gateway and no broker; it makes no network request. See [demo.md](demo.md#provisioned-demo-provisioned-demohtml). |

What to know about them:

- **All are Direct-only** (Standalone and Gateway mode) except `provisioned-demo.html`.
- **`index.html`** is also what GitHub Pages serves, and what the image serves in Gateway mode.
- **In Provisioned mode** the image serves its own bundle, `provisioned.html`, at `/`, and `solAdmin.html` at `/solAdmin`. Neither is a Release download.
- **Every variant except the two demos** needs the two [vendor libraries](#vendor-libraries) next to it. The demos need only `jszip.min.js`, and only for the ZIP download.
- **`no-payload.html`** removes Content Preview, Show Raw Content, Copy Content, Download Content, Download Full and the Body-Content filter. Forward, Delete, all metadata and the other filters remain.

To build a variant yourself, see [developer-guide.md](developer-guide.md).
