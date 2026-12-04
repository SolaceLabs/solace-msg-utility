import { describe, it, expect } from 'vitest';
import { subscriptionRows, subscriptionsRpc, SUBSCRIPTIONS_PAGE_SIZE } from '../../../src/core/services/semp-subscriptions';

const TWO_QUEUES_TWO_SUBS = `<rpc-reply semp-version="soltr/10_25_0VMR">
  <rpc>
    <show>
      <queue>
        <queues>
          <queue>
            <name>BULKQ-001</name>
            <info>
              <message-vpn>default</message-vpn>
            </info>
            <subscriptions>
              <subscription><topic>BULKQ/TEST</topic></subscription>
              <subscription><topic>BULKQ/AUDIT</topic></subscription>
            </subscriptions>
          </queue>
          <queue>
            <name>orders-new</name>
            <info>
              <message-vpn>default</message-vpn>
            </info>
            <subscriptions>
              <subscription><topic>orders/new/&gt;</topic></subscription>
            </subscriptions>
          </queue>
        </queues>
      </queue>
    </show>
  </rpc>
  <execute-result code="ok"/>
</rpc-reply>`;

const QUEUE_WITH_NO_SUBS = `<rpc-reply semp-version="soltr/10_25_0VMR">
  <rpc>
    <show>
      <queue>
        <queues>
          <queue>
            <name>empty-queue</name>
            <info>
              <message-vpn>default</message-vpn>
            </info>
            <subscriptions></subscriptions>
          </queue>
        </queues>
      </queue>
    </show>
  </rpc>
  <execute-result code="ok"/>
</rpc-reply>`;

function rowsOf(xml: string) {
    return subscriptionRows(new DOMParser().parseFromString(xml, 'text/xml'));
}

describe('core/services/semp-subscriptions', () => {
    describe('subscriptionsRpc', () => {
        it('asks for the subscriptions of the queues fitting the two patterns, in pages', () => {
            expect(subscriptionsRpc('*', '*')).toBe(
                '<rpc><show><queue><name>*</name><vpn-name>*</vpn-name><subscriptions/>'
                + `<count/><num-elements>${SUBSCRIPTIONS_PAGE_SIZE}</num-elements></queue></show></rpc>`,
            );
        });

        it('writes both patterns as XML text', () => {
            const body = subscriptionsRpc('a<b&"c', 'v>1');
            expect(body).toContain('<name>a&lt;b&amp;&quot;c</name>');
            expect(body).toContain('<vpn-name>v&gt;1</vpn-name>');
        });
    });

    describe('subscriptionRows', () => {
        it('extracts one row per (queue, topic) tuple across multiple queues', () => {
            expect(rowsOf(TWO_QUEUES_TWO_SUBS)).toEqual([
                { vpn: 'default', queue: 'BULKQ-001', topic: 'BULKQ/TEST' },
                { vpn: 'default', queue: 'BULKQ-001', topic: 'BULKQ/AUDIT' },
                { vpn: 'default', queue: 'orders-new', topic: 'orders/new/>' },
            ]);
        });

        it('omits queues that have zero topic subscriptions', () => {
            expect(rowsOf(QUEUE_WITH_NO_SUBS)).toEqual([]);
        });

        it('skips queues missing <info><message-vpn>', () => {
            // Defensive parse -- broker quirk where <info> is absent. We can't
            // attribute the queue to a VPN, so the whole queue is dropped
            // rather than emitting rows with blank vpn.
            const xml = `<rpc-reply>
              <rpc><show><queue><queues>
                <queue><name>x</name>
                  <subscriptions><subscription><topic>a</topic></subscription></subscriptions>
                </queue>
              </queues></queue></show></rpc>
              <execute-result code="ok"/>
            </rpc-reply>`;
            expect(rowsOf(xml)).toEqual([]);
        });

        it('skips a <topic> element that is empty', () => {
            const xml = `<rpc-reply>
              <rpc><show><queue><queues>
                <queue><name>x</name><info><message-vpn>v</message-vpn></info>
                  <subscriptions>
                    <subscription><topic></topic></subscription>
                    <subscription><topic>real/topic</topic></subscription>
                  </subscriptions>
                </queue>
              </queues></queue></show></rpc>
              <execute-result code="ok"/>
            </rpc-reply>`;
            expect(rowsOf(xml)).toEqual([{ vpn: 'v', queue: 'x', topic: 'real/topic' }]);
        });

        it('returns no rows when the broker has no queues at all', () => {
            const xml = `<rpc-reply>
              <rpc><show><queue><queues></queues></queue></show></rpc>
              <execute-result code="ok"/>
            </rpc-reply>`;
            expect(rowsOf(xml)).toEqual([]);
        });
    });
});
