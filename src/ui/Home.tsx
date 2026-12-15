import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { modules } from '../modules';
import Figure from './Figure';
import { GYM, GYMGUARD, type Card } from './labels';
import { HistoryIcon } from './NavIcons';
import { CameraMap, MotionDial, Story, useSessions, WeekDots } from './Panels';
import { tone } from './theme';

let remembered = 0;

export default function Home() {
  const all: Card[] = [GYMGUARD, ...Object.values(modules).filter((m) => !GYM.includes(m.id))];
  const [index, setIndex] = useState(Math.min(remembered, all.length - 1));
  const rail = useRef<HTMLDivElement>(null);
  const swipe = useRef<number | null>(null);
  const module = all[index];
  const sessions = useSessions(module.id);
  const week = useSessions('all');
  const [stage, glow] = tone(module.id);
  const name = module.name;
  const preview = module.description.includes('(Preview)');
  const description = module.description.replace('(Preview)', '').replace(/ ?Not a medical tool\./, '');

  const go = (next: number) => setIndex((next + all.length) % all.length);
  useEffect(() => {
    remembered = index;
    const el = rail.current?.children[index] as HTMLElement | undefined;
    if (el && rail.current) rail.current.scrollTo({ left: el.offsetLeft - rail.current.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' });
  }, [index]);

  function release(e: PointerEvent) {
    if (swipe.current === null) return;
    const moved = e.clientX - swipe.current;
    swipe.current = null;
    if (Math.abs(moved) > 40) go(index + (moved < 0 ? 1 : -1));
  }

  // The longest word decides how large the backdrop lettering can be.
  const words = name.replace(/([a-z])([A-Z][a-z])/g, '$1 $2').split(/[ -]/);
  const scale = Math.min(21, 96 / Math.max(...words.map((w) => w.length)));

  return (
    <main className="kx min-h-dvh text-white" style={{ backgroundColor: stage }}>
      <div className="mx-auto grid h-dvh w-full overflow-hidden max-w-[1400px] grid-cols-1 grid-rows-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-8 lg:px-8">
      <aside className="hidden flex-col items-center justify-center lg:flex">
        <CameraMap view={module.cameraView} glow={glow} />
      </aside>
      <div className="mx-auto flex h-full min-h-0 w-full max-w-[480px] flex-col pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
        <header className="z-10 flex items-center justify-between px-5 pt-4">
          <p className="kx-wide text-lg">Kinetix</p>
          <Link to="/history" className="flex items-center gap-2 rounded-full border border-white/25 bg-white/10 py-1.5 pl-1.5 pr-4 shadow-lg shadow-black/20 backdrop-blur-xl transition duration-300 hover:bg-white/20 active:scale-95">
            <span className="flex h-8 w-8 items-center justify-center rounded-full" style={{ backgroundColor: glow, color: stage }}><HistoryIcon /></span>
            <span className="kx-wide text-sm">History</span>
          </Link>
        </header>

        <section className="relative min-h-0 flex-1 touch-pan-y select-none" onPointerDown={(e) => { swipe.current = e.clientX; }} onPointerUp={release}>
          <div aria-hidden className="kx-wide pointer-events-none absolute inset-x-0 top-[6%] px-3 text-center uppercase opacity-[0.17]" style={{ fontSize: `min(${scale}vw, ${scale * 4.8}px)` }}>
            {words.map((w) => <div key={w}>{w}</div>)}
          </div>
          <Figure id={module.id} glow={glow} className="absolute inset-0 h-full w-full" />
          <button aria-label="Previous movement" onClick={() => go(index - 1)} className="absolute bottom-2 left-4 h-11 w-11 rounded-full bg-white/10 text-xl">‹</button>
          <button aria-label="Next movement" onClick={() => go(index + 1)} className="absolute bottom-2 right-4 h-11 w-11 rounded-full bg-white/10 text-xl">›</button>
        </section>

        <div className="shrink-0 px-5 py-1 lg:hidden">
          <MotionDial id={module.id} glow={glow} compact />
        </div>

        <section className="px-5" aria-live="polite">
          <h1 className="kx-wide text-3xl">{name}</h1>
          <p className="mt-2 line-clamp-2 min-h-10 text-sm text-white/80">{preview && <b style={{ color: glow }}>Preview. </b>}{description}</p>
          <Link to={module.id === 'gymguard' ? '/gym' : `/monitor/${module.id}`} className="kx-wide mt-3 block rounded-full bg-white py-4 text-center text-lg" style={{ color: stage }}>{module.id === 'gymguard' ? 'Choose exercise' : 'Start moving'}</Link>
        </section>

        <div ref={rail} className="kx-rail relative mt-3 flex shrink-0 gap-2 overflow-x-auto px-5 pb-1">
          {all.map((m, i) => (
            <button key={m.id} onClick={() => setIndex(i)} aria-pressed={i === index}
              className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${i === index ? 'bg-white/20' : 'text-white/60'}`}>
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: tone(m.id)[1] }} />{m.name}
            </button>
          ))}
        </div>
        <button onClick={() => document.getElementById('details')?.scrollIntoView({ behavior: 'smooth' })} className="shrink-0 pb-2 pt-1 text-center text-xs font-semibold text-white/70">Scroll for details ⌄</button>
      </div>
      <aside className="hidden flex-col items-center justify-center gap-10 lg:flex">
        <MotionDial id={module.id} glow={glow} />
        <WeekDots sessions={week} glow={glow} />
      </aside>
      </div>
      <Story module={module} stage={stage} glow={glow} />
    </main>
  );
}
