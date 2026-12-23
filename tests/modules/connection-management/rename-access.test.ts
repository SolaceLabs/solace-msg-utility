// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { renameAccess, type AccessUser } from '../../../src/modules/connection-management/rename-access';

const row = (brokers: string, msgVpns = '*', queues = '*') => ({ brokers, msgVpns, queues });
const user = (operate: AccessUser['operate'], readOnly: AccessUser['readOnly'] = []): AccessUser[] =>
    [{ username: 'u', operate, readOnly }];
const none = { loses: [], gains: [] };
const loses = { loses: ['u'], gains: [] };
const gains = { loses: [], gains: ['u'] };

describe('connection-management/rename-access', () => {
    it('keeps an exact row when the rows are updated, and loses it when they are not', () => {
        expect(renameAccess(user([row('old')]), 'old', 'new', true)).toEqual(none);
        expect(renameAccess(user([row('old')]), 'old', 'new', false)).toEqual(loses);
        expect(renameAccess(user([], [row('old')]), 'old', 'new', false)).toEqual(loses);
    });

    it('never rewrites a pattern: it stops or starts matching with the name', () => {
        expect(renameAccess(user([row('ol*')]), 'old', 'new', true)).toEqual(loses);
        expect(renameAccess(user([row('ne*')]), 'old', 'new', true)).toEqual(gains);
        expect(renameAccess(user([row('*')]), 'old', 'new', true)).toEqual(none);
    });

    it('matches names with their letter case', () => {
        expect(renameAccess(user([row('ol*')]), 'old', 'Old', true)).toEqual(loses);
    });

    it('counts access as kept only when another row gives the same Message VPNs and queues', () => {
        expect(renameAccess(user([row('old', 'v', 'q'), row('ne*', 'v', 'q')]), 'old', 'new', false)).toEqual(none);
        expect(renameAccess(user([row('old', 'v', 'q'), row('ne*', 'v', 'other')]), 'old', 'new', false))
            .toEqual({ loses: ['u'], gains: ['u'] });
    });

    it('does not let a read-only row stand in for an operate row, and lets an operate row stand in for a read-only one', () => {
        expect(renameAccess(user([row('old')], [row('ne*')]), 'old', 'new', false)).toEqual(loses);
        expect(renameAccess(user([row('ne*')], [row('old')]), 'old', 'new', false)).toEqual(gains);
    });

    it('leaves out a user with no row for either name', () => {
        expect(renameAccess(user([row('elsewhere')]), 'old', 'new', true)).toEqual(none);
    });
});
