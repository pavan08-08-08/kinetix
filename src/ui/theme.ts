import './theme.css';

/** Each movement has its own colourway: [stage, glow]. */
const TONES: Record<string, [string, string]> = {
  gymguard: ['#2233c4', '#ffb020'], kinetix: ['#2233c4', '#ffb020'], babylift: ['#a8325a', '#ffd98a'],
  carelift: ['#0d5c50', '#ffc35c'], crutchwise: ['#55319c', '#ffab5e'], deskstrain: ['#14495c', '#ff9d42'],
  spinsafe: ['#9c3d16', '#ffe07a'], bicepcurl: ['#7d1733', '#ffa23a'], pushup: ['#1d5233', '#ffcb47'],
  shoulderpress: ['#17427f', '#ff9a3c'], lunge: ['#54255f', '#ffb84d'],
};
export const tone = (id = ''): [string, string] => TONES[id] ?? ['#121a3f', '#ffb020'];
