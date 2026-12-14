import type { Finding, SessionResult, SessionStore } from '../contracts';

// STUB: keeps records in memory only. Member 3 replaces this with IndexedDB.
const items: SessionResult[] = [];
export const sessionStore: SessionStore = {
  async save(r) { items.unshift(r); },
  async list(moduleId) { return items.filter((s) => !moduleId || s.moduleId === moduleId); },
  async get(id) { return items.find((s) => s.id === id); },
  async remove(id) { const i = items.findIndex((s) => s.id === id); if (i >= 0) items.splice(i, 1); },
  async baseline() { return null; },
  async exposure() { return {}; },
};
export async function rewordFindings(f: Finding[]): Promise<Finding[]> { return f; }
export async function speak(_text: string): Promise<void> {}
