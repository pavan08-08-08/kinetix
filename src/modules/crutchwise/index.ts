// src/modules/crutchwise/index.ts
// CrutchWise: walking with crutches, FRONT view (walking towards the camera).
// Checks: step_timing, gait_symmetry, trunk_alignment.
// PREVIEW: steps are estimated from which ankle appears lower (closer) in the image.
// This is an approximation and needs several steps; it can miss steps with short strides or crutch occlusion.

import type { Analyzer, AnalysisResult, LiveState, ModuleDefinition, RepSummary, Severity } from '../../contracts';
import {
  FaultTracker, RunningStat, level, px, round1, type CheckSpec, type Pt,
} from '../../engine/moduleKit';

// ---- Thresholds ----
/** Ankle height difference (fraction of torso length) needed to say one foot is ahead. Hysteresis. */
const STEP_SEPARATION_RATIO = 0.04;
/** Number of recent steps used for timing and symmetry. */
const WINDOW_STEPS = 8;
/** Need at least this many intervals before judging timing. */
const MIN_INTERVALS = 4;
/** No step for this long = stopped walking; start fresh. */
const PAUSE_RESET_SEC = 4;
/** Step timing variability (coefficient of variation of step intervals). */
const TIMING_CV_WARN = 0.25;
const TIMING_CV_HIGH = 0.4;
/** Left/right average step time difference, as a fraction of the mean. */
const ASYMMETRY_WARN = 0.2;
const ASYMMETRY_HIGH = 0.35;
/** Sideways trunk lean, degrees from vertical. */
const TRUNK_LEAN_WARN_DEG = 10;
const TRUNK_LEAN_HIGH_DEG = 20;
const REPEAT_COOLDOWN_SEC = 10;

// MediaPipe indices
const L_SHOULDER = 11, R_SHOULDER = 12, L_HIP = 23, R_HIP = 24, L_ANKLE = 27, R_ANKLE = 28;

const SPECS: CheckSpec[] = [
  {
    checkId: 'step_timing', joints: [L_ANKLE, R_ANKLE],
    title: 'Uneven step rhythm',
    what: 'The time between your steps is changing a lot.',
    why: 'An irregular rhythm potentially makes balance on crutches harder.',
    fix: 'Slow down and count a steady beat: crutches, then step, then step.',
  },
  {
    checkId: 'gait_symmetry', joints: [L_ANKLE, R_ANKLE, L_HIP, R_HIP],
    title: 'Uneven left and right steps',
    what: 'You spend noticeably longer on one leg than the other.',
    why: 'A strongly uneven pattern potentially puts extra load on one side.',
    fix: 'Follow the weight-bearing advice from your clinician and try to keep both steps similar in timing.',
  },
  {
    checkId: 'trunk_alignment', joints: [L_SHOULDER, R_SHOULDER, L_HIP, R_HIP],
    title: 'Leaning to one side',
    what: 'Your upper body is leaning sideways while you walk.',
    why: 'Leaning sideways potentially strains your back and shoulders and affects balance.',
    fix: 'Stand tall, check the crutch height, and keep your shoulders level.',
  },
];

function mid(a: Pt, b: Pt): Pt {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}
function mean(v: number[]): number {
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : NaN;
}
function cv(v: number[]): number {
  const m = mean(v);
  if (!(m > 0)) return NaN;
  const sd = Math.sqrt(mean(v.map((x) => (x - m) ** 2)));
  return sd / m;
}

interface StepEvent { t: number; side: 'left' | 'right'; interval: number | null }

