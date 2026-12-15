// src/modules/babylift/index.ts
// BabyLift: lifting a child, SIDE view.
// Checks: trunk_inclination, lifting_transition, load_proximity (hands-to-hip, only if wrists visible).
// Thresholds are approximate feedback values, not clinical cut-offs.

import type { ModuleDefinition } from '../../contracts';
import { createLiftAnalyzer, type LiftThresholds } from '../../engine/liftKit';

// ---- Thresholds ----
// Babies are often lifted from a bed, cot or crib, which needs less bending than lifting from the floor,
// so these are lower than SpinSafe's. Tuned on real side-view clips (bed lift and standing lift).
const BENT_AT_DEG = 22;            // trunk forward of vertical that starts a lift
const UPRIGHT_AT_DEG = 12;         // back below this = lift finished
const TRUNK_WARN_DEG = 28;         // bending mostly from the back (with fairly straight legs)
const TRUNK_HIGH_DEG = 60;         // knees bent: only very deep bends (60+) are flagged
const STRAIGHT_KNEE_DEG = 130;     // knee angle above this = legs fairly straight (pose noise is +-15 deg)
const SPEED_WINDOW_SEC = 0.2;
const SPEED_WARN_DEG_S = 150;      // jerky trunk movement
const SPEED_HIGH_DEG_S = 220;
const LOAD_WARN_RATIO = 0.6;       // wrist ahead of hip, fraction of torso length
const LOAD_HIGH_RATIO = 0.9;
const REPEAT_COOLDOWN_SEC = 3;
const KNEES_BENT_DEG = 120;        // knee angle below this = knees clearly bent (positive feedback)

const th: LiftThresholds = {
  bentAt: BENT_AT_DEG, uprightAt: UPRIGHT_AT_DEG,
  trunkWarn: TRUNK_WARN_DEG, trunkHigh: TRUNK_HIGH_DEG, straightKnee: STRAIGHT_KNEE_DEG,
  speedWindowSec: SPEED_WINDOW_SEC, speedWarn: SPEED_WARN_DEG_S, speedHigh: SPEED_HIGH_DEG_S,
  cooldownSec: REPEAT_COOLDOWN_SEC,
  loadWarn: LOAD_WARN_RATIO, loadHigh: LOAD_HIGH_RATIO,
  kneesBentAt: KNEES_BENT_DEG,
};

const babylift: ModuleDefinition = {
  id: 'babylift',
  name: 'BabyLift',
  description: 'Lifting a child',
  cameraView: 'side',
  setupTips: [
    'Place the phone to your side, about 2 to 3 m away, at hip height.',
    'Keep your body in view at least down to the knees (whole body is best).',
    'Keep your hands visible if you can, so the distance of the child from your body can be checked.',
    'For a young baby, always support the head and neck with one hand. The app checks your posture only, not how the baby is held.',
  ],
  // Side view: the analyzer checks the near side itself.
  requiredLandmarks: [],
  createAnalyzer: () => createLiftAnalyzer({
    moduleId: 'babylift',
    th,
    transitionCheckId: 'lifting_transition',
    // Ankles are often hidden behind a bed or cot, so only shoulder, hip and knee are required.
    sideKeys: ['shoulder', 'hip', 'knee'],
    goodPostureMessage: 'Knees bent, back straight. Looks OK.',
    setupMessage: "Can't see your shoulder, hip and knee. Stand side-on to the camera with your body in view, at least down to the knees.",
    texts: {
      trunk: {
        title: 'Bending from the back',
        what: 'You bent forward mostly from your back with fairly straight legs.',
        why: 'Lifting a child this way potentially puts extra load on your lower back.',
        fix: 'Bend your knees and hips, keep your back straighter, and come close to the child before lifting.',
      },
      transition: {
        title: 'Sudden lift',
        what: 'Your upper body moved up or down very quickly.',
        why: 'Fast, jerky lifts potentially strain the back more than smooth ones.',
        fix: 'Lift slowly and smoothly, pushing up through your legs.',
      },
      load: {
        title: 'Child held away from body',
        what: 'Your hands were far in front of your hips while bent.',
        why: 'Holding weight away from the body potentially multiplies the load on your back.',
        fix: 'Step closer and bring the child in to your chest before you stand up, supporting the head and neck of a young baby.',
      },
    },
  }),
};

export default babylift;
