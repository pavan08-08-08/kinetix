import type { Finding, ModuleId, SessionResult } from '../contracts';
import { createSessionStore } from './sessionStore';

function check(name: string, actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`FAIL ${name}: expected ${e}, got ${a}`);
  console.log(`ok  ${name}`);
}

function finding(checkId: string, moduleId: ModuleId): Finding {
  return {
    id: `${checkId}-${Math.random()}`, moduleId, checkId, rep: null, t: 0,
    severity: 'info', joints: [], title: 'fake', what: 'fake', why: 'fake', fix: 'fake',
  };
}

function session(n: number, moduleId: ModuleId = 'gymguard', checks: string[] = []): SessionResult {
  return {
    id: `s${n}`, moduleId,
    startedAt: new Date(Date.UTC(2026, 0, n)).toISOString(),
    durationSec: 30, source: 'live', repCount: n, reps: [],
    findings: checks.map((c) => finding(c, moduleId)),
    summary: { kneeAngleMin: n * 10 },
  };
}

export async function runStoreTests(): Promise<void> {
  const store = createSessionStore('kinetix-test');
  const clear = async () => {
    for (const s of await store.list()) await store.remove(s.id);
  };
  await clear();

  check('empty list', await store.list(), []);
  check('empty baseline', await store.baseline('gymguard'), null);
  check('empty exposure', await store.exposure('gymguard'), {});

  // saved out of order on purpose
  for (const n of [3, 1, 7, 2, 6, 4, 5]) {
    await store.save(session(n, 'gymguard', n > 5 ? ['squat_depth', 'knee_alignment'] : ['squat_depth']));
  }
  await store.save(session(8, 'deskstrain', ['forward_head']));

  check('newest first', (await store.list('gymguard')).map((s) => s.id),
    ['s7', 's6', 's5', 's4', 's3', 's2', 's1']);
  check('list all modules', (await store.list()).length, 8);
  check('get', (await store.get('s3'))?.repCount, 3);
  check('get missing', (await store.get('nope')) === undefined, true);
  check('baseline of last 5', await store.baseline('gymguard'), { kneeAngleMin: 50 });
  check('baseline excluding newest', await store.baseline('gymguard', 's7'), { kneeAngleMin: 40 });
  check('exposure', await store.exposure('gymguard'), { squat_depth: 7, knee_alignment: 2 });

  await store.save(session(7, 'gymguard'));
  check('save same id replaces', (await store.list('gymguard')).length, 7);

  await store.remove('s7');
  check('remove', await store.get('s7'), undefined);

  await clear();
  console.log('All store tests passed');
}
