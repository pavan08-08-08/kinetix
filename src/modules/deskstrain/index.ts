// src/modules/deskstrain/index.ts
// DeskStrain: seated posture from a SIDE view.
// Checks: forward_head, neck_inclination, shoulder_alignment (rounded/slumped), static_duration.
// All thresholds are approximate, chosen for feedback only. Not clinical cut-offs.

import type { Analyzer, AnalysisResult, LiveState, ModuleDefinition, Severity } from '../../contracts';
import { inclination } from '../../engine/geometry';
import {
  FACING_CAMERA_MESSAGE, FaultTracker, RunningStat, StillnessTimer, facingSign, isSideOn, level, notReady, pickSide, px, round1,
  type CheckSpec,
} from '../../engine/moduleKit';

// ---- Thresholds ----
/** Ear ahead of shoulder, as a fraction of torso length (shoulder-hip). */
const FORWARD_HEAD_WARN = 0.25;
const FORWARD_HEAD_HIGH = 0.4;
/** Shoulder->ear line, degrees forward of vertical. */
const NECK_INCLINATION_WARN = 30;
const NECK_INCLINATION_HIGH = 45;
/** Hip->shoulder line, degrees forward of vertical (slumping). */
const TRUNK_SLUMP_WARN = 20;
const TRUNK_SLUMP_HIGH = 35;
/** DEMO value so it shows in a short demo. Realistic desk use: 20-30 min (1200-1800 s). */
const STATIC_LIMIT_SEC = 60;
const STATIC_HIGH_SEC = STATIC_LIMIT_SEC * 2;
/** Shoulder moving more than this fraction of torso length resets the stillness timer. */
const STILL_MOVE_FRACTION = 0.15;
/** Posture faults come and go; record the same check at most once per this many seconds. */
const REPEAT_COOLDOWN_SEC = 30;

const SPECS: CheckSpec[] = [
  {
    checkId: 'forward_head', joints: [],
    title: 'Head pushed forward',
    what: 'Your head is sitting well in front of your shoulders.',
    why: 'Holding the head forward potentially adds load on the neck and upper back muscles over time.',
    fix: 'Gently draw your chin back and bring the screen closer or up to eye level.',
  },
  {
    checkId: 'neck_inclination', joints: [],
    title: 'Neck bent forward',
    what: 'Your neck is tilted forward for a sustained time.',
    why: 'A bent neck held for long periods potentially leads to stiffness and discomfort.',
    fix: 'Raise the screen so its top is near eye level and look ahead rather than down.',
  },
  {
    checkId: 'shoulder_alignment', joints: [],
    title: 'Slumped shoulders',
    what: 'Your upper body is rounded and leaning forward.',
    why: 'Slumping potentially increases strain on the shoulders and lower back during long sitting.',
    fix: 'Sit back into the chair, let the backrest support you, and draw your shoulders back and down.',
  },
  {
    checkId: 'static_duration', joints: [],
    title: 'Long time in one position',
    what: 'You have held roughly the same position for a long stretch.',
    why: 'Staying still for long periods potentially causes stiffness and reduced comfort.',
    fix: 'Stand up, stretch, or walk for a minute, then come back.',
  },
];

function createAnalyzer(): Analyzer {
  const tracker = new FaultTracker('deskstrain', REPEAT_COOLDOWN_SEC);
  const still = new StillnessTimer();
  const neckStat = new RunningStat();
  const headStat = new RunningStat();
  const trunkStat = new RunningStat();
  let frames = 0;
  let goodFrames = 0;

  return {
    update(frame): LiveState {
      const t = frame.t;
      const side = pickSide(frame, ['ear', 'shoulder', 'hip']);
      if (!side) {
        tracker.pause();
        still.reset();
        return notReady(t, "Can't see your ear, shoulder and hip. Sit side-on to the camera with your head and hips in view.");
      }
      if (!isSideOn(frame)) {
        tracker.pause();
        still.reset();
        return notReady(t, FACING_CAMERA_MESSAGE);
      }

      const facing = facingSign(frame, side);
      const ear = px(frame, side.ear);
      const sh = px(frame, side.shoulder);
      const hip = px(frame, side.hip);
      const torso = Math.hypot(sh.x - hip.x, sh.y - hip.y);
      if (!(torso > 1)) {
        tracker.pause();
        return notReady(t, 'Move a little further from the camera.');
      }

      const headForward = ((ear.x - sh.x) * facing) / torso;
      const neckSign = (ear.x - sh.x) * facing >= 0 ? 1 : -1;
      const neckIncl = inclination(side.shoulder, side.ear, frame) * neckSign;
      const trunkSign = (sh.x - hip.x) * facing >= 0 ? 1 : -1;
      const trunkIncl = inclination(side.hip, side.shoulder, frame) * trunkSign;
      const stillSec = still.update(t, sh, torso, STILL_MOVE_FRACTION);

      const joints = { head: [side.ear, side.shoulder], trunk: [side.shoulder, side.hip] };
      const specs = SPECS.map((s) => ({
        ...s,
        joints: s.checkId === 'forward_head' || s.checkId === 'neck_inclination' ? joints.head : joints.trunk,
      }));

      const faults: Record<string, Severity | null> = {
        forward_head: level(headForward, FORWARD_HEAD_WARN, FORWARD_HEAD_HIGH),
        neck_inclination: level(neckIncl, NECK_INCLINATION_WARN, NECK_INCLINATION_HIGH),
        shoulder_alignment: level(trunkIncl, TRUNK_SLUMP_WARN, TRUNK_SLUMP_HIGH),
        static_duration: stillSec >= STATIC_LIMIT_SEC ? (stillSec >= STATIC_HIGH_SEC ? 'high' : 'warning') : null,
      };
      const active = tracker.update(t, specs, faults, null);

      frames++;
      if (!faults.forward_head && !faults.neck_inclination && !faults.shoulder_alignment) goodFrames++;
      neckStat.add(neckIncl);
      headStat.add(headForward);
      trunkStat.add(trunkIncl);

      return {
        t, ready: true,
        message: active.length ? active[0].fix : 'Posture looks OK.',
        repCount: 0,
        holdSeconds: round1(stillSec),
        metrics: {
          neckInclination: round1(neckIncl),
          forwardHead: Math.round(headForward * 100) / 100,
          trunkInclination: round1(trunkIncl),
          stillSeconds: round1(stillSec),
        },
        activeFindings: active,
      };
    },

    finish(): AnalysisResult {
      return {
        repCount: 0,
        reps: [],
        findings: tracker.findings(),
        summary: {
          neckInclinationAvg: round1(neckStat.mean()),
          forwardHeadAvg: Math.round(headStat.mean() * 100) / 100,
          trunkInclinationAvg: round1(trunkStat.mean()),
          longestStillSec: round1(still.longest),
          goodPosturePct: frames ? Math.round((goodFrames / frames) * 100) : 0,
        },
      };
    },
  };
}

const deskstrain: ModuleDefinition = {
  id: 'deskstrain',
  name: 'DeskStrain',
  description: 'Desk posture',
  cameraView: 'side',
  setupTips: [
    'Place the phone to your side, about 1.5 to 2 m away, at desk height.',
    'Make sure your head, shoulder and hip are in view.',
    'Sit as you normally work.',
  ],
  // Side view: the far side is often hidden, so the analyzer checks the near side itself.
  requiredLandmarks: [],
  createAnalyzer,
};

export default deskstrain;
