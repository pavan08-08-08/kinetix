import type { ModuleDefinition } from '../contracts';
import { modules } from '../modules';

export const WORKOUTS = ['gymguard', 'kinetix', 'bicepcurl', 'pushup', 'shoulderpress', 'lunge'];

/** Old records may name a module that no longer exists. */
export const findModule = (id: string): ModuleDefinition | undefined => (modules as Record<string, ModuleDefinition>)[id];
export const moduleName = (id: string) => findModule(id)?.name ?? words(id);
/** "knee_alignment" or "kneeAngleMin" -> "Knee angle min" */
export function words(key: string) {
  const s = key.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
