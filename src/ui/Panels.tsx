import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { CameraView, SessionResult } from '../contracts';
import { sessionStore } from '../data';
import { checks } from './checks';
import { GYM, type Card } from './labels';
import Figure from './Figure';
import Tutorial from './Tutorial';
import { move, type Pose } from './poses';

const VIEW: Record<CameraView, { turn: number; text: string }> = {
  front: { turn: 0, text: 'Face the phone' },
  front45: { turn: 45, text: 'Turn 45° from the phone' },
  side: { turn: 90, text: 'Stand side-on' },
};

export function useSessions(moduleId: string) {
  const [sessions, setSessions] = useState<SessionResult[]>([]);
  useEffect(() => {
    let current = true;
    setSessions([]);
    const group = moduleId === 'gymguard';
    const every = moduleId === 'all';
    sessionStore.list(group || every ? undefined : (moduleId as SessionResult['moduleId'])).then((s) => {
      if (current) setSessions(group ? s.filter((x) => GYM.includes(x.moduleId)) : s);
    });
    return () => { current = false; };
  }, [moduleId]);
  return sessions;
}

/** Top-down view of where you and the phone go. */
export function CameraMap({ view, glow }: { view: CameraView; glow: string }) {
  const { turn, text } = VIEW[view];
  return (
    <figure className="w-full max-w-[320px]">
      <svg viewBox="0 0 240 178" className="w-full" role="img" aria-label={text}>
        <path d="M120 144 L52 40 L188 40 Z" fill="white" opacity=".08" />
        <circle cx="120" cy="52" r="42" fill="none" stroke="white" strokeOpacity=".25" strokeDasharray="3 5" />
        {[0, 1, 2].map((i) => (
          <path key={i} d="M96 118 Q120 104 144 118" fill="none" stroke={glow} strokeWidth="2">
            <animateTransform attributeName="transform" type="translate" values="0 16;0 -36" dur="2.4s" begin={`${i * 0.8}s`} repeatCount="indefinite" />
            <animate attributeName="opacity" values="0;.9;0" dur="2.4s" begin={`${i * 0.8}s`} repeatCount="indefinite" />
          </path>
        ))}
        <g style={{ transform: `rotate(${turn}deg)`, transformOrigin: '120px 52px', transition: 'transform .8s ease' }}>
          <ellipse cx="120" cy="52" rx="28" ry="11" fill="white" opacity=".9" />
          <circle cx="120" cy="52" r="11" fill={glow} />
          <path d="M112 70 L120 84 L128 70 Z" fill={glow} />
        </g>
        <rect x="102" y="144" width="36" height="16" rx="5" fill="white" />
        <circle cx="120" cy="152" r="3" fill={glow} />
      </svg>
      <figcaption className="kx-wide text-center text-base">{text}</figcaption>
    </figure>
  );
}

// Which angle of the demo figure the dial follows: joint indices a-b-c, or a lean from vertical.
const DIALS: Record<string, { name: string; joints?: [number, number, number]; lean?: [number[], number[]] }> = {
  deskstrain: { name: 'Head tilt', lean: [[1, 2], [0]] },
  crutchwise: { name: 'Body lean', lean: [[7, 8], [1, 2]] },
  babylift: { name: 'Back angle', lean: [[7, 8], [1, 2]] },
  carelift: { name: 'Back angle', lean: [[7, 8], [1, 2]] },
  spinsafe: { name: 'Back angle', lean: [[7, 8], [1, 2]] },
  bicepcurl: { name: 'Elbow angle', joints: [1, 3, 5] },
  pushup: { name: 'Elbow angle', joints: [1, 3, 5] },
  shoulderpress: { name: 'Elbow angle', joints: [1, 3, 5] },
};
const SQUAT_DIAL = { name: 'Knee angle', joints: [7, 9, 11] as [number, number, number] };

