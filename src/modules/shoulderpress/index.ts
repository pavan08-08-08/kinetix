// Shoulder press, front view. Owner: Member 4. Rule-based (no trained model).
import type { ModuleDefinition } from '../../contracts';
import type { PoseFrame } from '../../contracts';
import { angle, distance, inclination } from '../../engine/geometry';
import { LEFT, RIGHT, RepExerciseAnalyzer, safeMax, type ExerciseConfig } from '../workouts/repAnalyzer';

// ---- Thresholds (degrees). Starting values: tune on your own clips. ----
// Reps are counted from wrist HEIGHT above the shoulders (in torso lengths), not elbow angle, so a press with
// flared wrists or soft elbows still counts and gets its form feedback. A rep is counted when the weights come
// back down, so the whole top of the press is inside the rep. RepCounter needs a value that drops during the
// movement, so the counted value is 1 - height.
const TOP_ABOVE = 0.9;       // wrists at least this high = pressed overhead (about 1.1 at full lockout)
const BOTTOM_BELOW = 0.6;    // wrists below this = back at the shoulders (about 0.5 with forearms upright)
const UNEVEN_WARN = 20, UNEVEN_HIGH = 35;        // left vs right elbow angle
const LEAN_WARN = 10, LEAN_HIGH = 18;            // body tilted sideways
const FOREARM_WARN = 25, FOREARM_HIGH = 40;      // forearm from vertical (wrists drifting out)
const LOCKOUT_WARN = 165, LOCKOUT_HIGH = 160;    // biggest elbow angle in the rep

/** Mean wrist height above the shoulders, in torso lengths (shoulder to hip). */
function wristHeight(f: PoseFrame): number {
  const y = (i: number) => f.landmarks[i].y * f.height;
  const torso = (distance(LEFT.shoulder, LEFT.hip, f) + distance(RIGHT.shoulder, RIGHT.hip, f)) / 2;
  const up = (y(LEFT.shoulder) + y(RIGHT.shoulder)) / 2 - (y(LEFT.wrist) + y(RIGHT.wrist)) / 2;
  return torso > 0 ? up / torso : NaN;
}

const config: ExerciseConfig = {
  moduleId: 'shoulderpress',
  sides: 'both',
  required: (s) => [s.shoulder, s.elbow, s.wrist, s.hip],
  hiddenMessage: 'Face the camera and keep both arms and your hips in the frame',
  signals: (f) => {
    const eL = angle(LEFT.shoulder, LEFT.elbow, LEFT.wrist, f), eR = angle(RIGHT.shoulder, RIGHT.elbow, RIGHT.wrist, f);
    return {
      primary: 1 - wristHeight(f),
      elbow: (eL + eR) / 2,
      uneven: Math.abs(eL - eR),
      lean: (inclination(LEFT.hip, LEFT.shoulder, f) + inclination(RIGHT.hip, RIGHT.shoulder, f)) / 2,
      forearm: (inclination(LEFT.elbow, LEFT.wrist, f) + inclination(RIGHT.elbow, RIGHT.wrist, f)) / 2,
    };
  },
  downBelow: 1 - TOP_ABOVE, upAbove: 1 - BOTTOM_BELOW,
  repMetrics: (s) => ({
    elbowAngleMax: safeMax(s, 'elbow', 0),
    unevenMax: safeMax(s, 'uneven', 0),
    sideLeanMax: safeMax(s, 'lean', 0),
    forearmTiltMax: safeMax(s, 'forearm', 0),
  }),
  checks: [
    { kind: 'frame', checkId: 'uneven_arms', signal: 'uneven', direction: 'above', warn: UNEVEN_WARN, high: UNEVEN_HIGH,
      joints: () => [LEFT.elbow, RIGHT.elbow], title: 'Arms uneven',
      what: 'One arm pressed higher or faster than the other.',
      why: 'An uneven press can potentially load one shoulder more than the other.',
      fix: 'Press both arms together at the same speed. Use a lighter weight if one side lags.' },
    { kind: 'frame', checkId: 'side_lean', signal: 'lean', direction: 'above', warn: LEAN_WARN, high: LEAN_HIGH,
      joints: () => [LEFT.shoulder, RIGHT.shoulder, LEFT.hip, RIGHT.hip], title: 'Leaning to one side',
      what: 'Your upper body tilted sideways during the press.',
      why: 'Leaning shifts the load onto your back and one shoulder.',
      fix: 'Stand tall, brace your core and keep your shoulders level.' },
    { kind: 'frame', checkId: 'wrist_position', signal: 'forearm', direction: 'above', warn: FOREARM_WARN, high: FOREARM_HIGH,
      joints: () => [LEFT.elbow, LEFT.wrist, RIGHT.elbow, RIGHT.wrist], title: 'Wrists not over elbows',
      what: 'Your hands drifted out to the sides instead of staying above your elbows.',
      why: 'Pressing with angled forearms is less stable and can potentially strain the shoulders.',
      fix: 'Keep your wrists stacked straight above your elbows the whole way up.' },
    { kind: 'rep', checkId: 'partial_lockout', metric: 'elbowAngleMax', direction: 'below',
      warn: LOCKOUT_WARN, high: LOCKOUT_HIGH, joints: () => [LEFT.elbow, RIGHT.elbow],
      title: 'Not pressing all the way up', what: 'Your arms did not straighten fully at the top.',
      why: 'Short reps train less of the movement. They are not unsafe by themselves.',
      fix: 'Press until your arms are straight overhead, without locking hard.' },
  ],
  live: (x) => ({ elbowAngle: x.v.elbow, sideLean: x.v.lean }),
};

const shoulderpress: ModuleDefinition = {
  id: 'shoulderpress', name: 'Shoulder Press',
  description: 'Checks your overhead press: arm balance, lean, wrists and lockout. Not a medical tool.',
  cameraView: 'front',
  setupTips: [
    'Place the phone at chest height, about 2 to 3 metres in front of you.',
    'Face the camera. Keep both hands visible above your head at the top.',
    'Keep your hips in frame.',
  ],
  requiredLandmarks: [LEFT.shoulder, RIGHT.shoulder, LEFT.elbow, RIGHT.elbow, LEFT.wrist, RIGHT.wrist, LEFT.hip, RIGHT.hip],
  createAnalyzer: () => new RepExerciseAnalyzer(config),
};
export default shoulderpress;
