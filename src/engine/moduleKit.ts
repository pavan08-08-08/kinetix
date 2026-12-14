// src/engine/moduleKit.ts
// Shared helpers for Member 1's modules (internal, not part of the shared contract):
// - FaultTracker: debounce (~0.5 s), no repeated spam of the same finding
// - pickSide / facingSign: choose the camera-facing side in side-view modules
// - StillnessTimer, RunningStat, notReady, px

import type { Finding, LiveState, ModuleId, PoseFrame, Severity } from '../contracts';
import { visible } from './geometry';

/** A fault must last this long before it becomes a finding. */
export const DEBOUNCE_SEC = 0.5;
/** A fault must be clear this long before it stops showing. */
export const RELEASE_SEC = 0.3;
/** The same check is not recorded again within this time. */
export const REPEAT_COOLDOWN_SEC = 5;

export interface CheckSpec {
  checkId: string;
  /** Optional per-check debounce (seconds). Defaults to DEBOUNCE_SEC. */
  debounceSec?: number;
  joints: number[];
  title: string;
  what: string;
  why: string;
  fix: string;
}

interface CheckState {
  faultSince: number | null;
  clearSince: number | null;
  active: Finding | null;
  lastRecordedT: number;
}

export class FaultTracker {
  private readonly moduleId: ModuleId;
  private readonly cooldownSec: number;
  private states = new Map<string, CheckState>();
  private recorded: Finding[] = [];

  /** cooldownSec: the same check is not recorded again within this many seconds. */
  constructor(moduleId: ModuleId, cooldownSec = REPEAT_COOLDOWN_SEC) {
    this.moduleId = moduleId;
    this.cooldownSec = cooldownSec;
  }

  /** faults: checkId -> severity while faulty, or null when OK. Returns findings active now. */
  update(t: number, specs: CheckSpec[], faults: Record<string, Severity | null>, rep: number | null = null): Finding[] {
    const active: Finding[] = [];
    for (const spec of specs) {
      let st = this.states.get(spec.checkId);
      if (!st) {
        st = { faultSince: null, clearSince: null, active: null, lastRecordedT: -Infinity };
        this.states.set(spec.checkId, st);
      }
      const sev = faults[spec.checkId] ?? null;

      if (sev) {
        st.clearSince = null;
        if (st.faultSince === null) st.faultSince = t;
        if (!st.active && t - st.faultSince >= (spec.debounceSec ?? DEBOUNCE_SEC)) {
          const f: Finding = {
            id: `${this.moduleId}-${spec.checkId}-${Math.round(t * 1000)}`,
            moduleId: this.moduleId, checkId: spec.checkId, rep, t: st.faultSince,
            severity: sev, joints: spec.joints,
            title: spec.title, what: spec.what, why: spec.why, fix: spec.fix,
          };
          st.active = f;
          if (t - st.lastRecordedT >= this.cooldownSec) {
            this.recorded.push(f);
            st.lastRecordedT = t;
          }
        } else if (st.active && sev === 'high' && st.active.severity !== 'high') {
          st.active.severity = 'high'; // escalate (same object as the recorded one)
        }
      } else {
        st.faultSince = null;
        if (st.active) {
          if (st.clearSince === null) st.clearSince = t;
          if (t - st.clearSince >= RELEASE_SEC) {
            st.active = null;
            st.clearSince = null;
          }
        }
      }
      if (st.active) active.push(st.active);
    }
    return active;
  }

  /** Body not visible: drop timers without recording anything. */
  pause(): void {
    for (const st of this.states.values()) {
      st.faultSince = null;
      st.clearSince = null;
      st.active = null;
    }
  }

  findings(): Finding[] {
    return [...this.recorded];
  }
}

/** Returns 'warning'/'high' when value is at or above the thresholds, else null. */
export function level(value: number, warnAt: number, highAt: number): Severity | null {
  if (!Number.isFinite(value)) return null;
  if (value >= highAt) return 'high';
  if (value >= warnAt) return 'warning';
  return null;
}

export interface SideIndices {
  ear: number; shoulder: number; elbow: number; wrist: number;
  hip: number; knee: number; ankle: number; heel: number; foot: number;
}
export const LEFT: SideIndices = { ear: 7, shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27, heel: 29, foot: 31 };
export const RIGHT: SideIndices = { ear: 8, shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28, heel: 30, foot: 32 };
export const NOSE = 0;

