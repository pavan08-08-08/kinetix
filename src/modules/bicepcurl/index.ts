// Bicep curl, side view. Owner: Member 4. Rule-based (no trained model).
import type { ModuleDefinition } from '../../contracts';
import { angle, inclination } from '../../engine/geometry';
import { RepExerciseAnalyzer, safeMax, safeMin, type ExerciseConfig } from '../workouts/repAnalyzer';

// ---- Thresholds (degrees). Starting values: tune on your own clips. ----
const CURLED_BELOW = 100;        // elbow angle below this = curl phase reached
const EXTENDED_ABOVE = 145;      // elbow angle above this = arm back down, rep done
const ELBOW_DRIFT_WARN = 25, ELBOW_DRIFT_HIGH = 40;   // upper arm from vertical
const SWING_WARN = 10, SWING_HIGH = 20;               // trunk lean change within one rep
const PARTIAL_WARN = 70, PARTIAL_HIGH = 85;           // smallest elbow angle in the rep

const config: ExerciseConfig = {
  moduleId: 'bicepcurl',
  sides: 'best',
  required: (s) => [s.shoulder, s.elbow, s.wrist, s.hip],
  hiddenMessage: 'Stand side-on and keep your arm, shoulder and hip in the frame',
  signals: (f, s) => ({
    primary: angle(s.shoulder, s.elbow, s.wrist, f),
    upperArm: inclination(s.elbow, s.shoulder, f),
    trunk: inclination(s.hip, s.shoulder, f),
  }),
  downBelow: CURLED_BELOW, upAbove: EXTENDED_ABOVE,
  repMetrics: (s) => ({
    elbowAngleMin: safeMin(s, 'primary', 180),
    upperArmMax: safeMax(s, 'upperArm', 0),
    trunkSwing: safeMax(s, 'trunk', 0) - safeMin(s, 'trunk', 0),
  }),
  checks: [
    { kind: 'frame', checkId: 'elbow_drift', signal: 'upperArm', direction: 'above',
      warn: ELBOW_DRIFT_WARN, high: ELBOW_DRIFT_HIGH, joints: (s) => [s.shoulder, s.elbow],
      title: 'Elbow moving forward', what: 'Your elbow came forward away from your side during the curl.',
      why: 'This lets the shoulder take over and can potentially strain the front of the shoulder.',
      fix: 'Keep your elbow pinned to your side and only move your forearm.' },
    { kind: 'rep', checkId: 'body_swing', metric: 'trunkSwing', direction: 'above',
      warn: SWING_WARN, high: SWING_HIGH, joints: (s) => [s.shoulder, s.hip],
      title: 'Swinging your body', what: 'Your upper body rocked to help lift the weight.',
      why: 'Swinging uses momentum instead of the arm and can potentially load the lower back.',
      fix: 'Stand tall, brace your core, and use a lighter weight if you need to swing.' },
    { kind: 'rep', checkId: 'partial_rep', metric: 'elbowAngleMin', direction: 'above',
      warn: PARTIAL_WARN, high: PARTIAL_HIGH, joints: (s) => [s.elbow, s.wrist],
      title: 'Half rep', what: 'You did not curl the weight all the way up.',
      why: 'Short reps train less of the muscle. They are not unsafe by themselves.',
      fix: 'Curl until your hand is close to your shoulder, then lower slowly.' },
  ],
  live: (x) => ({ elbowAngle: x.v.primary, upperArm: x.v.upperArm }),
};

const bicepcurl: ModuleDefinition = {
  id: 'bicepcurl', name: 'Bicep Curl',
  description: 'Checks your curls: elbow position, body swing and range. Not a medical tool.',
  cameraView: 'side',
  setupTips: [
    'Place the phone at chest height, about 2 metres away, to your side.',
    'Stand side-on so the working arm faces the camera.',
    'Keep your shoulder, elbow, wrist and hip in frame.',
  ],
  requiredLandmarks: [], // side is chosen per rep by the analyzer, which runs its own visibility check
  createAnalyzer: () => new RepExerciseAnalyzer(config),
};
export default bicepcurl;