function createAnalyzer(): Analyzer {
  const tracker = new FaultTracker('crutchwise', REPEAT_COOLDOWN_SEC);
  const steps: StepEvent[] = [];
  const reps: RepSummary[] = [];
  const leanStat = new RunningStat();
  const cvStat = new RunningStat();
  const asymStat = new RunningStat();
  let lead: 'left' | 'right' | null = null;
  let stepCount = 0;
  let firstStepT: number | null = null;
  let lastStepT: number | null = null;

  return {
    update(frame): LiveState {
      const t = frame.t;
      const ls = px(frame, L_SHOULDER), rs = px(frame, R_SHOULDER);
      const lh = px(frame, L_HIP), rh = px(frame, R_HIP);
      const la = px(frame, L_ANKLE), ra = px(frame, R_ANKLE);
      const shMid = mid(ls, rs);
      const hipMid = mid(lh, rh);
      const torso = Math.hypot(shMid.x - hipMid.x, shMid.y - hipMid.y);
      if (!(torso > 1)) {
        tracker.pause();
        return { t, ready: false, message: 'Move a little further from the camera.', repCount: stepCount, holdSeconds: 0, metrics: {}, activeFindings: [] };
      }

      // Stopped walking: forget old rhythm.
      if (lastStepT !== null && t - lastStepT > PAUSE_RESET_SEC) {
        steps.length = 0;
        lastStepT = null;
      }

      // Front view: the foot further forward is closer to the camera and appears lower (larger y).
      const sep = (la.y - ra.y) / torso;
      let newLead: 'left' | 'right' | null = lead;
      if (sep > STEP_SEPARATION_RATIO) newLead = 'left';
      else if (sep < -STEP_SEPARATION_RATIO) newLead = 'right';
      if (newLead !== lead) {
        if (lead !== null && newLead !== null) {
          const prev = steps[steps.length - 1];
          const interval = prev ? t - prev.t : null;
          steps.push({ t, side: newLead, interval });
          if (steps.length > WINDOW_STEPS + 1) steps.shift();
          stepCount++;
          if (firstStepT === null) firstStepT = t;
          reps.push({
            index: stepCount, startT: prev ? prev.t : t, endT: t,
            metrics: { intervalSec: interval !== null ? Math.round(interval * 100) / 100 : 0, leadSide: newLead === 'left' ? 0 : 1 },
          });
          lastStepT = t;
        }
        lead = newLead;
      }

      // Timing and symmetry from recent intervals.
      const intervals = steps.filter((s) => s.interval !== null).map((s) => s.interval as number);
      const leftI = steps.filter((s) => s.side === 'left' && s.interval !== null).map((s) => s.interval as number);
      const rightI = steps.filter((s) => s.side === 'right' && s.interval !== null).map((s) => s.interval as number);
      const timingCv = intervals.length >= MIN_INTERVALS ? cv(intervals) : NaN;
      const lm = mean(leftI), rm = mean(rightI);
      const asym = leftI.length >= 2 && rightI.length >= 2 ? Math.abs(lm - rm) / ((lm + rm) / 2) : NaN;

      // Sideways trunk lean.
      const lean = (Math.atan2(Math.abs(shMid.x - hipMid.x), hipMid.y - shMid.y) * 180) / Math.PI;

      const faults: Record<string, Severity | null> = {
        step_timing: level(timingCv, TIMING_CV_WARN, TIMING_CV_HIGH),
        gait_symmetry: level(asym, ASYMMETRY_WARN, ASYMMETRY_HIGH),
        trunk_alignment: level(lean, TRUNK_LEAN_WARN_DEG, TRUNK_LEAN_HIGH_DEG),
      };
      const active = tracker.update(t, SPECS, faults, null);

      leanStat.add(lean);
      if (Number.isFinite(timingCv)) cvStat.add(timingCv);
      if (Number.isFinite(asym)) asymStat.add(asym);

      const metrics: Record<string, number> = { trunkLean: round1(lean), steps: stepCount };
      if (intervals.length) metrics.stepIntervalSec = Math.round(mean(intervals) * 100) / 100;
      if (Number.isFinite(timingCv)) metrics.stepTimingCv = Math.round(timingCv * 100) / 100;
      if (Number.isFinite(asym)) metrics.asymmetryPct = Math.round(asym * 100);

      let message: string;
      if (active.length) message = active[0].fix;
      else if (intervals.length < MIN_INTERVALS) message = `Walk towards the camera. Steps: ${stepCount}.`;
      else message = `Steps: ${stepCount}. Rhythm looks steady.`;

      return { t, ready: true, message, repCount: stepCount, holdSeconds: 0, metrics, activeFindings: active };
    },

    finish(): AnalysisResult {
      const span = firstStepT !== null && lastStepT !== null ? lastStepT - firstStepT : 0;
      const allIntervals = reps.map((r) => r.metrics.intervalSec).filter((v) => v > 0);
      return {
        repCount: stepCount,
        reps,
        findings: tracker.findings(),
        summary: {
          stepCount,
          cadencePerMin: span > 0 ? Math.round(((stepCount - 1) / span) * 60) : 0,
          stepIntervalAvgSec: allIntervals.length ? Math.round(mean(allIntervals) * 100) / 100 : 0,
          stepTimingCvAvg: Math.round(cvStat.mean() * 100) / 100,
          asymmetryPctAvg: Math.round(asymStat.mean() * 100),
          trunkLeanAvg: round1(leanStat.mean()),
          trunkLeanMax: leanStat.n ? round1(leanStat.max) : 0,
        },
      };
    },
  };
}

const crutchwise: ModuleDefinition = {
  id: 'crutchwise',
  name: 'CrutchWise',
  description: 'Walking with crutches (Preview)',
  cameraView: 'front',
  setupTips: [
    'Place the phone at hip height, 4 to 5 m in front of you.',
    'Walk slowly straight towards the camera.',
    'Keep your whole body, including both feet, in view.',
  ],
  requiredLandmarks: [L_SHOULDER, R_SHOULDER, L_HIP, R_HIP, L_ANKLE, R_ANKLE],
  createAnalyzer,
};

export default crutchwise;