function measure(id: string, phase: number) {
  const m = move(id);
  const pose: Pose = m.a.map((p, i) => [p[0] + (m.b[i][0] - p[0]) * phase, p[1] + (m.b[i][1] - p[1]) * phase]);
  const d = DIALS[id] ?? SQUAT_DIAL;
  const mid = (list: number[]) => [0, 1].map((k) => list.reduce((n, i) => n + pose[i][k], 0) / list.length);
  if (d.lean) { const b = mid(d.lean[0]), t = mid(d.lean[1]); return Math.abs(Math.atan2(t[0] - b[0], b[1] - t[1])) * 180 / Math.PI; }
  const [a, b, c] = d.joints!.map((i) => pose[i]);
  const deg = Math.abs(Math.atan2(a[1] - b[1], a[0] - b[0]) - Math.atan2(c[1] - b[1], c[0] - b[0])) * 180 / Math.PI;
  return deg > 180 ? 360 - deg : deg;
}

/** A dial and rep curve that move in step with the figure. */
export function MotionDial({ id, glow, compact }: { id: string; glow: string; compact?: boolean }) {
  const arc = useRef<SVGPathElement>(null);
  const value = useRef<SVGTextElement>(null);
  const dot = useRef<SVGCircleElement>(null);
  const name = (DIALS[id] ?? SQUAT_DIAL).name;
  // Compact puts the curve beside the dial, so both fit under the figure on a phone.
  const x = (u: number) => (compact ? 136 + u * 214 : 10 + u * 220);
  const y = (deg: number) => (compact ? 80 - (deg / 180) * 62 : 232 - (deg / 180) * 60);
  const gauge = compact ? 'M14 62 A46 46 0 0 1 106 62' : 'M30 120 A90 90 0 0 1 210 120';
  const thick = compact ? 9 : 14;
  const curve = Array.from({ length: 61 }, (_, i) => `${i ? 'L' : 'M'}${x(i / 60)} ${y(measure(id, (1 - Math.cos((i / 60) * Math.PI * 2)) / 2))}`).join(' ');

  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    const tick = (now: number) => {
      const turn = still ? Math.PI : (now / 1000) * 1.7;
      const deg = measure(id, (1 - Math.cos(turn)) / 2);
      arc.current?.setAttribute('stroke-dasharray', `${(deg / 180) * 100} 100`);
      if (value.current) value.current.textContent = `${Math.round(deg)}°`;
      dot.current?.setAttribute('cx', String(x((turn / (Math.PI * 2)) % 1)));
      dot.current?.setAttribute('cy', String(y(deg)));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [id, compact]);

  return (
    <figure className={compact ? 'w-full' : 'w-full max-w-[320px]'}>
      <svg viewBox={compact ? '0 0 360 90' : '0 0 240 240'} className="w-full" role="img" aria-label={`${name} of the demo figure`}>
        <path d={gauge} fill="none" stroke="white" strokeOpacity=".15" strokeWidth={thick} strokeLinecap="round" />
        <path ref={arc} d={gauge} pathLength="100" fill="none" stroke={glow} strokeWidth={thick} strokeLinecap="round" />
        <text ref={value} x={compact ? 60 : 120} y={compact ? 62 : 112} textAnchor="middle" fill="white" fontSize={compact ? 25 : 44} fontWeight="900" />
        <text x={compact ? 60 : 120} y={compact ? 82 : 142} textAnchor="middle" fill="white" opacity=".75" fontSize={compact ? 12 : 14}>{name}</text>
        <path d={curve} fill="none" stroke="white" strokeOpacity=".5" strokeWidth="2" />
        <circle ref={dot} r="6" fill={glow} />
      </svg>
      {!compact && <figcaption className="text-center text-xs text-white/60">One rep of the demo figure</figcaption>}
    </figure>
  );
}

/** This week, Sunday to Saturday, lit on the days you trained. */
export function WeekDots({ sessions, glow }: { sessions: SessionResult[]; glow: string }) {
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - d.getDay() + i); return d; });
  const done = new Set(sessions.map((s) => new Date(s.startedAt).toDateString()));
  return (
    <div className="flex w-full max-w-[320px] justify-between" aria-label="Sessions this week">
      {days.map((d) => (
        <div key={d.toDateString()} className="flex flex-col items-center gap-2 text-xs text-white/65">
          <span className="h-8 w-8 rounded-full border-2 border-white/30" style={done.has(d.toDateString()) ? { backgroundColor: glow, borderColor: glow } : undefined} />
          {d.toLocaleDateString(undefined, { weekday: 'narrow' })}
        </div>
      ))}
    </div>
  );
}

