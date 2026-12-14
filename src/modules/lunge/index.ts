// Lunge, side view. Owner: Member 4. Rule-based (no trained model).
// Side view because the knee bend of a lunge is clearly visible from the side. From the front it happens
// mostly toward the camera and a 2D angle cannot measure it. A side camera cannot see a knee caving inward,
// so that check belongs to the squat module (front 45) and is not done here.
import type { ModuleDefinition } from '../../contracts';
import { angle, inclination } from '../../engine/geometry';
import { RepExerciseAnalyzer, safeMax, safeMin, type ExerciseConfig } from '../workouts/repAnalyzer';

// ---- Thresholds (degrees). Starting values: tune on your own clips. ----
const DOWN_BELOW = 115, UP_ABOVE = 155;          // knee angle for counting reps (both knees bend in a lunge)
const LEAN_WARN = 30, LEAN_HIGH = 45;            // trunk from vertical
const DEPTH_WARN = 100, DEPTH_HIGH = 110;        // smallest knee angle in the rep

const config: ExerciseConfig = {
  moduleId: 'lunge',
  sides: 'best',
  required: (s) => [s.shoulder, s.hip, s.knee, s.ankle],
  hiddenMessage: 'Stand side-on to the camera and keep your whole body in the frame',
  signals: (f, s) => ({
    primary: angle(s.hip, s.knee, s.ankle, f),
    trunk: inclination(s.hip, s.shoulder, f),
  }),
  downBelow: DOWN_BELOW, upAbove: UP_ABOVE,
  repMetrics: (s) => ({
    kneeAngleMin: safeMin(s, 'primary', 180),
    trunkInclinationMax: safeMax(s, 'trunk', 0),
  }),
  checks: [
    { kind: 'frame', checkId: 'trunk_inclination', signal: 'trunk', direction: 'above', warn: LEAN_WARN, high: LEAN_HIGH,
      joints: (s) => [s.shoulder, s.hip], title: 'Leaning forward',
      what: 'Your upper body tipped forward during the lunge.',
      why: 'A big forward lean can potentially shift more load onto the lower back.',
      fix: 'Keep your chest up and lower your back knee straight down.' },
    { kind: 'rep', checkId: 'lunge_depth', metric: 'kneeAngleMin', direction: 'above',
      warn: DEPTH_WARN, high: DEPTH_HIGH, joints: (s) => [s.knee],
      title: 'Shallow lunge', what: 'You did not lower very far on this rep.',
      why: 'Short reps train less of the movement. They are not unsafe by themselves.',
      fix: 'If it feels comfortable, lower until your front thigh is close to parallel with the floor.' },
  ],
  live: (x) => ({ kneeAngle: x.v.primary, trunkInclination: x.v.trunk }),
};

const lunge: ModuleDefinition = {
  id: 'lunge', name: 'Lunge',
  description: 'Checks your lunges: back lean and depth. Not a medical tool.',
  cameraView: 'side',
  setupTips: [
    'Place the phone at hip height, about 2 to 3 metres to your side.',
    'Stand side-on and step forward and back along a line across the screen.',
    'Keep your whole body in frame, head to feet.',
  ],
  requiredLandmarks: [],
  createAnalyzer: () => new RepExerciseAnalyzer(config),
};
export default lunge;
