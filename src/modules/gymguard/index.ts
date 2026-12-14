import type { ModuleDefinition } from '../../contracts';

// STUB. Replace with real checks.
const gymguard: ModuleDefinition = {
  id: 'gymguard', name: 'GymGuard', description: 'Squat form', cameraView: 'front45',
  setupTips: ['Keep your whole body in the frame'], requiredLandmarks: [11, 12, 23, 24],
  createAnalyzer: () => ({
    update: (f) => ({ t: f.t, ready: false, message: 'Not built yet', repCount: 0, holdSeconds: 0, metrics: {}, activeFindings: [] }),
    finish: () => ({ repCount: 0, reps: [], findings: [], summary: {} }),
  }),
};
export default gymguard;
