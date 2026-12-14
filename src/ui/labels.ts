import type { CameraView, ModuleDefinition } from '../contracts';
import { modules } from '../modules';

/** GymGuard is one module on screen that holds these five exercises. */
export const GYM = ['kinetix', 'bicepcurl', 'pushup', 'shoulderpress', 'lunge'];

/** What Home needs to show a module or the GymGuard group. */
export interface Card { id: string; name: string; description: string; cameraView: CameraView; setupTips: string[] }
export const GYMGUARD: Card = {
  id: 'gymguard', name: 'GymGuard', cameraView: 'front45',
  description: 'Squat, bicep curl, push-up, shoulder press and lunge form checks.',
  setupTips: ['Pick an exercise, then place the phone as its setup tips show.'],
};

/** Old records may name a module that no longer exists. */
export const findModule = (id: string): ModuleDefinition | undefined => (modules as Record<string, ModuleDefinition>)[id];
export const moduleName = (id: string) =>
  id === 'kinetix' ? 'Squat' : id === 'gymguard' ? 'GymGuard' : findModule(id)?.name ?? words(id);
/** "knee_alignment" or "kneeAngleMin" -> "Knee angle min" */
export function words(key: string) {
  const s = key.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
