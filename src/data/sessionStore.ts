import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Metrics, ModuleId, SessionResult, SessionStore } from '../contracts';

interface KinetixDB extends DBSchema {
  sessions: { key: string; value: SessionResult };
}

const BASELINE_COUNT = 5;

let persistAsked = false;

/** Ask the browser not to clear our records when space is low. Unsupported browsers are ignored. */
function requestPersistence(): void {
  if (persistAsked || typeof navigator === 'undefined') return;
  persistAsked = true;
  void navigator.storage?.persist?.().catch(() => false);
}

/** dbName is only changed by the test, so it never touches real records. */
export function createSessionStore(dbName = 'kinetix'): SessionStore {
  let dbPromise: Promise<IDBPDatabase<KinetixDB>> | null = null;

  function db(): Promise<IDBPDatabase<KinetixDB>> {
    dbPromise ??= openDB<KinetixDB>(dbName, 1, {
      upgrade(database) {
        database.createObjectStore('sessions', { keyPath: 'id' });
      },
    }).catch((error: unknown) => {
      dbPromise = null; // allow a retry on the next call
      throw error;
    });
    return dbPromise;
  }

  /** Newest first. */
  async function list(moduleId?: ModuleId): Promise<SessionResult[]> {
    const all = await (await db()).getAll('sessions');
    return all
      .filter((s) => moduleId === undefined || s.moduleId === moduleId)
      .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  }

  return {
    list,

    async save(result) {
      requestPersistence();
      await (await db()).put('sessions', result);
    },

    async get(id) {
      return (await db()).get('sessions', id);
    },

    async remove(id) {
      await (await db()).delete('sessions', id);
    },

    /** Mean of each summary key over the last 5 sessions that are not excludeId. */
    async baseline(moduleId, excludeId) {
      const recent = (await list(moduleId))
        .filter((s) => s.id !== excludeId)
        .slice(0, BASELINE_COUNT);

      const totals = new Map<string, { sum: number; count: number }>();
      for (const session of recent) {
        for (const [key, value] of Object.entries(session.summary)) {
          if (!Number.isFinite(value)) continue;
          const total = totals.get(key) ?? { sum: 0, count: 0 };
          total.sum += value;
          total.count += 1;
          totals.set(key, total);
        }
      }
      if (totals.size === 0) return null;

      const mean: Metrics = {};
      for (const [key, { sum, count }] of totals) mean[key] = sum / count;
      return mean;
    },

    /** checkId -> number of findings across all saved sessions of the module. */
    async exposure(moduleId) {
      const counts: Metrics = {};
      for (const session of await list(moduleId)) {
        for (const finding of session.findings) {
          counts[finding.checkId] = (counts[finding.checkId] ?? 0) + 1;
        }
      }
      return counts;
    },
  };
}
