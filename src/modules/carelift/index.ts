// src/modules/carelift/index.ts
// CareLift: caregiver during patient transfers, SIDE view, caregiver only.
// Checks: trunk_inclination, stance, movement_transition.
// PREVIEW: the tracker follows one person. If the patient is more visible than the caregiver,
// it may track the wrong person. Thresholds are approximate feedback values, not clinical cut-offs.

import type { ModuleDefinition } from '../../contracts';
import { createLiftAnalyzer, type LiftThresholds } from '../../engine/liftKit';

// ---- Thresholds ----
const BENT_AT_DEG = 25;
const UPRIGHT_AT_DEG = 15;
const TRUNK_WARN_DEG = 40;
const TRUNK_HIGH_DEG = 60;
const STRAIGHT_KNEE_DEG = 140;
const SPEED_WINDOW_SEC = 0.2;
const SPEED_WARN_DEG_S = 120;      // transfers should be slower and smoother than ordinary lifts
const SPEED_HIGH_DEG_S = 180;
const STANCE_NARROW_RATIO = 0.3;   // front-back distance between ankles / torso length
const REPEAT_COOLDOWN_SEC = 3;

const th: LiftThresholds = {
  bentAt: BENT_AT_DEG, uprightAt: UPRIGHT_AT_DEG,
  trunkWarn: TRUNK_WARN_DEG, trunkHigh: TRUNK_HIGH_DEG, straightKnee: STRAIGHT_KNEE_DEG,
  speedWindowSec: SPEED_WINDOW_SEC, speedWarn: SPEED_WARN_DEG_S, speedHigh: SPEED_HIGH_DEG_S,
  cooldownSec: REPEAT_COOLDOWN_SEC,
  stanceNarrow: STANCE_NARROW_RATIO,
};

const carelift: ModuleDefinition = {
  id: 'carelift',
  name: 'CareLift',
  description: 'Caregiver transfers (Preview)',
  cameraView: 'side',
  setupTips: [
    'Place the phone to the caregiver\'s side, about 2 to 3 m away, at hip height.',
    'The caregiver should be the closest and most visible person in the frame.',
    'Keep the caregiver\'s whole body in view, including both feet.',
  ],
  requiredLandmarks: [],
  createAnalyzer: () => createLiftAnalyzer({
    moduleId: 'carelift',
    th,
    transitionCheckId: 'movement_transition',
    setupMessage: "Can't see the caregiver's shoulder, hip, knee and ankle. Stand side-on to the camera with your whole body in view.",
    texts: {
      trunk: {
        title: 'Bending from the back',
        what: 'You bent forward mostly from your back with fairly straight legs.',
        why: 'Transferring someone this way potentially puts heavy load on your lower back.',
        fix: 'Bend your knees, keep your back straighter, and get close to the person before moving them.',
      },
      stance: {
        title: 'Narrow stance',
        what: 'Your feet were close together during the transfer.',
        why: 'A narrow base potentially makes you less stable while taking someone\'s weight.',
        fix: 'Place one foot slightly ahead of the other, about shoulder width, before you start.',
      },
      transition: {
        title: 'Sudden movement',
        what: 'Your upper body moved very quickly during the transfer.',
        why: 'Sudden movements potentially strain your back and can unsettle the person you are helping.',
        fix: 'Move slowly, count together with the person, and push through your legs.',
      },
    },
  }),
};

export default carelift;
