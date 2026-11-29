/**
 * No-Queue-Copy variant -- the `standard` modules except Queue Copy.
 *
 * Same as `standard`, with `queue-copy` omitted so the Copy/Move-between-queues
 * module is never installed. See architecture.md -> "Module registration:
 * variant manifests".
 */
export const ACTIVE_MODULES: Record<string, number> = {
    'connections': 100,
    'queue-browser': 80,
    'queue-subscription-explorer': 45,
    'queue-monitor': 40,
    'about': 1,
};
