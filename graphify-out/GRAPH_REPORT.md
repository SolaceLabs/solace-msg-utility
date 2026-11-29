# Graph Report - smu-dirty  (2026-11-29)

## Corpus Check
- 399 files · ~815,624 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 34 file(s) not represented in the graph (top: .css 26, (none) 7, .dockerignore 1)

## Summary
- 5858 nodes · 18919 edges · 213 communities (174 shown, 39 thin omitted)
- Extraction: 87% EXTRACTED · 13% INFERRED · 0% AMBIGUOUS · INFERRED: 2430 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `6772f44e`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- broker/store.ts
- managed-panel.ts
- tls_test.go
- relay_test.go
- semp-client Test Suite
- Architecture
- semp-client.ts
- core event-bus
- vitest
- tlsManager
- queue-monitor/module.ts
- createSlideChoice
- Testing Requirements
- QueueBrowserModule (priority 30)
- Queue Browser Screenshot
- access_test.go
- connections/module.ts
- scripts
- writer_test.go
- backup_test.go
- Git Workflow & Release Process
- vite.config.ts
- gateway/index.ts
- testing.T
- totp.go
- pages_test.go
- mock-broker/fixtures.ts
- e2e.mjs
- e2e-lib.mjs
- check-bundles.mjs
- queue-source.ts
- queue-copy/ui-events.ts
- backup.ts
- backup/module.test.ts
- initDetails
- createGateway
- utils.ts
- dist/js/solclient.js (Solace JS SDK)
- go_pkg_sync
- boot.managed.ts
- storecrypt_test.go
- net/http.ResponseWriter
- time.Time
- sealer
- connections/types.ts
- journal
- ui.selectMessage
- backup.go
- newFakeClock
- authPages
- checksums
- queue-discovery index.html
- poller.test.ts
- samples.test.ts
- tls-certificates/module.test.ts
- tests variants
- managed-api.ts
- tls.ts
- log/slog.Logger
- fileutil_test.go
- queue-discovery module
- newReverseProxy
- Direct demo (`demo.html`)
- message.ts
- Managed Variant (RBAC)
- store_test.go
- state.ts
- runDirectChecks
- Deployment Guide
- managed.go
- dev.sh
- compilerOptions
- detail-view.ts
- user-guide.mjs
- SEMP v2 Paged Discovery (core library)
- session
- Gateway Settings
- broker-hosts.test.ts
- .serveIndex
- createQueuePicker
- DOM Template System
- Cross-Module Event Flow
- queue-copy/ui.ts
- Kernel Test Suite
- ManagedResult
- Solace Client Service
- defaultConfig
- User Guide
- contract.test.ts
- backup_api.go
- net.Conn
- panel.ts
- keyfile_test.go
- manual-to-md.mjs
- queue-browser/service.test.ts
- newManagedEnv
- sempContext Test Suite
- dev.ps1
- Features
- Contributing
- Deployment Options
- package.json
- Blob URL deferred revoke
- SEMP v1 XML response parsing
- user-management/module.ts
- dest-provisioned.test.ts
- restart_test.go
- connection-management/module.ts
- module-registry-plugin.mjs
- gateway/types.ts
- queue-subscription-explorer ui
- ui-modal.ts
- notification-center/index.ts
- <!-- @module-templates --> marker
- README
- managed-panel.test.ts
- proxy.go (handlers)
- tls.go (server cert + trust pool)
- showToast
- demo-flow.test.ts
- configfile_test.go
- createPages
- Two-factor sign-in
- router.ts
- routes.test.ts
- routes.test.ts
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
- queue-monitor/module.test.ts
- User Guide
- backup_api_test.go
- prefs.ts
- Connections
- queue-discovery module.ts
- tls_api_test.go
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
- session-activity.ts
- vite-build.mjs
- smf_test.go
- queue-discovery ui.js
- ConnectionsModule Test Suite
- Testing
- proxy_test.go
- connections module.ts
- Queue Browser
- trustHolder
- Provisioned Mode
- Provisioned connections
- settings.ts
- code:ts (for await (const page of createSempDiscovery(sempCtx).fetchV)
- currentUser
- about/module.test.ts
- queue-monitor/service.ts
- managed-profile.ts
- testing.T
- Code Standards
- contract_test.go
- Administration
- Backup & Restore
- Queue Copy
- required
- configfile.go
- runChecks
- tsconfig.test.json
- Certificates
- csp.mjs
- User Mgmt.
- compose.ts
- Queue Copy: Verify Flow & Broker Bug Workaround
- Queue Browser Internal Architecture
- System Overview
- detail.test.ts
- CSS Organization
- Module Isolation
- queue-subscription-explorer/module.ts
- parse.ts
- issueCert
- Configure
- SEMP v1 Pagination (Queue Subscription Explorer)
- Audit trail
- serveUntilStopped
- run
- clientGoneError
- detail-view.test.ts
- writeFailedError
- SessionActivity
- Adding a New Module
- Certificates from the console
- newRootHandler
- npm-audit-gate.mjs
- RowList
- auditMissing
- syncBuffer

## God Nodes (most connected - your core abstractions)
1. `newManagedEnv()` - 181 edges
2. `vitest` - 141 edges
3. `quietLogger()` - 101 edges
4. `store` - 100 edges
5. `AppContext` - 75 edges
6. `loadModuleDOM()` - 72 edges
7. `writeFile()` - 70 edges
8. `managedHandler` - 69 edges
9. `required()` - 64 edges
10. `runChecks()` - 63 edges

## Surprising Connections (you probably didn't know these)
- `What applies at once` --references--> `standardRoots`  [INFERRED]
  docs/provisioned-mode.md → go-web-proxy/tls.go
- `Stored files and recovery` --references--> `txn`  [INFERRED]
  docs/provisioned-mode.md → go-web-proxy/writer.go
- `A chapter` --references--> `chapterMarkdown()`  [INFERRED]
  docs/developer-guide.md → scripts/manual-to-md.mjs
- `Test DOM` --references--> `readModuleView()`  [INFERRED]
  docs/testing.md → scripts/module-registry-plugin.mjs
- `Linting` --references--> `confirmDialog()`  [INFERRED]
  docs/developer-guide.md → src/core/components/confirm-dialog/index.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Kernel module installation pipeline** — src_core_kernel_start, src_core_kernel_installmodule, src_core_types_appcontext, src_core_types_pwamodule, src_core_types_registeredmodule [EXTRACTED 0.95]
- **Dual-path queue verification (SEMP vs QueueBrowser fallback)** — queue_copy_verifySource, queue_copy_verifyViaSempV1, queue_copy_verifyViaQueueBrowserAccumulate, queue_copy_normalizeAccessType [EXTRACTED 0.95]
- **SEMP path-only fetch pattern (URL assembled by closure)** — src_core_services_semp_client_createservicesemp, src_core_kernel_sempfetch, src_core_connections_types_sempcontext, src_core_services_semp_discovery_extractnextpath [EXTRACTED 0.95]
- **Containerised gateway: distroless image + named volume + proxy paths** — readme_containerGateway, dockercompose_doc, deploymentdoc_scratchDistroless, deploymentdoc_proxyPathScheme, deploymentdoc_selfSignedCert [EXTRACTED 1.00]
- **Two independent broker connections (Solace client + SEMP REST) sharing one host** — readme_dualConnection, connhtml_brokerHost, connmoduletest_bridgingHooks [INFERRED 0.85]
- **Path-only fetch closure invariant (broker-direct URLs cannot reach the wire)** — sempclienttest_pathOnlyClosure, sempdiscoverytest_nextPageUriStripping, kerneltest_hostedSempFetch, deploymentdoc_proxyPathScheme [INFERRED 0.95]

## Communities (213 total, 39 thin omitted)

### Community 0 - "broker/store.ts"
Cohesion: 0.09
Nodes (57): allQueues(), BINARY_SAMPLE, buildMessage(), CONTENT_TYPES, DESTINATION_FIELDS, fill(), findQueueAnyVpn(), key() (+49 more)

### Community 1 - "managed-panel.ts"
Cohesion: 0.10
Nodes (44): managedErrorMessage(), createManagedService(), ConnectOutcome, ConnectPart, connectProvisioned(), failure(), gatewayCodeOf(), outcomeDetails() (+36 more)

### Community 2 - "tls_test.go"
Cohesion: 0.08
Nodes (66): writeFile(), testCertPair, testCertSpec, buildTrustPool(), encodeCertificates(), fileExists(), formatFingerprint(), generateSelfSigned() (+58 more)

### Community 3 - "relay_test.go"
Cohesion: 0.14
Nodes (34): errReader, fakeBroker, logLine(), answerJSON(), newRelayEnv(), TestRelay_AddsTheStoredCredentialAndDropsTheBrowsers(), TestRelay_EntitlementIsTheBrokers(), TestRelay_GoesUnderTheConnectionsURLPath() (+26 more)

### Community 4 - "semp-client Test Suite"
Cohesion: 0.14
Nodes (5): queue-subscription-explorer service Test Suite, makeHooks (test helper), semp-client Test Suite, allPages async generator drain helper, semp-discovery Test Suite

### Community 5 - "Architecture"
Cohesion: 0.10
Nodes (8): Architecture, code:block10 (Solace Broker), code:block6 (Kernel), code:ts (import { logger } from '../../core/logger';), Data Flow: Message Lifecycle, Dependency Injection, Logging, Technology Decisions

### Community 6 - "semp-client.ts"
Cohesion: 0.06
Nodes (42): SEMP_PROBE_TIMEOUT_MS, buildBrokerUrl(), sempFetch(), Kernel, SHELL_IDS, createServiceSemp(), connect(), log (+34 more)

### Community 7 - "core event-bus"
Cohesion: 0.08
Nodes (30): core event-bus, core solace-publisher service, loadModuleDOM helper, resetQueueBrowserState helper, queue-copy module, queue-discovery module, queue-subscription-explorer module, queue-copy service-copy (+22 more)

### Community 8 - "vitest"
Cohesion: 0.04
Nodes (81): Event Handling, Integration tests, Module tests, vitest, QueuePicker, DeploymentConfig, DEFAULT_CONNECT_TIMEOUT_MS, createEventBus() (+73 more)

### Community 9 - "tlsManager"
Cohesion: 0.06
Nodes (26): certHolder, browserKeyProblem(), newCertHolder(), newTLSManager(), parseCertificatePEM(), parseKeyPEM(), pemCertificates(), probeWritable() (+18 more)

### Community 10 - "queue-monitor/module.ts"
Cohesion: 0.13
Nodes (29): GROUPS, KIND_OF, log, QueueRow, rowKey(), bodyHtml(), CHOOSABLE_COLUMNS, ColumnDef (+21 more)

### Community 11 - "createSlideChoice"
Cohesion: 0.12
Nodes (18): Code Conventions, CSS, DOM Access, Error Handling, File Organization, Linting, Logging standard, Modals (+10 more)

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
Cohesion: 0.14
Nodes (29): clientACL(), aclChain(), prefixes(), rawStatusLine(), TestClientACL_Allowed(), TestClientACL_BadPeerFailsClosed(), TestClientACL_DeniedIsOpaque403(), TestClientACL_EmptyAllowListAdmitsEveryClient() (+21 more)

### Community 16 - "connections/module.ts"
Cohesion: 0.06
Nodes (44): coerceConnConfig(), CONN_MODE_VALUES, CONN_MODES_VALUES, ConnDeploymentConfig, ConnMode, ConnModes, DEFAULT_CONN_CONFIG, resolveConnTabs() (+36 more)

### Community 17 - "scripts"
Cohesion: 0.08
Nodes (24): scripts, audit:gate, build, build:admin, build:all, build:demo, build:no-payload, build:no-queue-copy (+16 more)

### Community 18 - "writer_test.go"
Cohesion: 0.09
Nodes (39): Writing to the store, fileOfSchedule(), changedOnDiskError, refusalError, staleError, checkRev(), countAdmins(), txn (+31 more)

### Community 19 - "backup_test.go"
Cohesion: 0.17
Nodes (22): backupFixtureFrom(), newBackupFixture(), slicesIndexUser(), TestBackupService_ConcurrentSavesLeaveDiskAndMemoryEqual(), TestBackupService_DirProblem(), TestBackupService_ExportAndImportRoundTripTwoFactor(), TestBackupService_FailedWriteChangesNothing(), TestBackupService_LoadRefusesADamagedSchedule() (+14 more)

### Community 20 - "Git Workflow & Release Process"
Cohesion: 0.08
Nodes (24): 1. Bump `package.json`, 2. Tag the release commit, 3. Publish the GitHub Release, code:bash (npm ci), code:bash (git checkout -b release/3.4.0), code:bash (git checkout main), code:bash (gh release create v3.4.0 \), code:bash (gh run watch) (+16 more)

### Community 21 - "vite.config.ts"
Cohesion: 0.08
Nodes (15): moduleRegistryPlugin(), scripts/vite-build.mjs wrapper, src/main.ts application bootstrap, modules, TS path aliases (@core, @modules), MOCK_REDIRECTS table, appVersion, DEMO_BOOTS (+7 more)

### Community 22 - "gateway/index.ts"
Cohesion: 0.06
Nodes (40): BackupDeps, BackupsState, EnrolResult, GatewayFaults, GatewaySnapshot, PageResult, responseHeaders(), SignInResult (+32 more)

### Community 23 - "testing.T"
Cohesion: 0.06
Nodes (67): fileLines(), newAuditEnv(), TestAudit_AccessEntriesOnlyWhileEnabled(), TestAudit_ALostRecordIsLoggedLoudlyWithItsFields(), TestAudit_ConcurrentRecordsAreWholeLines(), TestAudit_EntryShapeFieldOrderAndTime(), TestAudit_MessageCannotBreakTheLine(), TestAudit_OversizedLineGoesToAnEmptyFile() (+59 more)

### Community 24 - "totp.go"
Cohesion: 0.10
Nodes (31): TestBuildManagedRoutes_PagesAndAPIShareTheReplayGuard(), checkTwoFactor(), groupSecret(), newTOTPGuard(), normaliseRecoveryCode(), qrSVG(), recoveryIndex(), loadTOTPVectors() (+23 more)

### Community 25 - "pages_test.go"
Cohesion: 0.12
Nodes (83): newClientWatch(), beginEnrol(), codeForm(), confirmForm(), cookieEnded(), expectPage(), expectRedirect(), managedEnv (+75 more)

### Community 26 - "mock-broker/fixtures.ts"
Cohesion: 0.07
Nodes (43): Fault, QueueState, resetScenario(), ScenarioState, seedState(), setBrokers(), VpnFixture, DEMO_GATEWAY_MARKER (+35 more)

### Community 27 - "e2e.mjs"
Cohesion: 0.05
Nodes (50): abort(), aliasLookup(), alive(), bindInQueueBrowser(), broker, brokerSecrets, closers, connectBrowser() (+42 more)

### Community 28 - "e2e-lib.mjs"
Cohesion: 0.05
Nodes (58): RFC-5280, RFC-6238, freshCode(), APP_CONNECT_TIMEOUT_MS, AUDIT_FIELDS, AUDIT_REQUIRED, base32Decode(), bitString() (+50 more)

### Community 29 - "check-bundles.mjs"
Cohesion: 0.10
Nodes (21): RFC-2606, ADMIN_BUNDLE, ALLOWED_HOSTS, BUNDLE_CSP, checkBundles(), DEMO_BUNDLE, DEMO_FORBIDDEN, DEMO_MARKERS (+13 more)

### Community 30 - "queue-source.ts"
Cohesion: 0.07
Nodes (25): Factory Pattern, PickerCache, PickQueueOptions, PickQueueResult, Refs, State, Access, accessKey() (+17 more)

### Community 31 - "queue-copy/ui-events.ts"
Cohesion: 0.06
Nodes (30): CardCommonDeps, CardPart, ConnectingCardDeps, createProvisionedConnectionCard(), populateVpns(), render(), setStatus(), fillSelect() (+22 more)

### Community 32 - "backup.ts"
Cohesion: 0.06
Nodes (58): BACKUP_ITER, BackupKey, BackupProblem, BackupSchedule, Basis, canonConn(), canonRows(), canonUser() (+50 more)

### Community 33 - "backup/module.test.ts"
Cohesion: 0.06
Nodes (49): BLOB_URL_REVOKE_DELAY_MS, createWritable(), downloadBlob(), saveBlob(), SaveFilePickerWindow, describeSchedule(), diffLines(), MAX_IMPORT_BYTES (+41 more)

### Community 34 - "initDetails"
Cohesion: 0.07
Nodes (53): detectKind(), FileKind, FTYP_BRANDS, has(), imageSize(), JPEG_SOF, jpegSize(), kind() (+45 more)

### Community 35 - "createGateway"
Cohesion: 0.10
Nodes (38): clock(), acceptedStep(), base32(), frac32(), HASH_RULE, hashRecovery(), isTwoFactorMode(), newRecoveryCodes() (+30 more)

### Community 36 - "utils.ts"
Cohesion: 0.19
Nodes (16): formatUtc(), isValidHost(), isValidPort(), levelsIntersect(), rec(), LITERAL_STAR_SENTINEL, matchContains(), matchString() (+8 more)

### Community 38 - "go_pkg_sync"
Cohesion: 0.07
Nodes (24): setForwarded(), openSocket, isShowRPC(), newSEMPRelay(), newUserCounter(), parseRelayPath(), safeSegment(), TestIsShowRPC() (+16 more)

### Community 39 - "boot.managed.ts"
Cohesion: 0.08
Nodes (32): boot(), boot(), clearSnapshot(), DemoSnapshot, ManagedDemo, PANEL_SEEN_KEY, readSnapshot(), SNAPSHOT_KEY (+24 more)

### Community 40 - "storecrypt_test.go"
Cohesion: 0.10
Nodes (19): checkPassphrase(), checkPasswordPolicy(), passwordRuleError(), TestPasswordRuleError_NamesTheMinimum(), newChecksums(), TestChecksums_AbsenceIsRemembered(), TestChecksums_AnUnreadableFileIsNotAChangeOnDisk(), TestChecksums_AStoreKeyOfTheWrongLengthIsRefused() (+11 more)

### Community 41 - "net/http.ResponseWriter"
Cohesion: 0.11
Nodes (20): auditCall, auditWriter, auditWrote, bodyDeadline(), connectionSaveAction(), decodeJSON(), decodeJSONLimit(), pathTarget() (+12 more)

### Community 42 - "time.Time"
Cohesion: 0.06
Nodes (36): Gateway contract cases, clientIP(), normalizeAddr(), prefixContains(), accessConfig, apiError, bucket, clientCtxKey (+28 more)

### Community 43 - "sealer"
Cohesion: 0.30
Nodes (3): sealer, storeHeader(), storeRole

### Community 44 - "connections/types.ts"
Cohesion: 0.11
Nodes (20): ConnectionConfig, ConnectionCredentials, SolaceConfig, gatewayWsUrl(), SolaceDial, ConnectStart, createServiceSolace(), cleanup() (+12 more)

### Community 45 - "journal"
Cohesion: 0.09
Nodes (21): checkJournalName(), commitJournal(), journalTargetNames(), parseTxn(), recoverDir(), restoreFiles(), sweepLeftovers(), sweepLeftoversOf() (+13 more)

### Community 46 - "ui.selectMessage"
Cohesion: 0.33
Nodes (6): createServiceEvents, ui.getFullMessageJson, initDetails (ui-details), onBrowserUp handler, onMessage handler, ui.selectMessage

### Community 47 - "backup.go"
Cohesion: 0.07
Nodes (27): backupName(), connName(), diffByName(), flattenSettings(), mergeByName(), monthSlot(), newBackupService(), nextRun() (+19 more)

### Community 48 - "newFakeClock"
Cohesion: 0.15
Nodes (42): fakeClock, fixed(), newSessions(), newSigninTickets(), newFakeClock(), newTestTickets(), TestSessionCookie_FlagsAndRequestLookup(), TestSessions_AbsoluteExpiry() (+34 more)

### Community 49 - "authPages"
Cohesion: 0.08
Nodes (35): Adding a sign-in step, clientOf(), activeSession, auditFor(), signedInMsg(), signedInRecoveryMsg(), TestAudit_TwoFactorActionsAndMessages(), TestAuditFor_ActorAndClient() (+27 more)

### Community 52 - "poller.test.ts"
Cohesion: 0.14
Nodes (14): createPoller(), abortInFlight(), cancelTimer(), onTimer(), poll(), setState(), Poller, PollerOptions (+6 more)

### Community 53 - "samples.test.ts"
Cohesion: 0.06
Nodes (39): getQueue(), createEmitter(), MockEmitter, QUEUE_STATE, scenario, createQueueBrowser(), interval(), pump() (+31 more)

### Community 54 - "tls-certificates/module.test.ts"
Cohesion: 0.04
Nodes (59): AdminSessionHandlers, createGate(), gateOnAdminSession(), applyGate(), GateOptions, ModuleGate, BackupModule, GatewaySettingsModule (+51 more)

### Community 56 - "managed-api.ts"
Cohesion: 0.05
Nodes (48): AccountControl, AccountControlOptions, AccountUser, createAccountControl(), Exchange, log, MANAGED_ERROR_CODES, managedRequest() (+40 more)

### Community 57 - "tls.ts"
Cohesion: 0.08
Nodes (37): CertInfo, clone(), createTls(), pair(), decode(), DEMO_SUBJECT, error(), fingerprint() (+29 more)

### Community 58 - "log/slog.Logger"
Cohesion: 0.06
Nodes (26): checkAuditOnFailure(), openAuditor(), auditCategory, auditor, configSource, live, recoverPanics(), buildManagedRoutes() (+18 more)

### Community 59 - "fileutil_test.go"
Cohesion: 0.19
Nodes (34): commitStep, newJournal(), recoverDataDir(), crashAfter(), damageTemps(), eachTemp(), failAfter(), newJFix() (+26 more)

### Community 60 - "queue-discovery module"
Cohesion: 0.29
Nodes (8): queue-copy ui, queue-copy ui-modal, queue-discovery module, queue-discovery service, queue-discovery ui, queue-subscription-explorer module, queue-subscription-explorer ui, tests core/dom

### Community 61 - "newReverseProxy"
Cohesion: 0.21
Nodes (22): newAdminHandler(), newReverseProxy(), newUpstreamTransport(), TestAdminHandler_DisabledIs404(), TestAdminHandler_EnabledButNotDeployed(), TestAdminHandler_TrailingSlashRedirects(), TestNewUpstreamTransport_VerifiesThroughTheTrustHolder(), TestReverseProxy_BadPathReturns400() (+14 more)

### Community 62 - "Direct demo (`demo.html`)"
Cohesion: 0.13
Nodes (15): Connecting, Contents, Demo accounts, Demo controls, Demo controls, Demos, Direct demo (`demo.html`), How it differs from a real gateway (+7 more)

### Community 63 - "message.ts"
Cohesion: 0.08
Nodes (36): PAYLOAD_SAMPLES, PayloadSample, buildSample(), AuthenticationScheme, DestinationType, LogLevel, MessageDeliveryModeType, MessagePublisherAcknowledgeMode (+28 more)

### Community 64 - "Managed Variant (RBAC)"
Cohesion: 0.25
Nodes (8): Admin modules + the Go store, Build-time flag, Credential transform (posture only — algorithm is code-only), Discovery filtering + queue-browser guardrails (zero changes to those modules), Kernel gating, managed-connections (the bridge), Managed Variant (RBAC), RBAC state + matchers

### Community 65 - "store_test.go"
Cohesion: 0.10
Nodes (64): TestBackupService_MissingKeyBesideAScheduleRefusesToStart(), TestBuildManagedRoutes_StoreErrorIsReturned(), savedConn, loadStore(), bootstrapFixture(), currentConn(), enrolViewer(), envOf() (+56 more)

### Community 66 - "state.ts"
Cohesion: 0.08
Nodes (38): SempContext, SolacePublisher, ACCUMULATE_IDLE_MS, BIND_PROBE_TIMEOUT_MS, IDLE_TIMEOUT_MS, PUBLISH_CONCURRENCY_HIGH, PUBLISH_CONCURRENCY_LOW, CopyHooks (+30 more)

### Community 67 - "runDirectChecks"
Cohesion: 0.25
Nodes (14): basic(), bindQueue(), closeOpened(), directSempPath(), drain(), sempPreflightProblem(), smfPreflightProblem(), unreachableHint() (+6 more)

### Community 68 - "Deployment Guide"
Cohesion: 0.12
Nodes (11): 1. Solace JavaScript SDK (`solclient.js`), 2. JSZip (`jszip.min.js`), code:bash (docker pull ghcr.io/solacelabs/solace-msg-utility:latest), Configuration, CORS, Deployment Guide, External Runtime Dependencies, Graceful Degradation (+3 more)

### Community 69 - "managed.go"
Cohesion: 0.09
Nodes (28): Changing the TLS files, Gateway and Admin How-tos, auditPre, bodyRev, clientJSON, clientSeenJSON, connJSON, connListJSON (+20 more)

### Community 70 - "dev.sh"
Cohesion: 0.15
Nodes (34): APP_VERSION, c(), ensure_deps(), expand(), finish(), go_test(), has_linux_docker(), host_arch() (+26 more)

### Community 71 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, baseUrl, checkJs, esModuleInterop, module, moduleResolution, outDir (+10 more)

### Community 72 - "detail-view.ts"
Cohesion: 0.11
Nodes (41): escapeHtml(), formatBytes(), createQueueDetail(), onPollerState(), readTopics(), renderBody(), renderStatus(), run() (+33 more)

### Community 73 - "user-guide.mjs"
Cohesion: 0.29
Nodes (7): GUIDE_FILE, GUIDE_LAYOUT, guideMarkdown(), guideParts(), headings(), slugger(), userGuide()

### Community 74 - "SEMP v2 Paged Discovery (core library)"
Cohesion: 0.33
Nodes (6): code:ts (// src/core/services/semp-discovery.ts), code:block12 (while (url) {), Consumers — the `QueueSource` seam, Mock service, SEMP v2 Paged Discovery (core library), Service contract

### Community 75 - "session"
Cohesion: 0.13
Nodes (11): activeTicket, gatedWriter, session, setSigninCookie(), TestSigninCookie_Attributes(), withSession(), sessionCtxKey, sessions (+3 more)

### Community 76 - "Gateway Settings"
Cohesion: 0.10
Nodes (21): A number the page cannot read, A value the gateway refuses, Access, An allow list that would lock you out, Audit trail, Broker trust, Connections, Gateway Settings (+13 more)

### Community 77 - "broker-hosts.test.ts"
Cohesion: 0.09
Nodes (18): BROKER_HOSTS_TEXT, BrokerHosts, BrokerHostsElements, BrokerHostsLocks, BrokerHostsOptions, BrokerHostsText, BrokerHostValues, BrokerType (+10 more)

### Community 78 - ".serveIndex"
Cohesion: 0.22
Nodes (3): adminHandler, setAppPageHeaders(), recordingResponseWriter

### Community 79 - "createQueuePicker"
Cohesion: 0.35
Nodes (17): createQueuePicker(), applyQueueFilter(), applyVpnFilter(), attachHandlers(), chevronSvg(), createDialogDOM(), ensureCache(), fetchQueues() (+9 more)

### Community 80 - "DOM Template System"
Cohesion: 0.29
Nodes (7): Build flavors vs variants, code:block15 (src/modules/<id>/index.html   ← canonical per-module HTML), code:html (<!-- index.html (repo root) — shell only -->), code:block17 (build flow:), code:ts (// src/variants/full.ts — every module the default build shi), DOM Template System, Module registration — variant manifests

### Community 81 - "Cross-Module Event Flow"
Cohesion: 0.40
Nodes (5): code:block4 (Queue Copy                         Connections              ), code:block5 (Any Module                     Kernel                       ), Cross-Module Event Flow, State Change Propagation, VPN-switch handoff (Queue Copy / Queue Browser → Connections)

### Community 82 - "queue-copy/ui.ts"
Cohesion: 0.07
Nodes (54): SlideChoice, CopyMode, DestScope, destScopeOf(), DestType, applyDestMode(), applyDestPrefill(), applyDestType() (+46 more)

### Community 83 - "Kernel Test Suite"
Cohesion: 0.40
Nodes (4): copyToClipboard button feedback test, createMockModule (test helper), setupDOM (test helper), Kernel Test Suite

### Community 84 - "ManagedResult"
Cohesion: 0.19
Nodes (4): ManagedResult, ManagedService, ConnMgmtService, UserMgmtService

### Community 86 - "defaultConfig"
Cohesion: 0.11
Nodes (32): newBackupKey(), openBackup(), sealBackup(), mustSealer(), reseal(), sampleBackup(), sealed(), TestBackup_ABackupWithoutTheSignInKeysReadsThemAsTheDefaults() (+24 more)

### Community 87 - "User Guide"
Cohesion: 0.11
Nodes (18): Change marks, Choosing the columns, Choosing what is read, Contents, Examples, Filtering the rows, Finding a subscription, How the popup reads the broker (+10 more)

### Community 88 - "contract.test.ts"
Cohesion: 0.07
Nodes (47): clientUsernameOk(), sempUsernameOk(), connsProblem(), UpstreamAnswer, BrokerTarget, BROKER_RULE, brokerUsernamesProblem(), canonScheme() (+39 more)

### Community 89 - "backup_api.go"
Cohesion: 0.33
Nodes (9): backupRunJSON, backupScheduleJSON, backupStatusJSON, importBasis, importJSON, importPreviewJSON, importResultJSON, importSourceJSON (+1 more)

### Community 90 - "net.Conn"
Cohesion: 0.24
Nodes (5): Security model, What it does not enforce, What the gateway enforces, deadHijacker, TestRecordingResponseWriter_HijackWithoutSupport()

### Community 91 - "panel.ts"
Cohesion: 0.08
Nodes (54): consume(), authenticatorSection(), rebuild(), refresh(), ManagedPanelDeps, managedSections(), TLS_READ_ONLY_ID, button() (+46 more)

### Community 92 - "keyfile_test.go"
Cohesion: 0.14
Nodes (13): createExclusive(), existingStore(), loadStoreKey(), ownershipHint(), keyDir(), TestCreateExclusive_NeverReplacesAFile(), TestLoadStoreKey_AcceptsANewlineAndWarnsOnLooseMode(), TestLoadStoreKey_CreateFailures() (+5 more)

### Community 93 - "manual-to-md.mjs"
Cohesion: 0.32
Nodes (15): BLOCK_TAGS, blocks(), chapterMarkdown(), codeSpan(), DOCS_URL, escapeText(), fenced(), figure() (+7 more)

### Community 94 - "queue-browser/service.test.ts"
Cohesion: 0.07
Nodes (39): Cross-references, Defensive-guard tests, Global hooks, Node test files, Shared state, Solace mock, Stubbing globals, Test DOM (+31 more)

### Community 95 - "newManagedEnv"
Cohesion: 0.10
Nodes (74): Auditing an action, auditLog, connChanges(), changeUsersBehindTheWriter(), connsWrote(), managedEnv, holdWriter(), named() (+66 more)

### Community 97 - "dev.ps1"
Cohesion: 0.17
Nodes (27): Add-LogText(), Get-HostOs(), Get-Log(), Get-Now(), Install-Deps(), Invoke-GoTest(), Invoke-Logged(), Invoke-TrivyImage() (+19 more)

### Community 98 - "Features"
Cohesion: 0.13
Nodes (15): Connecting to a broker, Connections, Cross-cutting, Documentation, Features, License, Option 1 — Use the hosted version (zero install), Option 2 — Run as a container (one command) (+7 more)

### Community 99 - "Contributing"
Cohesion: 0.17
Nodes (6): Architecture Notes, code:bash (npm install && npm test), Contributing, Development Workflow, Getting Started, Pull Request Checklist

### Community 100 - "Deployment Options"
Cohesion: 0.18
Nodes (11): code:bash (docker run --rm -p 9443:9443 \), code:text (your-server/), code:bash (# Node.js), Containerised Gateway, Deployment Options, Embed in Solace Broker Web UI, Hosted PWA (zero install), Local file (dev exploration only) (+3 more)

### Community 101 - "package.json"
Cohesion: 0.09
Nodes (21): NO_CONSOLE, NO_GET_BY_ID, allowScripts, esbuild@0.25.12, dependencies, jszip, solclientjs, name (+13 more)

### Community 104 - "user-management/module.ts"
Cohesion: 0.05
Nodes (56): Laying out an admin page, AdminTableOptions, createRowList(), addRow(), clear(), count(), readRows(), sync() (+48 more)

### Community 105 - "dest-provisioned.test.ts"
Cohesion: 0.08
Nodes (30): cardError(), cardStatus(), connectBtn(), connectedWithTarget(), { destSempConnect, destSempDisconnect, destSolConnect, destSolDisconnect }, { destSempHooks, destSolHooks }, DIALER, dialling() (+22 more)

### Community 106 - "restart_test.go"
Cohesion: 0.20
Nodes (12): acceptWatch, restartRequester(), noRedirects(), postTo(), restartServe(), sessionFromResponse(), signInBootstrapAdmin(), TestRestartRequester_RemembersOneRequestAndNeverBlocks() (+4 more)

### Community 107 - "connection-management/module.ts"
Cohesion: 0.06
Nodes (37): pickQueue() reusable picker, ConfirmOptions, attachBackdropClose(), setError(), createOptionalField(), OptionalField, OptionalFieldElements, createSegmented() (+29 more)

### Community 108 - "module-registry-plugin.mjs"
Cohesion: 0.18
Nodes (20): Vendor scripts, activeModuleEntries(), activeModuleIds(), extractModuleEntries(), extractModuleIds(), inlineFigures(), MODULE_BASE_MARKER, MODULE_HELP_MARKER (+12 more)

### Community 109 - "gateway/types.ts"
Cohesion: 0.07
Nodes (34): TwoFactorState, DialResponse, ManagedConnection, ManagedProfile, ManagedVpn, QGlob, TwoFactorMode, BackupDoc (+26 more)

### Community 111 - "ui-modal.ts"
Cohesion: 0.11
Nodes (29): filterSempFetch(), isListedVpn(), rowField(), SempFetch, AccessExplanation, AccessLevel, ALWAYS_VISIBLE, canOperate() (+21 more)

### Community 112 - "notification-center/index.ts"
Cohesion: 0.11
Nodes (24): createNotificationCenter(), changed(), defaultStorage(), el(), isEntry(), LEVELS, log, mountNotificationBell() (+16 more)

### Community 113 - "<!-- @module-templates --> marker"
Cohesion: 0.27
Nodes (9): Queue Browser module template, Queue Copy module template, Queue Discovery module template, Queue Subscription Explorer module template, Desktop-only viewport gate, App Shell index.html, <!-- @module-templates --> marker, Sidebar (nav + status footer) (+1 more)

### Community 115 - "managed-panel.test.ts"
Cohesion: 0.08
Nodes (26): account(), activityMock, clickConnect(), connectError(), connectToB1Vpn1(), connectWithSession(), directConnect(), directSempConnect() (+18 more)

### Community 118 - "showToast"
Cohesion: 0.10
Nodes (25): askReload(), goneMessage(), handleConflict(), STALE_IMPORT_MESSAGE, staleMessage(), confirmDialog(), ManagedError, showToast() (+17 more)

### Community 119 - "demo-flow.test.ts"
Cohesion: 0.06
Nodes (43): AppContext (Dependency Injection), EventBus (Cross-Module Communication), Key Concepts, The Module Contract, PwaModule, QueueCopyModule, QueueMonitorModule, ACTIVE_MODULES (+35 more)

### Community 120 - "configfile_test.go"
Cohesion: 0.11
Nodes (46): Writing a config.yaml by hand (development only), TestParseCIDRs(), configVerifier(), decodeConfigFile(), defaultFileConfig(), encodeConfigFile(), parseCIDRs(), resolveConfig() (+38 more)

### Community 121 - "createPages"
Cohesion: 0.26
Nodes (20): groupSecret(), createPages(), codeField(), field(), frame(), hidden(), hide(), open() (+12 more)

### Community 122 - "Two-factor sign-in"
Cohesion: 0.22
Nodes (9): A lost phone, Backups and two-factor, Choosing a mode, Recovery codes, Setting it up, Signing in with a code, The gateway's clock, Troubleshooting (+1 more)

### Community 123 - "router.ts"
Cohesion: 0.12
Nodes (36): docOf(), glob(), openBackup(), port(), totpDoc(), createRouter(), handle(), match() (+28 more)

### Community 124 - "routes.test.ts"
Cohesion: 0.20
Nodes (4): fire(), GLOBALS, pending(), shell

### Community 125 - "routes.test.ts"
Cohesion: 0.09
Nodes (27): delay(), handleSemp(), hostedResponse(), installMockServer(), json(), MockRoute, MockServerOptions, readBody() (+19 more)

### Community 126 - "queue-monitor/service.test.ts"
Cohesion: 0.12
Nodes (23): QueueDetail, ALL_VPNS, PAGE_SIZE, pollTargets(), CLIENTS, clientsXml(), DETAIL_FIELDS, detailReply() (+15 more)

### Community 127 - "main_test.go"
Cohesion: 0.20
Nodes (29): boolEnv(), loadConfig(), parseStrictBool(), expectLogged(), gatewayClient(), gatewayDir(), startServe(), TestLoadConfig_Defaults() (+21 more)

### Community 131 - "state.js"
Cohesion: 0.04
Nodes (77): Circular Dependency Resolution, solaceErrorText(), icons, MAX_BROWSER_BINDINGS, MAX_STORED_BYTES_PER_QUEUE, showPayload(), log, QueueBrowserModule (+69 more)

### Community 132 - "Developer Guide"
Cohesion: 0.12
Nodes (17): A chapter, Build commands, Build internals, Build-time feature flags, Building variants, Contents, Developer Guide, Figures (+9 more)

### Community 136 - "queue-monitor/module.test.ts"
Cohesion: 0.10
Nodes (20): TargetResult, makeRow(), activate(), answer(), baseRows(), bodyText(), check(), connect() (+12 more)

### Community 137 - "User Guide"
Cohesion: 0.13
Nodes (15): Adding a connection, Client (messaging), Conn. Mgmt, Deleting a connection, Editing a connection, Finding a connection, Message VPNs, Passwords (+7 more)

### Community 138 - "backup_api_test.go"
Cohesion: 0.15
Nodes (37): decodeTo(), expectInvalid(), expectRev(), expectStale(), managedEnv, jsonBody(), mustBody(), scheduleBody() (+29 more)

### Community 139 - "prefs.ts"
Cohesion: 0.20
Nodes (10): ColumnPrefs, COLUMNS_STORAGE_KEY, createColumnPrefs(), defaultStorage(), log, DEFAULTS, get(), KNOWN (+2 more)

### Community 140 - "Connections"
Cohesion: 0.09
Nodes (22): Advanced Settings, Basic and OAuth2, Client Name Identifier, Connecting SEMP, Connecting the Solace client, Connections, Finding your way around, Max Messages per Queue (+14 more)

### Community 142 - "tls_api_test.go"
Cohesion: 0.17
Nodes (22): decodeCertAnswer(), decodeState(), managedEnv, stateNames(), TestClip(), TestTLSAPI_AddTrustDerivesTheNameAndAudits(), TestTLSAPI_AddTrustRefusals(), TestTLSAPI_AddTrustWithANameAndABundle() (+14 more)

### Community 148 - "Kernel.installModule"
Cohesion: 0.13
Nodes (14): compareMsgIds, fetchNewestMsgIdViaSempV1, normalizeAccessType, parseSempV1Response, verifySource, verifyViaQueueBrowserAccumulate, verifyViaSempV1, createService (subscription-explorer) (+6 more)

### Community 152 - "devDependencies"
Cohesion: 0.18
Nodes (11): devDependencies, eslint, jsdom, playwright-core, @types/node, typescript, typescript-eslint, vite (+3 more)

### Community 154 - "store"
Cohesion: 0.05
Nodes (64): sessionEnders(), TestBackup_SharedVector(), backupDoc, brokerTarget, clientRec, connRec, connsDoc, TestContract_Validation() (+56 more)

### Community 155 - "session-activity.ts"
Cohesion: 0.27
Nodes (11): createSessionActivity(), onInput(), send(), INPUTS, KEEPALIVE_INTERVAL_MS, keepSessionAlive(), SessionActivityOptions, answered() (+3 more)

### Community 156 - "vite-build.mjs"
Cohesion: 0.17
Nodes (9): argv, child, CUSTOM_FLAGS, env, passthrough, require, viteBin, vitePkg (+1 more)

### Community 157 - "smf_test.go"
Cohesion: 0.10
Nodes (33): dialBody(), managedEnv, TestDial_ConnectsAreRateLimitedPerUser(), TestDial_ConnectsPerMinuteIsReadLive(), TestDial_IsAuditedOnlyWhileAccessIsOn(), TestDial_IssuesTheVPNCredential(), TestDial_PathRoundTripsThroughTheGate(), TestDial_Refusals() (+25 more)

### Community 159 - "ConnectionsModule Test Suite"
Cohesion: 0.14
Nodes (4): Connections module HTML template, createTestContext (test helper), ConnectionsModule Test Suite, connections/ui Test Suite

### Community 160 - "Testing"
Cohesion: 0.18
Nodes (11): Contents, Coverage policy, End-to-end run, Requirements, Running the tests, Testing, Thresholds and floors, v8 ignore policy (+3 more)

### Community 161 - "proxy_test.go"
Cohesion: 0.06
Nodes (51): hostedInfo, TestRecoverPanics_LetsAbortHandlerThrough(), TestRecoverPanics_LogsAndAnswers500(), gateway config struct + loadConfig, go-web-proxy main (gateway entrypoint), root mux (hosted/proxy/pwa routing), accessLog(), appIndexFile() (+43 more)

### Community 163 - "Queue Browser"
Cohesion: 0.12
Nodes (16): Binding to a queue, Deleting messages, Download Content, Download Full, Downloading messages, Filtering messages, Forwarding messages, If your page shows no payloads (+8 more)

### Community 164 - "trustHolder"
Cohesion: 0.09
Nodes (18): newLive(), TestLive_ApplyCarriesSkipVerifyIntoTheTrustHolder(), TestLive_ApplyCarriesStandardRootsIntoTheTrustHolder(), TestBuildManagedRoutes_UnreadableScheduleIsReturned(), TestNewManagedRouting_AuditLogErrorIsReturned(), TestNewManagedRouting_DisabledIsNil(), TestNewManagedRouting_Enabled(), dialUpstreamTLS() (+10 more)

### Community 165 - "Provisioned Mode"
Cohesion: 0.20
Nodes (10): Administer, Back up and restore, Contents, How it works, Provisioned Mode, Security checklist, Start it, Stored files and recovery (+2 more)

### Community 166 - "Provisioned connections"
Cohesion: 0.12
Nodes (17): Changing your password, Connecting to a broker, Disconnecting and signing out, Other messages, Provisioned connections, Refreshing your list, Setting it up, Signing in (+9 more)

### Community 167 - "settings.ts"
Cohesion: 0.12
Nodes (28): usersProblem(), cidrList(), clone(), connModesProblem(), createSettings(), DEFAULTS, fileDefaults(), ipv6Groups() (+20 more)

### Community 169 - "currentUser"
Cohesion: 0.17
Nodes (24): savedUser, currentUser(), newStoreWithFixtures(), putUser(), TestStore_DeleteUser_Refusals(), TestStore_IfUnchanged(), TestStore_IsAdmin(), TestStore_ListUsers_ReturnsDeepCopy() (+16 more)

### Community 170 - "about/module.test.ts"
Cohesion: 0.12
Nodes (17): AboutModule, contentsButton(), followReading(), installManual(), show(), turnTo(), installTabs(), scrollPaneOf() (+9 more)

### Community 172 - "queue-monitor/service.ts"
Cohesion: 0.21
Nodes (24): visibleQueueRows(), subscriptionRows(), SUBSCRIPTIONS_PAGE_SIZE, subscriptionsRpc(), unfilteredPrimarySempContext(), escapeXml(), queueFilterProblem(), detailRows() (+16 more)

### Community 173 - "managed-profile.ts"
Cohesion: 0.11
Nodes (16): DEFAULT_MAX_MESSAGES_PER_QUEUE, DESTINATION_SDK_CONNECT, MAX_MESSAGES_PER_QUEUE, PROVISIONED_SDK_CONNECT, SempConfig, DialConn, isSessionEnded(), ManagedDialer (+8 more)

### Community 174 - "testing.T"
Cohesion: 0.12
Nodes (35): saveAnswer, decodeSave(), managedEnv, mustRead(), settingsRig(), TestSettings_AccessListThatAdmitsTheAdmin(), TestSettings_AFileThatIsGoneIsAChangeOnDisk(), TestSettings_AHandEditIsFoundAtWriteTimeAndStaysRefused() (+27 more)

### Community 175 - "Code Standards"
Cohesion: 0.25
Nodes (8): Code Standards, code:ts (import { required } from '../../core/dom';), DOM Access, Error Handling, Event Handling, File Organization, Modals, TypeScript / JavaScript

### Community 176 - "contract_test.go"
Cohesion: 0.09
Nodes (33): contractAllStrings(), contractAnswerSpans(), contractNormalize(), contractNormalizeCert(), contractNormalizeCerts(), contractNormalizeRevs(), contractResolveBody(), contractRewrite() (+25 more)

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
Cohesion: 0.10
Nodes (35): boot(), DEFAULT_LOG_LEVEL, LogLevel, DEBUG, ERROR, INFO, SILENT, WARN (+27 more)

### Community 181 - "configfile.go"
Cohesion: 0.07
Nodes (36): Adding a gateway config.yaml setting, config, checkModuleIDs(), checkRenamedEnv(), defaultSecretPaths(), envOverrides(), intInRange(), levelName() (+28 more)

### Community 182 - "runChecks"
Cohesion: 0.13
Nodes (33): adminSession(), configureGateway(), createScratch(), errorCode(), expect(), basisMoved(), certFingerprint(), createCookieJar() (+25 more)

### Community 183 - "tsconfig.test.json"
Cohesion: 0.25
Nodes (7): ./tsconfig.json, compilerOptions, checkJs, types, exclude, extends, include

### Community 184 - "Certificates"
Cohesion: 0.11
Nodes (18): Adding a trusted CA, Before anything is sent, Certificates, Deleting a trusted CA, Expiry marks, From the certificate checks, From the file name and the files, From the session and the gateway (+10 more)

### Community 185 - "csp.mjs"
Cohesion: 0.31
Nodes (9): applyCsp(), buildPolicy(), CSP_KINDS, cspProblems(), hashSource(), inlineBlocks(), markupOf(), policyFor() (+1 more)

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
Nodes (16): QueueDetailPopup, IDLE_PAUSE_MS, POLL_INTERVAL_MS, DetailResult, TopicsResult, advance(), body(), dialog() (+8 more)

### Community 192 - "CSS Organization"
Cohesion: 0.50
Nodes (4): code:block19 (src/css/), code:ts (import { required } from '../../core/dom';), CSS Organization, Required-Element Invariant

### Community 193 - "Module Isolation"
Cohesion: 0.50
Nodes (4): code:block2 (src/core/                          Shared infrastructure), code:block3 (EventBus), Install-phase buffering (`hold` / `release`), Module Isolation

### Community 194 - "queue-subscription-explorer/module.ts"
Cohesion: 0.19
Nodes (14): SubscriptionRow, QueueSubscriptionExplorerModule, subMatch(), vpnQueueMatch(), INITIAL_BODY, SubFetchPage, CounterCounts, EMPTY_MESSAGES (+6 more)

### Community 195 - "parse.ts"
Cohesion: 0.15
Nodes (19): CONSUMER_FIELDS, FieldSpec, INFO_FIELDS, NO_RATES, QueueInfo, QueueRates, QueueThreshold, RATE_FIELDS (+11 more)

### Community 196 - "issueCert"
Cohesion: 0.18
Nodes (13): checkedAlias(), keyLine(), aliasAddress(), dnsRule(), dnsServers(), hostAliasProblem(), ipRule(), issueCert() (+5 more)

### Community 197 - "Configure"
Cohesion: 0.29
Nodes (7): Audit settings, Configure, Connection modes, Environment variables, Sessions and sign-in, What users may open, Who can reach the gateway

### Community 198 - "SEMP v1 Pagination (Queue Subscription Explorer)"
Cohesion: 0.67
Nodes (3): code:ts (let body: string | null = INITIAL_BODY;       // <rpc>…<num-), SEMP v1 Pagination (Queue Subscription Explorer), Topic intersection filter

### Community 200 - "serveUntilStopped"
Cohesion: 0.15
Nodes (11): logStartup(), modeName(), TestLogStartup_ShowsAtEveryLevel(), main(), printVersionIfRequested(), serve(), serveUntilStopped(), TestPrintVersionIfRequested() (+3 more)

### Community 201 - "run"
Cohesion: 0.17
Nodes (17): playwright-core, askLine(), askSecret(), bcheck(), browserOn(), check(), collectDetails(), COMPOSE (+9 more)

### Community 203 - "detail-view.test.ts"
Cohesion: 0.20
Nodes (11): QueueConsumer, QueueSettings, box(), NO_SETTINGS, READ_AT, render(), settings(), stat() (+3 more)

### Community 206 - "Adding a New Module"
Cohesion: 0.25
Nodes (7): Adding a New Module, Demo and fake gateway suite, Go suite, How the tests are organized, Layout of tests, Type check and lint, Web suite

### Community 207 - "Certificates from the console"
Cohesion: 0.25
Nodes (8): Certificates from the console, Letting the console manage them, Locking them, Paths come from the environment, Restart gateway, What applies at once, The checks, restart()

### Community 208 - "newRootHandler"
Cohesion: 0.46
Nodes (7): newRootHandler(), route(), stubHandler(), TestRootHandler_RobotsOnEveryResponse(), TestRootHandler_UnknownPathsAreNotFoundInGatewayMode(), TestRootHandler_WithManagedRouting(), TestRootHandler_WithoutManagedRouting()

### Community 209 - "npm-audit-gate.mjs"
Cohesion: 0.57
Nodes (6): classify(), GATED, isLatestVulnerable(), main(), npm(), versions()

### Community 211 - "auditMissing"
Cohesion: 0.50
Nodes (4): Browser and harness notes, auditMissing(), parseAuditLog(), wroteFile()

## Ambiguous Edges - Review These
- `queue-copy ui-modal` → `tests core/dom`  [AMBIGUOUS]
  tests/core/dom.test.ts · relation: conceptually_related_to

## Knowledge Gaps
- **111 isolated node(s):** `managedEnv`, `github.com/solace/go-web-proxy`, `@types/node`, `@vitest/coverage-v8`, `eslint` (+106 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1445 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **39 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Writing to the store` connect `writer_test.go` to `store_test.go`, `managed.go`, `net/http.ResponseWriter`, `time.Time`, `currentUser`, `checksums`, `showToast`, `store`, `newManagedEnv`?**
  _High betweenness centrality (0.170) - this node is a cross-community bridge._
- **Are the 122 inferred relationships involving `newManagedEnv()` (e.g. with `Writing to the store` and `TestBackupAPI_ActionsAreAudited()`) actually correct?**
  _`newManagedEnv()` has 122 INFERRED edges - model-reasoned connections that need verification._
- **What connects `managedEnv`, `github.com/solace/go-web-proxy`, `@types/node` to the rest of the system?**
  _111 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `broker/store.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0855094726062468 - nodes in this community are weakly interconnected._
- **Why does `handleConflict()` connect `showToast` to `user-management/module.ts`, `backup/module.test.ts`, `writer_test.go`, `connection-management/module.ts`?**
  _High betweenness centrality (0.147) - this node is a cross-community bridge._
- **Are the 83 inferred relationships involving `quietLogger()` (e.g. with `TestClientACL_Allowed()` and `TestClientACL_EmptyAllowListAdmitsEveryClient()`) actually correct?**
  _`quietLogger()` has 83 INFERRED edges - model-reasoned connections that need verification._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `queue-copy ui-modal` and `tests core/dom`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._