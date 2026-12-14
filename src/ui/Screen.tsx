import type { ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';

const tab = ({ isActive }: { isActive: boolean }) => `flex-1 py-4 text-center text-sm font-semibold ${isActive ? 'text-sky-400' : 'text-slate-400'}`;

export default function Screen({ title, back, children }: { title: string; back?: boolean; children: ReactNode }) {
  const navigate = useNavigate();
  return (
    <main className="min-h-dvh bg-slate-950 px-4 pb-[calc(5rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))] text-white">
      <header className="mb-3 flex items-center gap-3">
        {back && <button aria-label="Back" onClick={() => navigate(-1)} className="rounded-lg bg-slate-800 px-3 py-2">←</button>}
        <h1 className="text-2xl font-bold">{title}</h1>
      </header>
      {children}
      <p className="mt-4 text-center text-xs text-slate-500">Movement feedback only. Not a medical diagnosis.</p>
      <nav className="fixed inset-x-0 bottom-0 flex border-t border-slate-800 bg-slate-900 pb-[env(safe-area-inset-bottom)]">
        <NavLink to="/" end className={tab}>Home</NavLink>
        <NavLink to="/history" className={tab}>History</NavLink>
      </nav>
    </main>
  );
}
