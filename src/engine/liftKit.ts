// src/engine/liftKit.ts
// Shared side-view lifting analyzer for BabyLift, SpinSafe and CareLift (internal, not in the contract).
// Each module passes its own named thresholds and plain-language texts.
// A "lift" = trunk bends forward past bentAt, then returns upright (below uprightAt).

import type { Analyzer, AnalysisResult, LiveState, ModuleId, PoseFrame, RepSummary, Severity } from '../contracts';
import { angle, inclination, visible } from './geometry';
import { RepCounter } from './repCounter';
import {
  FACING_CAMERA_MESSAGE, FaultTracker, LEFT, RIGHT, RunningStat, facingSign, isSideOn, level, notReady, pickSide, px, round1,
  type CheckSpec, type SideIndices,
} from './moduleKit';

export interface LiftThresholds {
  /** Trunk degrees forward of vertical that starts a lift. */
  bentAt: number;
  /** Trunk degrees forward of vertical that counts as upright again (ends a lift). */
  uprightAt: number;
  /** Trunk angle that is flagged when bending mostly from the back. */
  trunkWarn: number;
  trunkHigh: number;
  /** Knee angle above this (fairly straight legs) while bent = bending from the back. */
  straightKnee: number;
  /** Trunk angular speed (deg/s) measured over speedWindowSec. */
  speedWindowSec: number;
  speedWarn: number;
  speedHigh: number;
  /** Same check is not recorded again within this time (seconds). */
  cooldownSec: number;
  /** BabyLift: horizontal wrist-to-hip distance as a fraction of torso length. */
  loadWarn?: number;
  loadHigh?: number;
  /** CareLift: front-back distance between ankles as a fraction of torso length (narrow below this). */
  stanceNarrow?: number;
  /** SpinSafe: number of bends within repeatWindowSec. */
  repeatWindowSec?: number;
  repeatWarn?: number;
  repeatHigh?: number;
  /** Optional: knee angle below this (knees clearly bent) with an upright-ish back shows a positive message. */
  kneesBentAt?: number;
}

export type SpecText = Pick<CheckSpec, 'title' | 'what' | 'why' | 'fix'>;

export interface LiftConfig {
  moduleId: ModuleId;
  th: LiftThresholds;
  /** checkId for the jerky-movement check: 'lifting_transition' or 'movement_transition'. */
  transitionCheckId: string;
  texts: {
    trunk: SpecText;
    transition: SpecText;
    load?: SpecText;      // checkId load_proximity
    stance?: SpecText;    // checkId stance
    repeated?: SpecText;  // checkId repeated_bending
  };
  setupMessage: string;
  /** Joints that must be visible on the camera side. Default: shoulder, hip, knee, ankle. */
  sideKeys?: (keyof SideIndices)[];
  /** Shown when knees are bent and the back is fairly upright (needs th.kneesBentAt). */
  goodPostureMessage?: string;
}

interface Sample { t: number; v: number }

/** Keep the positive message for this long after the last good frame, so pose noise does not make it flicker. */
const GOOD_HOLD_SEC = 1;
/** After a lift with a warning, wait this long before showing a positive message. */
const AFTER_FLAG_QUIET_SEC = 2;

