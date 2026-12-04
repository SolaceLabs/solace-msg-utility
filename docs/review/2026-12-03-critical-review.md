# Critical review - SolaceMessageUtility

Date: 2026-12-03
Commit: bfe7411 on feature/ops (clean apart from this review's report and ledger)
Previous report: docs/review/2026-11-16-critical-review.md
Scope: all areas
Stacks: Go (go-web-proxy/go.mod), bash (scripts/dev.sh, setup.sh), Node/TypeScript (package.json), GitHub Actions (.github/workflows/*.yml), containers (docker/Dockerfile, docker/*.yaml); checklists core + go + bash + node + github-actions + containers. PowerShell (scripts/dev.ps1): core checklist only.
Graph: reused; 6658 nodes, 19392 links, 240 communities (built from 46ab87e, two commits behind HEAD; both later commits, Queue Monitor Auto-refresh and the network docs, were read directly)
Dynamic checks: none run by the review (the house rules leave every gate to the owner); the owner's ./scripts/dev.sh full, e2e and image runs on this code are cited, see Dynamic checks

## Summary

| Severity | New | Still open | Fixed since last | Total open |
|---|---|---|---|---|
| Blocker | 0 | 0 | 0 | 0 |
| Major | 0 | 0 | 1 | 0 |
| Minor | 8 | 1 | 38 | 9 |
| Nit | 5 | 3 | 34 | 8 |
| Suspected (uncounted) | 2 | 1 | 2 | 3 |

The project is in much better shape than at the last review. Of the 80 findings left open on 2026-11-16, 75 are fixed, including the one Major (the Provisioned connect that carried on after SEMP failed, CR-0137), every open gateway correctness item, and every open test, CI and build item; each fix was checked at its location. The owner's gates on this code are green: web coverage 100% on all four metrics, Go 98.9% under -race, 45 of 45 end-to-end checks, scan clean. No Blocker or Major was found. The code added since (Queue Monitor, the in-app manual, the shared popup frame, socket caps, client-address forwarding, the release pipeline) held up under a close read. The new findings gather at Queue Monitor's edges: a poll in which every read fails blanks the table and says the broker has no queues (CR-0208), the VPN list is read once per connection (CR-0210), and poll failures are never logged (CR-0213); and two older pages do not re-filter when a Provisioned refresh changes the grants (CR-0209). The rest is small: a late SEMP 401 that can end a newer connection (CR-0205), docs and examples that lag the code or the house container rule (CR-0215, CR-0216, CR-0217), and leftover house-rule slips. The trend is strongly better: 20 findings open (17 verified, 3 suspected), against 80 at the last run.

## Top risks

None. No Blocker or Major is open.

## Findings by area

### design

No findings. Read: src/core/kernel.ts, dom.ts, services/managed-profile.ts, services/sempContext.ts, the whole of src/modules/queue-monitor/, the cross-module import scan of src/modules (none), the queue-picker factory, queue-browser state.js and ui-core.js. Queue Monitor reuses one poller factory for table and popup, queueSourceFrom, fetchSempV1Pages and openModal: no duplicated concept found. (The late-401 problem found in kernel.ts is filed under correctness, CR-0205.)

### correctness

#### CR-0205 [minor] [new] A late 401 clears whatever SEMP credentials are current, not the ones the request used, and sempFetch with no credentials fetches the bare path from the page's own origin

Location: src/core/kernel.ts:379-413
Confidence: verified
Evidence:

    379: async function sempFetch(path: string, options: RequestInit = {}): Promise<Response> {
    381:     const creds = state.sempCredentials;
    383:     let url = path;
    384:     if (creds?.relay) {
    386:     } else if (creds) {
    404:     const response = await fetch(url, finalOptions);
    405:     if (response.status === 401) {
    407:         appSetState('isSempConnected', false);
    408:         appSetState('sempCredentials', null);
    409:         eventBus.emit('semp:disconnected');
    410:         if (creds?.relay) eventBus.emit('rbac:sign-out-requested');

Why it matters: creds is captured before the await, but the 401 branch clears state.sempCredentials and emits semp:disconnected without checking that the current credentials are still creds. A request to broker A still in flight (up to REQUEST_TIMEOUT_MS) after the user disconnects and connects to broker B tears down B's session if A answers 401 (A's password changed, or a relay session ended). Separately, when creds is null neither branch runs and url stays the bare '/SEMP/...' path, so a caller that reaches sempFetch after a disconnect sends a relative request to the gateway or static host instead of failing with a clear 'SEMP not connected' error. The trigger is unusual, hence minor.

Suggested patch (not applied):

```diff
--- a/src/core/kernel.ts
+++ b/src/core/kernel.ts
@@ -404,4 +404,6 @@
         const response = await fetch(url, finalOptions);
-        if (response.status === 401) {
+        // Only the connection this request went out on ends: a late 401 from a
+        // broker the user has since left must not end the newer one.
+        if (response.status === 401 && state.sempCredentials === creds) {
             logger.warn(`[Kernel] SEMP 401 Unauthorized from ${url} -- terminating connection`);
             appSetState('isSempConnected', false);
```

Change: Also refuse early when there are no credentials: throw an Error('SEMP is not connected.') at the top of sempFetch when creds is null, so a late caller fails clearly instead of requesting /SEMP/... from the page's own origin.

#### CR-0207 [minor] [new] Retrieve VPNs answers 200 with a list silently cut at 20 pages (2000 VPNs), and its audit entry says the names were read before the read runs

Location: go-web-proxy/vpns.go:155-160, go-web-proxy/vpns.go:93-104, go-web-proxy/vpns.go:35-36
Confidence: verified
Evidence:

    vpns.go:36: vpnLookupMaxPages = 20
    vpns.go:157: if page == vpnLookupMaxPages {
    vpns.go:158:     rl.logger.Warn("vpn lookup stopped at its page cap: the list is cut short", ...)
    vpns.go:159:     break
    vpns.go:93: e := auditFor(r, auditVPNLookup)
    vpns.go:94: e.Target, e.Outcome = address, auditOK
    vpns.go:95: e.Msg = user + " read the message VPN names of " + address
    vpns.go:96: rl.audit.record(auditAccess, e)
    vpns.go:100: names, ok := rl.fetchVpns(ctx, w, r, target)
    vpns.go:104: writeJSON(w, http.StatusOK, map[string][]string{"vpns": names})

Why it matters: When the cap is hit the administrator is offered an incomplete VPN list as if it were whole; only a server log line records it (a silent fallback). Separately, a lookup that then fails with 502 still has an ok audit line saying the names were read. Rare in practice (few brokers hold 2000 VPNs), hence minor.

Change: In vpns.go, record the vpns.lookup audit entry after fetchVpns, with its real outcome (ok, or refused with the upstream code). When the page cap is hit, either answer 502 with a code the form can show, or add "truncated": true to the body and have the Conn. Mgmt form say the list is incomplete.

#### CR-0208 [minor] [new] A Queue Monitor poll in which every read failed empties the table, says the broker returned no queue, stamps 'Updated' and drops the change baseline

Location: src/modules/queue-monitor/module.ts:364-401, src/modules/queue-monitor/module.ts:188-194
Confidence: verified
Evidence:

    module.ts:390: if (result.ok) gathered.push(...result.rows);
    module.ts:391: else if (target === ALL_VPNS) failed.push(`Could not read the queues: ${result.error}`);
    module.ts:395: deltas = diffRows(previous, gathered);
    module.ts:396: previous = new Map(gathered.map(r => [rowKey(r), r]));
    module.ts:397: rows = gathered;
    module.ts:398: updatedAt = new Date();
    module.ts:192: else if (rows.length === 0) emptyText = 'The broker returned no queue for this VPN choice and name.';

Why it matters: With every VPN ticked in a Direct session there is one target (ALL_VPNS), so a single timeout, 5xx or brief outage leaves gathered empty: the table is blanked with text that says the broker has no queues, the status reads 'Updated hh:mm:ss.' as if the read worked, and previous is emptied so the next good poll marks no rise or fall. The chapter (help.html:43) promises only that a VPN that cannot be read is left out; a poll where every read failed has nothing new to show and should keep the last good rows and baseline beside the warning.

Suggested patch (not applied):

```diff
--- a/src/modules/queue-monitor/module.ts
+++ b/src/modules/queue-monitor/module.ts
@@ -393,6 +393,12 @@
                 else failed.push(`${target}: ${result.error}. Its queues are left out until a poll succeeds.`);
             }
 
+            // Every read failed: keep the last good rows, their time and the baseline.
+            if (targets.length > 0 && failed.length === targets.length) {
+                recordFailures(failed);
+                return;
+            }
+
             deltas = diffRows(previous, gathered);
             previous = new Map(gathered.map(r => [rowKey(r), r]));
             rows = gathered;
```

#### CR-0209 [minor] [new] Queue Subscription Explorer and Queue Discovery ignore rbac:changed, so rows and lists filtered by the old entitlements stay on screen after a Provisioned refresh

Location: src/modules/queue-subscription-explorer/module.ts:200-218, src/modules/queue-discovery/module.ts:273-291, src/modules/queue-monitor/module.ts:494-504, src/modules/connections/managed-panel.ts:461
Confidence: verified
Evidence:

    Both modules listen only for app:state-change on isSempConnected (explorer module.ts:200-201, discovery module.ts:273-274); grep finds no rbac:changed in either. managed-panel.ts:461 emits rbac:changed without dropping SEMP. Queue Monitor does handle it (module.ts:497: eventBus.on('rbac:changed', () => { forgetVpns(); ...).

Why it matters: After a Provisioned Refresh that narrows a user's VPN or queue grants, the explorer's allRows (filtered through visibleQueueRows against the old appState.managed) and Discovery's vpnCache and queueCache keep showing and offering what the user may no longer see until they reconnect or reload; a grant that grows does not appear either. The filter is an app-side guardrail, so it should be re-applied when the rules change, as Queue Monitor and the queue picker (cache keyed on the access rules) already do.

Change: Subscribe both modules to rbac:changed. The explorer re-filters allRows through visibleQueueRows against the new appState.managed (or drops them and asks for Load); Discovery bumps its two generations, clears vpnCache and queueCache, and fetches the VPNs again while SEMP is up.

#### CR-0210 [minor] [new] Queue Monitor reads the VPN list once per connection, so a VPN created later never appears in the VPN menu and drops out of the poll once any VPN is unticked

Location: src/modules/queue-monitor/module.ts:365-376, src/modules/queue-monitor/module.ts:452-457, src/modules/queue-monitor/service.ts:41-45
Confidence: verified
Evidence:

    module.ts:365: if (!listLoaded) {
    module.ts:373: listed = result.vpns;
    module.ts:374: selected = new Set(result.vpns);
    module.ts:375: listLoaded = true;
    listLoaded is cleared only in forgetVpns (452-457), called on rbac:changed and disconnect.
    service.ts:43: if (!managed && listed.length > 0 && chosen.length === listed.length) return [ALL_VPNS];
    service.ts:44: return chosen;

Why it matters: Neither Refresh data nor Auto-refresh re-lists. With every VPN ticked the single '*' read returns the new VPN's queues though the menu does not name it; as soon as the user unticks any VPN the poll switches to named VPNs and the new one silently disappears with no way to tick it short of reconnecting. Re-listing on Refresh data (and adding new names to selected when all were ticked) keeps the menu truthful.

Change: On Refresh data, clear listLoaded so run() lists the VPNs again; when every listed VPN was ticked before the re-list, tick the new names too, so 'All VPNs' stays all.

#### CR-0206 [nit] [new] The two-factor set-up confirm field takes only 6 digits, so a code pasted as an app shows it ('123 456') is cut and refused, unlike the sign-in code step

Location: go-web-proxy/pages/login.html:107, go-web-proxy/pages.go:911-919, go-web-proxy/pages.go:549-557
Confidence: verified
Evidence:

    login.html:107: <input id="code" name="code" autocomplete="one-time-code" inputmode="numeric" required autofocus maxlength="6" pattern="[0-9]{6}">
    login.html:76 and 91 (the other code steps): maxlength="32" with no pattern.
    pages.go:913: if _, valid := totpVerify(at.secret, code, p.sessions.now()); !valid {
    pages.go:914:     p.throttle.loginFailed(user, client, resolved)
    The code step goes through spendCode, which strips separators (pages.go:555-557); the confirm step does not.

Why it matters: A user who pastes '123 456' at set-up gets it cut to '123 45' and refused by the browser's pattern check, while the same paste works on the sign-in code step. A client that skips the browser check gets a failed sign-in counted against the account and client. The two steps should take codes the same way.

Suggested patch (not applied):

```diff
--- a/go-web-proxy/pages.go
+++ b/go-web-proxy/pages.go
@@ -911,4 +911,5 @@
 	// The new secret has no replay history of its own, so the code is checked
 	// without the guard and recorded in it only once the secret is stored.
+	code = codeSeparators.Replace(code)
 	if _, valid := totpVerify(at.secret, code, p.sessions.now()); !valid {
 		p.throttle.loginFailed(user, client, resolved)
--- a/go-web-proxy/pages/login.html
+++ b/go-web-proxy/pages/login.html
@@ -106,3 +106,3 @@
     <label for="code">Code</label>
-    <input id="code" name="code" autocomplete="one-time-code" inputmode="numeric" required autofocus maxlength="6" pattern="[0-9]{6}">
+    <input id="code" name="code" autocomplete="one-time-code" inputmode="numeric" required autofocus maxlength="32">
     <button type="submit">Turn on two-factor sign-in</button>
```

### resilience

#### CR-0211 [nit] [new] saveBlob leaves the file stream open when a write fails after the user chose a file

Location: src/core/download.ts:60-62
Confidence: verified
Evidence:

    download.ts:60: const writable = await handle.createWritable();
    download.ts:61: await writable.write(blob);
    download.ts:62: await writable.close();

Why it matters: If write rejects (disk full, permission revoked) the stream is neither aborted nor closed, so the browser keeps its swap file and lock until the page goes, and the user may be left with an empty file under the chosen name; the caller reports only the error text.

Suggested patch (not applied):

```diff
--- a/src/core/download.ts
+++ b/src/core/download.ts
@@ -58,5 +58,10 @@
     }
     const writable = await handle.createWritable();
-    await writable.write(blob);
-    await writable.close();
+    try {
+        await writable.write(blob);
+        await writable.close();
+    } catch (e) {
+        await writable.abort().catch(() => { /* already closed */ });
+        throw e;
+    }
 }
