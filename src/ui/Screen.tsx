import type { ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { HistoryIcon, HomeIcon } from './NavIcons';
import { tone } from './theme';

const tab = ({ isActive }: { isActive: boolean }) => `group flex flex-1 items-center justify-center gap-2 rounded-full py-3 text-sm font-bold transition duration-300 active:scale-95 ${isActive ? 'bg-white text-slate-900 shadow-lg' : 'text-white/75 hover:bg-white/10 hover:text-white'}`;

// docked puts Home and History at the end of the page, so they never float over the camera.
export default function Screen({ title, back, module, docked, children }: { title: string; back?: boolean; module?: string; docked?: boolean; children: ReactNode }) {
  const navigate = useNavigate();
  const glow = tone(module)[1];
  return (
    <main className="kx min-h-dvh text-white" style={{ backgroundColor: tone(module)[0] }}>
      <div className={`mx-auto max-w-[480px] lg:max-w-6xl px-4 pt-[calc(1rem+env(safe-area-inset-top))] ${docked ? 'pb-4' : 'pb-[calc(6rem+env(safe-area-inset-bottom))]'}`}>
        <header className="mb-4 flex items-center gap-3">
          {back && <button aria-label="Back" onClick={() => navigate(-1)} className="h-11 w-11 shrink-0 rounded-full bg-white/15 text-xl">‹</button>}
          <h1 className="kx-wide text-2xl">{title}</h1>
        </header>
        {children}
        <p className="mt-4 text-center text-xs text-white/50">Movement feedback only. Not a medical diagnosis.</p>
      </div>
      <nav className={`flex max-w-[448px] gap-1 rounded-full border border-white/20 bg-black/40 p-1.5 shadow-2xl shadow-black/40 backdrop-blur-xl ${docked ? 'mx-4 mb-[calc(0.75rem+env(safe-area-inset-bottom))] min-[480px]:mx-auto' : 'fixed inset-x-4 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] mx-auto'}`}>
        <NavLink to="/" end className={tab}>
          {({ isActive }) => (<><span style={{ color: isActive ? tone(module)[0] : glow }}><HomeIcon /></span><span className="kx-wide text-sm">Home</span></>)}
        </NavLink>
        <NavLink to="/history" className={tab}>
          {({ isActive }) => (<><span style={{ color: isActive ? tone(module)[0] : glow }}><HistoryIcon /></span><span className="kx-wide text-sm">History</span></>)}
        </NavLink>
      </nav>
    </main>
  );
}