/** Details below the fold: scrolling lights up the joints each check uses. */
export function Story({ module, stage, glow }: { module: Card; stage: string; glow: string }) {
  const group = module.id === 'gymguard';
  const to = group ? '/gym' : `/monitor/${module.id}`;
  const list = checks(module.id);
  const sessions = useSessions(module.id);
  const [active, setActive] = useState(-1);
  const cards = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    setActive(-1);
    const wide = window.matchMedia('(min-width: 1024px)').matches;
    const watcher = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.i));
    }, { rootMargin: wide ? '-48% 0px -48% 0px' : '-68% 0px -28% 0px' });
    cards.current.slice(0, list.length).forEach((el) => el && watcher.observe(el));
    return () => watcher.disconnect();
  }, [module.id, list.length]);

  const recent = sessions.slice(0, 10).reverse();
  const most = Math.max(1, ...recent.map((s) => s.findings.length));
  return (
    <div>
      <Tutorial module={module} stage={stage} glow={glow} />
    <div className="mx-auto max-w-5xl px-5">
      <section id="details" className="pt-10 lg:grid lg:grid-cols-2 lg:gap-10">
        <div className="sticky top-0 z-10 h-[52dvh] self-start pt-4 lg:h-dvh" style={{ backgroundColor: stage }}>
          <h2 className="kx-wide text-2xl lg:text-4xl">What it watches</h2>
          <Figure id={group ? GYM[Math.max(active, 0)] : module.id} glow={glow} flagged={list[active]?.joints} className="h-[calc(100%-3rem)] w-full" />
        </div>
        <ul className="pb-[20dvh] lg:py-[30dvh]">
          {list.map((c, i) => (
            <li key={c.label} data-i={i} ref={(el) => { cards.current[i] = el; }} className="flex min-h-[32dvh] items-center lg:min-h-[45dvh]">
              <p className={`kx-wide text-3xl transition-all duration-500 lg:text-5xl ${i === active ? 'translate-x-0 opacity-100' : 'translate-x-4 opacity-25'}`}>{c.label}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="grid items-center justify-items-center gap-8 py-16 lg:grid-cols-2">
        <div className="flex w-full flex-col items-center gap-8 lg:hidden">
          <CameraMap view={module.cameraView} glow={glow} />
        </div>
        <ol className="w-full space-y-6 lg:col-span-2 lg:grid lg:grid-cols-3 lg:gap-6 lg:space-y-0">
          {[['Place your phone', module.setupTips[0] ?? 'Keep your whole body in view.'], ['Move as usual', 'Joint angles are measured on your device. Video is never saved.'], ['See what to adjust', 'Joints to adjust glow red, with a plain explanation.']].map(([title, body], i) => (
            <li key={title} className="rounded-3xl bg-black/25 p-6">
              <span className="kx-wide text-5xl" style={{ color: glow }}>{i + 1}</span>
              <p className="kx-wide mt-3 text-xl">{title}</p>
              <p className="mt-2 text-sm text-white/75">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="pb-16">
        <h2 className="kx-wide text-2xl lg:text-4xl">Your progress</h2>
        {sessions.length === 0 ? (
          <p className="mt-4 text-white/75">No {module.name} sessions yet. Record one to see it here.</p>
        ) : (
          <>
            <p className="mt-2 text-sm text-white/70">{sessions.length} sessions, {sessions.reduce((n, s) => n + s.repCount, 0)} reps. Bars show deviations per session.</p>
            <div className="mt-4 flex h-40 items-end gap-2 rounded-3xl bg-black/25 p-4">
              {recent.map((s) => (
                <Link key={s.id} to={`/result/${s.id}`} aria-label={`Session with ${s.findings.length} deviations`} title={`${s.findings.length} deviations`}
                  className="flex-1 rounded-t-lg" style={{ height: `${6 + (s.findings.length / most) * 94}%`, backgroundColor: glow }} />
              ))}
            </div>
          </>
        )}
        <Link to={to} className="kx-wide mt-6 block rounded-full bg-white py-4 text-center text-lg" style={{ color: stage }}>{group ? 'Choose exercise' : `Start ${module.name}`}</Link>
        <p className="mt-4 text-center text-xs text-white/50">Movement feedback only. Not a medical diagnosis.</p>
      </section>
    </div>
    </div>
  );
}
