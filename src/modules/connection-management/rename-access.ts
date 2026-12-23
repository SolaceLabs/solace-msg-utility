/**
 * Who a connection's rename affects, worked out from the users' access rows.
 *
 * A row matches a broker by its `brokers` glob (`matchGlob`: case-sensitive,
 * `*` = any run). With the access update on, a row whose `brokers` is exactly
 * the old name is written with the new one, so it goes on matching; a pattern
 * is never rewritten. Rows are compared one by one on their `msgVpns` and
 * `queues` text: access a row gave through the old name is kept when a row with
 * the same pair gives it through the new one, and an operate row is kept only
 * by an operate row (a read-only row is also kept by an operate row). Patterns
 * of `msgVpns` or `queues` that merely overlap count as different access.
 */
import { matchGlob } from '../../core/rbac';
import type { QGlob } from '../../core/types';

/** The part of a listed user a rename looks at. */
export interface AccessUser {
    username: string;
    operate: QGlob[];
    readOnly: QGlob[];
}

export interface RenameAccess {
    /** Users with access under the old name that a new connect under the new one does not give. */
    loses: string[];
    /** Users a new connect under the new name gives access they did not have under the old one. */
    gains: string[];
}

export function renameAccess(users: AccessUser[], from: string, to: string, updateAccess: boolean): RenameAccess {
    const renamed = (row: QGlob): QGlob => (updateAccess && row.brokers === from ? { ...row, brokers: to } : row);
    const at = (rows: QGlob[], broker: string) => rows.filter(row => matchGlob(row.brokers, broker));
    const covers = (rows: QGlob[], wanted: QGlob) =>
        rows.some(row => row.msgVpns === wanted.msgVpns && row.queues === wanted.queues);
    /** True when some access in `has` is missing from `other`. */
    const exceeds = (has: AccessUser, other: AccessUser) =>
        has.operate.some(row => !covers(other.operate, row))
        || has.readOnly.some(row => !covers([...other.operate, ...other.readOnly], row));

    const result: RenameAccess = { loses: [], gains: [] };
    for (const user of users) {
        const { username } = user;
        const before = { username, operate: at(user.operate, from), readOnly: at(user.readOnly, from) };
        const after = { username, operate: at(user.operate.map(renamed), to), readOnly: at(user.readOnly.map(renamed), to) };
        if (exceeds(before, after)) result.loses.push(username);
        if (exceeds(after, before)) result.gains.push(username);
    }
    return result;
}
