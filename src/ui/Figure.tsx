import { useEffect, useRef } from 'react';
import { move, type Pose } from './poses';

// A body drawn as moving tendon strands with glowing joints.
const BONES: [number, number, number, number][] = [ // from, to, strands, half-width (% of height)
  [1, 3, 14, 2.6], [3, 5, 11, 1.9], [2, 4, 14, 2.6], [4, 6, 11, 1.9],
  [7, 9, 20, 3.8], [9, 11, 15, 2.5], [8, 10, 20, 3.8], [10, 12, 15, 2.5],
  [1, 7, 16, 3.2], [2, 8, 16, 3.2], [1, 8, 9, 2], [2, 7, 9, 2], [1, 2, 8, 2], [7, 8, 8, 2],
];
/** MediaPipe landmark index -> figure joint. */
const JOINT: Record<number, number> = { 0: 0, 7: 0, 8: 0, 11: 1, 12: 2, 13: 3, 14: 4, 15: 5, 16: 6, 23: 7, 24: 8, 25: 9, 26: 10, 27: 11, 28: 12, 29: 11, 30: 12, 31: 11, 32: 12 };
const rand = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

interface Props { id: string; glow: string; flagged?: number[]; className?: string }

export default function Figure({ id, glow, flagged, className }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const props = useRef({ id, glow, flagged });
  props.current = { id, glow, flagged };

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pointer = { x: -999, y: -999 };
    let shown = props.current.id;
    let joints: Pose = move(shown).b.map((v) => [...v]);
    let burst = still ? 0 : 1;
    let frame = 0;
    let last = performance.now();

    const touch = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top; };
    const leave = () => { pointer.x = pointer.y = -999; };
    window.addEventListener('pointermove', touch);
    window.addEventListener('pointerdown', touch);
    window.addEventListener('pointerup', leave);

    // Don't spend battery on a figure that is scrolled out of view.
    let onScreen = true;
    const seen = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; });
    seen.observe(canvas);

    const draw = (now: number) => {
      if (!onScreen) { last = now; frame = requestAnimationFrame(draw); return; }
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const { id: current, glow: color, flagged: bad } = props.current;
      if (current !== shown) { shown = current; if (!still) burst = 1; }
      burst *= Math.pow(0.08, dt);

      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * ratio)) canvas.width = Math.round(w * ratio);
      if (canvas.height !== Math.round(h * ratio)) canvas.height = Math.round(h * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const m = move(shown);
      const time = still ? 0 : now / 1000;
      const phase = still ? 0.8 : (1 - Math.cos(time * 1.7)) / 2;
      const size = Math.min(h, w * 1.1);
      const ox = w / 2 - size / 2, oy = (h - size) / 2;
      joints = joints.map((j, i) => j.map((v, k) => v + (m.a[i][k] + (m.b[i][k] - m.a[i][k]) * phase - v) * Math.min(1, dt * 7)));
      const at = joints.map(([x, y]) => [ox + x * size, oy + y * size]);

      // Strands scatter on change and part around a finger.
      const bend = (x: number, y: number, seed: number) => {
        x += Math.cos(seed * 40) * burst * size * 0.35 * rand(seed);
        y += Math.sin(seed * 40) * burst * size * 0.35 * rand(seed + 1);
        const dx = x - pointer.x, dy = y - pointer.y, d = Math.hypot(dx, dy);
        if (d < 70 && d > 0.1) { const push = (1 - d / 70) * 26; x += (dx / d) * push; y += (dy / d) * push; }
        return [x, y] as const;
      };
      const strand = (a: number[], b: number[], seed: number, spread: number) => {
        const nx = -(b[1] - a[1]), ny = b[0] - a[0], len = Math.hypot(nx, ny) || 1;
        const side = (rand(seed) - 0.5) * 2;
        ctx.beginPath();
        for (let s = 0; s <= 12; s++) {
          const t = s / 12;
          const off = side * spread * (0.18 + Math.sin(Math.PI * t)) + Math.sin(time * 2.2 + seed * 9 + t * 6) * size * 0.004;
          const [x, y] = bend(a[0] + (b[0] - a[0]) * t + (nx / len) * off, a[1] + (b[1] - a[1]) * t + (ny / len) * off, seed + s * 0.003);
          if (s) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
        ctx.strokeStyle = `rgba(255,244,236,${0.16 + rand(seed + 3) * 0.45})`;
        ctx.lineWidth = 0.5 + rand(seed + 5) * 1.3;
        ctx.stroke();
      };

      ctx.lineCap = 'round';
      BONES.forEach(([a, b, count, width], n) => {
        for (let i = 0; i < count; i++) strand(at[a], at[b], n * 31 + i + 1, (width / 100) * size);
      });
      const neck = [(at[1][0] + at[2][0]) / 2, (at[1][1] + at[2][1]) / 2];
      for (let i = 0; i < 9; i++) strand(at[0], neck, 700 + i, size * 0.016);
      // Head: a bloom of filaments.
      const [hx, hy] = at[0];
      for (let i = 0; i < 90; i++) {
        const ang = (i / 90) * Math.PI * 2 + Math.sin(time * 0.6) * 0.15;
        const r = size * (0.06 + rand(i + 900) * 0.018);
        const [x1, y1] = bend(hx + Math.cos(ang) * size * 0.012, hy + Math.sin(ang) * size * 0.012, i + 900);
        const [cx, cy] = bend(hx + Math.cos(ang + 0.5) * r * 0.75, hy + Math.sin(ang + 0.5) * r * 0.75, i + 901);
        const [x2, y2] = bend(hx + Math.cos(ang) * r, hy + Math.sin(ang) * r, i + 902);
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(cx, cy, x2, y2);
        ctx.strokeStyle = `rgba(255,244,236,${0.25 + rand(i) * 0.4})`; ctx.lineWidth = 0.8; ctx.stroke();
      }

      // Props
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 3;
      const mid = [(at[5][0] + at[6][0]) / 2, (at[5][1] + at[6][1]) / 2];
      if (m.prop === 'box') ctx.strokeRect(mid[0] - size * 0.06, mid[1] - size * 0.02, size * 0.14, size * 0.12);
      if (m.prop === 'bundle') { ctx.beginPath(); ctx.ellipse(mid[0], mid[1], size * 0.07, size * 0.045, -0.3, 0, 7); ctx.stroke(); }
      if (m.prop === 'bells') for (const i of [5, 6]) { ctx.beginPath(); ctx.moveTo(at[i][0] - size * 0.04, at[i][1]); ctx.lineTo(at[i][0] + size * 0.04, at[i][1]); ctx.lineWidth = 8; ctx.stroke(); }
      if (m.prop === 'crutches') for (const i of [5, 6]) { ctx.beginPath(); ctx.moveTo(at[i === 5 ? 1 : 2][0], at[i === 5 ? 1 : 2][1] + size * 0.04); ctx.lineTo(at[i][0] + (i === 5 ? -1 : 1) * size * 0.04, oy + size * 0.95); ctx.stroke(); }
      if (m.prop === 'chair') { ctx.beginPath(); ctx.moveTo(ox + size * 0.32, oy + size * 0.38); ctx.lineTo(ox + size * 0.33, oy + size * 0.66); ctx.lineTo(ox + size * 0.55, oy + size * 0.66); ctx.moveTo(ox + size * 0.36, oy + size * 0.66); ctx.lineTo(ox + size * 0.36, oy + size * 0.93); ctx.stroke(); }

      // Joints
      const flaggedJoints = new Set((bad ?? []).map((i) => JOINT[i]).filter((v) => v !== undefined));
      ctx.globalCompositeOperation = 'lighter';
      if (flaggedJoints.has(0)) {
        const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, size * 0.11);
        g.addColorStop(0, '#ff2d55'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(hx, hy, size * 0.11, 0, 7); ctx.fill();
      }
      for (let i = 1; i < at.length; i++) {
        const [x, y] = bend(at[i][0], at[i][1], i + 50);
        const hot = flaggedJoints.has(i);
        const r = size * (hot ? 0.07 : 0.032) * (1 + Math.sin(time * 3 + i) * 0.14);
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, '#fff'); g.addColorStop(0.25, hot ? '#ff2d55' : color); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      }
      // Drifting motes give depth.
      for (let i = 0; i < 28; i++) {
        const x = (rand(i + 7) * w + Math.sin(time * 0.3 + i) * 18), y = ((rand(i + 70) * h - time * (6 + rand(i) * 14)) % h + h) % h;
        ctx.fillStyle = `rgba(255,255,255,${0.05 + rand(i + 2) * 0.18})`;
        ctx.beginPath(); ctx.arc(x, y, 1 + rand(i + 4) * 3, 0, 7); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      seen.disconnect();
      window.removeEventListener('pointermove', touch);
      window.removeEventListener('pointerdown', touch);
      window.removeEventListener('pointerup', leave);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className={className} />;
}
