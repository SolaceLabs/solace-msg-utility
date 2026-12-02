# Graph Report - smu-dirty  (2026-12-02)

## Corpus Check
- 437 files · ~826,043 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 8 file(s) not represented in the graph (top: (none) 7, .dockerignore 1)

## Summary
- 6655 nodes · 19386 edges · 232 communities (191 shown, 41 thin omitted)
- Extraction: 86% EXTRACTED · 14% INFERRED · 0% AMBIGUOUS · INFERRED: 2718 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `97fd09d5`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- session.ts
- createManagedPanel
- tls_test.go
- relay_test.go
- semp-client Test Suite
- Architecture
- createSempDiscovery
- core event-bus
- vitest
- panel.ts
- queue-monitor/module.ts
- settings.ts
- Testing Requirements
- QueueBrowserModule (priority 30)
- Queue Browser Screenshot
- defaultConfig
- managed-panel.ts
- scripts
- writer_test.go
- context.Context
- Git Workflow & Release Process
- vite.config.ts
- gateway/index.ts
- audit_test.go
- totp.go
- pages_test.go
- fileutil.go
- e2e.mjs
- e2e-lib.mjs
- check-bundles.mjs
- queue-source.ts
- queue-copy/ui-events.ts
- backup.ts
- backup/module.test.ts
- file-kind.ts
- createGateway
- utils.ts
- dist/js/solclient.js (Solace JS SDK)
- log/slog.Logger
- boot.managed.ts
- user-management/module.test.ts
- net/http.ResponseWriter
- time.Time
- sealer
- router.ts
- permissions
- ui.selectMessage
- backupService
- newFakeClock
- authPages
- checksums
- queue-discovery index.html
- poller.test.ts
- with
- tls-certificates/module.test.ts
- tests variants
- gateway-settings/module.test.ts
- tls.ts
- backup.go
- fileutil_test.go
- queue-discovery module
- with
- Direct demo (`demo.html`)
- message.ts
- Managed Variant (RBAC)
- store_test.go
- service-verify.ts
- runDirectChecks
- user-management/service.ts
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
- defaultConfig
- User Guide
- contract.test.ts
- configfile_test.go
- net.Conn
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
- server/semp-v1.ts
- gateway
- gateway/types.ts
- queue-subscription-explorer ui
- managed-semp-filter.ts
- notification-center/index.ts
- <!-- @module-templates --> marker
- developer-guide.md
- managed-panel.test.ts
- proxy.go (handlers)
- tls.go (server cert + trust pool)
- showToast
- demo-flow.test.ts
- resolveConfig
- createPages
- Two-factor sign-in
- browser
- routes.test.ts
- mock-broker/fixtures.ts
- queue-monitor/service.test.ts
- main_test.go
- tests core/event-bus
- tests core/hosted
- tests core/logger
- state.js
- Developer Guide
- solace-message-utility (package)
- ui.openSslModal
- queue-browser service-events Test Suite
- provisioned
- User Guide
- managedEnv
- prefs.ts
- Connections
- queue-discovery module.ts
- project
- setup.sh
- github.com/solace/go-web-proxy
- vite-env.d.ts
- Kernel.installModule
- queue-browser ui-forward tests
- queue-discovery ui tests
- parse.ts
- devDependencies
- queue-discovery service.ts
- store
- updates
- vite-build.mjs
- smf_test.go
- queue-discovery ui.js
- ConnectionsModule Test Suite
- Testing
- quietLogger
- connections module.ts
- Queue Browser
- dial.go
- Provisioned Mode
- Provisioned connections
- configfile.go
- code:ts (for await (const page of createSempDiscovery(sempCtx).fetchV)
- backup/service.ts
- ReadingLine
- queue-monitor/service.ts
- connections/module.ts
- tls.go
- Code Standards
- contract_test.go
- Administration
- Backup & Restore
- Queue Copy
- required
- access.go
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
- Configure
- SEMP v1 Pagination (Queue Subscription Explorer)
- tls-certificates/service.ts
- fileConfigFromConfig
- run
- makeSdkMessage
- detail.ts
- collectDetails
- ManagedPanel
- connection-management/service.ts
- Certificates from the console
- live
- gateway-settings/service.ts
- RowList
- direct
- gateway
- release
- steps
- settingsFile
- binaries
- tag.yml
- publish
- VpnSwitchMode
- docker-compose.e2e.yaml
- environment
- image
- entitled
- totpGuard
- How the tests are organized
- End-to-end run
- eslint.config.mjs
- recordingResponseWriter
- Pending
- createConnTabs
- Security model

## God Nodes (most connected - your core abstractions)
1. `newManagedEnv()` - 181 edges
2. `expect()` - 164 edges
3. `vitest` - 143 edges
4. `quietLogger()` - 101 edges
5. `store` - 100 edges
6. `AppContext` - 75 edges
7. `loadModuleDOM()` - 73 edges
8. `writeFile()` - 70 edges
9. `managedHandler` - 69 edges
10. `required()` - 65 edges

## Surprising Connections (you probably didn't know these)
- `What applies at once` --references--> `standardRoots`  [INFERRED]
  docs/provisioned-mode.md → go-web-proxy/tls.go
- `Stored files and recovery` --references--> `txn`  [INFERRED]
  docs/provisioned-mode.md → go-web-proxy/writer.go
- `A chapter` --references--> `chapterMarkdown()`  [INFERRED]
  docs/developer-guide.md → scripts/manual-to-md.mjs
- `Defensive-guard tests` --references--> `required()`  [INFERRED]
  docs/testing.md → src/core/dom.ts
- `v8 ignore policy` --references--> `required()`  [INFERRED]
  docs/testing.md → src/core/dom.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Kernel module installation pipeline** — src_core_kernel_start, src_core_kernel_installmodule, src_core_types_appcontext, src_core_types_pwamodule, src_core_types_registeredmodule [EXTRACTED 0.95]
- **Dual-path queue verification (SEMP vs QueueBrowser fallback)** — queue_copy_verifySource, queue_copy_verifyViaSempV1, queue_copy_verifyViaQueueBrowserAccumulate, queue_copy_normalizeAccessType [EXTRACTED 0.95]
- **SEMP path-only fetch pattern (URL assembled by closure)** — src_core_services_semp_client_createservicesemp, src_core_kernel_sempfetch, src_core_connections_types_sempcontext, src_core_services_semp_discovery_extractnextpath [EXTRACTED 0.95]
- **Containerised gateway: distroless image + named volume + proxy paths** — readme_containerGateway, docker_docker_compose, deploymentdoc_scratchDistroless, deploymentdoc_proxyPathScheme, deploymentdoc_selfSignedCert [EXTRACTED 1.00]
- **Two independent broker connections (Solace client + SEMP REST) sharing one host** — readme_dualConnection, connhtml_brokerHost, connmoduletest_bridgingHooks [INFERRED 0.85]
- **Path-only fetch closure invariant (broker-direct URLs cannot reach the wire)** — sempclienttest_pathOnlyClosure, sempdiscoverytest_nextPageUriStripping, kerneltest_hostedSempFetch, deploymentdoc_proxyPathScheme [INFERRED 0.95]

## Communities (232 total, 41 thin omitted)

### Community 0 - "session.ts"
Cohesion: 0.07
Nodes (26): createEmitter(), MockEmitter, DIRECT_BROKER, MOCK_HOST, createQueueBrowser(), interval(), pump(), MockQueueBrowser (+18 more)

### Community 1 - "createManagedPanel"
Cohesion: 0.06
Nodes (54): ConnectOutcome, ConnectPart, connectProvisioned(), failure(), gatewayCodeOf(), outcomeDetails(), outcomeLines(), PART_LABEL (+46 more)

### Community 2 - "tls_test.go"
Cohesion: 0.07
Nodes (71): testCertPair, testCertSpec, appendPEMCerts(), buildTrustPool(), encodeCertificates(), fileExists(), formatFingerprint(), generateSelfSigned() (+63 more)

### Community 3 - "relay_test.go"
Cohesion: 0.11
Nodes (37): errReader, fakeBroker, logLine(), isShowRPC(), newUserCounter(), answerJSON(), newRelayEnv(), TestIsShowRPC() (+29 more)

### Community 4 - "semp-client Test Suite"
Cohesion: 0.14
Nodes (5): queue-subscription-explorer service Test Suite, makeHooks (test helper), semp-client Test Suite, allPages async generator drain helper, semp-discovery Test Suite

### Community 5 - "Architecture"
Cohesion: 0.10
Nodes (8): Architecture, code:block10 (Solace Broker), code:block6 (Kernel), code:ts (import { logger } from '../../core/logger';), Data Flow: Message Lifecycle, Dependency Injection, Logging, Technology Decisions

### Community 6 - "createSempDiscovery"
Cohesion: 0.15
Nodes (17): compareMsgIds, fetchNewestMsgIdViaSempV1, normalizeAccessType, parseSempV1Response, verifySource, verifyViaQueueBrowserAccumulate, verifyViaSempV1, fetchAllSubscriptions (+9 more)

### Community 7 - "core event-bus"
Cohesion: 0.08
Nodes (30): core event-bus, core solace-publisher service, loadModuleDOM helper, resetQueueBrowserState helper, queue-copy module, queue-discovery module, queue-subscription-explorer module, queue-copy service-copy (+22 more)

### Community 8 - "vitest"
Cohesion: 0.03
Nodes (112): Event Handling, Integration tests, Module tests, vitest, QueuePicker, createEventBus(), createManagedProfile(), AppContext (+104 more)

### Community 9 - "panel.ts"
Cohesion: 0.11
Nodes (40): authenticatorSection(), rebuild(), refresh(), ManagedPanelDeps, managedSections(), mine(), refresh(), TLS_READ_ONLY_ID (+32 more)

### Community 10 - "queue-monitor/module.ts"
Cohesion: 0.10
Nodes (38): escapeHtml(), prop(), columnsPopHtml(), GROUPS, KIND_OF, log, QueueRow, rowKey() (+30 more)

### Community 11 - "settings.ts"
Cohesion: 0.08
Nodes (35): isTwoFactorMode(), connsProblem(), usersProblem(), allowListAdmits(), cidrList(), clone(), connModesProblem(), createSettings() (+27 more)

### Community 12 - "Testing Requirements"
Cohesion: 0.12
Nodes (16): code:block3 (src/core/services/solace-client.ts), code:ts (import { describe, it, expect, vi, beforeEach } from 'vitest), code:ts (// Weak — only proves "no crash"), code:ts (// Avoid — manual restoration is skipped on failure, leaks i), code:bash (npm test              # Full run (23 files, ~16s)), Coverage Threshold, Cross-Module Integration Tests, Defensive-Guard Tests (+8 more)

### Community 13 - "QueueBrowserModule (priority 30)"
Cohesion: 0.14
Nodes (27): BusEvent app:message-delete, BusEvent app:state-change, BusEvent browser:available, BusEvent browser:browse-queue, BusEvent client:connected, BusEvent client:disconnected, BusEvent config:max-messages-changed, BusEvent connection:check-connection (+19 more)

### Community 14 - "Queue Browser Screenshot"
Cohesion: 0.15
Nodes (13): App Header (solace Msg Utility / Queue Browser title), Content Preview (JSON payload viewer with copy button), Details Header Fields (Message ID, Destination + TOPIC badge, Repl Grp Msg Id), Message Details Panel (BINARY badge, Show Raw Content), Message Properties chips (Delivery Mode, Sender Id), Message Table (Message ID, Date, Size, Actions, row selection, highlighted row), QB Session Panel (Queue Name input, Bind, Bound Queues picker, Unbind), Queue Header (vpn::queue, READ-ONLY badge, filter, Total/Displayed/Selected counts, Download Content / Download Full / Forward) (+5 more)

### Community 15 - "defaultConfig"
Cohesion: 0.10
Nodes (38): clientACL(), aclChain(), prefixes(), rawStatusLine(), TestClientACL_Allowed(), TestClientACL_BadPeerFailsClosed(), TestClientACL_DeniedIsOpaque403(), TestClientACL_EmptyAllowListAdmitsEveryClient() (+30 more)

### Community 16 - "managed-panel.ts"
Cohesion: 0.04
Nodes (75): DEFAULT_MAX_MESSAGES_PER_QUEUE, DESTINATION_SDK_CONNECT, PROVISIONED_SDK_CONNECT, SEMP_PROBE_TIMEOUT_MS, ConnectionCredentials, SempConfig, SempContext, SolaceConfig (+67 more)

### Community 17 - "scripts"
Cohesion: 0.08
Nodes (24): scripts, audit:gate, build, build:admin, build:all, build:demo, build:no-payload, build:no-queue-copy (+16 more)

### Community 18 - "writer_test.go"
Cohesion: 0.13
Nodes (28): wfix, classifyStoreError(), newStaleBasis(), newWFix(), recoverValue(), TestClassifyStoreError_OneMappingForEveryHandler(), TestStoreErrors_UnwrapToTheirCause(), TestTxn_StagingAPathTwiceKeepsTheLast() (+20 more)

### Community 19 - "context.Context"
Cohesion: 0.22
Nodes (5): withRequestInfo(), checkRev(), countAdmins(), txn, newStale()

### Community 20 - "Git Workflow & Release Process"
Cohesion: 0.08
Nodes (24): 1. Bump `package.json`, 2. Tag the release commit, 3. Publish the GitHub Release, code:bash (npm ci), code:bash (git checkout -b release/3.4.0), code:bash (git checkout main), code:bash (gh release create v3.4.0 \), code:bash (gh run watch) (+16 more)

### Community 21 - "vite.config.ts"
Cohesion: 0.05
Nodes (45): Vendor scripts, Test DOM, activeModuleEntries(), activeModuleIds(), extractModuleEntries(), extractModuleIds(), inlineFigures(), MODULE_BASE_MARKER (+37 more)

### Community 22 - "gateway/index.ts"
Cohesion: 0.04
Nodes (40): BACKUP_ITER, BackupDeps, BackupsState, DEMO_GATEWAY_MARKER, EnrolResult, GatewaySnapshot, PageResult, responseHeaders() (+32 more)

### Community 23 - "audit_test.go"
Cohesion: 0.18
Nodes (22): openAuditor(), fileLines(), newAuditEnv(), TestAudit_AccessEntriesOnlyWhileEnabled(), TestAudit_ALostRecordIsLoggedLoudlyWithItsFields(), TestAudit_ConcurrentRecordsAreWholeLines(), TestAudit_EntryShapeFieldOrderAndTime(), TestAudit_MessageCannotBreakTheLine() (+14 more)

### Community 24 - "totp.go"
Cohesion: 0.11
Nodes (28): TestBuildManagedRoutes_PagesAndAPIShareTheReplayGuard(), groupSecret(), newTOTPGuard(), normaliseRecoveryCode(), qrSVG(), recoveryIndex(), loadTOTPVectors(), TestGroupSecret() (+20 more)

### Community 25 - "pages_test.go"
Cohesion: 0.10
Nodes (83): newClientWatch(), beginEnrol(), codeForm(), confirmForm(), cookieEnded(), expectPage(), expectRedirect(), holdTurn() (+75 more)

### Community 26 - "fileutil.go"
Cohesion: 0.08
Nodes (21): partialName(), checkJournalName(), journalTargetNames(), parseTxn(), recoverDir(), restoreFiles(), sweepLeftovers(), sweepLeftoversOf() (+13 more)

### Community 27 - "e2e.mjs"
Cohesion: 0.06
Nodes (34): aliasLookup(), alive(), broker, brokerSecrets, closers, COMPOSE, cookies, DETAILS_FILE (+26 more)

### Community 28 - "e2e-lib.mjs"
Cohesion: 0.05
Nodes (61): RFC-5280, RFC-6238, Browser and harness notes, freshCode(), APP_CONNECT_TIMEOUT_MS, AUDIT_FIELDS, AUDIT_REQUIRED, auditMissing() (+53 more)

### Community 29 - "check-bundles.mjs"
Cohesion: 0.08
Nodes (29): RFC-2606, ADMIN_BUNDLE, ALLOWED_HOSTS, BUNDLE_CSP, checkBundles(), DEMO_BUNDLE, DEMO_FORBIDDEN, DEMO_MARKERS (+21 more)

### Community 30 - "queue-source.ts"
Cohesion: 0.07
Nodes (22): State, Access, accessKey(), filterPages(), permitsQueue(), permitsVpn(), QueueSource, queueSourceFrom() (+14 more)

### Community 31 - "queue-copy/ui-events.ts"
Cohesion: 0.07
Nodes (17): CardCommonDeps, CardPart, ConnectingCardDeps, createProvisionedConnectionCard(), populateVpns(), render(), setStatus(), fillSelect() (+9 more)

### Community 32 - "backup.ts"
Cohesion: 0.05
Nodes (87): BackupKey, BackupProblem, BackupSchedule, Basis, canonConn(), canonRows(), canonUser(), concat() (+79 more)

### Community 33 - "backup/module.test.ts"
Cohesion: 0.12
Nodes (26): describeSchedule(), diffLines(), MAX_IMPORT_BYTES, pad(), ADMIN, answer(), choose(), click() (+18 more)

### Community 34 - "file-kind.ts"
Cohesion: 0.06
Nodes (50): detectKind(), FileKind, FTYP_BRANDS, has(), imageSize(), JPEG_SOF, jpegSize(), kind() (+42 more)

### Community 35 - "createGateway"
Cohesion: 0.06
Nodes (46): clock(), acceptedStep(), base32(), frac32(), HASH_RULE, hashRecovery(), mockCode(), newRecoveryCodes() (+38 more)

### Community 36 - "utils.ts"
Cohesion: 0.07
Nodes (44): provisioned(), SubscriptionRow, clientUsernameError(), formatUtc(), generateUuid(), isValidHost(), isValidPort(), levelsIntersect() (+36 more)

### Community 38 - "log/slog.Logger"
Cohesion: 0.14
Nodes (12): buildManagedRoutes(), newManagedRouting(), TestNewManagedRouting_AuditLogErrorIsReturned(), TestNewManagedRouting_Enabled(), newManagedEnvFrom(), managedRoutes, openSocket, newSEMPRelay() (+4 more)

### Community 39 - "boot.managed.ts"
Cohesion: 0.07
Nodes (34): boot(), boot(), navigate(), reset(), save(), clearSnapshot(), DemoSnapshot, ManagedDemo (+26 more)

### Community 40 - "user-management/module.test.ts"
Cohesion: 0.05
Nodes (45): Modals, Cross-references, Defensive-guard tests, Global hooks, Node test files, Shared state, Stubbing globals, Writing tests (+37 more)

### Community 41 - "net/http.ResponseWriter"
Cohesion: 0.11
Nodes (21): auditCall, auditPre, auditWrote, bodyDeadline(), connectionSaveAction(), decodeJSON(), decodeJSONLimit(), fixedAction() (+13 more)

### Community 42 - "time.Time"
Cohesion: 0.08
Nodes (25): activeTicket, bucket, clientWatch, failures, fakeAfter, gatedWriter, lockedClock, loginLimits (+17 more)

### Community 43 - "sealer"
Cohesion: 0.28
Nodes (5): sealer, adminSeed(), bootstrapUsers(), storeHeader(), storeRole

### Community 44 - "router.ts"
Cohesion: 0.09
Nodes (34): deleteSchedule(), createRouter(), adminOnly(), clientSeen(), deleteConnection(), deleteUser(), getSettings(), handle() (+26 more)

### Community 45 - "permissions"
Cohesion: 0.06
Nodes (38): jobs, sca_scan, update_manifest, name, on, pull_request, push, permissions (+30 more)

### Community 46 - "ui.selectMessage"
Cohesion: 0.33
Nodes (6): createServiceEvents, ui.getFullMessageJson, initDetails (ui-details), onBrowserUp handler, onMessage handler, ui.selectMessage

### Community 47 - "backupService"
Cohesion: 0.12
Nodes (13): backupName(), fileOfSchedule(), monthSlot(), newBackupService(), nextRun(), TestBackup_NextRun(), TestBackup_ScheduleDocProblem(), backupRun (+5 more)

### Community 48 - "newFakeClock"
Cohesion: 0.14
Nodes (40): fakeClock, fixed(), newSessions(), newFakeClock(), newTestTickets(), TestSessionCookie_FlagsAndRequestLookup(), TestSessions_AbsoluteExpiry(), TestSessions_CreateSweepsExpired() (+32 more)

### Community 49 - "authPages"
Cohesion: 0.07
Nodes (40): clientOf(), activeSession, auditFor(), signedInMsg(), signedInRecoveryMsg(), TestAudit_TwoFactorActionsAndMessages(), twoFactorEnrolMsg(), auditCategory (+32 more)

### Community 52 - "poller.test.ts"
Cohesion: 0.12
Nodes (15): createPoller(), abortInFlight(), cancelTimer(), onTimer(), poll(), settled(), setState(), Poller (+7 more)

### Community 53 - "with"
Cohesion: 0.06
Nodes (32): NO_COLOR, env, name, runs-on, steps, strategy, jobs, gates (+24 more)

### Community 54 - "tls-certificates/module.test.ts"
Cohesion: 0.13
Nodes (22): EXPIRY_WARN_DAYS, MAX_TLS_REQUEST_BYTES, confirmOpen(), ADMIN, answer(), CA(), cert(), click() (+14 more)

### Community 56 - "gateway-settings/module.test.ts"
Cohesion: 0.16
Nodes (21): GatewaySettingsModule, GatewaySettingsOptions, ADMIN, chosen(), clickSave(), el(), errorText(), hidden() (+13 more)

### Community 57 - "tls.ts"
Cohesion: 0.08
Nodes (42): certInfo(), clone(), createTls(), addTrust(), check(), get(), pair(), removeTrust() (+34 more)

### Community 58 - "backup.go"
Cohesion: 0.04
Nodes (64): diffByName(), sameRecord(), TestBackup_DiffIgnoresRev(), TestBackup_DiffShowsTwoFactor(), withoutRev(), backupFileInfo, backupRunJSON, backupScheduleJSON (+56 more)

### Community 59 - "fileutil_test.go"
Cohesion: 0.12
Nodes (40): commitStep, commitJournal(), newJournal(), recoverDataDir(), crashAfter(), damageTemps(), eachTemp(), failAfter() (+32 more)

### Community 60 - "queue-discovery module"
Cohesion: 0.29
Nodes (8): queue-copy ui, queue-copy ui-modal, queue-discovery module, queue-discovery service, queue-discovery ui, queue-subscription-explorer module, queue-subscription-explorer ui, tests core/dom

### Community 61 - "with"
Cohesion: 0.06
Nodes (33): with, build-args, cache, cache-from, cache-to, context, exit-code, fetch-depth (+25 more)

### Community 62 - "Direct demo (`demo.html`)"
Cohesion: 0.13
Nodes (15): Connecting, Contents, Demo accounts, Demo controls, Demo controls, Demos, Direct demo (`demo.html`), How it differs from a real gateway (+7 more)

### Community 63 - "message.ts"
Cohesion: 0.05
Nodes (70): PAYLOAD_SAMPLES, PayloadSample, BINARY_SAMPLE, buildMessage(), buildSample(), consume(), CONTENT_TYPES, DESTINATION_FIELDS (+62 more)

### Community 64 - "Managed Variant (RBAC)"
Cohesion: 0.25
Nodes (8): Admin modules + the Go store, Build-time flag, Credential transform (posture only — algorithm is code-only), Discovery filtering + queue-browser guardrails (zero changes to those modules), Kernel gating, managed-connections (the bridge), Managed Variant (RBAC), RBAC state + matchers

### Community 65 - "store_test.go"
Cohesion: 0.07
Nodes (92): Writing to the store, TestBackupAPI_ImportBasis(), TestBackupAPI_ImportWriteFailures(), TestBackupService_MissingKeyBesideAScheduleRefusesToStart(), loadStore(), bootstrapFixture(), currentConn(), currentUser() (+84 more)

### Community 66 - "service-verify.ts"
Cohesion: 0.05
Nodes (54): Solace mock, cloneMessage(), createSolacePublisher(), ackListener(), dispose(), rejectAllPending(), rejectListener(), send() (+46 more)

### Community 67 - "runDirectChecks"
Cohesion: 0.15
Nodes (23): basic(), bcheck(), bindInQueueBrowser(), bindQueue(), check(), closeOpened(), directSempPath(), drain() (+15 more)

### Community 68 - "user-management/service.ts"
Cohesion: 0.10
Nodes (20): AccessLevel, ACCESS_PROMPT, AccessTest, createAccessTest(), evaluate(), note(), renderOptions(), grantedModules() (+12 more)

### Community 69 - "managed.go"
Cohesion: 0.09
Nodes (28): auditWriter, bodyRev, clientJSON, clientSeenJSON, connJSON, connListJSON, connSaveJSON, recoverPanics() (+20 more)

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
Cohesion: 0.12
Nodes (7): exchange(), managedRequest(), createManagedService(), createBackupService(), createTlsService(), createUserMgmtService(), userPath()

### Community 74 - "SEMP v2 Paged Discovery (core library)"
Cohesion: 0.33
Nodes (6): code:ts (// src/core/services/semp-discovery.ts), code:block12 (while (url) {), Consumers — the `QueueSource` seam, Mock service, SEMP v2 Paged Discovery (core library), Service contract

### Community 75 - "gateway"
Cohesion: 0.08
Nodes (25): file, LOG_LEVEL, SMU_ADMIN_PASSWORD_FILE, SMU_CONN_MODES, cap_drop, environment, image, ports (+17 more)

### Community 76 - "Gateway Settings"
Cohesion: 0.10
Nodes (21): A number the page cannot read, A value the gateway refuses, Access, An allow list that would lock you out, Audit trail, Broker trust, Connections, Gateway Settings (+13 more)

### Community 77 - "broker-hosts.test.ts"
Cohesion: 0.08
Nodes (20): BROKER_HOSTS_TEXT, BrokerHosts, BrokerHostsElements, BrokerHostsLocks, BrokerHostsOptions, BrokerHostsText, BrokerHostValues, BrokerType (+12 more)

### Community 78 - ".ServeHTTP"
Cohesion: 0.13
Nodes (12): setForwarded(), writeRateLimited(), sempRelay, headerHasToken(), isWebSocketUpgrade(), parseSMFPath(), sameOriginSocket(), upgradeScheme() (+4 more)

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
Nodes (119): ProvisionedTarget, ALWAYS_VISIBLE, canOperate(), explainAccess(), findQueueRow(), findVpnRow(), isQueueVisible(), matchesAny() (+111 more)

### Community 83 - "Kernel Test Suite"
Cohesion: 0.40
Nodes (4): copyToClipboard button feedback test, createMockModule (test helper), setupDOM (test helper), Kernel Test Suite

### Community 84 - "ManagedResult"
Cohesion: 0.14
Nodes (5): ManagedResult, ManagedService, ConnMgmtService, SettingsService, UserMgmtService

### Community 86 - "defaultConfig"
Cohesion: 0.05
Nodes (75): flattenSettings(), mergeByName(), newBackupKey(), openBackup(), sealBackup(), sessionEnders(), settingsChanges(), sortedKeys() (+67 more)

### Community 87 - "User Guide"
Cohesion: 0.18
Nodes (11): Change marks, Choosing the columns, Choosing what is read, Filtering the rows, How the popup reads the broker, Long lists, Opening a queue, Queue Monitor (+3 more)

### Community 88 - "contract.test.ts"
Cohesion: 0.09
Nodes (39): clientUsernameOk(), sempUsernameOk(), UpstreamAnswer, BROKER_RULE, brokerUsernamesProblem(), CLIENT_SCHEMES, connectionProblem(), hasControl() (+31 more)

### Community 89 - "configfile_test.go"
Cohesion: 0.14
Nodes (26): configVerifier(), decodeConfigFile(), defaultFileConfig(), encodeConfigFile(), seedConfigFile(), TestConfigVerifier_RefusesWhatAStartWouldRefuse(), TestDecodeConfigFile_EmptyBadYAMLBadVersion(), TestDecodeConfigFile_MissingKeysKeepDefaults() (+18 more)

### Community 90 - "net.Conn"
Cohesion: 0.20
Nodes (4): acceptWatch, deadHijacker, TestRecordingResponseWriter_HijackWithoutSupport(), pipe()

### Community 91 - "seed.ts"
Cohesion: 0.13
Nodes (15): QueueFixture, connection(), DEMO_ACCOUNTS, DEMO_APPLIANCE_MESSAGING_HOST, DEMO_STANDARD_ROOTS, DEMO_TOPOLOGY, demoSeed(), everything (+7 more)

### Community 93 - "manual-to-md.mjs"
Cohesion: 0.32
Nodes (15): BLOCK_TAGS, blocks(), chapterMarkdown(), codeSpan(), DOCS_URL, escapeText(), fenced(), figure() (+7 more)

### Community 94 - "throttle.ts"
Cohesion: 0.11
Nodes (12): createConnectWindow(), createRequestBudget(), createThrottle(), record(), waitOf(), Failures, LoginLimits, userKey() (+4 more)

### Community 95 - "testing.T"
Cohesion: 0.04
Nodes (174): decodeTo(), expectInvalid(), expectRev(), expectStale(), jsonBody(), mustBody(), scheduleBody(), staleBasis() (+166 more)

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
Cohesion: 0.06
Nodes (30): name, services, volumes, gateway-data, gateway-tls, provisioned-backup, provisioned-data, provisioned-tls (+22 more)

### Community 101 - "package.json"
Cohesion: 0.12
Nodes (17): allowScripts, esbuild@0.25.12, dependencies, jszip@3.10.2, solclientjs@10.18.3, eslint@10.15.0, vite@^6.4.5, @vitest/coverage-v8@^4.1.12 (+9 more)

### Community 104 - "required"
Cohesion: 0.03
Nodes (89): Adding a New Module, Code Conventions, CSS, DOM Access, Error Handling, File Organization, Laying out an admin page, Linting (+81 more)

### Community 105 - "dest-provisioned.test.ts"
Cohesion: 0.07
Nodes (31): cardError(), cardStatus(), connectBtn(), connectedWithTarget(), { destSempConnect, destSempDisconnect, destSolConnect, destSolDisconnect }, { destSempHooks, destSolHooks }, DIALER, dialling() (+23 more)

### Community 107 - "server/semp-v1.ts"
Cohesion: 0.23
Nodes (21): allQueues(), findQueueAnyVpn(), MockQueue, queueRates(), spoolUsage(), vpnOn(), clientsXml(), esc() (+13 more)

### Community 108 - "gateway"
Cohesion: 0.11
Nodes (17): LOG_LEVEL, cap_drop, environment, image, ports, privileged, read_only, restart (+9 more)

### Community 109 - "gateway/types.ts"
Cohesion: 0.06
Nodes (41): AccessExplanation, QGlob, TwoFactorMode, BackupDoc, anyMatch(), BrokerTarget, clientHost(), cloneConn() (+33 more)

### Community 111 - "managed-semp-filter.ts"
Cohesion: 0.33
Nodes (5): filterSempFetch(), isListedVpn(), rowField(), SempFetch, isVpnVisible()

### Community 112 - "notification-center/index.ts"
Cohesion: 0.07
Nodes (23): createNotificationCenter(), changed(), defaultStorage(), el(), isEntry(), LEVELS, log, mountNotificationBell() (+15 more)

### Community 113 - "<!-- @module-templates --> marker"
Cohesion: 0.27
Nodes (9): Queue Browser module template, Queue Copy module template, Queue Discovery module template, Queue Subscription Explorer module template, Desktop-only viewport gate, App Shell index.html, <!-- @module-templates --> marker, Sidebar (nav + status footer) (+1 more)

### Community 114 - "developer-guide.md"
Cohesion: 0.20
Nodes (8): Contents, Examples, Finding a subscription, Keeping the list up to date, Queue Subscriptions, User Guide, What you can type, README

### Community 115 - "managed-panel.test.ts"
Cohesion: 0.08
Nodes (26): account(), activityMock, announcements(), clickConnect(), connectError(), connectToB1Vpn1(), connectWithSession(), directConnect() (+18 more)

### Community 118 - "showToast"
Cohesion: 0.19
Nodes (14): TaggedLogger, createVpnSwitch(), connectTo(), onDown(), onUp(), fail(), finish(), request() (+6 more)

### Community 119 - "demo-flow.test.ts"
Cohesion: 0.04
Nodes (56): AppContext (Dependency Injection), EventBus (Cross-Module Communication), Factory Pattern, Key Concepts, The Module Contract, PwaModule, src/main.ts application bootstrap, AboutModule (+48 more)

### Community 120 - "resolveConfig"
Cohesion: 0.24
Nodes (17): resolveConfig(), clearSeedEnv(), removedNames(), TestResolveConfig_FileWinsAndReportsOverrides(), TestResolveConfig_IgnoresTheRemovedAppDir(), TestResolveConfig_IgnoresTheRemovedStoreKeys(), TestResolveConfig_IgnoresTheRemovedStoreVariables(), TestResolveConfig_InvalidEnvFailsWithoutWriting() (+9 more)

### Community 121 - "createPages"
Cohesion: 0.34
Nodes (17): groupSecret(), createPages(), codeField(), field(), frame(), hidden(), hide(), onLinkClick() (+9 more)

### Community 122 - "Two-factor sign-in"
Cohesion: 0.25
Nodes (8): A lost phone, Backups and two-factor, Choosing a mode, Recovery codes, Setting it up, Signing in with a code, The gateway's clock, Two-factor sign-in

### Community 123 - "browser"
Cohesion: 0.12
Nodes (17): cap_drop, command, environment, image, init, ports, privileged, read_only (+9 more)

### Community 124 - "routes.test.ts"
Cohesion: 0.20
Nodes (4): fire(), GLOBALS, pending(), shell

### Community 125 - "mock-broker/fixtures.ts"
Cohesion: 0.04
Nodes (86): listQueues(), listVpns(), brokerVpns(), delay(), FAULT, Fault, QUEUE_STATE, QueueState (+78 more)

### Community 126 - "queue-monitor/service.test.ts"
Cohesion: 0.17
Nodes (22): QueueDetail, CLIENTS, clientsXml(), DETAIL_FIELDS, detailReply(), elements(), eventXml(), head() (+14 more)

### Community 127 - "main_test.go"
Cohesion: 0.09
Nodes (47): boolEnv(), envOr(), loadConfig(), main(), newRootHandler(), parseLogLevel(), parseStrictBool(), printVersionIfRequested() (+39 more)

### Community 131 - "state.js"
Cohesion: 0.04
Nodes (87): Circular Dependency Resolution, openModal(), BLOB_URL_REVOKE_DELAY_MS, downloadBlob(), saveBlob(), SaveFilePickerWindow, errMessage(), solaceErrorText() (+79 more)

### Community 132 - "Developer Guide"
Cohesion: 0.13
Nodes (15): A chapter, Build commands, Build internals, Build-time feature flags, Building variants, Contents, Developer Guide, Figures (+7 more)

### Community 136 - "provisioned"
Cohesion: 0.12
Nodes (17): LOG_LEVEL, SMU_CONN_MODES, SMU_SSL_SKIP_CERT_VERIFY, environment, cap_drop, container_name, environment, image (+9 more)

### Community 137 - "User Guide"
Cohesion: 0.13
Nodes (15): Adding a connection, Client (messaging), Conn. Mgmt, Deleting a connection, Editing a connection, Finding a connection, Message VPNs, Passwords (+7 more)

### Community 138 - "managedEnv"
Cohesion: 0.09
Nodes (14): auditLog, auditSettings, newTestAuditor(), runRevCases(), managedEnv, noRedirects(), postTo(), restartServe() (+6 more)

### Community 139 - "prefs.ts"
Cohesion: 0.11
Nodes (9): ColumnPrefs, COLUMNS_STORAGE_KEY, createColumnPrefs(), defaultStorage(), log, DEFAULTS, KNOWN, memoryStorage() (+1 more)

### Community 140 - "Connections"
Cohesion: 0.09
Nodes (22): Advanced Settings, Basic and OAuth2, Client Name Identifier, Connecting SEMP, Connecting the Solace client, Connections, Finding your way around, Max Messages per Queue (+14 more)

### Community 142 - "project"
Cohesion: 0.12
Nodes (16): exclude, paths, exclude, project, id, labels, locator, name (+8 more)

### Community 148 - "Kernel.installModule"
Cohesion: 0.22
Nodes (6): createService (subscription-explorer), Kernel.appSetState(), Kernel.installModule(), Kernel.sempFetch(), Kernel.start(), primarySempContextFrom

### Community 152 - "devDependencies"
Cohesion: 0.15
Nodes (13): devDependencies, jsdom@^29.0.1, playwright-core@1.65.0, @types/node@^25.6.0, typescript@^5.7.3, vite-plugin-singlefile@^2.3.3, vitest@^4.1.12, jsdom (+5 more)

### Community 154 - "store"
Cohesion: 0.05
Nodes (58): connName(), userName(), brokerTarget, clientRec, connRec, connsDoc, TestContract_Validation(), flexStr (+50 more)

### Community 155 - "updates"
Cohesion: 0.12
Nodes (16): update-types, prefix, patterns, actions-minor, docker-images, dependency-name, update-types, interval (+8 more)

### Community 156 - "vite-build.mjs"
Cohesion: 0.14
Nodes (15): classify(), GATED, isLatestVulnerable(), main(), npm(), versions(), argv, child (+7 more)

### Community 157 - "smf_test.go"
Cohesion: 0.09
Nodes (28): dialBody(), TestDial_ConnectsAreRateLimitedPerUser(), TestDial_ConnectsPerMinuteIsReadLive(), TestDial_IsAuditedOnlyWhileAccessIsOn(), TestDial_IssuesTheVPNCredential(), TestDial_PathRoundTripsThroughTheGate(), TestDial_Refusals(), TestSecret_OnlyJSONCarriesIt() (+20 more)

### Community 159 - "ConnectionsModule Test Suite"
Cohesion: 0.14
Nodes (4): Connections module HTML template, createTestContext (test helper), ConnectionsModule Test Suite, connections/ui Test Suite

### Community 160 - "Testing"
Cohesion: 0.29
Nodes (7): Contents, Coverage policy, Running the tests, Testing, Thresholds and floors, v8 ignore policy, Who this is for

### Community 161 - "quietLogger"
Cohesion: 0.05
Nodes (75): adminHandler, hostedInfo, TestRecoverPanics_LogsAndAnswers500(), gateway config struct + loadConfig, go-web-proxy main (gateway entrypoint), root mux (hosted/proxy/pwa routing), accessLog(), appIndexFile() (+67 more)

### Community 163 - "Queue Browser"
Cohesion: 0.12
Nodes (16): Binding to a queue, Deleting messages, Download Content, Download Full, Downloading messages, Filtering messages, Forwarding messages, If your page shows no payloads (+8 more)

### Community 164 - "dial.go"
Cohesion: 0.19
Nodes (9): newDialer(), newRateWindow(), smfPathFor(), dialer, dialRequest, dialResponse, rateWindow, secret (+1 more)

### Community 165 - "Provisioned Mode"
Cohesion: 0.18
Nodes (11): Administer, Back up and restore, Contents, How it works, Provisioned Mode, Security checklist, Start it, Stored files and recovery (+3 more)

### Community 166 - "Provisioned connections"
Cohesion: 0.12
Nodes (17): Changing your password, Connecting to a broker, Disconnecting and signing out, Other messages, Provisioned connections, Refreshing your list, Setting it up, Signing in (+9 more)

### Community 167 - "configfile.go"
Cohesion: 0.09
Nodes (28): Adding a gateway config.yaml setting, TestParseCIDRs(), checkAuditOnFailure(), checkModuleIDs(), checkRenamedEnv(), defaultSecretPaths(), intInRange(), moduleCatalog() (+20 more)

### Community 169 - "backup/service.ts"
Cohesion: 0.13
Nodes (15): BackupFile, BackupSchedule, BackupService, BackupStatus, ImportChoices, ImportPreview, ImportResult, ImportSource (+7 more)

### Community 172 - "queue-monitor/service.ts"
Cohesion: 0.11
Nodes (31): visibleQueueRows(), PAGE_DELAY_MS, SempListBody, SempRow, subscriptionRows(), SUBSCRIPTIONS_PAGE_SIZE, subscriptionsRpc(), unfilteredPrimarySempContext() (+23 more)

### Community 173 - "connections/module.ts"
Cohesion: 0.05
Nodes (39): coerceConnConfig(), CONN_MODE_VALUES, CONN_MODES_VALUES, ConnDeploymentConfig, ConnMode, ConnModes, DEFAULT_CONN_CONFIG, DeploymentConfig (+31 more)

### Community 174 - "tls.go"
Cohesion: 0.04
Nodes (37): Auditing an action, Changing the TLS files, Gateway and Admin How-tos, Writing a config.yaml by hand (development only), certHolder, standardRoots, browserKeyProblem(), newCertHolder() (+29 more)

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
Cohesion: 0.08
Nodes (37): boot(), DEFAULT_LOG_LEVEL, LogLevel, DEBUG, ERROR, INFO, SILENT, WARN (+29 more)

### Community 181 - "access.go"
Cohesion: 0.16
Nodes (12): Gateway contract cases, clientIP(), normalizeAddr(), prefixContains(), accessConfig, apiError, clientCtxKey, refusalError (+4 more)

### Community 182 - "runChecks"
Cohesion: 0.12
Nodes (34): adminSession(), configureGateway(), createScratch(), errorCode(), expect(), invalidProblem(), basisMoved(), createCookieJar() (+26 more)

### Community 183 - "gateway"
Cohesion: 0.12
Nodes (16): APP_VERSION, args, context, dockerfile, build, cap_drop, container_name, image (+8 more)

### Community 184 - "Certificates"
Cohesion: 0.11
Nodes (18): Adding a trusted CA, Before anything is sent, Certificates, Deleting a trusted CA, Expiry marks, From the certificate checks, From the file name and the files, From the session and the gateway (+10 more)

### Community 185 - "env"
Cohesion: 0.12
Nodes (16): BUILD_TARGETS, DIGEST, GH_TOKEN, IMAGE, IMAGE_SHIPPED, LATEST, LEG, META (+8 more)

### Community 186 - "User Mgmt."
Cohesion: 0.12
Nodes (16): Adding a user, Deleting a user, Editing a user, Entitlements, Finding a user, Forcing a password change, How the wildcard matches, Modules (+8 more)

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
Nodes (15): QueueDetailPopup, IDLE_PAUSE_MS, POLL_INTERVAL_MS, DetailResult, TopicsResult, advance(), body(), dialog() (+7 more)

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
Cohesion: 0.15
Nodes (22): CONSUMER_FIELDS, FieldSpec, INFO_FIELDS, listedQueue(), listedQueues(), NO_RATES, parseQueueInfo(), QueueInfo (+14 more)

### Community 196 - "issueCert"
Cohesion: 0.33
Nodes (7): keyLine(), issueCert(), issueExpiredCert(), makeCA(), resolutionOverride(), rsaKeyPair(), writeMaterial()

### Community 197 - "Configure"
Cohesion: 0.29
Nodes (7): Audit settings, Configure, Connection modes, Environment variables, Sessions and sign-in, What users may open, Who can reach the gateway

### Community 198 - "SEMP v1 Pagination (Queue Subscription Explorer)"
Cohesion: 0.67
Nodes (3): code:ts (let body: string | null = INITIAL_BODY;       // <rpc>…<num-), SEMP v1 Pagination (Queue Subscription Explorer), Topic intersection filter

### Community 199 - "tls-certificates/service.ts"
Cohesion: 0.16
Nodes (12): CertificateBody, CertInfo, StandardRoots, TlsService, TlsView, TrustBody, TrustFile, RFC-3339 (+4 more)

### Community 200 - "fileConfigFromConfig"
Cohesion: 0.13
Nodes (18): config, envOverrides(), fileConfigFromConfig(), levelName(), onFailureOrDefault(), prefixStrings(), TestEnvOverrides_EveryVariableAndBoolParsing(), TestFileConfigFromConfig_NewFieldsUnsetGiveTheDefaults() (+10 more)

### Community 201 - "run"
Cohesion: 0.29
Nodes (15): abort(), browserOn(), compose(), connectBrowser(), describeBroker(), insecure(), maskSecrets(), main() (+7 more)

### Community 203 - "detail.ts"
Cohesion: 0.08
Nodes (49): createQueueDetail(), delay(), finish(), onPollerState(), readTopics(), renderBody(), renderStatus(), run() (+41 more)

### Community 204 - "collectDetails"
Cohesion: 0.16
Nodes (14): askLine(), askSecret(), checkedAlias(), collectDetails(), aliasAddress(), detailsFileText(), dnsRule(), dnsServers() (+6 more)

### Community 206 - "connection-management/service.ts"
Cohesion: 0.21
Nodes (6): connPath(), createConnMgmtService(), ManagedConnRecord, ManagedConnVpn, VpnLookup, CONN

### Community 207 - "Certificates from the console"
Cohesion: 0.22
Nodes (9): Audit trail, Certificates from the console, Letting the console manage them, Locking them, Paths come from the environment, Restart gateway, What applies at once, The checks (+1 more)

### Community 208 - "live"
Cohesion: 0.14
Nodes (6): TestAuditor_NilRecordsNothing(), auditor, hostedHandler, live, liveSettings, gateDirect()

### Community 209 - "gateway-settings/service.ts"
Cohesion: 0.18
Nodes (5): ClientSeen, createSettingsService(), GatewaySettings, SettingsView, SETTINGS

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

### Community 215 - "settingsFile"
Cohesion: 0.27
Nodes (4): configSource, newSettingsFile(), settingsFile, stagedSettings

### Community 216 - "binaries"
Cohesion: 0.20
Nodes (10): env, if, needs, runs-on, strategy, NO_COLOR, binaries, target (+2 more)

### Community 217 - "tag.yml"
Cohesion: 0.22
Nodes (8): env, RELEASE_BUNDLES, RELEASE_COMPOSE, name, on, push, permissions, tags

### Community 218 - "publish"
Cohesion: 0.29
Nodes (8): concurrency, cancel-in-progress, group, publish, concurrency, if, needs, runs-on

### Community 220 - "docker-compose.e2e.yaml"
Cohesion: 0.29
Nodes (6): name, services, volumes, backup, data, direct-data

### Community 221 - "environment"
Cohesion: 0.38
Nodes (7): environment, LOG_LEVEL, SMU_ADMIN_PASSWORD_FILE, SMU_CONN_MODES, SMU_SSL_SKIP_CERT_VERIFY, SMU_SSL_TRUSTDIR, environment

### Community 222 - "image"
Cohesion: 0.29
Nodes (7): DOCKERFILE, PLATFORMS, env, if, needs, runs-on, image

### Community 223 - "entitled"
Cohesion: 0.43
Nodes (5): anyMatch(), entitled(), matchGlob(), TestEntitled(), TestMatchGlob_Conformance()

### Community 224 - "totpGuard"
Cohesion: 0.33
Nodes (4): Adding a sign-in step, need(), TestNeed_RuleOverEveryModeAdminAndEnrolment(), totpGuard

### Community 225 - "How the tests are organized"
Cohesion: 0.33
Nodes (6): Demo and fake gateway suite, Go suite, How the tests are organized, Layout of tests, Type check and lint, Web suite

### Community 226 - "End-to-end run"
Cohesion: 0.40
Nodes (5): Broker details, End-to-end run, Requirements, What it changes, What it does

### Community 227 - "eslint.config.mjs"
Cohesion: 0.40
Nodes (4): NO_CONSOLE, NO_GET_BY_ID, typescript-eslint@8.74.0, typescript-eslint

### Community 230 - "createConnTabs"
Cohesion: 0.83
Nodes (4): createConnTabs(), render(), setTabActive(), show()

### Community 231 - "Security model"
Cohesion: 0.67
Nodes (3): Security model, What it does not enforce, What the gateway enforces

## Ambiguous Edges - Review These
- `queue-copy ui-modal` → `tests core/dom`  [AMBIGUOUS]
  tests/core/dom.test.ts · relation: conceptually_related_to

## Knowledge Gaps
- **102 isolated node(s):** `github.com/solace/go-web-proxy`, `RFC-2606`, `NO_COLOR`, `APP_VERSION`, `RFC-5280` (+97 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1912 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **41 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `session.ts`, `createManagedPanel`, `state.js`, `panel.ts`, `queue-monitor/module.ts`, `prefs.ts`, `managed-panel.ts`, `vite.config.ts`, `gateway/index.ts`, `devDependencies`, `queue-source.ts`, `queue-copy/ui-events.ts`, `backup.ts`, `backup/module.test.ts`, `file-kind.ts`, `createGateway`, `utils.ts`, `boot.managed.ts`, `user-management/module.test.ts`, `backup/service.ts`, `queue-monitor/service.ts`, `connections/module.ts`, `router.ts`, `required`, `poller.test.ts`, `tls-certificates/module.test.ts`, `gateway-settings/module.test.ts`, `tls.ts`, `message.ts`, `detail.test.ts`, `service-verify.ts`, `user-management/service.ts`, `tls-certificates/service.ts`, `detail.ts`, `broker-hosts.test.ts`, `connection-management/service.ts`, `createQueuePicker`, `gateway-settings/service.ts`, `queue-copy/module.ts`, `contract.test.ts`, `seed.ts`, `throttle.ts`, `package.json`, `required`, `dest-provisioned.test.ts`, `managed-semp-filter.ts`, `notification-center/index.ts`, `managed-panel.test.ts`, `showToast`, `demo-flow.test.ts`, `routes.test.ts`, `mock-broker/fixtures.ts`, `queue-monitor/service.test.ts`?**
  _High betweenness centrality (0.117) - this node is a cross-community bridge._
- **Are the 122 inferred relationships involving `newManagedEnv()` (e.g. with `Writing to the store` and `TestBackupAPI_ActionsAreAudited()`) actually correct?**
  _`newManagedEnv()` has 122 INFERRED edges - model-reasoned connections that need verification._
- **What connects `github.com/solace/go-web-proxy`, `RFC-2606`, `NO_COLOR` to the rest of the system?**
  _102 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `session.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06560283687943262 - nodes in this community are weakly interconnected._
- **Why does `writer` connect `backup.go` to `fileutil.go`, `log/slog.Logger`, `net/http.ResponseWriter`, `developer-guide.md`, `context.Context`, `writer_test.go`, `checksums`, `access.go`, `settingsFile`, `store`, `fileutil_test.go`, `testing.T`?**
  _High betweenness centrality (0.064) - this node is a cross-community bridge._
- **Are the 114 inferred relationships involving `expect()` (e.g. with `expectRev()` and `expectStale()`) actually correct?**
  _`expect()` has 114 INFERRED edges - model-reasoned connections that need verification._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `queue-copy ui-modal` and `tests core/dom`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._