/**
 * Shared pure utility functions.
 * No DOM or module-state dependencies — safe to use anywhere.
 */

/**
 * Format a byte count into a human-readable string (B, KB, MB, GB, TB).
 */
export function formatBytes(bytes: number | string, decimals = 2): string {
    let b = Number(bytes);
    if (b === 0 || isNaN(b)) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    let i = 0;
    while (b >= 1000 && i < sizes.length - 1) {
        b /= k;
        i++;
    }
    return parseFloat(b.toFixed(decimals)) + ' ' + sizes[i];
}

/** An RFC 3339 UTC time as a page shows it: "2026-11-09 02:00 UTC". */
export function formatUtc(iso: string): string {
    return iso.replace('T', ' ').replace(/:\d{2}Z$/, ' UTC');
}

/**
 * Generate a v4-style UUID string.
 */
export function generateUuid(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
        const r = Math.random() * 16 | 0;
        const v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
}

/**
 * Wildcard pattern match (case-insensitive).
 * Supports `*` as a wildcard character. Returns exact match when no `*` present.
 *
 * Wildcard patterns compile to a `RegExp` — cached by pattern string so the same
 * filter applied across many messages only pays the compile cost once.
 */
const matchStringRegexCache = new Map<string, RegExp>();

export function matchString(text: string, pattern: string | null): boolean {
    if (!pattern) return true;

    if (pattern.includes('*')) {
        let regex = matchStringRegexCache.get(pattern);
        if (!regex) {
            const escapeRegex = (str: string) => str.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
            const regexStr = '^' + pattern.split('*').map(escapeRegex).join('.*') + '$';
            regex = new RegExp(regexStr, 'i');
            matchStringRegexCache.set(pattern, regex);
        }
        return regex.test(text);
    }

    return text.toLowerCase() === pattern.toLowerCase();
}

/**
 * List-search match (case-insensitive): `text` contains `query`, where each
 * `*` in the query matches any run of characters, so `ord*q` finds "ord"
 * followed later by "q". A blank query matches everything. Deliberately
 * looser than the RBAC globs in `./rbac` (anchored, case-sensitive): this
 * narrows a list on screen and grants nothing.
 */
export function matchContains(text: string, query: string): boolean {
    const q = query.trim();
    if (!q) return true;
    return matchString(text, `*${q}*`);
}

/**
 * Escape HTML special characters to prevent XSS when interpolating into innerHTML.
 */
