// Push-up, side view. Owner: Member 4. Rule-based (no trained model).
import type { ModuleDefinition, PoseFrame } from '../../contracts';
import { angle, inclination } from '../../engine/geometry';
import { RepExerciseAnalyzer, safeMax, safeMin, type ExerciseConfig, type Side } from '../workouts/repAnalyzer';

// ---- Thresholds. Starting values: tune on your own clips. ----
const DOWN_BELOW = 120, UP_ABOVE = 150;          // elbow angle (deg) for counting reps
const MIN_BODY_TILT = 50;                        // body must be this far from upright (deg) to count as a push-up
const SAG_WARN = 0.05, SAG_HIGH = 0.10;          // hip below the shoulder-ankle line, as a fraction of body length
const PIKE_WARN = -0.07, PIKE_HIGH = -0.12;      // hip above the line
const DEPTH_WARN = 90, DEPTH_HIGH = 105;         // smallest elbow angle in the rep

/** Hip distance from the shoulder-ankle line, + = hip lower on screen (sagging), - = higher (piking). */
function hipOffset(f: PoseFrame, s: Side): number {
  const p = (i: number) => ({ x: f.landmarks[i].x * f.width, y: f.landmarks[i].y * f.height });
  const S = p(s.shoulder), A = p(s.ankle), H = p(s.hip);
  const dx = A.x - S.x, dy = A.y - S.y, len2 = dx * dx + dy * dy;
  if (len2 === 0) return NaN;
  const t = ((H.x - S.x) * dx + (H.y - S.y) * dy) / len2;
  return (H.y - (S.y + t * dy)) / Math.sqrt(len2);
}

const config: ExerciseConfig = {
  moduleId: 'pushup',
  sides: 'best',
  required: (s) => [s.shoulder, s.elbow, s.wrist, s.hip, s.ankle],
  hiddenMessage: 'Put the phone at floor level to your side so your whole body is in the frame',
  signals: (f, s) => {
    const horizontal = inclination(s.hip, s.shoulder, f) >= MIN_BODY_TILT;
    return { primary: horizontal ? angle(s.shoulder, s.elbow, s.wrist, f) : NaN, hip: hipOffset(f, s) };
  },
  downBelow: DOWN_BELOW, upAbove: UP_ABOVE,
  repMetrics: (s) => ({
    elbowAngleMin: safeMin(s, 'primary', 180),
    hipSagMax: safeMax(s, 'hip', 0),
    hipPikeMax: -safeMin(s, 'hip', 0),
  }),
  checks: [
    { kind: 'frame', checkId: 'hip_sag', signal: 'hip', direction: 'above', warn: SAG_WARN, high: SAG_HIGH,
      joints: (s) => [s.shoulder, s.hip, s.ankle], title: 'Hips sagging',
      what: 'Your hips dropped below the line from your shoulders to your ankles.',
      why: 'A sagging middle can potentially put extra strain on the lower back.',
      fix: 'Squeeze your glutes and tighten your stomach to keep a straight line.' },
    { kind: 'frame', checkId: 'hip_pike', signal: 'hip', direction: 'below', warn: PIKE_WARN, high: PIKE_HIGH,
      joints: (s) => [s.shoulder, s.hip, s.ankle], title: 'Hips too high',
      what: 'Your hips rose above the line from your shoulders to your ankles.',
      why: 'Piking shifts the work away from the chest and arms.',
      fix: 'Lower your hips until your body is one straight line.' },
    { kind: 'rep', checkId: 'shallow_rep', metric: 'elbowAngleMin', direction: 'above',
      warn: DEPTH_WARN, high: DEPTH_HIGH, joints: (s) => [s.elbow],
      title: 'Shallow push-up', what: 'You did not lower your chest very far on this rep.',
      why: 'Short reps train less of the movement. They are not unsafe by themselves.',
      fix: 'Lower until your elbows are bent to about 90 degrees, or do push-ups on your knees.' },
  ],
  live: (x) => ({ elbowAngle: x.v.primary, hipOffset: x.v.hip }),
};

const pushup: ModuleDefinition = {
  id: 'pushup', name: 'Push-up',
  description: 'Checks your push-ups: hip line and depth. Not a medical tool.',
  cameraView: 'side',
  setupTips: [
    'Place the phone on the floor about 2 metres to your side.',
    'Your whole body, head to feet, must be in frame.',
    'Good light helps the camera see your arms.',
  ],
  requiredLandmarks: [],
  createAnalyzer: () => new RepExerciseAnalyzer(config),
};
export default pushup;
