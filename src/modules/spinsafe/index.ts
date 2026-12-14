// src/modules/spinsafe/index.ts
// SpinSafe: workplace lifting and bending, SIDE view.
// Checks: trunk_inclination, repeated_bending, lifting_transition.
// Thresholds are approximate feedback values, not clinical cut-offs.

import type { ModuleDefinition } from '../../contracts';
import { createLiftAnalyzer, type LiftThresholds } from '../../engine/liftKit';

// ---- Thresholds ----
const BENT_AT_DEG = 30;
const UPRIGHT_AT_DEG = 15;
const TRUNK_WARN_DEG = 45;
const TRUNK_HIGH_DEG = 60;
const STRAIGHT_KNEE_DEG = 140;
const SPEED_WINDOW_SEC = 0.2;
const SPEED_WARN_DEG_S = 150;
const SPEED_HIGH_DEG_S = 220;
/** DEMO values: bends counted in a rolling window. Realistic use would watch over longer periods. */
const REPEAT_WINDOW_SEC = 60;
const REPEAT_WARN_BENDS = 6;
const REPEAT_HIGH_BENDS = 10;
const REPEAT_COOLDOWN_SEC = 3;

const th: LiftThresholds = {
  bentAt: BENT_AT_DEG, uprightAt: UPRIGHT_AT_DEG,
  trunkWarn: TRUNK_WARN_DEG, trunkHigh: TRUNK_HIGH_DEG, straightKnee: STRAIGHT_KNEE_DEG,
  speedWindowSec: SPEED_WINDOW_SEC, speedWarn: SPEED_WARN_DEG_S, speedHigh: SPEED_HIGH_DEG_S,
  cooldownSec: REPEAT_COOLDOWN_SEC,
  repeatWindowSec: REPEAT_WINDOW_SEC, repeatWarn: REPEAT_WARN_BENDS, repeatHigh: REPEAT_HIGH_BENDS,
};

const spinsafe: ModuleDefinition = {
  id: 'spinsafe',
  name: 'SpinSafe',
  description: 'Workplace lifting',
  cameraView: 'side',
  setupTips: [
    'Place the phone to your side, about 2 to 3 m away, at hip height.',
    'Keep your whole body in view, from head to feet.',
    'Work as you normally would. Each bend and lift is counted.',
  ],
  requiredLandmarks: [],
  createAnalyzer: () => createLiftAnalyzer({
    moduleId: 'spinsafe',
    th,
    transitionCheckId: 'lifting_transition',
    setupMessage: "Can't see your shoulder, hip, knee and ankle. Stand side-on to the camera with your whole body in view.",
    texts: {
      trunk: {
        title: 'Bending from the back',
        what: 'You bent forward mostly from your back with fairly straight legs.',
        why: 'Bending this way potentially puts extra load on your lower back, especially when lifting.',
        fix: 'Bend at your knees and hips, keep the load close, and keep your back straighter.',
      },
      repeated: {
        title: 'Frequent bending',
        what: 'You have bent forward many times in the last minute.',
        why: 'Repeated bending potentially adds up to fatigue and discomfort in the back.',
        fix: 'Raise items to waist height where you can, or take short breaks between lifts.',
      },
      transition: {
        title: 'Sudden lift',
        what: 'Your upper body moved up or down very quickly.',
        why: 'Fast, jerky lifts potentially strain the back more than smooth ones.',
        fix: 'Lift slowly and smoothly, pushing up through your legs.',
      },
    },
  }),
};

export default spinsafe;