```

### quality

#### CR-0214 [nit] [new] readQueue waits out its pause between the detail and rates reads after an abort, though the comment says both reads honour the signal

Location: src/modules/queue-monitor/service.ts:88-94, src/modules/queue-monitor/service.ts:137-141
Confidence: verified
Evidence:

    service.ts:93-94: ... and both honour the signal.
    service.ts:137: await new Promise(r => setTimeout(r, PAGE_DELAY_MS));
    service.ts:138: const rates = await readPages(sempCtx, queueRpc(name, target, '<rates/>'), 'Error fetching queue rates', ..., signal);

Why it matters: After an abort during the pause the call still sleeps PAGE_DELAY_MS, then readPages fails at once on the aborted signal and returns an error the poller discards. No request goes out and no wrong result shows, so the cost is a wasted wait and a comment that overstates; the table's run loop checks signal.aborted after its own delay (module.ts:383-384), so the two disagree.

Suggested patch (not applied):

```diff
--- a/src/modules/queue-monitor/service.ts
+++ b/src/modules/queue-monitor/service.ts
@@ -137,2 +137,3 @@
         await new Promise(r => setTimeout(r, PAGE_DELAY_MS));
+        if (signal.aborted) return { kind: 'error', error: 'aborted' };
         const rates = await readPages(sempCtx, queueRpc(name, target, '<rates/>'), 'Error fetching queue rates', doc => {
```

### tests

No findings. Read: Re-verified CR-0170 to CR-0182 (tls_test.go concurrency, queue-browser binding cap, subscription-explorer v8 ignore, contract runners, error-codes test, workflows test, e2e checks 13/17/30 and summary, writer/managed sleeps, picker, move-order, high bytes). Grepped every v8 ignore in src (6 sites, each with a reason in policy). Checked vitest thresholds, sockets_test.go caps, proxy_test.go encoded slash, mirrored layout for files changed since 5cbdc2d, sleep/setTimeout patterns in tests (macrotask yields only).

### cicd

No findings. Read: Read in full: ci.yml, tag.yml, codeql.yml, sca-scan-and-guard.yml, dependabot.yml, workflow-config.json, .fossa.yml, docs/git.md, docs/contributing.md. Checked blocking gates, SHA pins, permissions, concurrency, latest/pages gating, the image-vs-Release index.html check and the release/publish/pages conditions. No continue-on-error or || true on a gate; only the accepted SCA items remain.

### build

#### CR-0215 [minor] [new] developer-guide.md says npm requirements are pinned exactly, but seven devDependencies use caret ranges

Location: package.json:30-42, docs/developer-guide.md:143
Confidence: verified
Evidence:

    developer-guide.md:143: **npm and Go requirements are pinned exactly.**
    package.json: "@types/node": "^25.6.0", "@vitest/coverage-v8": "^4.1.12", "jsdom": "^29.0.1", "typescript": "^5.7.3", "vite": "^6.4.5", "vite-plugin-singlefile": "^2.3.3", "vitest": "^4.1.12"; eslint, playwright-core, typescript-eslint, jszip and solclientjs are exact.

Why it matters: npm ci installs the lockfile, so CI builds are reproducible, but the manifest contradicts the written policy and the global 'pin exact versions' rule, and an npm install or npm update can move the build and test engines (vite, vitest, typescript). Either pin the seven to their lockfile versions or say in the guide that the lockfile is the pin.

Change: Pin the seven devDependencies to the versions package-lock.json holds (drop the carets), or change docs/developer-guide.md:143 to say the lockfile is the pin and npm ci is the only install the gates use.

#### CR-0216 [minor] [new] The docker run examples in README.md and deployment.md carry none of the hardening the compose files and the Kubernetes example state

Location: README.md:57-60, docs/deployment.md:136-141, docker/compose.gateway.yaml:20-27, docs/deployment.md:252-257
Confidence: verified
Evidence:

    README.md:58: docker run --rm -p 9443:9443 -v solace-data:/data -v solace-tls:/tls \
    deployment.md:137: docker run --rm -p 9443:9443 \
    The compose files set read_only: true, cap_drop: [ALL] and no-new-privileges; the Kubernetes example sets allowPrivilegeEscalation: false, readOnlyRootFilesystem: true and drop: [ALL] (deployment.md:252-257). grep for --cap-drop, --read-only and no-new-privileges in README.md and docs/*.md finds nothing.

Why it matters: The one-line command is what most readers copy. The image's USER 65532 keeps it non-root, but capability dropping, no-new-privileges and a read-only root then rest on engine defaults, the 'met only by an engine default' case the house container rule forbids. The gateway writes only /data and /tls, so the flags cost nothing.

Suggested patch (not applied):

```diff
--- a/README.md
+++ b/README.md
@@ -58,2 +58,3 @@
 docker run --rm -p 9443:9443 -v solace-data:/data -v solace-tls:/tls \
+  --read-only --cap-drop ALL --security-opt no-new-privileges=true \
   ghcr.io/solacelabs/solace-msg-utility:latest
--- a/docs/deployment.md
+++ b/docs/deployment.md
@@ -136,5 +136,6 @@
 ```bash
 docker run --rm -p 9443:9443 \
+  --read-only --cap-drop ALL --security-opt no-new-privileges=true \
   -v solace-data:/data \
   -v solace-tls:/tls \
   ghcr.io/solacelabs/solace-msg-utility:4.0.0
```

### interfaces

No findings. Read: Read managed-api.ts MESSAGES, the tls-certificates and backup modules' size checks, the Go body caps (managed.go, tls_api.go, backup_api.go, backup.go read) and proxy.go page headers. Compared the SMU_* names in the Go code with docs/*.md: they match both ways, except SMU_VERSION, which only docs mention. Checked that main.go validates its booleans and LOG_LEVEL at load, naming the variable. Not read this pass: the contract JSON cases, dial.go, relay.go, smf.go, settings.go and configfile.go in detail, and the other admin modules' service.ts. Read managed-api.ts error handling (MESSAGES, managedErrorMessage, reportManagedFailure), contract error-codes.json and tests/mock-broker/gateway/error-codes.test.ts: Go codes match the browser table; an unknown code falls back to 'Unexpected answer from the gateway (HTTP n)'. relay.go sandbox rules match docs/provisioned-mode.md 448-469. main.go config validation names key and env var; configfile.go envOverrides consistent with docs. Not read in detail: dial.go, smf.go, settings.go, the other admin service.ts files, contract cases.json bodies.

### observability

#### CR-0213 [minor] [new] Queue Monitor poll failures are shown in a banner and one toast per outage but never logged

Location: src/modules/queue-monitor/module.ts:354-361, src/core/services/semp-v1.ts:63-100
Confidence: verified
Evidence:

    module.ts:356: function recordFailures(next: string[]): void {
    module.ts:357:     failures = next;
    module.ts:358:     renderWarning();
    module.ts:359:     if (next.length > 0 && !hadFailures) showToast(next[0], 'error');
    module.ts:360:     hadFailures = next.length > 0;
    The module's only log calls are module.ts:506 (setup) and prefs.ts; fetchSempV1Pages turns every failure into { ok: false, error } with no log call.

Why it matters: A poll that drops a VPN's queues from the table leaves no console trace naming the VPN, the error or the time; the first toast of an outage vanishes (CR-0052, accepted) and the banner is gone on reload. Queue Browser and Queue Copy log their failures with the queue named, so the monitor is the odd one out and a user report of 'queues vanished at 14:05' cannot be traced.

Suggested patch (not applied):

```diff
--- a/src/modules/queue-monitor/module.ts
+++ b/src/modules/queue-monitor/module.ts
@@ -356,4 +356,5 @@
         function recordFailures(next: string[]): void {
+            if (next.length > 0 && !hadFailures) log.warn(`poll failed: ${next.join('; ')}`);
             failures = next;
             renderWarning();
             if (next.length > 0 && !hadFailures) showToast(next[0], 'error');
```

#### CR-0191 [nit] [open] The SEMP relay's own cross-site refusal is not logged, unlike the same refusal on the admin API and the SMF socket

Location: go-web-proxy/relay.go:86-90, go-web-proxy/managed.go:100-106, go-web-proxy/smf.go:64-67
Confidence: verified
Evidence:

    relay.go:86: // cop.Check passes safe methods, so cross-site reads are refused here.
    relay.go:87: if site := r.Header.Get("Sec-Fetch-Site"); site != "" && site != "same-origin" {
    relay.go:88:     writeError(w, http.StatusForbidden, "cross_origin")
    relay.go:89:     return
    (managed.go:105 and smf.go:66 log the same refusal at Warn with the user.)

Why it matters: The admin API now logs a refused cross-origin request (the main part of CR-0191 is fixed), but a cross-site read refused by the relay leaves no line, so an operator tracing cross-site probing sees writes and sockets but not reads. Low impact: it is a refused read.

Suggested patch (not applied):

```diff
--- a/go-web-proxy/relay.go
+++ b/go-web-proxy/relay.go
@@ -86,5 +86,6 @@ func (rl *sempRelay) ServeHTTP(w http.ResponseWriter, r *http.Request) {
 	// cop.Check passes safe methods, so cross-site reads are refused here.
 	if site := r.Header.Get("Sec-Fetch-Site"); site != "" && site != "same-origin" {
+		rl.logger.Warn("refused a cross-site relay read", "user", user, "sec_fetch_site", site)
 		writeError(w, http.StatusForbidden, "cross_origin")
 		return
 	}
```

### conventions

#### CR-0091 [minor] [open] `any` is still used for the app's own message records and DOM-side objects in queue-browser (kernel and connections are clean)

Location: src/modules/queue-browser/ui-table.ts:83-94, src/modules/queue-browser/ui-details.ts:37-78, src/modules/queue-browser/ui-events.ts:110, src/modules/queue-browser/service.ts:31-32, src/modules/queue-browser/service.ts:187-215
Confidence: verified
Evidence:

    ui-table.ts:83: state.displayedMessages.find((m: any) => m.id === id)
    ui-details.ts:37: ui.downloadMessageContent = function (msg: any)
    ui-events.ts:110: find((m: any) => m.id === id)
    service.ts:31: createService(ctx: AppContext, serviceEvents: any)
    service.ts:187: store.filter((m: any) => wanted.has(m.id))
    (43 uses across six queue-browser files: service.ts 13, ui-table.ts 11, service-events.ts 8, ui-details.ts 8, sdt.ts 2, ui-events.ts 1.)

Why it matters: docs/contributing.md:82 allows `any` only at the Solace SDK interface. These are the app's own message records held in state.allMessages and displayedMessages, so a mistyped field compiles under vet and fails at run time. eslint has no no-explicit-any rule to hold the line.

Change: Give queue-browser one record type for a stored message (the fields state.js keeps) and use it in place of any; type serviceEvents as the object createServiceEvents returns. Then add @typescript-eslint/no-explicit-any to eslint.config.mjs with an override for the SDK boundary files.

#### CR-0092 [nit] [open] Non-ASCII glyphs on lines added or changed since 5cbdc2d (new ones in two test files; edited lines elsewhere kept theirs)

Location: tests/core/services/semp-subscriptions.test.ts:88, tests/mock-broker/gateway/error-codes.test.ts:32, src/modules/queue-copy/ui.ts:85, src/modules/connections/managed-panel.ts:448, vite.config.ts:68
Confidence: verified
Evidence:

    semp-subscriptions.test.ts:88 (file added in 1f85cea): // Defensive parse <U+2014> broker quirk where <info> is absent.
    error-codes.test.ts:32: * go-web-proxy/contract_test.go <U+203A> TestContract_ErrorCodes.
    The other lines are in the git diff 5cbdc2d..HEAD additions and keep an em dash or arrow.

Why it matters: The house rule is plain ASCII in new text and on edited lines. The two test lines are new; the rest are edited lines that kept an old glyph. UI strings that show an ellipsis or arrow to the user are out of scope.

Change: Replace the glyphs on the listed lines with ASCII: '--' for the em dash, '>' for U+203A, '->' for an arrow.

#### CR-0201 [nit] [open] Three code comments still tell history, which CLAUDE.md bans in comments

Location: vite.config.ts:127-128, scripts/check-bundles.mjs:129-130, scripts/e2e-lib.mjs:299-301
Confidence: verified
Evidence:

    vite.config.ts:127: broker. That is deliberate -- the seven canned `*-mock` files this replaced
    vite.config.ts:128: could each drift from the code they stood in for, and two of them had.
    check-bundles.mjs:129-130: a captured real `fetch` (what demo.html's passthrough once was)
    e2e-lib.mjs:301: environment still sets under its old name.

Why it matters: CLAUDE.md: docs, code comments and test titles describe the product as it is now, with no 'was / no longer / previously' wording. The plan reference and the other CR-0201 lines are gone; these three remain. Each can state the rule without the story (the demo boot is the one seam; the demos hold no real fetch; a renamed variable is named with its current name).

Change: Reword the three comments to state the current rule: vite.config.ts 'The demo boot is the one seam: every service runs unmodified against the emulator'; check-bundles.mjs 'a captured real fetch and the network APIs the demos' shims refuse'; e2e-lib.mjs 'and each variable the environment sets under a name the gateway refuses'.

#### CR-0217 [nit] [new] The Dockerfile's variable list says the TLS path variables only seed config.yaml, and leaves out SMU_SSL_STANDARD_ROOTS

Location: docker/Dockerfile:42-56, docs/deployment.md:364, go-web-proxy/configfile.go:319-327
Confidence: verified
Evidence:

    Dockerfile:42: # Environment (all optional). These only SEED config.yaml ...
    Dockerfile:54-56: SMU_SSL_CERTFILE /tls/tls.crt, SMU_SSL_CERTKEYFILE /tls/tls.key, SMU_SSL_TRUSTDIR /tls/trust
    deployment.md:364: Three more variables are read at every start, never seeded into the file: SMU_SSL_CERTFILE, SMU_SSL_CERTKEYFILE and SMU_SSL_TRUSTDIR
    configfile.go:324: {"SMU_SSL_STANDARD_ROOTS", "tls.standardRoots", ...} (not in the Dockerfile list).

Why it matters: A reader of the image's own header gets the wrong rule for the three TLS paths (a change applies at the next start) and does not learn of the standard-roots switch the image's CA bundle exists for.

Change: In the Dockerfile header, move SMU_SSL_CERTFILE, SMU_SSL_CERTKEYFILE and SMU_SSL_TRUSTDIR under a line saying they are read at every start, and add SMU_SSL_STANDARD_ROOTS (true (default) | false: also trust the standard root CAs the image carries) to the seeded list.

#### CR-0218 [nit] [new] contributing.md gives a count of node-environment test files that has drifted (45 stated, 55 found)

Location: docs/contributing.md:68
Confidence: verified
Evidence:

    contributing.md:68: Test files that need no DOM start with a `// @vitest-environment node` line and run in Node; 45 files do today.
    55 files under tests/ carry that line in their first three lines.

Why it matters: A hard-coded count drifts with every new file, and has. The sentence needs no number.

Suggested patch (not applied):

```diff
--- a/docs/contributing.md
+++ b/docs/contributing.md
@@ -67,3 +67,3 @@
 
-The web suite runs most test files in jsdom. Test files that need no DOM start with a `// @vitest-environment node` line and run in Node; 45 files do today. [testing.md](testing.md) says which kind a new file should be.
+The web suite runs most test files in jsdom. Test files that need no DOM start with a `// @vitest-environment node` line and run in Node. [testing.md](testing.md) says which kind a new file should be.
 
```

## Suspected (needs confirmation)

#### CR-0156 [minor] [open] The audit stdout copy is written on the goroutine that holds the writer slot, so a blocked stdout stalls every store change behind it

Location: go-web-proxy/audit.go:267-282, go-web-proxy/managed.go:303-313, go-web-proxy/writer.go:138-141
Confidence: suspected
Evidence:

    audit.go:267: if set.stdout {
    audit.go:268:     a.copyToStdout(line)
    audit.go:274: a.outMu.Lock()
    audit.go:275: _, err := a.stdout.Write(line)
    audit.go:276: a.outMu.Unlock()
    managed.go:308-312: committed runs recordOK -> audit.record inside tx.afterCommit, which writer.Do runs (writer.go:138-141) before it releases the slot.

Why it matters: The copy moved off a.mu to its own outMu, so a stuck stdout no longer blocks other audit file writes (part of CR-0156 is fixed). It is still synchronous inside afterCommit: with audit.stdout on and stdout a pipe to a stalled log collector, Write blocks while the writer slot is held, and every other store change and recovery-code sign-in queues behind it. To confirm: a test that blocks the stdout writer during one save and checks that a second save completes.

Change: Write the stdout copy outside the writer slot: hand the line to a buffered channel drained by one goroutine (drop and count when it is full), or record the entry after writer.Do releases the slot.

To confirm: a Go test that blocks the auditor's stdout writer during one user save and checks that a second save completes.

#### CR-0212 [minor] [new] The poller treats a rejected poll as settled with no log, so an exception in a run leaves old figures under a running countdown

Location: src/modules/queue-monitor/poller.ts:81-90, src/modules/queue-monitor/module.ts:364-401
Confidence: suspected
Evidence:

    poller.ts:81: const settled = (): void => {
    ...
    poller.ts:90: run(mine.signal).then(settled, settled);

Why it matters: The service layer turns SEMP failures into results, so run rejects only on a programming fault (a render or parse throw on an odd reply). That rejection is dropped with no log, banner or toast, and the poller goes to waiting, so the page shows 'Next poll in N s' over figures that never update. To confirm: make bodyHtml or diffRows throw once in a test and check that nothing is logged and the countdown continues. Change: give the rejection path its own handler that logs the error (and lets the module show it) before settling.

Change: Give the rejection its own handler in poller.ts: call an onError hook (the module logs the error and shows it in the warning banner) before settling.

To confirm: a poller test whose run() rejects once: check that the error is logged and the page does not show a plain countdown over old figures.

#### CR-0219 [nit] [new] Queue Browser's .filter-active uses !important to beat the shared button colour

Location: src/modules/queue-browser/styles.css:140-142, src/modules/queue-browser/ui-events.ts:291
Confidence: suspected
Evidence:

    styles.css:140: .filter-active {
    styles.css:141:     color: var(--accent-primary) !important;
    ui-events.ts:291: els.btnFilter.classList.add('filter-active');

Why it matters: CLAUDE.md anchor 8: do not use !important to beat cross-file specificity. To confirm: remove the flag and check whether the colour still wins over components.css; if not, raise the selector's specificity in the module file (for example .btn-icon.filter-active).

Change: Drop the !important and, if the colour then loses, raise the selector in queue-browser/styles.css (for example .btn-icon.filter-active).

To confirm: remove the flag and check the Filter button's colour while a filter is active.

## Dynamic checks

None run by the review: the house rules (CLAUDE.md, 'Ask, Don't Run') leave every gate to the owner, so none was offered for the review to run. The owner ran these on 2026-12-02 between commits fbe1377 (21:05) and bfe7411 (21:49; docs and figures only), logged in scripts/logs/:

- ./scripts/dev.sh full (guide, build, vet, test, mock, cov, scan), 21:17-21:20: every task OK. cov: web All files 100 | 100 | 100 | 100; Go total 98.9% of statements under -race. scan: no security findings.
- ./scripts/dev.sh e2e, 21:21: 45 passed, 0 failed.
- ./scripts/dev.sh image, 2026-12-03 12:30: OK, tagged 4.1.0.

Owner-run commands that would settle the suspected items are under each one's 'To confirm' line.

## Fixed since last report

- CR-0010 Key file, backup file and self-signed PEM are still created or renamed without a directory fsync, and the key file is written in place rather than atomically - keyfile.go:107-123 createExclusive is O_EXCL and ends with syncDir; backup.go:786-797 writeNew syncs the dir after rename; tls.go:178-196 writePEM syncs file, renames, syncs dir; tls.go:663-677 atomicWrite syncs the dir.
- CR-0011 A loaded server certificate is never checked for expiry or near-expiry at start, and the bootstrap pair now lives only 7 days - tls.go:66 calls warnIfExpiring on every loaded pair; tls.go:96-110 warns for an expired cert and one within 30 days.
- CR-0018 Module header comments give priorities the variant manifests no longer hold, and architecture.md points at connections/module.ts for code that now lives in vpn-switch.ts - src/modules/queue-copy/module.ts and src/modules/queue-browser/module.ts headers (lines 1-25) now carry no priority numbers; docs/architecture.md:210 now points at connections/vpn-switch.ts with the finish() branch.
- CR-0019 Queue-picker and queue-browser keep module-level mutable state that the no-global-state rule does not except - src/core/components/queue-picker/index.ts:98 is now createQueuePicker() with its state inside the closure, handed out on ctx.queuePicker. What is left is queue-browser's own module-level state/ui/els singletons (state.js:33, ui-core.js:8) and the wired hook (state.js:95). CLAUDE.md anchor 2 allows a module's own state to stay inside that module, and nothing outside the module reaches it, so it is no longer a rule breach.
- CR-0060 The admin session key, applyGate and rbac:changed block is still copy-pasted in five admin modules (setError and the list rows are now shared) - src/core/components/module-gate/index.ts:73-98 holds one gateOnAdminSession; the five admin modules call it and the copied blocks are gone.
- CR-0061 queue-copy's destination SolaceConfig still repeats the connect timeout, reconnect wait and message cap as inline literals. - src/modules/queue-copy/module.ts:390-404 spreads DESTINATION_SDK_CONNECT and DEFAULT_MAX_MESSAGES_PER_QUEUE; no inline literals remain.
- CR-0062 Comments cite source line numbers and places that have moved - grep over src, tests, go-web-proxy and scripts for line-number citations in comments returned nothing; kernel.test.ts:71 matches kernel.ts:90-91.
- CR-0064 Two redundant !important flags remain (tr.selected:hover td, .btn-icon:disabled) - No !important on queue-browser tr.selected:hover td or components.css .btn-icon:disabled; the remaining ones are utility rules.
- CR-0079 provisioned-mode.md tells operators to download the compose file from the Release, which does not carry it, and deployment.md's compose commands never say where docker/ comes from - docs/provisioned-mode.md:82 and docs/deployment.md:127-129 name the Release asset or docker/ in a checkout of the tag; tag.yml:81-85 and 515-526 attach the compose files to the Release.
- CR-0080 The released bundles are a separate build from the one the gates checked and from the one inside the image (the image now runs check:bundles itself) - tag.yml:430-460 compares every image platform's index.html with the one the binaries job built and checked before any tag moves; the Dockerfile runs check:bundles on its own build (140-145).
- CR-0136 The app bundles and the administration console are served with no Content-Security-Policy and no frame-ancestors - go-web-proxy/proxy.go:110 and proxy.go:222 call setAppPageHeaders; proxy.go:121 sets appPageCSP to "frame-ancestors 'none'; connect-src 'self'"; proxy_test.go:426 asserts it.
- CR-0137 A failed SEMP connect in the Provisioned panel does not stop the Solace connect, and the SEMP error is then overwritten by 'connected' - src/core/services/provisioned-connect.ts:77-100 runs SEMP then messaging as one connection and drops the half that came up on failure; managed-panel.ts:410-450 announces only when outcome.ok.
- CR-0138 The sign-in tickets are read before the account's turn and not re-checked inside it, so parallel requests on one ticket can open two sessions or re-confirm a set-up; submitSetup also reads the enrolled state before the turn - pages.go:662-666 and 891-895 call ticketStands(id, stage) after takeTurn; pages.go:827-831 submitSetup re-reads the secret under the turn.
- CR-0139 Any successful sign-in clears the client's failure record, and requests with a valid session skip the unauthenticated bucket, so an account holder can launder the per-client throttle while spraying other accounts. - throttle.go:286-292 loginSucceeded deletes only the account record; pages.go:203 charges every POST /login to allowAnon even with a session.
- CR-0140 A sign-in with a recovery code goes through writer.Do, so audit.onFailure refuse refuses it although the docs say sign-ins are never refused - pages.go:673-682 answers 503 with recoveryAuditText and keeps the code; audit.go:123-129, docs/architecture.md:1127 and docs/provisioned-mode.md:182 say the sign-in steps that write are refused.
- CR-0141 The upstream dialer offers h2, and with a custom TLS dialer net/http no longer forces HTTP/1.1 for WebSocket upgrades, so SMF fails through any upstream that selects h2 - proxy.go:299-311 dialUpstreamTLS offers only http/1.1 and newUpstreamTransport (271-281) no longer forces HTTP/2.
- CR-0142 A CA file the pool trusts can be listed in the console with a Delete button that always fails (name rule and link rule differ from the pool's) - tls.go:587-590 trustListedName follows the listing rule and removeTrust (1097-1118) uses it; tls-certificates/module.ts:186-197 sends the listed name unchanged.
- CR-0143 audit.onFailure refuse does not cover certificate, trusted-CA and restart requests: only store transactions pass the gate - tls_api.go:72-79 tlsChangeAllowed asks audit.gate() for certificate, add-CA and delete-CA; restart is excluded on purpose and documented (tls_api.go:68-71, architecture.md:1127).
- CR-0144 The SEMP client claims the connection forms reject non-ASCII credentials, but the queue-copy destination SEMP form does not validate them, so a non-ASCII password reaches btoa and gives a raw browser error. - src/modules/queue-copy/module.ts:317-325 connectDestSemp calls sempAccountError before any btoa.
- CR-0145 Download Content, ZIP and Copy Content of an SDT map or stream message write the placeholder text as if it were the payload - service-events.ts:70-74 keeps the SDT wire bytes in bytes; ui-details.ts:34 and the ZIP use msg.bytes ?? msg.content; payload.ts:125-130 names SDT downloads .bin.
- CR-0146 Refresh VPNs (or Enter in the VPN box) while a VPN fetch is in flight starts a second unguarded stream that appends into the same list, giving duplicate VPNs and letting a superseded fetch write the cache - src/modules/queue-discovery/module.ts:76-107 fetchVpns takes a generation and returns on mismatch in the loop and before writing vpnCache.
- CR-0147 Run now reloads the status and overwrites the schedule form, discarding the admin's unsaved edits - src/modules/backup/module.ts:159-166 renderStatus(st, fillForm) writes the form only when fillForm; Run now passes false.
- CR-0148 The fake gateway lets the code that confirmed two-factor enrolment sign in again, and its test pins the opposite of the real gateway - src/mock-broker/gateway/index.ts:313-320 confirmTwoFactor has no replay rule for the new secret and records lastStep, as pages.go does.
- CR-0149 The demo broker's topic publish stores the same message object in every matching queue, so the first queue's messages carry another queue's id - src/mock-broker/broker/store.ts:309-317 builds one message per queue with its own id.
- CR-0150 A sign-in code typed with the space authenticator apps display is treated as a recovery code, refused, and counted as a failed sign-in - pages.go:555-557 spendCode strips spaces and hyphens before totpShaped on the code and set-up steps.
- CR-0151 Download Content types the saved file by the publisher's HTTP Content-Type and gives it no extension, so the sender of a message chooses the file type - src/modules/queue-browser/ui-details.ts:29-36 saves as application/octet-stream; payload.ts:125-130 takes the extension from detectKind or an allowlist.
- CR-0152 The browser's RBAC glob matcher uses a regex '.*', which does not match line terminators, so it decides differently from the Go matcher for values containing a newline. - src/core/rbac.ts:51-53 compiles the glob with the 's' flag.
- CR-0153 Typed passwords and the loaded backup file stay in the hidden admin forms after Cancel, sign-out or an import that signs the caller out, until the next form opens - user-management/module.ts:137-140 and connection-management/module.ts:182-186 call forgetPasswords(); backup/module.ts:464 clears the four password inputs.
- CR-0154 A fake gateway restart or backup import does not reset the in-memory sign-in lockout and code-replay state the real gateway resets - src/mock-broker/gateway/index.ts:160-169 restart() clears throttle, budget, connects and lastStep; backup.ts:627 forgets codes on import.
- CR-0155 The fake gateway checks login.twoFactor after every other settings rule, the real gateway checks it first - src/mock-broker/gateway/settings.ts:259-264 checks login.twoFactor first, as settings.go does.
- CR-0157 A console Restart whose shutdown overruns the deadline exits the gateway instead of starting it again - main.go:585-593: on a restart whose Shutdown overruns, srv.Close() and return nil, so serve() restarts.
- CR-0158 Open SMF sockets per user are capped only by an open rate (20 a minute) and nothing bounds how many stay open - sockets.go:55-72 refuses a socket over 20 open per user or 1000 in all; smf.go:82-90 answers 429 and the deferred remove() frees the slot.
- CR-0159 http.Server has no read deadline, so a client that sends headers and then dribbles a request body holds its goroutine indefinitely - managed.go:373-379 bodyDeadline sets a 30 s read deadline used by decodeJSONLimit, readForm (pages.go:153) and the v1 relay body (relay.go:119).
- CR-0160 Messages re-delivered after the SDK re-binds a browser are ingested again with the same id (no de-duplication), inflating the list and evicting real messages from the moving window - src/modules/queue-browser/state.js:111-117 drops a message whose id is already held.
- CR-0161 A write that times out after 30 s is reported as "The gateway could not be reached" although it may have been committed - src/core/services/managed-api.ts:81-88 maps a deadline to code 'timeout', whose text (line 129) says a change may still have been applied.
- CR-0162 The subscription explorer renders every matching row at once with no cap, so a broad filter on a large broker builds one huge innerHTML - queue-subscription-explorer/ui.ts:30-40 draws at most 500 rows and says how many are hidden.
- CR-0163 deadlineSignal uses AbortSignal.any with no documented browser floor or fallback - src/core/timing.ts:48-58 deadlineSignal falls back to a joined AbortController without AbortSignal.any.
- CR-0164 The browser message cap counts messages, not bytes, and each text message is stored with its decoded text and a byte copy - src/modules/queue-browser/state.js:121-130 evicts on a 32 MiB byte cap as well as the count.
- CR-0165 A SIGTERM or SIGHUP skips the e2e harness's teardown and leaves the stack and scripts/logs/e2e secret files behind, against the documented 'always' - scripts/e2e.mjs:2296-2299 handles SIGINT, SIGTERM and SIGHUP through abort(), which tears down.
- CR-0166 compose() uses spawnSync with no timeout, so a wedged docker command is outside waitFor's time bound - scripts/e2e.mjs:347 compose() passes a timeout to spawnSync.
- CR-0167 The fixed compose project name and host ports mean the harness's opening `down -v` destroys any other smu-e2e stack on the machine, and a second concurrent run shares the work directory - scripts/e2e.mjs:2241-2279 takeLock() holds a machine-wide lock with a liveness check before the opening down -v.
- CR-0168 Three byte-identical strict parsers and three mirror functions encode one boolean env rule - go-web-proxy/main.go:236-251 has one parseStrictBool, used by main.go:197-209 and configfile.go:363-367.
- CR-0169 The demo SDK keeps every session it ever created in a module-level array that is never pruned - src/mock-broker/sdk/index.ts:10-12,44-46: sessions is a Set pruned by onDispose.
- CR-0170 tlsManager's serialised writes have no concurrent-writer test, although the suite runs under -race - go-web-proxy/tls_test.go:685-740 TestTLSManager_ConcurrentWritesSerialise runs concurrent replaceCertificate and addTrust.
- CR-0171 A rejected fourth queue binding leaves an orphan message store entry, and the cap test neither asserts it nor that a freed slot can be rebound - src/modules/queue-browser/service.ts:57-60 checks the cap before the store; service.test.ts:138-158 asserts no q4 entry and that a freed slot binds.
- CR-0172 A v8 ignore on the post-loop supersession check in queue-subscription-explorer claims the case cannot be reproduced in jsdom, while a sibling module's test reproduces the same window - queue-subscription-explorer/module.ts:159-168: the supersession check is outside the v8 ignore, which wraps only the catch body.
- CR-0173 The contract runner silently ignores any field of a case or step that it does not read, though the Go runner rejects unknown fields - tests/mock-broker/gateway/contract.test.ts:27-45,140-150 has a KNOWN field list and a test that rejects unknown fields.
- CR-0174 Nothing ties the real gateway's error codes to MANAGED_ERROR_CODES, so a Go code that no contract case pins gets no stock message with no test noticing - tests/mock-broker/gateway/error-codes.test.ts:34,98-123 requires contract error-codes.json to equal MANAGED_ERROR_CODES apart from client-only codes.
- CR-0175 The three places that pin trivy (dev.sh, dev.ps1, tag.yml) must be kept equal by hand and no test checks that they are - tests/build/workflows.test.ts:115-125 'pins one trivy' compares dev.sh, dev.ps1 and tag.yml.
- CR-0176 Check 13 sweeps responses only up to check 12 and the browser/direct checks, so every admin, backup, two-factor and TLS response of checks 18-31 is never swept for credentials - scripts/e2e.mjs:1680-1690: check 13 runs after the last request-sending check and sweeps every record.
- CR-0177 One writer test uses a fixed 50 ms sleep, so a regression can pass on a slow runner, and waitForWaiters depends on the writer.Do function name in the goroutine dump - writer_test.go keeps only a 1 ms in-section sleep (410); managed_test.go waitForWaiters (1204-1207) polls an atomic counter.
- CR-0178 Queue-picker test comments claim to hit the picker's v8-ignored catch but are caught earlier in semp-discovery - picker.test.ts:199-218 and 1370+ no longer claim to hit the v8-ignored catch.
- CR-0179 The move-mode unit test's ordering bookkeeping asserts nothing; removal-after-acknowledgement is pinned only by the demo-broker suite - service-copy.test.ts:1011-1040 asserts remove is not called before ackLast and the exact remove calls after.
- CR-0180 Forward and browser message-id tests use only low bytes and small ids, though ingest-level tests cover high bytes - service.test.ts:372-381, ui-table.test.ts:~445 and service-events.test.ts:898 use high bytes and id 9007199254740993.
- CR-0181 The backup passphrases checks 18 and 22 send are literals outside `secrets`, so check 17 does not look for them in the gateway log or the audit log - scripts/e2e.mjs:140-143 puts both backup passphrases in secrets, so check 17 sweeps for them.
- CR-0182 Check 30's skip and its dropped failure half count as PASS and the summary has no skip count, though each PASS line names the skip in its detail - scripts/e2e.mjs:827-835 records skips; the summary at 2344-2345 prints a skipped count.
- CR-0183 The pages job deploys any tag, so a hotfix tag on an older line overwrites the public site with the older bundle while the image and the Latest Release stay on the newer one - tag.yml:604-612: pages needs needs.plan.outputs.latest == 'true' and a successful release; docs/git.md:145 and deployment.md:73,148 match.
- CR-0184 With no gcc on a runner the Go suite runs without -race and the gate stays green; one log line is the only trace - dev.sh:193-208 and dev.ps1:257-275 fail in CI when gcc is missing; only a local run falls back without -race, and logs it.
- CR-0185 dev.ps1 turns any exception thrown inside a task into a bare exit 1 with no message on the console or in the log - dev.ps1:444-448 wraps each task in try/catch and writes 'error: <message>' to the console and the log.
- CR-0186 Dockerfile.dockerignore does not exclude the git-ignored cert/ directory, which holds a private key; no COPY reads it today - docker/Dockerfile.dockerignore:30-33 lists cert/, **/*.key and **/*.pem.
- CR-0187 The Go stage resolves modules inside the same layer as the source build, so every .go change re-downloads the dependencies - docker/Dockerfile:93-98 runs go mod download in its own layer before copying the sources.
- CR-0188 A duplicate CA file name is reported as "That name already exists. Use Edit to change it.", though the Certificates page has no Edit - The page's own CA-add path overrides the 'exists' code with 'A CA file with that name already exists. Delete it first, or choose another name.' (src/modules/tls-certificates/module.ts:334-335). The generic 'Use Edit' text at managed-api.ts:115 is not reached by any TLS route, and tls_api.go only returns exists from the CA add.
- CR-0189 The page's file-size checks (256 KiB for PEM, 8 MiB for an import) do not match the gateway's real body caps (64 KiB for TLS bodies, 8 MiB for the whole JSON body of an import) - The TLS page checks 64 KiB (module.ts:38, 255-257, 281, 327, matching maxBodyBytes at managed.go:18). The backup page checks the encoded JSON body against MAX_IMPORT_BYTES - IMPORT_BODY_HEADROOM (backup/module.ts:282-288) against maxImportBytes = maxStoreFile (backup_api.go:37).
- CR-0190 Backup download wraps file bytes in a JSON string, which would rewrite non-UTF-8 content in a hand-edited file - go-web-proxy/backup.go:862-880 read() refuses any file over the cap or not valid UTF-8 (errNotBackup), so the JSON string in downloadBackup cannot rewrite bytes.
- CR-0193 The documented, tested one-time logging of the generated bootstrap admin password is not listed as an exception in the Logging standard's 'no secrets, at any level' rule - docs/developer-guide.md:699 states the bootstrap-password exception.
- CR-0194 A recovered handler panic logs only the panic value at ERROR; the stack is at DEBUG, so at the default level it cannot be located - go-web-proxy/logging.go:99 logs panic and debug.Stack() at Error in one line.
- CR-0195 Refusals are logged at INFO on the entitlement paths and at WARN on their siblings, while the standard files a refused request under WARN - dial.go:69,74, smf.go:94,99 and relay.go:134,140,145 are Warn.
- CR-0196 Start-up and shutdown lines in serveUntilStopped carry no component attribute, contrary to the standard - go-web-proxy/main.go:433-434 logger = base.With("component", "gateway") for start and shutdown lines.
- CR-0197 provisioned-mode.md says every gateway variable carries the SMU_ prefix and an unprefixed name is refused, but LOG_LEVEL, USERS_FILE, CONNECTIONS_FILE, STORE_KEY_FILE, APP_DIR and CONFIG_FILE are unprefixed and are read or only warned about - docs/provisioned-mode.md:174 says every variable except LOG_LEVEL carries SMU_ and names the refused old names, matching renamedEnv (configfile.go:333-345).
- CR-0198 provisioned-mode.md says every gateway request body is capped at 64 KiB, but a backup import body may be up to 8 MiB - docs/provisioned-mode.md:453 gives 64 KiB, and 8 MiB for a backup import and its preview, matching managed.go:18 and storecrypt.go:38.
- CR-0199 README Gateway try-out does not mention that a wss or https broker needs its CA mounted in /tls/trust because the image ships no root CAs - README.md:62 says the image trusts the standard public root CAs and a private CA goes in /tls/trust; Dockerfile:171-175 copies the bundle in.
- CR-0200 User guide says Save All Config saves all connection fields without saying passwords are not saved - src/modules/connections/help.html:110 and 229 say passwords are not saved; module.ts:422-441 saves none.
- CR-0202 Four small errors in the operator docs: a table row cut off by a blank line, a bullet printed twice, ':latest' said to move on every release, and a link said to be conditional that is always shown - provisioned-mode.md:164-176 tables are contiguous; no duplicate bullet in user-guide.md; account.ts is gone; :latest is described as highest-release only.
- CR-0203 Kernel is a class although the house rule and the developer guide say there are no classes - src/core/kernel.ts is a factory; the only classes in src are two Error subclasses in the fake gateway.
- CR-0204 A variant header cites a doc heading that does not exist, and the kitchen-sink variant is documented as 'every module' while omitting queue-discovery - no-queue-copy.ts:5-6 cites a heading that exists (architecture.md:633); all-for-testing-only.ts:2-3 and developer-guide.md:71 say all but queue-discovery.

## Accepted (not re-litigated)

- CR-0003 dirProblem cannot tell that /backup is not a mount, so the Backup & Restore page reports healthy while scheduled backups land in the container layer - 2026-11-17: Accepted. From inside the container the gateway cannot reliably tell a mounted /backup from a plain directory. docs/provisioned-mode.md (docker run, Scheduled backups) says to mount /backup and what happens without it; compose.provisioned.yaml mounts it.
- CR-0004 A full throttle table refuses every legitimate sign-in, and the table is filled by attacker-chosen usernames - 2026-11-11: Documented fail-closed design; attack needs ~170-1,000 client /64s because each address is also blocked after 5 failures. Follow-up question from the user on client-IP correctness in container deployments recorded under CR-0004 (see notes in plan).
- CR-0009 Shutdown ignores hijacked SMF/Direct WebSockets, waits on the backup loop with no deadline, and ignores a second signal - 2026-11-11: Process exit tears the hijacked sockets down the same way on the wire; the backup wait only stalls on a hung mount; second-signal handling not needed. Accepted.
- CR-0036 Move mode counts a message as moved when removeMessageFromQueue throws, and still reports 'completed' - 2026-11-11: The SDK's removeMessageFromQueue is a fire-and-forget client ack the broker never confirms, so a broker-side removal failure cannot be detected; accepted. Docs: user-guide note under Move that removal is a client acknowledgement the broker does not confirm and that the source queue's count should be checked afterwards.
- CR-0041 matchString caches one compiled RegExp per distinct pattern with no bound - 2026-11-11: Accepted by the owner. The cache grows by one compiled RegExp per distinct filter string typed in a session; the growth is a few bytes per pattern, so no cap.
- CR-0052 Error and warning toasts disappear after the 1-second default, and for several failures the toast is the only signal - 2026-11-11: Keep the 1 s toast default; the notification panel (NEW-3) keeps every toast, which is the persistent signal. Accepted.
- CR-0071 The shared contract still leaves sign-in, the two-factor pages, 429 and Retry-After, and almost all response headers unpinned - 2026-11-18: Accepted for the sign-in and two-factor pages only. cases.json now pins Cache-Control and Content-Type on one read and one write per /managed family, and both 429s with Retry-After (login.unauthenticatedPerMinute, session.connectsPerMinute), which the fake now enforces (throttle.ts createRequestBudget, createConnectWindow). The fake draws the sign-in pages in the page rather than serving them, so they stay covered by pages_test.go, tests/mock-broker/gateway/pages.test.ts, two-factor.test.ts and the e2e run; docs/testing.md (Gateway contract cases) says so.
- CR-0077 SCA workflow calls a reusable workflow at mutable `@main`, handing it FOSSA_API_KEY and broad top-level write and OIDC permissions; runner is ubuntu-latest - 2026-11-11: Accept the org decision to track the reusable SCA workflow by branch (commit bb300f7, org ticket): mark accepted in docs/review/findings.json with that note; correct docs/git.md:194 to state the exception; pin the update_manifest runner to ubuntu-24.04; scope the top-level permissions to the sca_scan job.
- CR-0086 setup.sh is an unreferenced, unhardened script that downloads an unpinned SDK with no checksum and reports success even when nothing was extracted - 2026-11-11: User: ignore. setup.sh stays as is; recorded as accepted.
- CR-0192 A refused sign-in records the typed username (cut to 64 bytes), so a password typed into the username field lands in the audit trail and the log - 2026-11-17: Accepted. The audit keeps the name a refused sign-in tried, as typed, so an administrator can see which accounts are attacked; docs/provisioned-mode.md (Audit trail, What is never recorded) states that a password typed into the Username field is recorded and should be changed.

## Coverage

- Areas reviewed: design, correctness, resilience, quality, tests, cicd, build, interfaces, observability, conventions; skipped: none.
- How: five Sonnet reviewers, one per area group (design and interfaces; gateway correctness and resilience; browser, demo and e2e correctness and resilience; quality, tests and observability; cicd, build and conventions), each re-verifying the open ledger items in its areas. Every finding in this report, and the former Major's fix, was re-read at its cited lines before it went in; one claim was dropped on that read (the 'timeout' text already says 'if this was a change'), and two were re-rated (the set-up code field to nit; a reviewer's late-401 design item to correctness).
- Read closely: go-web-proxy/*.go (all non-test files) and pages/login.html; src/core/services/*, kernel.ts, dom.ts, download.ts, timing.ts, rbac.ts; src/modules/queue-monitor/*; connections/managed-panel.ts; queue-copy/module.ts 130-560; queue-browser service, state, payload and ui-details; queue-discovery and queue-subscription-explorer; backup and connection-management forms; the four workflows, dev.sh and dev.ps1, the Dockerfile, compose files, check-bundles.mjs, csp.mjs, vite.config.ts, package.json; README.md, docs/deployment.md, docs/provisioned-mode.md, docs/contributing.md, docs/git.md, CLAUDE.md.
- Sampled: tests/** (re-verified items, Queue Monitor, manual, popup, managed-panel and gateway cap tests, every v8 ignore in src), go-web-proxy/*_test.go, scripts/e2e.mjs checks, the mock gateway (restart, backup, settings, two-factor), tsconfig*.json, package-lock.json, module-registry-plugin.mjs, user-guide.mjs, manual-to-md.mjs.
- Not read: most src/modules/*/help.html chapters beyond spot checks; event-bus.ts, boot.ts, registry.ts, floating-list.ts, slide-choice.ts and segmented.ts for design; the queue-copy copy engine (unchanged since the last review); user-management, tls-certificates and gateway-settings forms line by line; most fake-gateway modules (held to the real gateway by the contract tests); docs/architecture.md, developer-guide.md and testing.md beyond the sections findings cite.
- Stacks with core checklist only: PowerShell (scripts/dev.ps1).
- Dynamic checks not run: all (owner-run by house rule); the owner's latest gate logs are cited above.
- Limits: the graph is two commits behind HEAD (refresh is owner-run: ./scripts/dev.sh graphify); findings come from reading, not running, so the three suspected items need the confirmations listed; the reviewers' coverage lines above bound what each area saw.
