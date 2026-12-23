# Solace Message Utility

Solace Message Utility is a browser-based tool for people who work with Solace PubSub+ Event Brokers: developers, testers and support teams who need to look at messages and queues, and the administrators who decide who may do that. Browse queues, inspect messages, forward or delete them, copy them across brokers and search subscriptions, all from one self-contained HTML page. There is nothing to install on your machine.

This page says what the tool does, shows the three ways to run it and points to the document for each audience.

![Queue Browser](images/browser.png)

## Contents

- [Three ways to run it](#three-ways-to-run-it)
  - [Try it without a broker](#try-it-without-a-broker)
- [Quick start](#quick-start)
  - [Standalone: the hosted page](#standalone-the-hosted-page)
  - [Standalone: self-host the static files](#standalone-self-host-the-static-files)
  - [Gateway: one container](#gateway-one-container)
  - [Provisioned: sign-in and administration](#provisioned-sign-in-and-administration)
- [Features](#features)
- [Documentation](#documentation)
- [License](#license)

## Three ways to run it

![The three modes. Standalone: the browser holds the broker credentials and connects straight to the broker for SEMP and messaging. Gateway: the browser holds the credentials and connects only to the gateway, on the port published for its 9443, and the gateway connects to the broker. Provisioned: the user signs in to the gateway, which keeps the credentials and connects to the broker.](images/modes.svg)

| Mode | What it is | Broker credentials | Start | Try it offline |
| --- | --- | --- | --- | --- |
| **Standalone** | The app as a single HTML file, from GitHub Pages or any web server. Your browser connects to the broker. | Each user types them | [Open the page](#standalone-the-hosted-page) | `demo.html` |
| **Gateway** | The app served by the gateway container, which connects to your brokers for it. Browsers reach and trust only the gateway. | Each user types them | [Start one container](#gateway-one-container) | `demo.html` |
| **Provisioned** | Gateway mode plus sign-in. An administrator stores the broker credentials and grants each user brokers, VPNs and queues. | Stored on the gateway; users sign in | [Prepare two files, then start one container](#provisioned-sign-in-and-administration) | `provisioned-demo.html` |

Both container modes run the same image: Gateway mode by default, Provisioned mode with `SMU_CONN_MODES=provisioned`. [deployment.md](docs/deployment.md#choosing-a-mode) compares the modes. [provisioned-mode.md](docs/provisioned-mode.md) covers Provisioned mode in full.

### Try it without a broker

Both demos are attached to every Release. They run from disk with nothing else: no broker, no gateway and no network request.

- `demo.html` -- Standalone and Gateway mode: the Direct connection form and every module, against a broker inside the page. Use Broker Host `broker.solace.com`, any port and any non-empty credentials, or **Fill the connection form** in its Demo controls panel. See [demo.md](docs/demo.md#direct-demo-demohtml).
- `provisioned-demo.html` -- Provisioned mode: sign in with a demo account, then browse, copy, monitor and administer against a fake gateway. See [demo.md](docs/demo.md#provisioned-demo-provisioned-demohtml).

## Quick start

None of these need a build toolchain. Each is the short form: [deployment.md](docs/deployment.md) has the full steps for Standalone and Gateway mode, and [provisioned-mode.md](docs/provisioned-mode.md) for Provisioned mode.

### Standalone: the hosted page

Open <https://solacelabs.github.io/solace-msg-utility/> in a browser.

- Your browser needs network access to the broker.
- The broker must allow CORS for SEMP from `https://solacelabs.github.io`.

### Standalone: self-host the static files

1. Take `index.html` from the latest [GitHub Release](https://github.com/SolaceLabs/solace-msg-utility/releases).
2. Take the two vendor libraries, `solclient.js` and `jszip.min.js`, from the `dist` branch.
3. Put all three in one folder and serve it over HTTP (`npx http-server`, nginx, IIS, ...).

The full steps and the supported layouts are in [deployment.md](docs/deployment.md#self-host-the-static-files).

### Gateway: one container

The image includes the Solace JavaScript API and JSZip, so you need no other files. To try the newest release:

```bash
docker run --rm -p 9443:9443 -v solace-data:/data -v solace-tls:/tls \
  --read-only --cap-drop ALL --security-opt no-new-privileges=true \
  ghcr.io/solacelabs/solace-msg-utility:latest
```

Then open <https://localhost:9443/>.

- **The browser warns about the certificate.** The container makes a self-signed one at its first start, valid for 7 days.
- **The browser needs to reach and trust only the container.** The container connects to your brokers for the app.
- **A broker with a certificate from a public CA works as it is.** For a private CA, put that CA in `/tls/trust`: see [TLS and trusted CAs](docs/deployment.md#tls-and-trusted-cas).

For production, pin a release and never use `latest`. From a checkout of that release:

```bash
SMU_VERSION=<release> docker compose -f docker/compose.gateway.yaml up -d
```

Compose refuses to start without `SMU_VERSION`. The full steps are in [deployment.md](docs/deployment.md#gateway-mode).

### Provisioned: sign-in and administration

From a checkout of the release you deploy:

1. Write the first administrator's password (12 to 128 characters) to `docker/admin-password`.
2. Give that file and a backup directory to the gateway's UID (65532) alone, and start the gateway:

   ```bash
   cd docker
   chmod 400 admin-password && sudo chown 65532 admin-password
   mkdir -p backup && chmod 700 backup && sudo chown 65532 backup
   SMU_VERSION=<release> docker compose -f compose.provisioned.yaml up -d
   ```

3. Open `https://<host>:9443/` and sign in as `admin` with that password.
4. Add brokers and users at `/solAdmin`.

What to prepare first, and what to do on the first day, are in [provisioned-mode.md](docs/provisioned-mode.md#before-you-start).

## Features

Every screen, field and shortcut is described click by click in the [user guide](docs/user-guide.md).

- **Connections** -- two independent connections, Solace Web Messaging for messages and SEMP REST for management, with Basic or OAuth2 sign-in, one saved set of connection settings and live status dots. In Provisioned mode you sign in and pick from the brokers and VPNs you may use, with no credentials to type.
- **Queue Browser** -- bind up to three queues at once and watch messages arrive in a sortable table. Inspect each message, filter by properties and body, forward messages to a topic or queue with per-message status, delete them (read-write queues only) and download them as a ZIP.
- **Queue Copy** -- copy or move messages between queues on one broker or across brokers. A verify step checks count, size and quota first, a run is bounded to the snapshot taken at verify time, and it stops on the first error so partial state stays visible.
- **Queue Subscriptions** -- list every VPN, queue and topic subscription your SEMP user can see, filter each column, and answer "which queues subscribe to topic X?" with Solace topic matching.
- **Queue Monitor** -- watch the queues of the VPNs you tick in one live table: messages, spool usage, subscription count, consumers and status, read once on request or every 30 seconds with Auto-refresh on, with rises and falls marked and filters per column. More columns are a tick away: quota use, consumer limits, message handling and ownership. Press a queue's name to open its popup: message rates, the clients bound to it, its topic subscriptions and its settings.
- **Administration (Provisioned mode)** -- manage users, brokers, grants, gateway settings, certificates and encrypted backups from `/solAdmin`.
- **Self-signed certificates** -- a helper dialog explains how to trust a broker certificate that the browser blocks.
- **Built-in manual** -- the About page shows the version you run, and its Help tab holds an illustrated chapter for each page of your build.

## Documentation

| Document | For whom | What it covers |
| --- | --- | --- |
| [user-guide.md](docs/user-guide.md) | Users and administrators | Every screen and field, click by click |
| [demo.md](docs/demo.md) | Anyone evaluating the tool | The two offline demos: what they hold, accept and simulate |
| [deployment.md](docs/deployment.md) | Operators | Choosing a mode, network requirements, hosting, the image and its settings, updating, troubleshooting |
| [provisioned-mode.md](docs/provisioned-mode.md) | Operators and administrators | Provisioned mode: setup, the first day, settings, two-factor, certificates, backups, security model, troubleshooting |
| [developer-guide.md](docs/developer-guide.md) | Developers | Setup, build, project structure, adding a module, code conventions |
| [architecture.md](docs/architecture.md) | Developers | System design, module isolation, events and the gateway internals |
| [testing.md](docs/testing.md) | Developers | How the tests are organized, coverage policy, how to run each suite |
| [contributing.md](docs/contributing.md) | Contributors | Workflow, dev-script tasks and the pull request checklist |
| [git.md](docs/git.md) | Maintainers | Branching, releases, image tags and the tag workflow |

## License

[GNU GPLv3](LICENSE)
