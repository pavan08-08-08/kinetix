import type { Monitor, ModuleId, SessionResult } from '../contracts';

// STUB with fake data so the UI can be built. Member 1 replaces this.
export function createMonitor(): Monitor {
  let timer: ReturnType<typeof setInterval> | undefined;
  let id: ModuleId = 'gymguard';
  let source: 'live' | 'video' = 'live';
  let startedAt = '';
  let t = 0;
  return {
    async start(_video, moduleId, src, onState) {
      clearInterval(timer);
      id = moduleId; source = src; t = 0; startedAt = new Date().toISOString();
      timer = setInterval(() => {
        t += 0.5;
        onState({
          t, ready: true, message: 'Demo data', repCount: Math.floor(t / 4), holdSeconds: t,
          metrics: { trunkInclination: 20 + 10 * Math.sin(t) }, activeFindings: [],
        }, null);
      }, 500);
    },
    async stop(): Promise<SessionResult> {
      clearInterval(timer);
      return {
        id: String(Date.now()), moduleId: id, startedAt, durationSec: t, source,
        repCount: Math.floor(t / 4), reps: [], findings: [], summary: {},
      };
    },
  };
}
