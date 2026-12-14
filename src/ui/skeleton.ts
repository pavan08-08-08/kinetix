import type { Finding, PoseFrame } from '../contracts';

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [7, 11], [8, 12]];

export function drawSkeleton(canvas: HTMLCanvasElement, frame: PoseFrame | null, findings: Finding[]) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  if (frame) { canvas.width = frame.width; canvas.height = frame.height; }
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!frame) return;
  const flagged = new Set(findings.flatMap((f) => f.joints));
  const size = Math.max(canvas.width, canvas.height) / 150;
  const seen = (i: number) => (frame.landmarks[i]?.visibility ?? 0) >= 0.5;
  const point = (i: number) => [frame.landmarks[i].x * canvas.width, frame.landmarks[i].y * canvas.height] as const;

  ctx.lineWidth = size / 1.5;
  ctx.strokeStyle = '#38bdf8';
  for (const [a, b] of BONES) {
    if (!seen(a) || !seen(b)) continue;
    ctx.beginPath(); ctx.moveTo(...point(a)); ctx.lineTo(...point(b)); ctx.stroke();
  }
  for (const i of new Set(BONES.flat())) {
    if (!seen(i)) continue;
    ctx.fillStyle = flagged.has(i) ? '#f43f5e' : '#ffffff';
    ctx.beginPath(); ctx.arc(...point(i), flagged.has(i) ? size * 1.8 : size, 0, Math.PI * 2); ctx.fill();
  }
}