export function createLiftAnalyzer(cfg: LiftConfig): Analyzer {
  const th = cfg.th;
  const tracker = new FaultTracker(cfg.moduleId, th.cooldownSec);
  // RepCounter counts value going below downBelow then above upAbove, so feed "uprightness" = 90 - trunk.
  const counter = new RepCounter(90 - th.bentAt, 90 - th.uprightAt);
  const history: Sample[] = [];
  const bendTimes: number[] = [];
  const reps: RepSummary[] = [];

  let count = 0;
  let inLift = false;
  let liftStart = 0;
  let liftTrunkMax = -Infinity;
  let liftKneeMin = Infinity;
  let liftSpeedMax = 0;
  let liftLoadMax = -Infinity;
  let liftStanceMin = Infinity;
  let bendsMax = 0;
  /** Facing direction, locked for the duration of a lift so a lowered head cannot flip it. */
  let facing = 1;
  let lastLiftFlagged = false;
  let flaggedThisLift = false;
  /** Last time knees were clearly bent with an upright-ish back (keeps the positive message steady). */
  let lastGoodT = -Infinity;
  let lastLiftEndT = -Infinity;

  const trunkStat = new RunningStat();
  const speedStat = new RunningStat();
  const loadStat = new RunningStat();
  const stanceStat = new RunningStat();

  function specs(side: SideIndices): CheckSpec[] {
    const list: CheckSpec[] = [
      { checkId: 'trunk_inclination', joints: [side.shoulder, side.hip, side.knee], ...cfg.texts.trunk },
      { checkId: cfg.transitionCheckId, joints: [side.shoulder, side.hip], debounceSec: 0.1, ...cfg.texts.transition },
    ];
    if (cfg.texts.load) list.push({ checkId: 'load_proximity', joints: [side.wrist, side.hip], debounceSec: 0.3, ...cfg.texts.load });
    if (cfg.texts.stance) list.push({ checkId: 'stance', joints: [LEFT.ankle, RIGHT.ankle], ...cfg.texts.stance });
    if (cfg.texts.repeated) list.push({ checkId: 'repeated_bending', joints: [side.shoulder, side.hip], debounceSec: 0, ...cfg.texts.repeated });
    return list;
  }

  return {
    update(frame: PoseFrame): LiveState {
      const t = frame.t;
      const side = pickSide(frame, cfg.sideKeys ?? ['shoulder', 'hip', 'knee', 'ankle']);
      if (!side) {
        tracker.pause();
        history.length = 0;
        return notReady(t, cfg.setupMessage, count, 0);
      }
      if (!isSideOn(frame)) {
        tracker.pause();
        history.length = 0;
        return notReady(t, FACING_CAMERA_MESSAGE, count, 0);
      }
      if (!inLift) facing = facingSign(frame, side);
      const sh = px(frame, side.shoulder);
      const hip = px(frame, side.hip);
      const torso = Math.hypot(sh.x - hip.x, sh.y - hip.y);
      if (!(torso > 1)) {
        tracker.pause();
        return notReady(t, 'Move a little further from the camera.', count, 0);
      }

      // Trunk: degrees forward of vertical (leaning back is negative).
      const trunkSign = (sh.x - hip.x) * facing >= 0 ? 1 : -1;
      const trunk = inclination(side.hip, side.shoulder, frame) * trunkSign;
      const knee = angle(side.hip, side.knee, side.ankle, frame);

      // Trunk angular speed over a short window.
      history.push({ t, v: trunk });
      while (history.length > 1 && t - history[0].t > th.speedWindowSec) history.shift();
      const dt = t - history[0].t;
      const speed = dt >= 0.1 ? Math.abs(trunk - history[0].v) / dt : 0;

      // Lift start / end.
      const r = counter.update(90 - trunk, t);
      if (!inLift && trunk >= th.bentAt) {
        inLift = true;
        liftStart = t;
        liftTrunkMax = -Infinity; liftKneeMin = Infinity; liftSpeedMax = 0;
        liftLoadMax = -Infinity; liftStanceMin = Infinity;
        flaggedThisLift = false;
        bendTimes.push(t);
      }

      // Optional: load proximity (only if the wrist is visible).
      let load = NaN;
      if (cfg.texts.load && visible(frame, [side.wrist])) {
        load = Math.abs(px(frame, side.wrist).x - hip.x) / torso;
      }
      // Optional: stance (only if both ankles are visible).
      let stance = NaN;
      if (cfg.texts.stance && visible(frame, [LEFT.ankle, RIGHT.ankle])) {
        stance = Math.abs(px(frame, LEFT.ankle).x - px(frame, RIGHT.ankle).x) / torso;
      }
      // Optional: repeated bending.
      let bends = 0;
      if (cfg.texts.repeated && th.repeatWindowSec) {
        while (bendTimes.length && t - bendTimes[0] > th.repeatWindowSec) bendTimes.shift();
        bends = bendTimes.length;
        if (bends > bendsMax) bendsMax = bends;
      }

      if (inLift) {
        liftTrunkMax = Math.max(liftTrunkMax, trunk);
        if (Number.isFinite(knee)) liftKneeMin = Math.min(liftKneeMin, knee);
        liftSpeedMax = Math.max(liftSpeedMax, speed);
        if (Number.isFinite(load)) liftLoadMax = Math.max(liftLoadMax, load);
        if (Number.isFinite(stance)) liftStanceMin = Math.min(liftStanceMin, stance);
      }

      // ---- Faults ----
      const bendingFromBack = Number.isFinite(knee) && knee >= th.straightKnee;
      const trunkFault: Severity | null = bendingFromBack
        ? level(trunk, th.trunkWarn, th.trunkHigh)
        : level(trunk, th.trunkHigh, th.trunkHigh + 20); // knees bent: only flag very deep trunk bends
      const moving = inLift || trunk > th.uprightAt;
      const faults: Record<string, Severity | null> = {
        trunk_inclination: trunkFault,
        [cfg.transitionCheckId]: moving ? level(speed, th.speedWarn, th.speedHigh) : null,
      };
      if (cfg.texts.load) {
        faults.load_proximity = inLift && th.loadWarn !== undefined && th.loadHigh !== undefined
          ? level(load, th.loadWarn, th.loadHigh) : null;
      }
      if (cfg.texts.stance) {
        faults.stance = inLift && th.stanceNarrow !== undefined && Number.isFinite(stance) && stance < th.stanceNarrow
          ? 'warning' : null;
      }
      if (cfg.texts.repeated) {
        faults.repeated_bending = th.repeatWarn !== undefined && th.repeatHigh !== undefined
          ? level(bends, th.repeatWarn, th.repeatHigh) : null;
      }

      const active = tracker.update(t, specs(side), faults, inLift ? count + 1 : null);
      if (inLift && active.some((f) => f.checkId !== 'repeated_bending')) flaggedThisLift = true;

      // Lift completed.
      if (r.completed) {
        count = r.count;
        inLift = false;
        lastLiftFlagged = flaggedThisLift;
        lastLiftEndT = t;
        const metrics: Record<string, number> = {
          trunkInclinationMax: round1(liftTrunkMax),
          kneeAngleMin: Number.isFinite(liftKneeMin) ? round1(liftKneeMin) : 0,
          transitionSpeedMax: round1(liftSpeedMax),
          durationSec: round1(t - liftStart),
        };
        if (Number.isFinite(liftLoadMax)) metrics.loadDistanceMax = Math.round(liftLoadMax * 100) / 100;
        if (Number.isFinite(liftStanceMin)) metrics.stanceWidthMin = Math.round(liftStanceMin * 100) / 100;
        reps.push({ index: count, startT: liftStart, endT: t, metrics });
        trunkStat.add(liftTrunkMax);
        speedStat.add(liftSpeedMax);
        if (Number.isFinite(liftLoadMax)) loadStat.add(liftLoadMax);
        if (Number.isFinite(liftStanceMin)) stanceStat.add(liftStanceMin);
      }

      const metrics: Record<string, number> = {
        trunkInclination: round1(trunk),
        kneeAngle: Number.isFinite(knee) ? round1(knee) : 0,
        transitionSpeed: round1(speed),
      };
      if (Number.isFinite(load)) metrics.loadDistance = Math.round(load * 100) / 100;
      if (Number.isFinite(stance)) metrics.stanceWidth = Math.round(stance * 100) / 100;
      if (cfg.texts.repeated) metrics.bendsInWindow = bends;

      if (th.kneesBentAt !== undefined && Number.isFinite(knee) && knee < th.kneesBentAt && trunk < th.bentAt) lastGoodT = t;
      let message: string;
      if (active.length) message = active[0].fix;
      else if (inLift) message = `Lift ${count + 1} in progress.`;
      else if (cfg.goodPostureMessage && t - lastGoodT <= GOOD_HOLD_SEC
        && !(lastLiftFlagged && t - lastLiftEndT < AFTER_FLAG_QUIET_SEC)) message = cfg.goodPostureMessage;
      else if (count) message = lastLiftFlagged
        ? `Lifts: ${count}. Check the tips for the last lift.`
        : `Lifts: ${count}. Last lift looked OK.`;
      else message = 'Ready. Lift when you like.';

      return {
        t, ready: true, message, repCount: count,
        holdSeconds: inLift ? round1(t - liftStart) : 0,
        metrics, activeFindings: active,
      };
    },

    finish(): AnalysisResult {
      const summary: Record<string, number> = {
        liftCount: count,
        trunkInclinationMaxAvg: round1(trunkStat.mean()),
        trunkInclinationMax: trunkStat.n ? round1(trunkStat.max) : 0,
        transitionSpeedMaxAvg: round1(speedStat.mean()),
      };
      if (cfg.texts.load) summary.loadDistanceMaxAvg = Math.round(loadStat.mean() * 100) / 100;
      if (cfg.texts.stance) summary.stanceWidthMinAvg = Math.round(stanceStat.mean() * 100) / 100;
      if (cfg.texts.repeated) summary.bendsInWindowMax = bendsMax;
      return { repCount: count, reps, findings: tracker.findings(), summary };
    },
  };
}
