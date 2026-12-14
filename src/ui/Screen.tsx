import type { ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { tone } from './theme';

const tab = ({ isActive }: { isActive: boolean }) => `flex-1 rounded-full py-3 text-center text-sm font-bold ${isActive ? 'bg-white text-slate-900' : 'text-white/70'}`;

export default function Screen({ title, back, module, children }: { title: string; back?: boolean; module?: string; children: ReactNode }) {
  const navigate = useNavigate();
  return (
    <main className="kx min-h-dvh text-white" style={{ backgroundColor: tone(module)[0] }}>
      <div className="mx-auto max-w-[480px] lg:max-w-6xl px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))]">
        <header className="mb-4 flex items-center gap-3">
          {back && <button aria-label="Back" onClick={() => navigate(-1)} className="h-11 w-11 shrink-0 rounded-full bg-white/15 text-xl">‹</button>}
          <h1 className="kx-wide text-2xl">{title}</h1>
        </header>
        {children}
        <p className="mt-4 text-center text-xs text-white/50">Movement feedback only. Not a medical diagnosis.</p>
      </div>
      <nav className="fixed inset-x-4 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] mx-auto flex max-w-[448px] gap-1 rounded-full bg-black/45 p-1 backdrop-blur">
        <NavLink to="/" end className={tab}>Home</NavLink>
        <NavLink to="/history" className={tab}>History</NavLink>
      </nav>
    </main>
  );
}
