// What each module looks at. Joints are MediaPipe indices, used to light up the figure.
export interface Check { label: string; joints: number[] }
const c = (label: string, ...joints: number[]): Check => ({ label, joints });
const TRUNK = c('Trunk inclination', 11, 12, 23, 24);
const SQUAT = [TRUNK, c('Squat depth', 23, 24), c('Rep consistency', 23, 24, 25, 26)];

const CHECKS: Record<string, Check[]> = {
  gymguard: [c('Squat', 23, 24, 25, 26), c('Bicep curl', 13, 14, 15, 16), c('Push-up', 11, 12, 23, 24), c('Shoulder press', 11, 12, 15, 16), c('Lunge', 25, 26, 27, 28)],
  kinetix: SQUAT,
  babylift: [TRUNK, c('Lifting transition', 23, 24, 25, 26), c('Child held close', 15, 16, 23, 24)],
  carelift: [TRUNK, c('Stance width', 27, 28), c('Movement transition', 25, 26)],
  crutchwise: [c('Step timing', 27, 28), c('Gait symmetry', 25, 26, 27, 28), c('Trunk alignment', 11, 12, 23, 24)],
  deskstrain: [c('Forward head', 0), c('Neck inclination', 0, 11, 12), c('Slumped shoulders', 11, 12), c('Time held still', 0, 11, 12, 23, 24)],
  spinsafe: [TRUNK, c('Repeated bending', 23, 24), c('Lifting transition', 25, 26)],
  bicepcurl: [c('Elbow drift', 13, 14), c('Body swing', 11, 12, 23, 24), c('Full range', 15, 16)],
  pushup: [c('Hip line', 23, 24), c('Depth', 13, 14)],
  shoulderpress: [c('Arm balance', 15, 16), c('Side lean', 11, 12, 23, 24), c('Wrist position', 15, 16), c('Full lockout', 13, 14)],
  lunge: [TRUNK, c('Lunge depth', 25, 26)],
};
export const checks = (id: string) => CHECKS[id] ?? [];