export function escapeHtml(str: string): string {
    if (!str) return '';
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/**
 * Escape XML special characters for safe inclusion in element text or attribute
 * values. Five entities only — `&`, `<`, `>`, `"`, `'` — matching the XML 1.0
 * predefined set. Use when constructing SEMP v1 RPC bodies (or any other XML
 * payload built by string concatenation).
 */
export function escapeXml(s: string): string {
    return s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

/**
 * Solace topic intersection. Returns true iff the two topic patterns describe
 * overlapping topic-sets — i.e. there is at least one concrete topic that
 * matches both. Either side may contain wildcards:
 *   - `*` as an entire level, or at any position within a level, matches
 *     zero-or-more characters within that level.
 *   - `>` as an entire level matches one or more remaining levels (terminal).
 *
 * Both sides being literal collapses to case-sensitive equality, since topic
 * names are case-sensitive on the broker.
 *
 * This symmetric form treats `*` as wildcard *wherever* it appears on either
 * side — useful for testing flexibility vs flexibility. For matching a user's
 * search input against a stored Solace subscription, use `topicFilterMatches`
 * — on the stored side, Solace only treats `*` as a wildcard at the last
 * character of a level, and elsewhere it's a literal character. The wrapper
 * normalizes the stored side before intersecting.
 *
 * Edge cases: empty input on either side has zero levels. Callers typically
 * treat empty input as "no filter" before invoking; empty-vs-non-empty cases
 * are still defined here for completeness.
 */
export function topicsIntersect(a: string, b: string): boolean {
    const la = a.split('/');
    const lb = b.split('/');
    return matchTopicLevels(la, lb, 0, 0);
}

/**
 * Asymmetric topic match for user-filter-vs-stored-subscription. The filter
 * (`userInput`) can use `*` as a wildcard anywhere — leading, middle, or
 * trailing in a level. The stored topic follows Solace's stricter rule:
 * `*` is a wildcard only when it's the *last* character of a level (including
 * a level that is `*` alone); anywhere else it's a literal character.
 *
 * Implementation: normalize the stored topic so non-terminal `*`s become a
 * NUL sentinel that the symmetric matcher treats as any other literal
 * character; the remaining (terminal or whole-level) `*`s keep their
 * wildcard semantics. Then the existing `topicsIntersect` machinery runs.
 *
 * @example
 *   topicFilterMatches('B*​/*', 'BULKQ/TEST')   // true  — user wildcard vs literal
 *   topicFilterMatches('foo', 'foo*')            // true  — stored trailing `*` is a wildcard
 *   topicFilterMatches('foo*bar', 'foo*bar')     // true  — stored middle `*` is literal,
 *                                                //         user middle `*` matches it
 *   topicFilterMatches('foobar', 'foo*bar')      // false — stored middle `*` is a literal
 *                                                //         char that `foobar` doesn't contain
 */
export function topicFilterMatches(userInput: string, storedTopic: string): boolean {
    return topicsIntersect(userInput, normalizeStoredTopic(storedTopic));
}

/**
 * Internal stand-in for a literal `*` in a stored level. Solace topic strings
 * cannot contain a NUL character (the broker rejects them), so the sentinel
 * can never collide with real input. Built via `String.fromCharCode(0)` so
 * the source stays plain ASCII — embedding a literal NUL byte in source code
 * is fragile across editors, VCS, and build tools.
 */
const LITERAL_STAR_SENTINEL = String.fromCharCode(0);

function normalizeStoredTopic(topic: string): string {
    return topic.split('/').map(normalizeStoredLevel).join('/');
}

function normalizeStoredLevel(level: string): string {
    // Solace rule: `*` is a wildcard only at the last character of a level.
    // A level that is exactly `*` therefore IS a wildcard (position 0 is also
    // the last position). Any earlier `*` is a literal character that we swap
    // out so the level-intersection matcher doesn't misread it as a wildcard.
    const lastIdx = level.length - 1;
    if (lastIdx < 1) return level; // '' or single char — nothing to rewrite
    let out = '';
    for (let i = 0; i < level.length; i++) {
        const ch = level[i];
        out += (ch === '*' && i !== lastIdx) ? LITERAL_STAR_SENTINEL : ch;
    }
    return out;
}

function matchTopicLevels(a: string[], b: string[], i: number, j: number): boolean {
    while (i < a.length && j < b.length) {
        const ta = a[i];
        const tb = b[j];
        // `>` is terminal greedy: it matches one or more remaining levels on
        // the other side. Solace requires `>` only as the last level; we treat
        // any `>` as terminal for robustness. Both sides must have ≥1 level
        // remaining (`>` itself counts as 1 level on its side).
        if (ta === '>' || tb === '>') return (a.length - i) >= 1 && (b.length - j) >= 1;
        // Within-level intersection. `*` is the single-character (zero-or-more
        // chars) wildcard *inside* a level, so `B*` matches `BULKQ`, `*Q`
        // matches `BULKQ`, and `*` alone matches any level. The level patterns
        // intersect iff their concrete-string sets overlap.
        if (!levelsIntersect(ta, tb)) return false;
        i++;
        j++;
    }
    // Both fully consumed → the topic-sets overlap.
    return i === a.length && j === b.length;
}

/**
 * True iff the two single-level patterns describe overlapping concrete-string
 * sets. Each pattern may contain any number of `*` characters; `*` matches
 * zero or more arbitrary characters within the level. Topic names are
 * case-sensitive on the broker.
 *
 * Implemented as a memoized two-pointer match — O(|a|·|b|) worst case, which
 * is comfortably bounded for typical Solace level strings (<60 chars).
 */
function levelsIntersect(a: string, b: string): boolean {
    const memo = new Map<number, boolean>();
    const stride = b.length + 1;
    function rec(i: number, j: number): boolean {
        const key = i * stride + j;
        const cached = memo.get(key);
        if (cached !== undefined) return cached;
        let result: boolean;
        if (i === a.length && j === b.length) {
            result = true;
        } else if (i === a.length) {
            // Remaining b must be all `*`s to also match the empty string.
            result = true;
            for (let p = j; p < b.length; p++) if (b[p] !== '*') { result = false; break; }
        } else if (j === b.length) {
            result = true;
            for (let p = i; p < a.length; p++) if (a[p] !== '*') { result = false; break; }
        } else if (a[i] === '*') {
            // `*` either matches zero chars (advance over `*` only) or
            // consumes one char from b (advance b, keep `*` for next round).
            result = rec(i + 1, j) || rec(i, j + 1);
        } else if (b[j] === '*') {
            result = rec(i, j + 1) || rec(i + 1, j);
        } else if (a[i] !== b[j]) {
            result = false;
        } else {
            result = rec(i + 1, j + 1);
        }
        memo.set(key, result);
        return result;
    }
    return rec(0, 0);
}

/**
 * Validate a hostname or IPv4 address.
 */
export function isValidHost(val: string | null): boolean {
    if (!val) return false;
    const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
    const m = val.match(ipv4);
    if (m) return m.slice(1).every(o => { const n = +o; return n >= 0 && n <= 255; });
    return /^(([a-zA-Z0-9]|[a-zA-Z0-9][a-zA-Z0-9\-]*[a-zA-Z0-9])\.)*([A-Za-z0-9]|[A-Za-z0-9][A-Za-z0-9\-]*[A-Za-z0-9])$/.test(val);
}

/**
 * Validate a port number (1–65535). Strict: rejects "8080abc", "12.5", " 80 "
 * — only an integer-only string is accepted.
 */
export function isValidPort(val: string): boolean {
    if (!/^\d+$/.test(val)) return false;
    const p = parseInt(val, 10);
    return p > 0 && p <= 65535;
}

/**
 * Normalise an optional URL path so it can be safely appended to
 * `protocol://host:port`. Returns `''` for empty/whitespace input,
 * else ensures a leading `/` and strips trailing `/`.
 */
export function normalizeUrlPath(val: string | null | undefined): string {
    const trimmed = (val ?? '').trim();
    if (!trimmed) return '';
    const withLeading = trimmed.startsWith('/') ? trimmed : '/' + trimmed;
    return withLeading.replace(/\/+$/, '');
}

/**
 * The HTTP Basic `Authorization` value for a SEMP account. The one place the
 * header is built: the SEMP connect probe (`services/semp-client.ts`) and the
 * kernel's `sempFetch` both call it, so the probe and every later request send
 * the same bytes. Plain `btoa` is exact for the ASCII the connection forms
 * accept (`sempAccountError`); it throws on a character above U+00FF.
 */
export function basicAuthHeader(user: string, pass: string): string {
    return `Basic ${btoa(`${user}:${pass}`)}`;
}

/** Symbols a Solace CLI password may not contain. */
const SEMP_PASSWORD_FORBIDDEN = /[:()";'<>,`\\*&|]/;

/** The longest SEMP (management) username a broker accepts, and its characters. */
const SEMP_USERNAME_MAX = 32;
const SEMP_USERNAME_CHARS = /^[A-Za-z0-9_-]*$/;

/**
 * Whether a SEMP (management) username is one a broker accepts: up to 32
 * characters from A-Z a-z 0-9 _ -. A blank name passes; the caller decides
 * whether one is required. The gateway holds stored connections to the same
 * rule (`validSempUser` in go-web-proxy/store.go).
 */
export function sempUsernameOk(user: string): boolean {
    return user.length <= SEMP_USERNAME_MAX && SEMP_USERNAME_CHARS.test(user);
}

/** The longest client username a broker accepts. */
const CLIENT_USERNAME_MAX = 189;

/**
 * Why a client (messaging) username is one a broker refuses, or `null` when
 * it accepts it: up to 189 printable ASCII characters (0x20 to 0x7e), without
 * `?` or `*`, which the broker's CLI reads as wildcards. Case counts. A blank
 * name passes; the caller decides whether one is required. The gateway holds
 * stored connections to the same rule (`validClientUser` in
 * go-web-proxy/store.go).
 */
export function clientUsernameError(user: string): string | null {
    if (user.length > CLIENT_USERNAME_MAX) return `Client username must not exceed ${CLIENT_USERNAME_MAX} characters.`;
    if (!/^[\x20-\x7e]*$/.test(user)) {
        return 'Client username may contain only printable ASCII characters: no accented letters or control characters.';
    }
    if (/[?*]/.test(user)) return 'Client username must not contain ? or *.';
    return null;
}

/** `clientUsernameError` as a yes or no. */
export function clientUsernameOk(user: string): boolean {
    return clientUsernameError(user) === null;
}

/** The longest queue-name filter `queueFilterProblem` accepts. */
const QUEUE_FILTER_MAX = 200;

/**
 * Why typed queue-name filter text may not go into the `<name>` of a SEMP v1
 * `show queue` RPC, or `null` when it may: no control characters, none of
 * `< > & ; ? '` (a queue name holds none of them), up to 200 characters. `*`
 * is the wildcard and passes. Blank text passes: it means no filter. The text
 * is checked as typed, untrimmed. This is the one gate for such text; the
 * caller still writes it into the RPC through `escapeXml`.
 */
export function queueFilterProblem(text: string): string | null {
    if (text.length > QUEUE_FILTER_MAX) return `Queue name filter must not exceed ${QUEUE_FILTER_MAX} characters.`;
    if (/[\x00-\x1f\x7f]/.test(text)) return 'Queue name filter must not contain control characters.';
    const bad = text.match(/[<>&;?']/);
    if (bad) return `Queue name filter must not contain "${bad[0]}". Any character other than < > & ; ? ' is allowed, and * is the wildcard.`;
    return null;
}

/**
 * Why a SEMP username/password pair is one a broker refuses, or `null` when it
 * is valid. Username: 1 to 32 characters from A-Z a-z 0-9 _ - (`sempUsernameOk`).
 * Password: the Solace CLI user-account rules (docs.solace.com, Configuring
 * Internal CLI User Accounts), 1-128 printable ASCII characters (no spaces),
 * none of `: ( ) " ; ' < > , \` \\ * & |`. The page states no encoding, so
 * ASCII is the rule: it is also what `basicAuthHeader` encodes exactly.
 * `field` names the input to mark.
 */
export function sempAccountError(user: string, pass: string): { field: 'user' | 'pass'; message: string } | null {
    if (!user) return { field: 'user', message: 'SEMP username is required.' };
    if (user.length > SEMP_USERNAME_MAX) return { field: 'user', message: `SEMP username must not exceed ${SEMP_USERNAME_MAX} characters.` };
    if (!SEMP_USERNAME_CHARS.test(user)) {
        return { field: 'user', message: 'SEMP username may contain only letters, digits, - and _ (A-Z, a-z, 0-9, -, _).' };
    }
    if (!pass) return { field: 'pass', message: 'SEMP password is required.' };
    if (pass.length > 128) return { field: 'pass', message: 'SEMP password must not exceed 128 characters.' };
    if (!/^[\x21-\x7e]+$/.test(pass)) {
        return { field: 'pass', message: 'SEMP password may contain only printable ASCII characters: no spaces or accented letters.' };
    }
    if (SEMP_PASSWORD_FORBIDDEN.test(pass)) {
        return { field: 'pass', message: 'SEMP password must not contain any of : ( ) " ; \' < > , ` \\ * & |' };
    }
    return null;
}

/**
 * The SDK `clientName` for a connection started at `at`:
 * `SolMsgUtil/YYYYMMDDHHMMSS/{clientNameId}`, in local time (what the user's
 * own clock shows when they read it in broker tooling). The Direct form and
 * the managed profile's dial both compose it here.
 */
export function sdkClientName(clientNameId: string, at: Date = new Date()): string {
    const p = (n: number) => n.toString().padStart(2, '0');
    const stamp = `${at.getFullYear()}${p(at.getMonth() + 1)}${p(at.getDate())}${p(at.getHours())}${p(at.getMinutes())}${p(at.getSeconds())}`;
    return `SolMsgUtil/${stamp}/${clientNameId}`;
}

/** Modules whose sidebar name is not their id title-cased. */
const MODULE_LABELS: Record<string, string> = { 'queue-subscription-explorer': 'Queue Subscriptions' };

/**
 * A module id as the sidebar names it: "queue-browser" -> "Queue Browser".
 * tests/variants.test.ts holds every catalog module's label to its `name`.
 */
export function moduleLabel(id: string): string {
    return MODULE_LABELS[id] ?? id.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

/**
 * Message from a thrown value, for display in a UI error slot. Non-Error
 * throws are stringified rather than dropped, so a rejected promise from a
 * non-Error source still tells the user something.
 */
export function errMessage(e: unknown): string {
    return e instanceof Error ? e.message : String(e);
}

/**
 * Reason text for anything the Solace SDK hands a listener, or for a thrown
 * exception — the two arrive in different shapes and the SDK is not consistent
 * about which field carries the detail:
 *
 * - **QueueBrowser / MessageConsumer** `CONNECT_FAILED_ERROR` and `DOWN_ERROR`
 *   deliver an `OperationError` (an `Error` subclass), so the reason is on
 *   **`.message`**. It has no `infoStr` at all.
 * - **Session** events (`CONNECT_FAILED_ERROR`, `REJECTED_MESSAGE_ERROR`, …)
 *   deliver a `SessionEvent`, whose reason is on **`.infoStr`**.
 * - A `try`/`catch` around an SDK call yields a plain `Error` → `.message`.
 *
 * Reading only one of those silently loses the broker's explanation: the queue
 * browser showed it while queue-copy reported a generic fallback for the very
 * same failure, because each read a different field. Prefer `.message`, fall
 * back to `.infoStr`, and only then to the caller's text — never stringify the
 * object itself, which is how `[object Object]` reaches a user.
 *
 * @param e        the SDK event or thrown value
 * @param fallback shown when the value carries no usable text
 */
export function solaceErrorText(e: unknown, fallback: string): string {
    if (typeof e === 'string') return e.trim() || fallback;

    const candidate = e as { message?: unknown; infoStr?: unknown } | null | undefined;
    const message = candidate?.message;
    if (typeof message === 'string' && message.trim()) return message;

    const infoStr = candidate?.infoStr;
    if (typeof infoStr === 'string' && infoStr.trim()) return infoStr;

    return fallback;
}
