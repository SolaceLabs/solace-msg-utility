# Graph Report - msg-utility  (2026-12-23)

## Corpus Check
- 473 files · ~929,102 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 11 file(s) not represented in the graph (top: (none) 8, .dockerignore 1, .pptx 1)

## Summary
- 7171 nodes · 20649 edges · 263 communities (220 shown, 43 thin omitted)
- Extraction: 86% EXTRACTED · 14% INFERRED · 0% AMBIGUOUS · INFERRED: 2854 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `dd861282`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- connid.test.ts
- createManagedPanel
- tls_test.go
- relay_test.go
- semp-client Test Suite
- Architecture
- connections/module.test.ts
- core event-bus
- queue-monitor/service.ts
- panel.ts
- queue-monitor/module.ts
- settings.ts
- Testing Requirements
- QueueBrowserModule (priority 30)
- Queue Browser Screenshot
- access_test.go
- utils.ts
- scripts
- store
- html_renderer.py
- Git Workflow & Release Process
- module-registry-plugin.mjs
- gateway/index.ts
- detail-view.ts
- file-kind.ts
- pages_test.go
- fileutil.go
- e2e.mjs
- e2e-lib.mjs
- check-bundles.mjs
- ProvisionedConnectionCard
- managed-profile.ts
- backup.ts
- backup/module.test.ts
- createUiEvents
- createGateway
- sdt.ts
- dist/js/solclient.js (Solace JS SDK)
- log/slog.Logger
- boot.managed.ts
- writer_test.go
- net/http.ResponseWriter
- time.Time
- writer
- router.ts
- permissions
- ui.selectMessage
- openBackup
- newFakeClock
- authPages
- build.py
- queue-discovery index.html
- poller.test.ts
- with
- demo-flow.test.ts
- tests variants
- ui-modal.ts
- tls.ts
- go_pkg_strings
- quietLogger
- queue-discovery module
- with
- Direct demo (`demo.html`)
- connRec
- Managed Variant (RBAC)
- store_test.go
- samples.test.ts
- runDirectChecks
- user-management/module.ts
- managed.go
- dev.sh
- compilerOptions
- analyze
- managedRequest
- SEMP v2 Paged Discovery (core library)
- gateway
- Gateway Settings
- broker-hosts.test.ts
- .ServeHTTP
- createQueuePicker
- DOM Template System
- Cross-Module Event Flow
- queue-copy/module.ts
- Kernel Test Suite
- ManagedResult
- Solace Client Service
- pptx_renderer.py
- User Guide
- contract.test.ts
- defaultConfig
- recordingResponseWriter
- seed.ts
- makeSolaceMessage
- manual-to-md.mjs
- throttle.ts
- testing.T
- sempContext Test Suite
- dev.ps1
- Features
- Contributing
- Deployment Guide
- package.json
- Blob URL deferred revoke
- SEMP v1 XML response parsing
- required
- dest-provisioned.test.ts
- createSolaceMessage
- broker/store.ts
- gateway
- gateway/types.ts
- queue-subscription-explorer ui
- connid.ts
- notification-center/index.ts
- <!-- @module-templates --> marker
- developer-guide.md
- managed-panel.test.ts
- proxy.go (handlers)
- tls.go (server cert + trust pool)
- server.test.ts
- variants.test.ts
- configfile_test.go
- createPages
- queue-monitor/module.test.ts
- browser
- routes.test.ts
- mock-broker/fixtures.ts
- queue-monitor/service.test.ts
- main_test.go
- tests core/event-bus
- tests core/hosted
- tests core/logger
- vitest
- Setup
- solace-message-utility (package)
- ui.openSslModal
- queue-browser service-events Test Suite
- audit_test.go
- User Guide
- managedEnv
- prefs.test.ts
- Connections
- queue-discovery module.ts
- project
- setup.sh
- github.com/solace/go-web-proxy
- vite-env.d.ts
- verifyViaSempV1
- queue-browser ui-forward tests
- queue-discovery ui tests
- parse.ts
- spec.py
- queue-discovery service.ts
- go_pkg_slices
- updates
- vite-build.mjs
- smf_test.go
- queue-discovery ui.js
- ConnectionsModule Test Suite
- vite.config.ts
- proxy_test.go
- connections module.ts
- Queue Browser
- context.Context
- Provisioned Mode
- Provisioned connections
- configfile.go
- code:ts (for await (const page of createSempDiscovery(sempCtx).fetchV)
- backup/service.test.ts
- ReadingLine
- go_pkg_net_http
- createSlideChoice
- tls.go
- Code Standards
- contract_test.go
- Administration
- Backup & Restore
- Queue Copy
- required
- provisioned
- runChecks
- gateway
- Certificates
- env
- User Mgmt.
- compose.ts
- Queue Copy: Verify Flow & Broker Bug Workaround
- Queue Browser Internal Architecture
- System Overview
- detail.test.ts
- CSS Organization
- Module Isolation
- jobs
- parse.ts
- issueCert
- re
- SEMP v1 Pagination (Queue Subscription Explorer)
- tls-certificates/service.ts
- totp.go
- run
- makeSdkMessage
- detail.ts
- session
- ManagedPanel
- connection-management/service.ts
- Certificates from the console
- sealer
- server/semp-v1.ts
- connection-management/module.test.ts
- direct
- gateway
- release
- steps
- userRec
- binaries
- tag.yml
- publish
- required
- docker-compose.e2e.yaml
- environment
- image
- Features of Solace Message Utility by customer problem
- setup
- Security questions about Solace Message Utility
- Prerequisites and limits of Solace Message Utility
- Two-factor sign-in
- License and distribution of Solace Message Utility
- Configure
- Testing
- auditor
- backupService
- deck.js
- main.ts
- How the tests are organized
- createUserMgmtService
- Choosing a mode for a customer
- createSessions
- rename-access.ts
- createConnTabs
- Security model
- .ServeHTTP
- Sales decks
- Solace terms used with Solace Message Utility
- VpnSwitchMode
- What Solace Message Utility does, and for whom
- Running the two offline demos
- password_test.go
- The three modes of Solace Message Utility
- pitch-customer-3min.json
- pitch-field-3min.json
- Troubleshooting
- Pending
- .setSchedule
- settingsChanges
- freshTotp
- tls.go
- npm-audit-gate.mjs
- AdminSessionHandlers
- Writing the Manual
- createManagedService
- auditMissing

## God Nodes (most connected - your core abstractions)
1. `newManagedEnv()` - 187 edges
2. `expect()` - 173 edges
3. `vitest` - 147 edges
4. `store` - 109 edges
5. `quietLogger()` - 101 edges
6. `loadModuleDOM()` - 77 edges
7. `AppContext` - 75 edges
8. `required()` - 72 edges
9. `writeFile()` - 71 edges
10. `managedHandler` - 69 edges

## Surprising Connections (you probably didn't know these)
- `AppContext (Dependency Injection)` --references--> `AppContext`  [INFERRED]
  docs/developer-guide.md → src/core/types.ts
- `A chapter` --references--> `chapterMarkdown()`  [INFERRED]
  docs/developer-guide.md → scripts/manual-to-md.mjs
- `File Organization` --references--> `AppContext`  [INFERRED]
  docs/developer-guide.md → src/core/types.ts
- `Linting` --references--> `confirmDialog()`  [INFERRED]
  docs/developer-guide.md → src/core/components/confirm-dialog/index.ts
- `A lost phone` --references--> `key()`  [INFERRED]
  docs/provisioned-mode.md → src/mock-broker/broker/store.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Kernel module installation pipeline** — src_core_kernel_start, src_core_kernel_installmodule, src_core_types_appcontext, src_core_types_pwamodule, src_core_types_registeredmodule [EXTRACTED 0.95]
- **Dual-path queue verification (SEMP vs QueueBrowser fallback)** — queue_copy_verifySource, queue_copy_verifyViaSempV1, queue_copy_verifyViaQueueBrowserAccumulate, queue_copy_normalizeAccessType [EXTRACTED 0.95]
- **SEMP path-only fetch pattern (URL assembled by closure)** — src_core_services_semp_client_createservicesemp, src_core_kernel_sempfetch, src_core_connections_types_sempcontext, src_core_services_semp_discovery_extractnextpath [EXTRACTED 0.95]
- **Containerised gateway: distroless image + named volume + proxy paths** — readme_containerGateway, docker_docker_compose, deploymentdoc_scratchDistroless, deploymentdoc_proxyPathScheme, deploymentdoc_selfSignedCert [EXTRACTED 1.00]
- **Two independent broker connections (Solace client + SEMP REST) sharing one host** — readme_dualConnection, connhtml_brokerHost, connmoduletest_bridgingHooks [INFERRED 0.85]
- **Path-only fetch closure invariant (broker-direct URLs cannot reach the wire)** — sempclienttest_pathOnlyClosure, sempdiscoverytest_nextPageUriStripping, kerneltest_hostedSempFetch, deploymentdoc_proxyPathScheme [INFERRED 0.95]

## Communities (263 total, 43 thin omitted)

### Community 0 - "connid.test.ts"
Cohesion: 0.05
Nodes (47): createEmitter(), MockEmitter, createQueueBrowser(), interval(), pump(), MockQueueBrowser, AuthenticationScheme, LogLevel (+39 more)

### Community 1 - "createManagedPanel"
Cohesion: 0.06
Nodes (57): managedErrorMessage(), isSessionEnded(), ConnectOutcome, ConnectPart, connectProvisioned(), failure(), gatewayCodeOf(), outcomeDetails() (+49 more)

### Community 2 - "tls_test.go"
Cohesion: 0.04
Nodes (117): TestAudit_ReopenFailureLosesTheRecordLoudly(), newLive(), TestLive_ApplyCarriesSkipVerifyIntoTheTrustHolder(), TestLive_ApplyCarriesStandardRootsIntoTheTrustHolder(), TestRecoverPanics_LetsAbortHandlerThrough(), go-web-proxy main (gateway entrypoint), TestBuildManagedRoutes_UnreadableScheduleIsReturned(), TestNewManagedRouting_AuditLogErrorIsReturned() (+109 more)

### Community 3 - "relay_test.go"
Cohesion: 0.07
Nodes (59): TestSecret_OnlyJSONCarriesIt(), errReader, fakeBroker, TestBuildManagedRoutes_GatesByMode(), TestBuildManagedRoutes_RemembersEveryStoreFile(), rawExchange(), shortBodyDeadline(), TestDecodeJSON_WaitsForTheBodyOnlyUntilTheDeadline() (+51 more)

### Community 4 - "semp-client Test Suite"
Cohesion: 0.14
Nodes (5): queue-subscription-explorer service Test Suite, makeHooks (test helper), semp-client Test Suite, allPages async generator drain helper, semp-discovery Test Suite

### Community 5 - "Architecture"
Cohesion: 0.10
Nodes (8): Architecture, code:block10 (Solace Broker), code:block6 (Kernel), code:ts (import { logger } from '../../core/logger';), Data Flow: Message Lifecycle, Dependency Injection, Logging, Technology Decisions

### Community 6 - "connections/module.test.ts"
Cohesion: 0.06
Nodes (13): DEFAULT_CONNECT_TIMEOUT_MS, ConnectionConfig, ConnectionCredentials, config, ui, flushAsync(), pickVpn(), src() (+5 more)

### Community 7 - "core event-bus"
Cohesion: 0.08
Nodes (30): core event-bus, core solace-publisher service, loadModuleDOM helper, resetQueueBrowserState helper, queue-copy module, queue-discovery module, queue-subscription-explorer module, queue-copy service-copy (+22 more)

### Community 8 - "queue-monitor/service.ts"
Cohesion: 0.10
Nodes (27): visibleQueueRows(), PAGE_DELAY_MS, SempListBody, SempRow, subscriptionRows(), SUBSCRIPTIONS_PAGE_SIZE, subscriptionsRpc(), fetchSempV1Pages() (+19 more)

### Community 9 - "panel.ts"
Cohesion: 0.11
Nodes (38): authenticatorSection(), rebuild(), refresh(), managedSections(), mine(), refresh(), button(), connectionReference() (+30 more)

### Community 10 - "queue-monitor/module.ts"
Cohesion: 0.09
Nodes (44): escapeHtml(), prop(), columnsPopHtml(), KIND_OF, log, rowKey(), bodyHtml(), cellHtml() (+36 more)

### Community 11 - "settings.ts"
Cohesion: 0.09
Nodes (27): allowListAdmits(), cidrList(), clone(), connModesProblem(), createSettings(), diskRefusal(), DEFAULTS, fileDefaults() (+19 more)

### Community 12 - "Testing Requirements"
Cohesion: 0.12
Nodes (16): code:block3 (src/core/services/solace-client.ts), code:ts (import { describe, it, expect, vi, beforeEach } from 'vitest), code:ts (// Weak — only proves "no crash"), code:ts (// Avoid — manual restoration is skipped on failure, leaks i), code:bash (npm test              # Full run (23 files, ~16s)), Coverage Threshold, Cross-Module Integration Tests, Defensive-Guard Tests (+8 more)

### Community 13 - "QueueBrowserModule (priority 30)"
Cohesion: 0.14
Nodes (27): BusEvent app:message-delete, BusEvent app:state-change, BusEvent browser:available, BusEvent browser:browse-queue, BusEvent client:connected, BusEvent client:disconnected, BusEvent config:max-messages-changed, BusEvent connection:check-connection (+19 more)

### Community 14 - "Queue Browser Screenshot"
Cohesion: 0.15
Nodes (13): App Header (solace Msg Utility / Queue Browser title), Content Preview (JSON payload viewer with copy button), Details Header Fields (Message ID, Destination + TOPIC badge, Repl Grp Msg Id), Message Details Panel (BINARY badge, Show Raw Content), Message Properties chips (Delivery Mode, Sender Id), Message Table (Message ID, Date, Size, Actions, row selection, highlighted row), QB Session Panel (Queue Name input, Bind, Bound Queues picker, Unbind), Queue Header (vpn::queue, READ-ONLY badge, filter, Total/Displayed/Selected counts, Download Content / Download Full / Forward) (+5 more)

### Community 15 - "access_test.go"
Cohesion: 0.11
Nodes (34): clientACL(), clientIP(), normalizeAddr(), prefixContains(), aclChain(), prefixes(), rawStatusLine(), TestClientACL_Allowed() (+26 more)

### Community 16 - "utils.ts"
Cohesion: 0.03
Nodes (97): coerceConnConfig(), CONN_MODE_VALUES, CONN_MODES_VALUES, ConnDeploymentConfig, ConnMode, ConnModes, DEFAULT_CONN_CONFIG, DeploymentConfig (+89 more)

### Community 17 - "scripts"
Cohesion: 0.08
Nodes (24): scripts, audit:gate, build, build:admin, build:all, build:demo, build:no-payload, build:no-queue-copy (+16 more)

### Community 18 - "store"
Cohesion: 0.07
Nodes (37): mergeByName(), sessionEnders(), TestBackup_DiffMergeAndSessionEnders(), brokerTarget, connRef, TestContract_Validation(), importInvalidError, importStaged (+29 more)

### Community 19 - "html_renderer.py"
Cohesion: 0.13
Nodes (35): art(), _body_fit(), _card_geometry(), _common(), esc(), fit_px(), fit_size(), _font() (+27 more)

### Community 20 - "Git Workflow & Release Process"
Cohesion: 0.08
Nodes (24): 1. Bump `package.json`, 2. Tag the release commit, 3. Publish the GitHub Release, code:bash (npm ci), code:bash (git checkout -b release/3.4.0), code:bash (git checkout main), code:bash (gh release create v3.4.0 \), code:bash (gh run watch) (+16 more)

### Community 21 - "module-registry-plugin.mjs"
Cohesion: 0.12
Nodes (26): Vendor scripts, activeModuleEntries(), activeModuleIds(), extractModuleEntries(), extractModuleIds(), inlineFigures(), MODULE_BASE_MARKER, MODULE_HELP_MARKER (+18 more)

### Community 22 - "gateway/index.ts"
Cohesion: 0.06
Nodes (37): BACKUP_ITER, BackupDeps, BackupsState, ConnRef, route(), DEMO_GATEWAY_MARKER, EnrolResult, GatewaySnapshot (+29 more)

### Community 23 - "detail-view.ts"
Cohesion: 0.18
Nodes (25): averageOf(), box(), connectedSince(), consumersHtml(), DELTA_FIELDS, DeltaField, detailHtml(), figure() (+17 more)

### Community 24 - "file-kind.ts"
Cohesion: 0.11
Nodes (27): detectKind(), FileKind, FTYP_BRANDS, has(), imageSize(), JPEG_SOF, jpegSize(), kind() (+19 more)

### Community 25 - "pages_test.go"
Cohesion: 0.09
Nodes (88): newClientWatch(), beginEnrol(), codeForm(), confirmForm(), cookieEnded(), expectPage(), expectRedirect(), holdTurn() (+80 more)

### Community 26 - "fileutil.go"
Cohesion: 0.10
Nodes (19): checkJournalName(), journalTargetNames(), parseTxn(), recoverDir(), restoreFiles(), sweepLeftovers(), sweepLeftoversOf(), syncDir() (+11 more)

### Community 27 - "e2e.mjs"
Cohesion: 0.05
Nodes (44): aliasLookup(), askLine(), askSecret(), broker, brokerSecrets, checkedAlias(), closers, collectDetails() (+36 more)

### Community 28 - "e2e-lib.mjs"
Cohesion: 0.06
Nodes (54): RFC-5280, RFC-6238, APP_CONNECT_TIMEOUT_MS, AUDIT_FIELDS, AUDIT_REQUIRED, bitString(), BROKER_FIELDS, certificate() (+46 more)

### Community 29 - "check-bundles.mjs"
Cohesion: 0.08
Nodes (29): RFC-2606, ADMIN_BUNDLE, ALLOWED_HOSTS, BUNDLE_CSP, checkBundles(), DEMO_BUNDLE, DEMO_FORBIDDEN, DEMO_MARKERS (+21 more)

### Community 31 - "managed-profile.ts"
Cohesion: 0.04
Nodes (43): CardCommonDeps, CardPart, ConnectingCardDeps, createProvisionedConnectionCard(), populateVpns(), render(), setStatus(), fillSelect() (+35 more)

### Community 32 - "backup.ts"
Cohesion: 0.05
Nodes (88): BackupKey, BackupProblem, BackupSchedule, Basis, canonConn(), canonRows(), canonUser(), concat() (+80 more)

### Community 33 - "backup/module.test.ts"
Cohesion: 0.14
Nodes (23): ADMIN, answer(), choose(), click(), downloadMock, el(), flush(), hidden() (+15 more)

### Community 34 - "createUiEvents"
Cohesion: 0.15
Nodes (8): createUiEvents(), applyFilters(), confirmDelete(), handleBulkDelete(), handleDelete(), prefillDateInputMidnight(), reportDelete(), makeUiEvents()

### Community 35 - "createGateway"
Cohesion: 0.07
Nodes (41): clock(), acceptedStep(), base32(), frac32(), groupSecret(), HASH_RULE, hashRecovery(), isTwoFactorMode() (+33 more)

### Community 36 - "sdt.ts"
Cohesion: 0.12
Nodes (25): attachmentBytes(), AttachmentPayload, binaryPayload(), bytesToBase64(), classifyAttachment(), contentFileName(), PayloadFileSource, TEXT_TYPE_EXT (+17 more)

### Community 38 - "log/slog.Logger"
Cohesion: 0.07
Nodes (23): adminHandler, configSource, newDialer(), dialer, live, liveSettings, recoverPanics(), buildManagedRoutes() (+15 more)

### Community 39 - "boot.managed.ts"
Cohesion: 0.08
Nodes (30): boot(), boot(), navigate(), reset(), save(), clearSnapshot(), DemoSnapshot, PANEL_SEEN_KEY (+22 more)

### Community 40 - "writer_test.go"
Cohesion: 0.15
Nodes (27): wfix, classifyStoreError(), newStaleBasis(), newWFix(), recoverValue(), TestClassifyStoreError_OneMappingForEveryHandler(), TestTxn_StagingAPathTwiceKeepsTheLast(), TestWriter_ACrashPublishesNothing() (+19 more)

### Community 41 - "net/http.ResponseWriter"
Cohesion: 0.12
Nodes (19): auditCall, auditPre, auditWrote, bodyDeadline(), decodeJSON(), decodeJSONLimit(), fixedAction(), newManagedHandler() (+11 more)

### Community 42 - "time.Time"
Cohesion: 0.12
Nodes (16): bucket, clientWatch, newRateWindow(), failures, fakeAfter, gatedWriter, lockedClock, loginLimits (+8 more)

### Community 43 - "writer"
Cohesion: 0.11
Nodes (7): changedOnDiskError, checksums, clientGoneError, refusalError, staleError, writeFailedError, writer

### Community 44 - "router.ts"
Cohesion: 0.05
Nodes (56): DialResponse, TwoFactorMode, BackupDoc, deleteSchedule(), ConnIdsDump, RELAY_PREFIX, createRouter(), adminOnly() (+48 more)

### Community 45 - "permissions"
Cohesion: 0.06
Nodes (38): jobs, sca_scan, update_manifest, name, on, pull_request, push, permissions (+30 more)

### Community 46 - "ui.selectMessage"
Cohesion: 0.33
Nodes (6): createServiceEvents, ui.getFullMessageJson, initDetails (ui-details), onBrowserUp handler, onMessage handler, ui.selectMessage

### Community 47 - "openBackup"
Cohesion: 0.12
Nodes (33): newBackupKey(), openBackup(), sealBackup(), envelope(), mustSealer(), reseal(), sampleBackup(), sealed() (+25 more)

### Community 48 - "newFakeClock"
Cohesion: 0.14
Nodes (42): TestSessions_DialledAtKeepsTheFirstDial(), fakeClock, fixed(), newSessions(), newFakeClock(), newTestTickets(), TestSessionCookie_FlagsAndRequestLookup(), TestSessions_AbsoluteExpiry() (+34 more)

### Community 49 - "authPages"
Cohesion: 0.11
Nodes (25): clientOf(), activeSession, auditFor(), signedInMsg(), auditEntry, authPages, clientLogger(), clientString() (+17 more)

### Community 50 - "build.py"
Cohesion: 0.12
Nodes (16): cover(), walk(), gradient(), logos(), path_d(), shapes(), toolkit(), chromium() (+8 more)

### Community 52 - "poller.test.ts"
Cohesion: 0.12
Nodes (16): createPoller(), abortInFlight(), cancelTimer(), onTimer(), poll(), failed(), settled(), setState() (+8 more)

### Community 53 - "with"
Cohesion: 0.06
Nodes (32): NO_COLOR, env, name, runs-on, steps, strategy, jobs, gates (+24 more)

### Community 54 - "demo-flow.test.ts"
Cohesion: 0.04
Nodes (84): AdminLoginModule, BackupModule, GatewaySettingsModule, GatewaySettingsOptions, EXPIRY_WARN_DAYS, expiryMark(), fillDetails(), markElement() (+76 more)

### Community 56 - "ui-modal.ts"
Cohesion: 0.04
Nodes (56): Solace mock, cloneMessage(), createSolacePublisher(), ackListener(), dispose(), rejectAllPending(), rejectListener(), send() (+48 more)

### Community 57 - "tls.ts"
Cohesion: 0.08
Nodes (42): Session, certInfo(), clone(), createTls(), addTrust(), check(), get(), pair() (+34 more)

### Community 58 - "go_pkg_strings"
Cohesion: 0.05
Nodes (28): boolEnv(), fileSum, ownershipHint(), main(), parseStrictBool(), printVersionIfRequested(), serve(), TestPrintVersionIfRequested() (+20 more)

### Community 59 - "quietLogger"
Cohesion: 0.04
Nodes (106): backupFixtureFrom(), newBackupFixture(), slicesIndexUser(), TestBackup_ScheduleProblem(), TestBackup_SessionEndersNameTwoFactorChanges(), TestBackupService_ConcurrentSavesLeaveDiskAndMemoryEqual(), TestBackupService_DirProblem(), TestBackupService_ExportAndImportRoundTripTwoFactor() (+98 more)

### Community 60 - "queue-discovery module"
Cohesion: 0.29
Nodes (8): queue-copy ui, queue-copy ui-modal, queue-discovery module, queue-discovery service, queue-discovery ui, queue-subscription-explorer module, queue-subscription-explorer ui, tests core/dom

### Community 61 - "with"
Cohesion: 0.06
Nodes (33): with, build-args, cache, cache-from, cache-to, context, exit-code, fetch-depth (+25 more)

### Community 62 - "Direct demo (`demo.html`)"
Cohesion: 0.12
Nodes (17): Connecting, Contents, Demo accounts, Demo controls, Demo controls, Demos, Direct demo (`demo.html`), How it differs from a real gateway (+9 more)

### Community 63 - "connRec"
Cohesion: 0.10
Nodes (18): connName(), clientRec, connIDs, connRec, connRename, connsDoc, flexStr, formerName (+10 more)

### Community 64 - "Managed Variant (RBAC)"
Cohesion: 0.25
Nodes (8): Admin modules + the Go store, Build-time flag, Credential transform (posture only — algorithm is code-only), Discovery filtering + queue-browser guardrails (zero changes to those modules), Kernel gating, managed-connections (the bridge), Managed Variant (RBAC), RBAC state + matchers

### Community 65 - "store_test.go"
Cohesion: 0.05
Nodes (114): Writing to the store, TestBackupAPI_ImportBasis(), TestBackupAPI_ImportWriteFailures(), TestBackupService_MissingKeyBesideAScheduleRefusesToStart(), addAccessUsers(), connNo(), countConnIDs(), renameBody() (+106 more)

### Community 66 - "samples.test.ts"
Cohesion: 0.27
Nodes (8): getQueue(), QUEUE_STATE, bytesOf(), enums, sample(), payloads(), sempCtx, spooled()

### Community 67 - "runDirectChecks"
Cohesion: 0.19
Nodes (17): basic(), bcheck(), bindInQueueBrowser(), bindQueue(), check(), closeOpened(), directSempPath(), drain() (+9 more)

### Community 68 - "user-management/module.ts"
Cohesion: 0.05
Nodes (57): filterSempFetch(), isListedVpn(), rowField(), SempFetch, AccessExplanation, AccessLevel, ALWAYS_VISIBLE, canForward() (+49 more)

### Community 69 - "managed.go"
Cohesion: 0.09
Nodes (30): Gateway contract cases, apiError, auditWriter, bodyRev, clientJSON, clientSeenJSON, connJSON, connListJSON (+22 more)

### Community 70 - "dev.sh"
Cohesion: 0.15
Nodes (35): APP_VERSION, c(), ensure_deps(), expand(), finish(), go_test(), has_linux_docker(), host_arch() (+27 more)

### Community 71 - "compilerOptions"
Cohesion: 0.08
Nodes (24): compilerOptions, allowJs, baseUrl, checkJs, esModuleInterop, module, moduleResolution, outDir (+16 more)

### Community 72 - "analyze"
Cohesion: 0.07
Nodes (28): name, permissions, runs-on, steps, strategy, build-mode, language, jobs (+20 more)

### Community 73 - "managedRequest"
Cohesion: 0.14
Nodes (5): exchange(), managedRequest(), createBackupService(), createSettingsService(), createTlsService()

### Community 74 - "SEMP v2 Paged Discovery (core library)"
Cohesion: 0.33
Nodes (6): code:ts (// src/core/services/semp-discovery.ts), code:block12 (while (url) {), Consumers — the `QueueSource` seam, Mock service, SEMP v2 Paged Discovery (core library), Service contract

### Community 75 - "gateway"
Cohesion: 0.08
Nodes (25): file, LOG_LEVEL, SMU_ADMIN_PASSWORD_FILE, SMU_CONN_MODES, cap_drop, environment, image, ports (+17 more)

### Community 76 - "Gateway Settings"
Cohesion: 0.09
Nodes (22): A number the page cannot read, A value the gateway refuses, Access, An allow list that would lock you out, Audit trail, Broker trust, Connections, Gateway Settings (+14 more)

### Community 77 - "broker-hosts.test.ts"
Cohesion: 0.11
Nodes (18): BROKER_HOSTS_TEXT, BrokerHostsElements, BrokerHostsLocks, BrokerHostsOptions, BrokerHostsText, BrokerHostValues, BrokerType, createBrokerHosts() (+10 more)

### Community 78 - ".ServeHTTP"
Cohesion: 0.14
Nodes (10): openSocket, rateWindow, isWebSocketUpgrade(), newSMFGate(), parseSMFPath(), sameOriginSocket(), smfGate, smfPath (+2 more)

### Community 79 - "createQueuePicker"
Cohesion: 0.13
Nodes (27): createQueuePicker(), applyQueueFilter(), applyVpnFilter(), attachHandlers(), openQueueList(), openVpnList(), chevronSvg(), createDialogDOM() (+19 more)

### Community 80 - "DOM Template System"
Cohesion: 0.29
Nodes (7): Build flavors vs variants, code:block15 (src/modules/<id>/index.html   ← canonical per-module HTML), code:html (<!-- index.html (repo root) — shell only -->), code:block17 (build flow:), code:ts (// src/variants/full.ts — every module the default build shi), DOM Template System, Module registration — variant manifests

### Community 81 - "Cross-Module Event Flow"
Cohesion: 0.40
Nodes (5): code:block4 (Queue Copy                         Connections              ), code:block5 (Any Module                     Kernel                       ), Cross-Module Event Flow, State Change Propagation, VPN-switch handoff (Queue Copy / Queue Browser → Connections)

### Community 82 - "queue-copy/module.ts"
Cohesion: 0.03
Nodes (142): ProvisionedTarget, State, BrokerHosts, SempContext, canOperate(), isQueueVisible(), matchesAny(), Access (+134 more)

### Community 83 - "Kernel Test Suite"
Cohesion: 0.40
Nodes (4): copyToClipboard button feedback test, createMockModule (test helper), setupDOM (test helper), Kernel Test Suite

### Community 84 - "ManagedResult"
Cohesion: 0.12
Nodes (6): ManagedResult, ManagedDialer, ManagedService, ConnMgmtService, SettingsService, UserMgmtService

### Community 86 - "pptx_renderer.py"
Cohesion: 0.10
Nodes (19): bar_chart(), _cover(), _fit_size(), _header(), _ink(), _load(), _picture(), render() (+11 more)

### Community 87 - "User Guide"
Cohesion: 0.11
Nodes (19): Change marks, Choosing the columns, Choosing what is read, Contents, Examples, Filtering the rows, Finding a subscription, Fitting the columns to the window (+11 more)

### Community 88 - "contract.test.ts"
Cohesion: 0.07
Nodes (49): clientUsernameOk(), sempUsernameOk(), connsProblem(), usersProblem(), UpstreamAnswer, range(), BrokerTarget, BROKER_RULE (+41 more)

### Community 89 - "defaultConfig"
Cohesion: 0.10
Nodes (18): Changing the TLS files, auditSettings, config, levelName(), seedConfigFile(), TestLevelName(), TestSeedConfigFile_GoesThroughTheJournal(), TestSeedConfigFile_WriteFailureIsActionable() (+10 more)

### Community 91 - "seed.ts"
Cohesion: 0.08
Nodes (26): ManagedDemo, ManagedPanelDeps, TLS_READ_ONLY_ID, QueueFixture, Gateway, GatewayPages, LOGIN_PATHS, Page (+18 more)

### Community 93 - "manual-to-md.mjs"
Cohesion: 0.32
Nodes (15): BLOCK_TAGS, blocks(), chapterMarkdown(), codeSpan(), DOCS_URL, escapeText(), fenced(), figure() (+7 more)

### Community 94 - "throttle.ts"
Cohesion: 0.11
Nodes (12): createConnectWindow(), createRequestBudget(), createThrottle(), record(), waitOf(), Failures, LoginLimits, retrySeconds() (+4 more)

### Community 95 - "testing.T"
Cohesion: 0.04
Nodes (151): Auditing an action, TestAudit_StuckStdoutDoesNotHoldTheWriterSlot(), auditLog, decodeTo(), expectInvalid(), expectRev(), expectStale(), jsonBody() (+143 more)

### Community 97 - "dev.ps1"
Cohesion: 0.17
Nodes (27): Add-LogText(), Get-HostOs(), Get-Log(), Get-Now(), Install-Deps(), Invoke-GoTest(), Invoke-Logged(), Invoke-TrivyImage() (+19 more)

### Community 98 - "Features"
Cohesion: 0.13
Nodes (15): Connecting to a broker, Connections, Cross-cutting, Documentation, Features, License, Option 1 — Use the hosted version (zero install), Option 2 — Run as a container (one command) (+7 more)

### Community 99 - "Contributing"
Cohesion: 0.17
Nodes (6): Architecture Notes, code:bash (npm install && npm test), Contributing, Development Workflow, Getting Started, Pull Request Checklist

### Community 100 - "Deployment Guide"
Cohesion: 0.08
Nodes (22): 1. Solace JavaScript SDK (`solclient.js`), 2. JSZip (`jszip.min.js`), code:bash (docker run --rm -p 9443:9443 \), code:text (your-server/), code:bash (# Node.js), code:bash (docker pull ghcr.io/solacelabs/solace-msg-utility:latest), Configuration, Containerised Gateway (+14 more)

### Community 101 - "package.json"
Cohesion: 0.07
Nodes (34): NO_CONSOLE, NO_GET_BY_ID, allowScripts, esbuild@0.25.12, dependencies, jszip@3.10.2, solclientjs@10.18.3, devDependencies (+26 more)

### Community 104 - "required"
Cohesion: 0.03
Nodes (78): askReload(), goneMessage(), handleConflict(), STALE_IMPORT_MESSAGE, staleMessage(), confirmDialog(), ConfirmOptions, createGate() (+70 more)

### Community 105 - "dest-provisioned.test.ts"
Cohesion: 0.07
Nodes (31): cardError(), cardStatus(), connectBtn(), connectedWithTarget(), { destSempConnect, destSempDisconnect, destSolConnect, destSolDisconnect }, { destSempHooks, destSolHooks }, DIALER, dialling() (+23 more)

### Community 107 - "broker/store.ts"
Cohesion: 0.06
Nodes (60): PAYLOAD_SAMPLES, PayloadSample, BINARY_SAMPLE, buildMessage(), buildSample(), consume(), CONTENT_TYPES, DESTINATION_FIELDS (+52 more)

### Community 108 - "gateway"
Cohesion: 0.11
Nodes (17): LOG_LEVEL, cap_drop, environment, image, ports, privileged, read_only, restart (+9 more)

### Community 109 - "gateway/types.ts"
Cohesion: 0.07
Nodes (35): anyMatch(), clientHost(), cloneConn(), cloneTotp(), ConnRename, ConnTarget, connView(), createStore() (+27 more)

### Community 111 - "connid.ts"
Cohesion: 0.20
Nodes (6): ConnIdent, connSegment(), copy(), createConnIds(), FormerName, Renamed

### Community 112 - "notification-center/index.ts"
Cohesion: 0.07
Nodes (23): createNotificationCenter(), changed(), defaultStorage(), el(), isEntry(), LEVELS, log, mountNotificationBell() (+15 more)

### Community 113 - "<!-- @module-templates --> marker"
Cohesion: 0.27
Nodes (9): Queue Browser module template, Queue Copy module template, Queue Discovery module template, Queue Subscription Explorer module template, Desktop-only viewport gate, App Shell index.html, <!-- @module-templates --> marker, Sidebar (nav + status footer) (+1 more)

### Community 114 - "developer-guide.md"
Cohesion: 0.25
Nodes (5): Contents, Developer Guide, Project Structure, Testing, README

### Community 115 - "managed-panel.test.ts"
Cohesion: 0.08
Nodes (29): account(), activityMock, brokerChoices(), clickConnect(), connectError(), connectToB1Vpn1(), connectWithSession(), directConnect() (+21 more)

### Community 118 - "server.test.ts"
Cohesion: 0.10
Nodes (35): listQueues(), listVpns(), brokerVpns(), delay(), MOCK_HOST, VPNS, parseConnSegment(), declRefused() (+27 more)

### Community 119 - "variants.test.ts"
Cohesion: 0.11
Nodes (17): QueueCopyModule, QueueMonitorModule, QueueSubscriptionExplorerModule, ACTIVE_MODULES, GATEWAY_ONLY, NEEDS_VENDOR_SCRIPTS, ACTIVE_MODULES, MODULE_ENTRIES (+9 more)

### Community 120 - "configfile_test.go"
Cohesion: 0.10
Nodes (48): configVerifier(), decodeConfigFile(), defaultFileConfig(), encodeConfigFile(), fileConfigFromConfig(), onFailureOrDefault(), prefixStrings(), resolveConfig() (+40 more)

### Community 121 - "createPages"
Cohesion: 0.37
Nodes (16): createPages(), codeField(), field(), frame(), hidden(), hide(), onLinkClick(), open() (+8 more)

### Community 122 - "queue-monitor/module.test.ts"
Cohesion: 0.11
Nodes (19): TargetResult, answer(), autoShown(), baseRows(), bodyText(), check(), count(), el() (+11 more)

### Community 123 - "browser"
Cohesion: 0.12
Nodes (17): cap_drop, command, environment, image, init, ports, privileged, read_only (+9 more)

### Community 124 - "routes.test.ts"
Cohesion: 0.20
Nodes (4): fire(), GLOBALS, pending(), shell

### Community 125 - "mock-broker/fixtures.ts"
Cohesion: 0.07
Nodes (44): FAULT, resetScenario(), scenario, ScenarioState, seedState(), setBrokers(), VpnFixture, RESTART_PAUSE_MS (+36 more)

### Community 126 - "queue-monitor/service.test.ts"
Cohesion: 0.18
Nodes (21): QueueDetail, CLIENTS, clientsXml(), DETAIL_FIELDS, detailReply(), elements(), eventXml(), head() (+13 more)

### Community 127 - "main_test.go"
Cohesion: 0.09
Nodes (48): acceptWatch, envOr(), loadConfig(), newRootHandler(), parseLogLevel(), expectLogged(), gatewayClient(), gatewayDir() (+40 more)

### Community 131 - "vitest"
Cohesion: 0.03
Nodes (147): Circular Dependency Resolution, Event Handling, Integration tests, Module tests, vitest, GateOptions, QueuePicker, createEventBus() (+139 more)

### Community 132 - "Setup"
Cohesion: 0.33
Nodes (6): Build commands, Build internals, Build-time feature flags, Building variants, Maintaining dependencies, Setup

### Community 136 - "audit_test.go"
Cohesion: 0.17
Nodes (25): openAuditor(), fileLines(), newAuditEnv(), TestAudit_AccessEntriesOnlyWhileEnabled(), TestAudit_ALostRecordIsLoggedLoudlyWithItsFields(), TestAudit_CloseFlushesTheQueueAndGivesUpOnAStuckStdout(), TestAudit_ConcurrentRecordsAreWholeLines(), TestAudit_EntryShapeFieldOrderAndTime() (+17 more)

### Community 137 - "User Guide"
Cohesion: 0.12
Nodes (16): Adding a connection, Client (messaging), Conn. Mgmt, Deleting a connection, Editing a connection, Finding a connection, Message VPNs, Passwords (+8 more)

### Community 139 - "prefs.test.ts"
Cohesion: 0.08
Nodes (12): COLUMNS_STORAGE_KEY, createTablePrefs(), defaultStorage(), FIT_STORAGE_KEY, log, TablePrefs, CHOOSABLE_COLUMNS, DEFAULT_COLUMNS (+4 more)

### Community 140 - "Connections"
Cohesion: 0.09
Nodes (22): Advanced Settings, Basic and OAuth2, Client Name Identifier, Connecting SEMP, Connecting the Solace client, Connections, Finding your way around, Max Messages per Queue (+14 more)

### Community 142 - "project"
Cohesion: 0.12
Nodes (16): exclude, paths, exclude, project, id, labels, locator, name (+8 more)

### Community 148 - "verifyViaSempV1"
Cohesion: 0.38
Nodes (7): compareMsgIds, fetchNewestMsgIdViaSempV1, normalizeAccessType, parseSempV1Response, verifySource, verifyViaQueueBrowserAccumulate, verifyViaSempV1

### Community 152 - "spec.py"
Cohesion: 0.16
Nodes (12): deck_names(), _lines(), load(), main(), _read(), SpecError, _strings(), uses_shape() (+4 more)

### Community 154 - "go_pkg_slices"
Cohesion: 0.11
Nodes (22): diffByName(), monthSlot(), nextRun(), sameRecord(), TestBackup_DiffIgnoresRev(), TestBackup_DiffShowsTwoFactor(), TestBackup_NextRun(), TestBackup_ScheduleDocProblem() (+14 more)

### Community 155 - "updates"
Cohesion: 0.12
Nodes (16): update-types, prefix, patterns, actions-minor, docker-images, dependency-name, update-types, interval (+8 more)

### Community 156 - "vite-build.mjs"
Cohesion: 0.17
Nodes (9): argv, child, CUSTOM_FLAGS, env, passthrough, require, viteBin, vitePkg (+1 more)

### Community 157 - "smf_test.go"
Cohesion: 0.09
Nodes (30): fakeAnswer, fakeSMFBroker, newManagedEnvFrom(), newManagedEnvWith(), TestRelay_GoesUnderTheConnectionsURLPath(), TestRelay_UsesTheConnectionsScheme(), sessionFromResponse(), withSession() (+22 more)

### Community 159 - "ConnectionsModule Test Suite"
Cohesion: 0.14
Nodes (4): Connections module HTML template, createTestContext (test helper), ConnectionsModule Test Suite, connections/ui Test Suite

### Community 160 - "vite.config.ts"
Cohesion: 0.08
Nodes (16): moduleRegistryPlugin(), scripts/vite-build.mjs wrapper, TS path aliases (@core, @modules), MOCK_REDIRECTS table, appVersion, contentSecurityPolicy(), DEMO_BOOTS, DemoRedirect (+8 more)

### Community 161 - "proxy_test.go"
Cohesion: 0.06
Nodes (49): hostedHandler, hostedInfo, gateway config struct + loadConfig, root mux (hosted/proxy/pwa routing), accessLog(), appIndexFile(), contextWithTarget(), dropAuthChallenge() (+41 more)

### Community 163 - "Queue Browser"
Cohesion: 0.12
Nodes (16): Binding to a queue, Deleting messages, Download Content, Download Full, Downloading messages, Filtering messages, Forwarding messages, If your page shows no payloads (+8 more)

### Community 164 - "context.Context"
Cohesion: 0.26
Nodes (4): changeUsersBehindTheWriter(), checkRev(), countAdmins(), txn

### Community 165 - "Provisioned Mode"
Cohesion: 0.17
Nodes (12): Administer, Back up and restore, Before you start, Contents, How it works, Provisioned Mode, Security checklist, Start it (+4 more)

### Community 166 - "Provisioned connections"
Cohesion: 0.11
Nodes (18): Changing your password, Connecting to a broker, Disconnecting and signing out, Other messages, Provisioned connections, Refreshing your list, Session Settings, Setting it up (+10 more)

### Community 167 - "configfile.go"
Cohesion: 0.09
Nodes (31): Adding a gateway config.yaml setting, Gateway and Admin How-tos, Writing a config.yaml by hand (development only), checkAuditOnFailure(), checkModuleIDs(), checkRenamedEnv(), defaultSecretPaths(), envOverrides() (+23 more)

### Community 169 - "backup/service.test.ts"
Cohesion: 0.83
Nodes (3): answer(), fetchMock(), sent()

### Community 172 - "go_pkg_net_http"
Cohesion: 0.07
Nodes (21): signedInRecoveryMsg(), TestAudit_TwoFactorActionsAndMessages(), twoFactorEnrolMsg(), auditCategory, dialRequest, dialResponse, withRequestInfo(), isShowRPC() (+13 more)

### Community 173 - "createSlideChoice"
Cohesion: 0.05
Nodes (30): Code Conventions, CSS, Error Handling, File Organization, Linting, Logging standard, Modals, TypeScript (+22 more)

### Community 174 - "tls.go"
Cohesion: 0.05
Nodes (23): certHolder, deadHijacker, endedConn, dialUpstreamTLS(), TestRecordingResponseWriter_HijackWithoutSupport(), servedConn, pipe(), standardRoots (+15 more)

### Community 175 - "Code Standards"
Cohesion: 0.25
Nodes (8): Code Standards, code:ts (import { required } from '../../core/dom';), DOM Access, Error Handling, Event Handling, File Organization, Modals, TypeScript / JavaScript

### Community 176 - "contract_test.go"
Cohesion: 0.10
Nodes (32): contractAllStrings(), contractAnswerSpans(), contractNormalize(), contractNormalizeCert(), contractNormalizeCerts(), contractNormalizeRevs(), contractResolveBody(), contractRewrite() (+24 more)

### Community 177 - "Administration"
Cohesion: 0.11
Nodes (19): A password that must be changed first, Administration, Confirm dialogs, Finding your way around, Messages about the gateway's files, Other messages, Row buttons and rows of boxes, Saving at the same time as another administrator (+11 more)

### Community 178 - "Backup & Restore"
Cohesion: 0.11
Nodes (19): Any action, Backup & Restore, Export and import, Exporting a backup, Refusals and messages, Removing the schedule, Restoring from a file, Running a backup now (+11 more)

### Community 179 - "Queue Copy"
Cohesion: 0.11
Nodes (19): Before you move messages, Copy or Move, How a run ends, How the check works, Picking a queue, Queue Copy, Running a copy or a move, Starting (+11 more)

### Community 180 - "required"
Cohesion: 0.05
Nodes (63): AppContext (Dependency Injection), EventBus (Cross-Module Communication), Factory Pattern, Key Concepts, The Module Contract, createService (subscription-explorer), fetchAllSubscriptions, DEFAULT_LOG_LEVEL (+55 more)

### Community 181 - "provisioned"
Cohesion: 0.09
Nodes (20): name, cap_drop, container_name, image, ports, privileged, pull_policy, read_only (+12 more)

### Community 182 - "runChecks"
Cohesion: 0.12
Nodes (35): adminSession(), configureGateway(), createScratch(), expect(), basisMoved(), certFingerprint(), createCookieJar(), findTokens() (+27 more)

### Community 183 - "gateway"
Cohesion: 0.10
Nodes (21): APP_VERSION, args, context, dockerfile, LOG_LEVEL, SMU_CONN_MODES, SMU_SSL_SKIP_CERT_VERIFY, build (+13 more)

### Community 184 - "Certificates"
Cohesion: 0.11
Nodes (18): Adding a trusted CA, Before anything is sent, Certificates, Deleting a trusted CA, Expiry marks, From the certificate checks, From the file name and the files, From the session and the gateway (+10 more)

### Community 185 - "env"
Cohesion: 0.12
Nodes (16): BUILD_TARGETS, DIGEST, GH_TOKEN, IMAGE, IMAGE_SHIPPED, LATEST, LEG, META (+8 more)

### Community 186 - "User Mgmt."
Cohesion: 0.12
Nodes (17): Adding a user, Deleting a user, Editing a user, Entitlements, Finding a user, Forcing a password change, How the wildcard matches, Message forwarding (+9 more)

### Community 188 - "Queue Copy: Verify Flow & Broker Bug Workaround"
Cohesion: 0.50
Nodes (4): Access-type capture (gate for Copy and Move), Queue Copy: Verify Flow & Broker Bug Workaround, Run engine: two-phase model, Two-call SEMP v1 workaround

### Community 189 - "Queue Browser Internal Architecture"
Cohesion: 0.50
Nodes (4): Circular Dependency Resolution, code:block8 (queue-browser/), code:block9 (module.ts (install):), Queue Browser Internal Architecture

### Community 190 - "System Overview"
Cohesion: 0.50
Nodes (4): code:block1 (+-----------------------------------------------------------), Hosted mode (gateway tunnelling), Publishing pipeline (`solace-publisher`), System Overview

### Community 191 - "detail.test.ts"
Cohesion: 0.11
Nodes (16): open(), QueueDetailPopup, IDLE_PAUSE_MS, POLL_INTERVAL_MS, DetailResult, TopicsResult, advance(), body() (+8 more)

### Community 192 - "CSS Organization"
Cohesion: 0.50
Nodes (4): code:block19 (src/css/), code:ts (import { required } from '../../core/dom';), CSS Organization, Required-Element Invariant

### Community 193 - "Module Isolation"
Cohesion: 0.50
Nodes (4): code:block2 (src/core/                          Shared infrastructure), code:block3 (EventBus), Install-phase buffering (`hold` / `release`), Module Isolation

### Community 194 - "jobs"
Cohesion: 0.14
Nodes (14): needs, uses, jobs, gates, pages, plan, latest, ship_binaries (+6 more)

### Community 195 - "parse.ts"
Cohesion: 0.16
Nodes (23): CONSUMER_FIELDS, detailRows(), FieldSpec, listedQueue(), listedQueues(), NO_RATES, parseQueueInfo(), parseQueueRates() (+15 more)

### Community 196 - "issueCert"
Cohesion: 0.33
Nodes (7): keyLine(), issueCert(), issueExpiredCert(), makeCA(), resolutionOverride(), rsaKeyPair(), writeMaterial()

### Community 197 - "re"
Cohesion: 0.18
Nodes (8): build_css(), icon_inner(), image_data(), keep_whole(), _read(), render(), shape_svg(), shape_xy()

### Community 198 - "SEMP v1 Pagination (Queue Subscription Explorer)"
Cohesion: 0.67
Nodes (3): code:ts (let body: string | null = INITIAL_BODY;       // <rpc>…<num-), SEMP v1 Pagination (Queue Subscription Explorer), Topic intersection filter

### Community 199 - "tls-certificates/service.ts"
Cohesion: 0.16
Nodes (12): CertificateBody, CertInfo, StandardRoots, TlsService, TlsView, TrustBody, TrustFile, RFC-3339 (+4 more)

### Community 200 - "totp.go"
Cohesion: 0.12
Nodes (28): Adding a sign-in step, TestBuildManagedRoutes_PagesAndAPIShareTheReplayGuard(), groupSecret(), need(), newTOTPGuard(), qrSVG(), loadTOTPVectors(), TestGroupSecret() (+20 more)

### Community 201 - "run"
Cohesion: 0.20
Nodes (19): abort(), alive(), browserOn(), compose(), connectBrowser(), describeBroker(), insecure(), maskSecrets() (+11 more)

### Community 203 - "detail.ts"
Cohesion: 0.10
Nodes (27): createQueueDetail(), delay(), finish(), onPollError(), onPollerState(), readTopics(), renderBody(), renderStatus() (+19 more)

### Community 204 - "session"
Cohesion: 0.17
Nodes (10): activeTicket, session, expired(), newSigninTickets(), setSigninCookie(), TestSigninCookie_Attributes(), sessionCtxKey, sessions (+2 more)

### Community 206 - "connection-management/service.ts"
Cohesion: 0.17
Nodes (7): connPath(), ConnRename, createConnMgmtService(), ManagedConnRecord, ManagedConnVpn, VpnLookup, CONN

### Community 207 - "Certificates from the console"
Cohesion: 0.22
Nodes (9): Audit trail, Certificates from the console, Letting the console manage them, Locking them, Paths come from the environment, Restart gateway, What applies at once, The checks (+1 more)

### Community 208 - "sealer"
Cohesion: 0.28
Nodes (5): sealer, adminSeed(), bootstrapUsers(), storeHeader(), storeRole

### Community 209 - "server/semp-v1.ts"
Cohesion: 0.28
Nodes (19): allQueues(), findQueueAnyVpn(), MockQueue, vpnOn(), clientsXml(), esc(), executeError(), globRegex() (+11 more)

### Community 210 - "connection-management/module.test.ts"
Cohesion: 0.17
Nodes (16): NO_VPNS, ADMIN, CONNS, editing(), el(), hidden(), saveAppliance(), saved() (+8 more)

### Community 211 - "direct"
Cohesion: 0.17
Nodes (12): cap_drop, extra_hosts, image, ports, privileged, pull_policy, read_only, restart (+4 more)

### Community 212 - "gateway"
Cohesion: 0.17
Nodes (12): cap_drop, extra_hosts, image, ports, privileged, pull_policy, read_only, restart (+4 more)

### Community 213 - "release"
Cohesion: 0.20
Nodes (11): permissions, permissions, release, permissions, contents, packages, permissions, if (+3 more)

### Community 214 - "steps"
Cohesion: 0.40
Nodes (11): steps, steps, steps, steps, steps, steps, id, if (+3 more)

### Community 215 - "userRec"
Cohesion: 0.15
Nodes (11): userName(), anyMatch(), entitled(), matchGlob(), TestEntitled(), TestMatchGlob_Conformance(), sameUserView(), seedUsersDoc() (+3 more)

### Community 216 - "binaries"
Cohesion: 0.20
Nodes (10): env, if, needs, runs-on, strategy, NO_COLOR, binaries, target (+2 more)

### Community 217 - "tag.yml"
Cohesion: 0.22
Nodes (8): env, RELEASE_BUNDLES, RELEASE_COMPOSE, name, on, push, permissions, tags

### Community 218 - "publish"
Cohesion: 0.29
Nodes (8): concurrency, cancel-in-progress, group, publish, concurrency, if, needs, runs-on

### Community 219 - "required"
Cohesion: 0.04
Nodes (64): Adding a New Module, DOM Access, Laying out an admin page, pickQueue() reusable picker, AccountControl, AccountControlOptions, AccountUser, createAccountControl() (+56 more)

### Community 220 - "docker-compose.e2e.yaml"
Cohesion: 0.29
Nodes (6): name, services, volumes, backup, data, direct-data

### Community 221 - "environment"
Cohesion: 0.38
Nodes (7): environment, LOG_LEVEL, SMU_ADMIN_PASSWORD_FILE, SMU_CONN_MODES, SMU_SSL_SKIP_CERT_VERIFY, SMU_SSL_TRUSTDIR, environment

### Community 222 - "image"
Cohesion: 0.29
Nodes (7): DOCKERFILE, PLATFORMS, env, if, needs, runs-on, image

### Community 223 - "Features of Solace Message Utility by customer problem"
Cohesion: 0.13
Nodes (14): "A message must be sent again, or sent somewhere else", "An unwanted message must be taken off a queue", Features of Solace Message Utility by customer problem, "Is a queue backing up, and is anyone consuming from it?", "Our broker has a self-signed certificate", "Some operators must not read message bodies, or must not copy in bulk", "We cannot install software on desktops", "We cannot see what is waiting on a queue" (+6 more)

### Community 224 - "setup"
Cohesion: 0.40
Nodes (3): setup(), q(), type()

### Community 225 - "Security questions about Solace Message Utility"
Cohesion: 0.15
Nodes (12): Can a message harm the user's browser?, Can users change the broker through the tool?, How do users sign in to a Provisioned gateway?, How is the container protected?, Is the traffic encrypted?, Is there two-factor sign-in?, Security questions about Solace Message Utility, What does Provisioned mode not protect against? (+4 more)

### Community 226 - "Prerequisites and limits of Solace Message Utility"
Cohesion: 0.15
Nodes (12): Limits of Provisioned mode, Limits of Queue Browser, Limits of Queue Copy, Limits of Queue Subscriptions and Queue Monitor, Limits of saved connections, Network access, One gateway for each data volume, Prerequisites and limits of Solace Message Utility (+4 more)

### Community 227 - "Two-factor sign-in"
Cohesion: 0.25
Nodes (8): A lost phone, Backups and two-factor, Choosing a mode, Recovery codes, Setting it up, Signing in with a code, The gateway's clock, Two-factor sign-in

### Community 228 - "License and distribution of Solace Message Utility"
Cohesion: 0.15
Nodes (12): Breaking the license, Hosting the tool for other people, License and distribution of Solace Message Utility, Other software in the container image, Patents, Statements that are wrong, The license, Warranty, liability and support (+4 more)

### Community 229 - "Configure"
Cohesion: 0.29
Nodes (7): Audit settings, Configure, Connection modes, Environment variables, Sessions and sign-in, What users may open, Who can reach the gateway

### Community 230 - "Testing"
Cohesion: 0.18
Nodes (11): Broker details, Contents, Coverage policy, End-to-end run, Requirements, Running the tests, Testing, Thresholds and floors (+3 more)

### Community 231 - "auditor"
Cohesion: 0.16
Nodes (3): TestAuditor_NilRecordsNothing(), auditor, stdoutItem

### Community 232 - "backupService"
Cohesion: 0.16
Nodes (6): backupName(), newBackupService(), partialName(), backupRun, backupService, scheduleFile

### Community 233 - "deck.js"
Cohesion: 0.33
Nodes (7): clamp(), fit(), fromHash(), go(), pad(), showNotes(), toggleNotes()

### Community 234 - "main.ts"
Cohesion: 0.16
Nodes (6): boot(), src/main.ts application bootstrap, kernel, modules, loadRegistry(), injectModuleTemplates plugin

### Community 235 - "How the tests are organized"
Cohesion: 0.33
Nodes (6): Demo and fake gateway suite, Go suite, How the tests are organized, Layout of tests, Type check and lint, Web suite

### Community 237 - "Choosing a mode for a customer"
Cohesion: 0.20
Nodes (9): Changing the mode later, Choosing a mode for a customer, Example customers, Questions that decide the mode, What each mode asks of the customer, When Gateway mode fits, When Provisioned mode fits, When Standalone mode fits (+1 more)

### Community 238 - "createSessions"
Cohesion: 0.16
Nodes (3): createSessions(), drop(), newId()

### Community 239 - "rename-access.ts"
Cohesion: 0.17
Nodes (9): AccessUser, RenameAccess, renameAccess(), at(), covers(), exceeds(), gains, loses (+1 more)

### Community 240 - "createConnTabs"
Cohesion: 0.83
Nodes (4): createConnTabs(), render(), setTabActive(), show()

### Community 241 - "Security model"
Cohesion: 0.67
Nodes (3): Security model, What it does not enforce, What the gateway enforces

### Community 242 - ".ServeHTTP"
Cohesion: 0.28
Nodes (6): setForwarded(), writeRateLimited(), newSEMPRelay(), newUserCounter(), sempRelay, userCounter

### Community 243 - "Sales decks"
Cohesion: 0.22
Nodes (8): Brand rules the lint warns about, Build, Fields every content slide takes, Fonts, Front cover, Sales decks, Slide types, Spec format

### Community 244 - "Solace terms used with Solace Message Utility"
Cohesion: 0.22
Nodes (8): Accounts and access on the broker, Brokers and Message VPNs, Messages, Protocols and network terms, Reading from a queue, Solace terms used with Solace Message Utility, Terms of the tool itself, Topics and queues

### Community 245 - "VpnSwitchMode"
Cohesion: 0.11
Nodes (3): RowList, VpnSwitch, VpnSwitchMode

### Community 246 - "What Solace Message Utility does, and for whom"
Cohesion: 0.25
Nodes (7): The pages of the app, The two connections to a broker, What it is, What people do with it, What Solace Message Utility does, and for whom, Where it comes from, Who uses it

### Community 247 - "Running the two offline demos"
Cohesion: 0.25
Nodes (7): demo.html: Standalone and Gateway mode, provisioned-demo.html: Provisioned mode, Running the two offline demos, The Demo controls panel, Things worth showing, What the demos are, What the demos do not simulate

### Community 248 - "password_test.go"
Cohesion: 0.24
Nodes (10): checkPasswordPolicy(), parsePasswordHash(), passwordRuleError(), TestCheckPassphrase_FixedRule(), TestCheckPasswordPolicy(), TestHasher_MalformedStoredValueNeverMatches(), TestHasher_RoundTripAndFormat(), TestHasher_UnknownUserUsesDummy() (+2 more)

### Community 249 - "The three modes of Solace Message Utility"
Cohesion: 0.29
Nodes (6): Facts that are easy to mix up, Gateway mode, Offering both ways to connect, Provisioned mode, Standalone mode, The three modes of Solace Message Utility

### Community 250 - "pitch-customer-3min.json"
Cohesion: 0.33
Nodes (5): pitch-customer-10min, extends, meta, format, slides

### Community 251 - "pitch-field-3min.json"
Cohesion: 0.33
Nodes (5): pitch-field-10min, extends, meta, format, slides

### Community 252 - "Troubleshooting"
Cohesion: 0.40
Nodes (5): A user's Connect fails, Every user's code is refused, The console refuses a change, The gateway refuses to start, Troubleshooting

### Community 254 - ".setSchedule"
Cohesion: 0.39
Nodes (3): fileOfSchedule(), newStale(), TestStoreErrors_UnwrapToTheirCause()

### Community 255 - "settingsChanges"
Cohesion: 0.50
Nodes (4): flattenSettings(), settingsChanges(), sortedKeys(), TestBackup_SettingsChangesNamesDottedKeys()

### Community 256 - "freshTotp"
Cohesion: 0.29
Nodes (8): freshCode(), base32Decode(), freshTotp(), totpAt(), totpCode(), totpStep(), wrongTotp(), sleep()

### Community 257 - "tls.go"
Cohesion: 0.08
Nodes (11): connSegment(), newConnID(), parseConnSegment(), TestNewConnID_IsWhatAPathMayHold(), smfPathFor(), servedConnKey, parseKeyPEM(), probeWritable() (+3 more)

### Community 258 - "npm-audit-gate.mjs"
Cohesion: 0.57
Nodes (6): classify(), GATED, isLatestVulnerable(), main(), npm(), versions()

### Community 260 - "Writing the Manual"
Cohesion: 0.40
Nodes (5): A chapter, Figures, The guide on GitHub, What checks a chapter, Writing the Manual

### Community 262 - "auditMissing"
Cohesion: 0.50
Nodes (4): Browser and harness notes, auditMissing(), parseAuditLog(), wroteFile()

## Ambiguous Edges - Review These
- `queue-copy ui-modal` → `tests core/dom`  [AMBIGUOUS]
  tests/core/dom.test.ts · relation: conceptually_related_to

## Knowledge Gaps
- **104 isolated node(s):** `github.com/solace/go-web-proxy`, `moduleFiles`, `code:ts (for await (const page of createSempDiscovery(sempCtx).fetchV)`, `DEBUG`, `ERROR` (+99 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 2119 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **43 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `connid.test.ts`, `createManagedPanel`, `connections/module.test.ts`, `queue-monitor/service.ts`, `panel.ts`, `queue-monitor/module.ts`, `prefs.test.ts`, `utils.ts`, `gateway/index.ts`, `file-kind.ts`, `managed-profile.ts`, `backup.ts`, `backup/module.test.ts`, `vite.config.ts`, `createGateway`, `sdt.ts`, `boot.managed.ts`, `backup/service.test.ts`, `router.ts`, `createSlideChoice`, `required`, `poller.test.ts`, `demo-flow.test.ts`, `ui-modal.ts`, `tls.ts`, `detail.test.ts`, `samples.test.ts`, `user-management/module.ts`, `tls-certificates/service.ts`, `detail.ts`, `broker-hosts.test.ts`, `connection-management/service.ts`, `createQueuePicker`, `queue-copy/module.ts`, `connection-management/module.test.ts`, `contract.test.ts`, `required`, `seed.ts`, `throttle.ts`, `package.json`, `required`, `dest-provisioned.test.ts`, `main.ts`, `broker/store.ts`, `rename-access.ts`, `notification-center/index.ts`, `managed-panel.test.ts`, `server.test.ts`, `variants.test.ts`, `queue-monitor/module.test.ts`, `routes.test.ts`, `mock-broker/fixtures.ts`, `queue-monitor/service.test.ts`?**
  _High betweenness centrality (0.078) - this node is a cross-community bridge._
- **Are the 127 inferred relationships involving `newManagedEnv()` (e.g. with `Writing to the store` and `TestAudit_StuckStdoutDoesNotHoldTheWriterSlot()`) actually correct?**
  _`newManagedEnv()` has 127 INFERRED edges - model-reasoned connections that need verification._
- **What connects `github.com/solace/go-web-proxy`, `moduleFiles`, `code:ts (for await (const page of createSempDiscovery(sempCtx).fetchV)` to the rest of the system?**
  _104 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `connid.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.04774083546462063 - nodes in this community are weakly interconnected._
- **Why does `Writing to the store` connect `store_test.go` to `managed.go`, `configfile.go`, `required`, `writer`, `store`, `userRec`, `testing.T`?**
  _High betweenness centrality (0.050) - this node is a cross-community bridge._
- **Are the 122 inferred relationships involving `expect()` (e.g. with `TestAudit_StuckStdoutDoesNotHoldTheWriterSlot()` and `expectRev()`) actually correct?**
  _`expect()` has 122 INFERRED edges - model-reasoned connections that need verification._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `queue-copy ui-modal` and `tests core/dom`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._