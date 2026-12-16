# Git Workflow & Release Process

This page is for maintainers: whoever merges to `main`, cuts a release or has to read a red release run.

It covers:

- how branches work;
- how a `v*` tag becomes a release, job by job;
- how the workflow's pins are kept current;
- what to do when a run fails, and how to roll back.

It does not cover:

- developer setup and the code conventions: see [developer-guide.md](developer-guide.md);
- the dev-script tasks and the PR checklist: see [contributing.md](contributing.md);
- what the gates test: see [testing.md](testing.md).

**What a release ships**

| Form | Where | Holds |
| --- | --- | --- |
| A container image | `ghcr.io/solacelabs/solace-msg-utility`, built by [docker/Dockerfile](../docker/Dockerfile) | One image for Gateway mode (the default) and Provisioned mode |
| The public site | GitHub Pages, `https://solacelabs.github.io/solace-msg-utility/` | `index.html`, the Standalone app |
| The app bundles | Attached to the GitHub Release | `index.html`, its Direct-only variants and the two demos |

- All three are produced by [`.github/workflows/tag.yml`](../.github/workflows/tag.yml), which runs when you **push a `v*` tag**.
- Nothing is built or pushed on an ordinary branch push or pull request. The only automatic runs are listed under [Day-to-day branching](#day-to-day-branching).
- The Provisioned sign-in ships inside the image only. `provisioned-demo.html` runs it against a fake gateway in the page.

**The tag is the version.** There is no version field to bump.

- The gateway reports the tag as it is (`v3.4.0`).
- The image tags and the app's `__APP_VERSION__` take it without the leading `v` (`3.4.0`).
- `package.json` carries the deliberately implausible placeholder `0.0.0-dev`, so a build that lost the injection looks wrong and not merely out of date.

---

## Contents

- [Day-to-day branching](#day-to-day-branching)
- [Pre-release checklist (local)](#pre-release-checklist-local)
- [Cutting a release](#cutting-a-release)
  - [1. Merge to `main`](#1-merge-to-main)
  - [2. Tag and push](#2-tag-and-push)
- [What the workflow does](#what-the-workflow-does)
  - [Repo variables](#repo-variables)
  - [Image tags](#image-tags)
  - [Release assets](#release-assets)
  - [Why scans block the release](#why-scans-block-the-release)
  - [Pages deploy](#pages-deploy)
- [Keeping the workflow pins current](#keeping-the-workflow-pins-current)
- [Re-running a release](#re-running-a-release)
- [Rollback](#rollback)
- [Troubleshooting](#troubleshooting)
  - [The run does not start, or `plan` fails](#the-run-does-not-start-or-plan-fails)
  - [`gates` fails](#gates-fails)
  - [`image` or `publish` fails](#image-or-publish-fails)
  - [`pages` fails, or the site is wrong](#pages-fails-or-the-site-is-wrong)
  - [Version and local problems](#version-and-local-problems)
- [Quick reference](#quick-reference)

---

## Day-to-day branching

- `main` is the integration branch. It must stay releasable at all times.
- Feature work happens on short-lived branches off `main` and lands through a pull request, after review. Do not push to `main` directly.
- The repo uses `pull.ff = only` locally. Keep `main` linear by rebasing a feature branch before merging.
- There is **no** `develop`, `release/*` or long-lived staging branch. The tag workflow runs only against the commit the tag points at, so whatever is on `main` at tag time is what ships.

**No gate runs on push or PR, by design.** These are the exceptions:

| Workflow | Runs on | What it does |
| --- | --- | --- |
| [`ci.yml`](../.github/workflows/ci.yml) | A PR that touches `.github/workflows/**`, `.github/dependabot.yml`, `docker/Dockerfile` or the dev scripts | The full gate, so Dependabot's bumps are verified before merging. |
| [`sca-scan-and-guard.yml`](../.github/workflows/sca-scan-and-guard.yml) | Every PR to `main` and every push to `main` | The organisation's FOSSA SCA scan, configured by `.fossa.yml`. A push also records the commit in the organisation's release manifest. |
| [`codeql.yml`](../.github/workflows/codeql.yml) | Every PR to `main`, every push to `main`, and once a week | CodeQL code scanning of the Go, JavaScript and TypeScript code and of the workflows, with GitHub's default query suite. Findings are under *Security -> Code scanning*. |

- `codeql.yml` is written out as a workflow because the organisation's policy leaves GitHub's default setup unavailable.
- `main` can therefore sit broken between releases. That is why the pre-tag sweep below matters.

---

## Pre-release checklist (local)

CI calls the same dev-script task names you run locally, so a clean local run is the strongest signal that the tag will pass. The tasks are listed in [contributing.md](contributing.md#dev-script-tasks).

1. **Start from a clean checkout.** Nothing else catches a file you built against locally but never committed: there is no CI on push to find it for you.
2. **Run the sweep:**

   ```bash
   ./scripts/dev.sh full     # guide build vet test mock cov image scan graphify
   ```

   ```powershell
   ./scripts/dev.ps1 full    # the same, on Windows
   ```

3. **Confirm the version got stamped:**

   ```bash
   git describe --tags --always --dirty          # e.g. v3.4.0
   ./dist/go-web-proxy-linux-amd64 --version     # must match
   ```

   A binary reporting `dev` means the `-ldflags` injection is not reaching the build, and the images would ship a wrongly labelled gateway.

**Reading the logs.** Each task truncates `scripts/logs/<task>.log`, tees everything into it, and closes with a footer line:

```text
2026-09-05T18:21:00+0800 | scan | 45s | OK
```

CI runs `all cov scan`. What `cov` gates, and what only you can check locally, is in [testing.md](testing.md#coverage-policy).

---

## Cutting a release

### 1. Merge to `main`

Land the work as usual. There is no version bump commit.

### 2. Tag and push

```bash
git checkout main
git pull --ff-only
git tag -a v3.4.0 -m "Release 3.4.0"
git push origin v3.4.0
```

That push is the whole release. Watch it with:

```bash
gh run watch
```

What to know:

- **The tag format must be `vX.Y.Z`.** The `plan` job fails any other `v*` tag, a pre-release such as `v3.5.0-rc.1` included, before anything builds. `docker/metadata-action`'s semver parsing expects the leading `v`.
- **The workflow creates the GitHub Release itself,** and only once every gate, scan and build passed. A failure leaves no Release and nothing to clean up: read the logs artifact, push a fix, tag again.
- **The Pages site follows the Release:** see [Pages deploy](#pages-deploy).

> Do **not** also create a Release by hand, and never add an `on: release` trigger to a workflow: the Release this pipeline creates would start the whole pipeline again.

---

## What the workflow does

`tag.yml` runs seven jobs, in this order:

| Job | Depends on | Fails the release if... |
| --- | --- | --- |
| `plan` | -- | The tag is not `vX.Y.Z`, `BUILD_TARGETS` is malformed, or nothing at all would ship. |
| `gates` | `plan` | A build, type, lint, test, coverage-threshold, `npm audit`, `govulncheck` or Trivy failure on either platform. |
| `image` | `plan`, `gates` | Any HIGH or CRITICAL fixable OS or library vulnerability on either platform, or a pushed platform with no Trivy step. Nothing is tagged yet, so `latest` stays where it was. |
| `binaries` | `plan`, `gates` | A build failure, or a Release bundle the build did not emit. |
| `publish` | `image`, `binaries` | An image whose `index.html` differs from the Release's, a registry error, or a tag that does not resolve to the scanned digest. |
| `release` | `plan`, `gates`, `image`, `binaries`, `publish` | It never publishes unless at least one producer succeeded. |
| `pages` | `plan`, `binaries`, `release` | A push to `dist` fails. The Release stays, so re-run the job. |

**`plan`**

- Checks that the tag is `vX.Y.Z`, and whether it is the highest release tag, which decides `latest`.
- Resolves the project shape once, loudly: is there a `docker/Dockerfile`, and is the `BUILD_TARGETS` repo variable valid JSON.

**`gates`**

- Calls [`ci.yml`](../.github/workflows/ci.yml), which runs `./scripts/dev.sh all cov scan` on `ubuntu-24.04` and `./scripts/dev.ps1 all cov scan` on `windows-2025`.
- Uploads `scripts/logs/` as an artifact.

**`image`**

- Builds the image for `linux/amd64` and `linux/arm64` with buildx, and pushes it to GHCR **by digest only** (no tag), with provenance and an SBOM.
- Trivy-scans each platform's manifest of that digest separately, because Trivy on a multi-arch index scans only one platform.
- One image serves every container mode. It carries `index.html`, `provisioned.html` and `solAdmin.html`, and the gateway picks by `SMU_CONN_MODES` at run time.
- The image builds its own bundles and runs `npm run check:bundles` on them before copying them in.

**`binaries`**

- Runs `./scripts/dev.sh build` for the one `BUILD_TARGETS` entry.
- Uploads only the Release bundles (`RELEASE_BUNDLES`, set once at the top of `tag.yml`) as the `bundles-<os>-<arch>` artifact.
- The gateway binary it also compiles, and the image-only `provisioned.html` and `solAdmin.html`, never leave the runner. The gateway ships only inside the image, and on a public repository a workflow artifact is a download too.
- The job keeps the standard template's name. If `BUILD_TARGETS` lists more than one target, each leg emits an identical copy of the bundles and `merge-multiple` collapses them.

**`publish`**

1. Checks that every platform of the image serves, at `/SolaceMsgUtility/index.html`, the same bytes as the `index.html` that `binaries` built for the Release and Pages. The image builds its own copy from source.
2. Points every tag `docker/metadata-action` derived (see [Image tags](#image-tags)) at the digest `image` scanned, with `docker buildx imagetools create`. That re-pushes the index byte for byte, so the digest does not change.
3. Checks that each tag resolves to that digest.

It runs only when the image and the binaries passed, one tag run at a time.

**`release`**

- Merges every `bundles-*` artifact into one `dist/`.
- Adds the two compose files from `docker/` at the tag when the image shipped (`RELEASE_COMPOSE`).
- Writes `SHA256SUMS.txt`, generates notes, appends the image digest, and creates the Release with everything attached.
- Marks it the Latest Release only when the tag is the highest release (`plan`).

**`pages`**

- Runs last, and only for the highest release once `release` succeeded.
- Checks out the `dist` branch, copies *only* `index.html` into the branch root, commits and pushes. Pages redeploys by itself.
- A red gate or scan never reaches it, and a hotfix on an older line leaves the site on the highest release.

### Repo variables

*Settings -> Secrets and variables -> Actions -> Variables*:

| Variable | Value | Why |
| --- | --- | --- |
| `BUILD_TARGETS` | `[{"os":"linux","arch":"amd64"}]` | Drives the `binaries` job, which emits the app bundles; one target is enough. Must be a non-empty JSON array of `{os, arch}`. |
| `SHIP_IMAGE` | *unset* | Unset means "is there a Dockerfile", which there is. Set `false` only if the image should stop being published. |

### Image tags

`docker/metadata-action` derives these from a tag of `v3.4.0`:

- `ghcr.io/solacelabs/solace-msg-utility:3.4.0`
- `ghcr.io/solacelabs/solace-msg-utility:3.4`
- `ghcr.io/solacelabs/solace-msg-utility:3`
- `ghcr.io/solacelabs/solace-msg-utility:latest`, only when `v3.4.0` is the highest `vX.Y.Z` tag in the repository

**`latest` follows the highest release, not the newest push.**

- A hotfix on an older line (`v3.3.1` after `v3.4.0`) gets its own tags but leaves `latest`, the Latest Release and the Pages site on `3.4.0`.
- It still moves `3.3` and `3`. `3` then names `3.3.1` until the next `3.x` release.
- `plan` decides once, from the repository's tags. `docker/metadata-action` runs with `flavor: latest=false`, so it never adds `latest` on its own.

**Every tag points at one digest:** the one `image` pushed and Trivy scanned on both platforms. The Release notes quote it in full.

- `publish` creates the tags only after the image and the binaries passed, so a failed gate, scan or build moves no tag.
- `release` runs after the tags move, and `pages` after `release`. Both are safe to re-run.

### Release assets

| Asset | Notes |
| --- | --- |
| `index.html`, `min.html`, `demo.html`, `no-payload.html`, `no-queue-copy.html`, `provisioned-demo.html` | The `RELEASE_BUNDLES` list, set once at the top of `tag.yml` and kept equal to `scripts/check-bundles.mjs` by a test. |
| `compose.gateway.yaml`, `compose.provisioned.yaml` | The ready-made deployments from `docker/` at the tag (`RELEASE_COMPOSE` in `tag.yml`), when the image shipped. |
| `SHA256SUMS.txt` | Over all of the above. |

What is not a Release asset:

- **`solAdmin.html` and `provisioned.html`.** The build emits them, but the `release` step uploads an explicit list, never `dist/*`. Both exist only inside the image.
- **The two vendor JS files** (`solclient.js`, `jszip.min.js`). They are not committed to `main`. Take them from the `dist` branch; the image includes both. See [deployment.md](deployment.md#vendor-libraries).

`provisioned-demo.html` is the only Release bundle with Provisioned UI. It runs against an in-browser fake gateway and holds no gateway or broker address.

**Never commit `dist/`.** It is git-ignored on `main`, and the bundles are build output.

- A tracked bundle is stale as soon as `src/` moves on.
- `build` rewrites it, so the tree turns dirty mid-sweep. The binary is stamped before the build and `git describe --dirty` runs after it, so the version check under [Pre-release checklist](#pre-release-checklist-local) stops matching.

### Why scans block the release

**The rule:** `scan` is fatal on **fixable** CVEs, and warns and passes on unfixable ones.

- There is nothing to act on for an unfixable CVE, and blocking on it would freeze releases on someone else's patch schedule.
- There is no report-only mode. Local and CI behave the same, so a contributor never meets a CI-only finding.

**The order in `tag.yml` is the point.**

- `image` pushes by digest only and scans every platform of that digest before any tag exists.
- `publish` tags it only after everything passed.
- The same pinned Trivy version runs locally, in `gates` and in `image`: see [Keeping the workflow pins current](#keeping-the-workflow-pins-current).

**For npm,** [scripts/npm-audit-gate.mjs](../scripts/npm-audit-gate.mjs) (`npm run audit:gate`) draws the same line as Trivy's `--ignore-unfixed`.

- An advisory is unfixable while the vulnerable package's latest release is still inside the advisory's range. It turns fatal the day a patched release ships.
- A bare `npm audit` cannot draw that line: it fails on unfixable advisories.
- `npm audit fix --force` "fixes" them by downgrading a parent until the package disappears. Never use it.

**An advisory-database update can turn a tag red with no code change.** The scanner itself is pinned, but the vulnerability database updates daily, so the gate was never deterministic. That is accepted deliberately, and `--ignore-unfixed` keeps it actionable.

### Pages deploy

Pages is fed from the **`dist` branch**, not from a workflow-uploaded Pages artifact.

- The published URL is `https://solacelabs.github.io/solace-msg-utility/`, which serves `index.html` (the production bundle).
- Pages has no gateway, so it offers Direct connections only.
- The other Direct-only variants and `provisioned-demo.html` are attached to the Release but **not** deployed to Pages.
- A Provisioned deployment runs the image with `SMU_CONN_MODES=provisioned`. The gateway then serves `provisioned.html` at `/` and `solAdmin.html` at `/solAdmin`.

**The site shows the current release.** `pages` runs last, only for the highest `vX.Y.Z` tag and only once its Release exists.

- A hotfix on an older line (`v3.3.1` after `v3.4.0`) leaves the site on `3.4.0`.
- A run that fails before the Release leaves the site as it was.

#### Why a separate branch

The app needs two vendor JS files at run time:

- `solclient.js`, the Solace SDK;
- `jszip.min.js`, used by Queue Browser's ZIP download.

Vite does not bundle them, and the project does not commit them into `main`. They live in the `dist` branch, where the app finds them as siblings of `index.html`.

#### What the workflow touches on `dist`

- The `pages` job overwrites `index.html` only.
- **Every other file on the `dist` branch is left untouched:** the vendor files, `.nojekyll`, `CNAME`, or anything else committed there by hand.
- Stale files are never removed automatically. Drop them by hand.

> **One-time setup,** before the first release:
>
> 1. Create the `dist` branch with the vendor files committed at the root: `solclient.js`, `jszip.min.js`, plus an empty `.nojekyll` file. [deployment.md](deployment.md#vendor-libraries) says where to obtain them.
> 2. Push it: `git push -u origin dist`.
> 3. In *Settings -> Pages*, set **Source: Deploy from a branch -> Branch: `dist` -> Folder: `/` (root)**. Save.

---

## Keeping the workflow pins current

**Every action is pinned by commit SHA,** never by a mutable tag like `@v4`.

- The one exception is the organisation's reusable SCA workflow in [`sca-scan-and-guard.yml`](../.github/workflows/sca-scan-and-guard.yml), tracked at `@main` by organisation decision. Its write and OIDC permissions are scoped to that one job, and the workflow's top-level token is read-only.
- [`.github/dependabot.yml`](../.github/dependabot.yml) opens weekly PRs that bump the SHA and its `# <tag>` comment together. Minor and patch bumps are grouped into one PR. Majors come separately, so a breaking change is never buried in a batch.
- Those PRs run the full gate, because `ci.yml` carries a narrow `pull_request` trigger on the workflow and dev-script paths.

**Dependabot manages actions and the Dockerfile's base images only, on purpose.**

| Pin | Where | Who moves it |
| --- | --- | --- |
| Actions | The workflows, by commit SHA | Dependabot, weekly |
| The builder images (`golang`, `node`) and the `# syntax=docker/dockerfile` frontend | [docker/Dockerfile](../docker/Dockerfile), as `tag@sha256:<digest>` | Dependabot's `docker` entry: the digest, and minor or patch tags, grouped. Majors are ignored. |
| Language dependencies | `package-lock.json`, `go-web-proxy/go.mod` | By hand: `scan` fails on a fixable CVE, and the bump is made deliberately with the gates re-run. |
| `govulncheck` | A `tool` directive in [go-web-proxy/go.mod](../go-web-proxy/go.mod), run as `go tool govulncheck` | By hand, the same way. |
| The toolchains, the runner labels and Trivy | See below | By hand. |

- A digest pin means a re-pushed tag cannot change the build.
- A Dockerfile PR runs the full gate, since `ci.yml`'s `pull_request` paths include `docker/Dockerfile`.
- **A PR that moves `golang` or `node` must move `toolchain` in `go-web-proxy/go.mod` or `nodejs` in `.tool-versions` with it.**
- To pin an image by hand, run `docker buildx imagetools inspect <image>:<tag>` and take the top-level `Digest:` (the multi-arch index).

**Three things Dependabot cannot track**

*Runner labels expire,* unlike action SHAs.

- GitHub keeps two GA images per OS, and brownouts precede a removal.
- Check [actions/runner-images](https://github.com/actions/runner-images/releases) before assuming `ubuntu-24.04` and `windows-2025` are still live.

*The toolchain pins.*

- `toolchain go1.27.5` in [go-web-proxy/go.mod](../go-web-proxy/go.mod) honours itself: a `go` older than the pin fetches and runs it, on your laptop and on both runners. A newer local `go` builds as itself, and the dev scripts set no `GOTOOLCHAIN`.
- `nodejs` in [`.tool-versions`](../.tool-versions) is read by `actions/setup-node` through `node-version-file`.
- Runner labels pin the OS version, not the toolchain. Without these two pins the project is green locally and red in CI by default.

*The Trivy pin.* A newer Trivy can fail the same image through its own detection logic alone, so the scanner is pinned like a toolchain. The pin lives in places that move together:

- `TRIVY_IMAGE` near the top of [scripts/dev.sh](../scripts/dev.sh);
- `$TrivyImage` in [scripts/dev.ps1](../scripts/dev.ps1);
- both trivy-action `version:` inputs in [`tag.yml`](../.github/workflows/tag.yml), with a `v` prefix. Dependabot bumps the trivy-action SHA but never its `version:` input.

To bump Trivy:

1. Pick a release from [aquasecurity/trivy](https://github.com/aquasecurity/trivy/releases).
2. Run `docker buildx imagetools inspect aquasec/trivy:<version>` and take the top-level `Digest:`. That is the multi-arch index; a per-platform digest would pin a single architecture.
3. Update all of the places above.
4. Check that `git grep -n '<old version>' -- scripts .github docs` returns nothing.
5. Re-run `./scripts/dev.sh scan`.

`tests/build/workflows.test.ts` fails while the places differ.

The dev scripts always run the pinned container. A `trivy` on PATH is deliberately not used: it cannot be pinned, and the CI runners have none.

---

## Re-running a release

If the workflow fails partway (a transient Trivy database download error, for example), re-run the failed jobs. Do not delete and re-push the tag:

```bash
gh run rerun <run-id> --failed
```

- The release step is idempotent: it leaves an existing Release alone.
- The `concurrency:` group is keyed on the tag, so re-runs happen one at a time.

**An untagged image after a failed run is harmless.** `image` pushes by digest only, so a run that fails before `publish` leaves an untagged image in GHCR that no tag and no Release points at. Leave it.

> Do **not** bulk-delete untagged versions under *Packages -> versions*. The per-platform and attestation manifests of every published multi-arch image are listed there as untagged too, and deleting one breaks the tagged image that references it.

**If `publish` itself fails partway** (a registry error), `gh run rerun <run-id> --failed` re-runs it. Pointing a tag at the same digest again is idempotent.

**Re-run an older tag's `publish` only if no newer release has published since.** It moves `<major>` and `<major>.<minor>` as well, and `latest` when that tag was the highest release at the time its `plan` ran.

---

## Rollback

There is no in-place rollback. The container image, the Release assets and the Pages site are immutable artifacts of the tag that produced them.

To revert:

1. Identify the last known-good release (for example `v3.3.0`).
2. On `main`, revert the offending commits through a PR and merge.
3. Tag the next patch (for example `v3.4.1`) and push.
4. The `:latest` tag in GHCR moves to `3.4.1`. Older immutable tags remain available for anyone pinned to a specific version.

Do **not** retag an existing version. Image consumers cache by digest, so retagging is invisible to anyone who has already pulled.

---

## Troubleshooting

### The run does not start, or `plan` fails

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| The workflow does not fire at all | The tag does not match `v*`, or `tag.yml` is not on the default branch yet. | Workflows must be merged to `main` before they can be relied on. Check the tag name. |
| Every job fails at *Set up job* with `all actions must be pinned to a full-length commit SHA` | The workflow uses an action by tag (`@v4`), which the organisation refuses. | Pin it by commit SHA with its `# <tag>` comment: see [Keeping the workflow pins current](#keeping-the-workflow-pins-current). `tests/build/workflows.test.ts` fails on the same file locally. |
| `plan` fails with `the tag must be vX.Y.Z` | A pre-release (`v3.5.0-rc.1`) or malformed (`v3.5`) tag. Nothing was built. | Delete the tag (`git push origin :refs/tags/<tag>`, `git tag -d <tag>`) and push a `vX.Y.Z` tag. |
| `plan` fails with `BUILD_TARGETS must be a non-empty JSON array` | The repo variable is malformed. | `gh variable set BUILD_TARGETS --body '[{"os":"linux","arch":"amd64"}]'`. Mind the quoting. |

### `gates` fails

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| The npm audit gate fails (`FATAL:` lines in `scan.log`) | A transitive npm dependency has a new fixable HIGH or CRITICAL advisory: a release outside its range exists. Unfixable ones only print `WARN unfixable`. | `npm update <pkg>` for an in-range fix. Otherwise bump the direct dependency or add an `overrides` entry. Never `npm audit fix --force`. Re-run `./scripts/dev.sh scan`, commit and tag again. |
| `govulncheck` fails | A new Go standard-library or module vulnerability affects `go-web-proxy/`. | Update [go-web-proxy/go.mod](../go-web-proxy/go.mod) (often just `go get -u` on the affected module) and tag again. |
| It fails only on `windows-2025` | Usually a path or shell difference between the two dev scripts. | Reproduce with `./scripts/dev.ps1 all cov scan`. The two scripts must stay behaviourally identical. |
| It passes locally but fails in CI on a Go build | The runner's preinstalled Go is older than yours, and the toolchain pin is missing or not honoured. | Check that `toolchain` is present in [go-web-proxy/go.mod](../go-web-proxy/go.mod). Never invoke a Go tool as `go run pkg@version`: that runs outside the module and ignores the pin. |

### `image` or `publish` fails

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `image` fails on a `Trivy gate (<platform>)` step | The runtime image is `FROM scratch`, so there is no OS base to patch. A finding means a statically linked Go module or a bundled asset. The step name says which platform; nothing was tagged. | Update [go-web-proxy/go.mod](../go-web-proxy/go.mod), or the npm dependency behind the bundled asset. If the toolchain itself is implicated, bump the builder-stage `FROM` tag and digest in [docker/Dockerfile](../docker/Dockerfile). |
| `image` fails on *Resolve per-platform digests* | `PLATFORMS` lists a platform that has no matching Trivy step, or the reverse. | Add or drop a `Trivy gate (<platform>)` step and its entry in `SCANNED` beside it. |
| `publish` fails with `<tag> resolves to ..., not the scanned ...` | Something other than this run's `imagetools create` wrote the tag: a hand-pushed tag, or an index rewrite (an `--annotation` added to the create). Concurrent tag runs are not the cause: `publish`'s concurrency group runs them one at a time. | Compare `docker buildx imagetools inspect <tag>` with the digest in the run's *Record the scanned digest* step. Re-run `publish` only if this is the newest release. |
| `publish` fails with `<platform> serves /SolaceMsgUtility/index.html ..., the Release's index.html is ...` | The image's build (the `pwa-builder` stage of `docker/Dockerfile`) and `dev.sh build` in `binaries` produced different bytes. | See [When the image and the Release differ](#when-the-image-and-the-release-differ). |
| `publish` is *Canceled* while waiting | Three or more tags were pushed at once. GitHub keeps one pending job per concurrency group and cancels the older one. | Re-run that run's failed jobs, then re-run the newest release's `publish` so `latest` ends on the newest. |
| `image` or `publish` fails with `denied: permission_denied` | The tag was pushed to a fork, or `packages: write` is missing from the repo settings. | Push tags on `SolaceLabs/solace-msg-utility`. Check that *Settings -> Actions -> Workflow permissions* lets `GITHUB_TOKEN` write packages. |
| The first GHCR push creates a **private** package | GHCR makes new packages private. | A one-time setting: *Packages -> the package -> Package settings -> Change visibility*. |

#### When the image and the Release differ

The usual causes are a different Node or dependency version, or a build input the Dockerfile does not copy. To find the difference:

1. Run `./scripts/dev.sh build image` locally.
2. Copy `/SolaceMsgUtility/index.html` out of the image (`docker create`, then `docker cp`).
3. Compare it with `dist/index.html`.
4. Bring the two builds back in line and tag again.

### `pages` fails, or the site is wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `pages` fails on `Check out dist branch` with `Remote branch dist not found` | The `dist` branch has not been created yet. | Create it once with the vendor files and `.nojekyll` committed, and push: `git push -u origin dist`. See the one-time setup under [Pages deploy](#pages-deploy). |
| `pages` fails on `git push` with `Permission to ... denied` | The repo settings restrict `GITHUB_TOKEN` to read-only. | *Settings -> Actions -> General -> Workflow permissions: Read and write permissions*. The job already declares `contents: write`. |
| Pages serves the new HTML but the SDK fails to load (404 on `solclient.js`) | The vendor file is missing from the `dist` branch. | Switch to the `dist` branch locally, commit `solclient.js` (and `jszip.min.js`), and push. |

### Version and local problems

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| The gateway reports `dev`, not the tag | The `-ldflags` injection did not reach the build. It is a linker flag: when it goes missing the binary reports its compiled-in default and the build stays green. | Check `-X main.version=` in [scripts/dev.sh](../scripts/dev.sh) and the `APP_VERSION` build-arg in [docker/Dockerfile](../docker/Dockerfile). |
| `git describe` returns a bare SHA locally | A shallow clone, or a fetch without `--tags`. | `git fetch --tags`. The release path never depends on it: CI exports `VERSION` from the tag ref. |
| `dev.sh scan` skips the image half locally | Docker is absent or runs Windows containers. A Linux image cannot be built or scanned there. | Expected. The same rule applies on the `windows-2025` runner, and the ubuntu leg still enforces it. |

---

## Quick reference

```bash
# 1. Land the work on main (no version bump commit)
git checkout main && git pull --ff-only

# 2. Sweep on a clean checkout
./scripts/dev.sh full
./dist/go-web-proxy-linux-amd64 --version   # must equal git describe

# 3. Tag -- this is the whole release
git tag -a v3.4.0 -m "Release 3.4.0"
git push origin v3.4.0

# 4. Watch
gh run watch
```