/** Side view: pick the side facing the camera. Null if its needed joints are not visible. */
export function pickSide(frame: PoseFrame, keys: (keyof SideIndices)[]): SideIndices | null {
  const score = (s: SideIndices) => keys.reduce((sum, k) => sum + (frame.landmarks[s[k]]?.visibility ?? 0), 0);
  const best = score(LEFT) >= score(RIGHT) ? LEFT : RIGHT;
  return visible(frame, keys.map((k) => best[k])) ? best : null;
}

/** Minimum toe-heel horizontal gap (fraction of frame width) to trust the feet for direction. */
const MIN_FOOT_DX = 0.01;

/**
 * +1 if the person faces toward larger x in the image, -1 otherwise.
 * Uses the feet first (toe vs heel does not change when bending), then nose vs ear.
 */
export function facingSign(frame: PoseFrame, side: SideIndices): number {
  const toe = frame.landmarks[side.foot];
  const heel = frame.landmarks[side.heel];
  if (toe && heel && visible(frame, [side.foot, side.heel]) && Math.abs(toe.x - heel.x) >= MIN_FOOT_DX) {
    return toe.x > heel.x ? 1 : -1;
  }
  const nose = frame.landmarks[NOSE];
  const ear = frame.landmarks[side.ear];
  if (nose && ear && nose.x !== ear.x) return nose.x > ear.x ? 1 : -1;
  return 1;
}

export interface Pt { x: number; y: number }

/**
 * Side-view check. When side-on, the two shoulders overlap horizontally; when facing the camera
 * they are far apart. Ratio = horizontal shoulder width / torso length. Approximate.
 */
export const SIDE_VIEW_MAX_SHOULDER_RATIO = 0.55;
export const FACING_CAMERA_MESSAGE = 'You seem to be facing the camera. Turn side-on so the camera sees your side.';

export function isSideOn(frame: PoseFrame): boolean {
  const ls = frame.landmarks[11], rs = frame.landmarks[12], lh = frame.landmarks[23], rh = frame.landmarks[24];
  if (!ls || !rs || !lh || !rh) return true; // cannot tell; do not block
  const shX = ((ls.x + rs.x) / 2) * frame.width, shY = ((ls.y + rs.y) / 2) * frame.height;
  const hipX = ((lh.x + rh.x) / 2) * frame.width, hipY = ((lh.y + rh.y) / 2) * frame.height;
  const torso = Math.hypot(shX - hipX, shY - hipY);
  if (!(torso > 1)) return true;
  return (Math.abs(ls.x - rs.x) * frame.width) / torso <= SIDE_VIEW_MAX_SHOULDER_RATIO;
}

/** Landmark in pixels. */
export function px(frame: PoseFrame, i: number): Pt {
  const lm = frame.landmarks[i];
  return lm ? { x: lm.x * frame.width, y: lm.y * frame.height } : { x: NaN, y: NaN };
}

export function notReady(t: number, message: string, repCount = 0, holdSeconds = 0): LiveState {
  return { t, ready: false, message, repCount, holdSeconds, metrics: {}, activeFindings: [] };
}

/** Seconds the tracked point has stayed within `fraction * scale` pixels of where it settled. */
export class StillnessTimer {
  private anchor: Pt | null = null;
  private since = 0;
  longest = 0;

  update(t: number, p: Pt, scale: number, fraction: number): number {
    if (!this.anchor || Math.hypot(p.x - this.anchor.x, p.y - this.anchor.y) > fraction * scale) {
      this.anchor = p;
      this.since = t;
    }
    const still = t - this.since;
    if (still > this.longest) this.longest = still;
    return still;
  }

  reset(): void {
    this.anchor = null;
  }
}

export class RunningStat {
  n = 0; sum = 0; max = -Infinity; min = Infinity;
  add(v: number): void {
    if (!Number.isFinite(v)) return;
    this.n++; this.sum += v;
    if (v > this.max) this.max = v;
    if (v < this.min) this.min = v;
  }
  mean(): number { return this.n ? this.sum / this.n : 0; }
}

export function round1(v: number): number {
  return Number.isFinite(v) ? Math.round(v * 10) / 10 : 0;
}
