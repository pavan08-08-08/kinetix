// All tunable numbers for KinetiX. Starting values are guesses: tune them with your own clips.
export const KNEE_DOWN_BELOW = 130;   // knee angle (deg) below this = rep started going down
export const KNEE_UP_ABOVE = 150;     // knee angle above this = rep finished (some people stand up only to ~155)
export const EMA_ALPHA = 0.5;         // smoothing of per-frame values (1 = none)
export const MIN_BAD_FRAMES = 4;      // debounce: condition must hold this many frames in a row

export const KNEE_ALIGNMENT_ON = false;  // OFF: on our clips good and knees-in squats had the same knee/ankle ratio (0.61 vs 0.60). Needs a front-facing camera to work.
export const KNEE_ANKLE_RATIO_WARN = 0.85; // knee gap / ankle gap; below = knees drifting inward
export const KNEE_ANKLE_RATIO_HIGH = 0.70;
export const MIN_ANKLE_GAP_FRAC = 0.05;    // ignore ratio if ankles closer than 5% of frame width

export const TRUNK_WARN = 45;         // deg from vertical. Kept at 45: at 35, 7 of 24 good squats were flagged (one person leans 43 deg on good reps)
export const TRUNK_HIGH = 60;

export const DEPTH_WARN = 105;        // min knee angle above this = shallow squat
export const DEPTH_HIGH = 125;
export const DEEP_WARN = 70;          // knee angle below this = hips well below the knees

export const CONSISTENCY_MIN_REPS = 3;
export const DEPTH_VARIATION_DEG = 20;
export const DURATION_VARIATION = 0.4; // fraction of median duration
export const LEFT_RIGHT_DIFF_WARN = 15;

export const USE_ML = false;          // set true only if ml/report.md says useModel = True
export const ML_MIN_CONFIDENCE = 0.7;

// MediaPipe landmark indices
export const L_SHOULDER = 11, R_SHOULDER = 12, L_HIP = 23, R_HIP = 24;
export const L_KNEE = 25, R_KNEE = 26, L_ANKLE = 27, R_ANKLE = 28;
export const REQUIRED = [L_SHOULDER, R_SHOULDER, L_HIP, R_HIP, L_KNEE, R_KNEE, L_ANKLE, R_ANKLE];
// Visibility gate. Shoulders and hips must be clearly seen (engine default 0.5). The legs use a lower cutoff
// because at an angle the far knee and ankle are partly hidden behind the near leg: MediaPipe still places
// them well but often reports only 0.25-0.45 confidence (measured on our own squat videos).
export const TORSO = [L_SHOULDER, R_SHOULDER, L_HIP, R_HIP];
export const LEGS = [L_KNEE, R_KNEE, L_ANKLE, R_ANKLE];
export const LEG_MIN_VISIBILITY = 0.25;
