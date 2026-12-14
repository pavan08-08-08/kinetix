import { modules } from '../modules';

export default function Home() {
  return (
    <main className="min-h-dvh bg-slate-950 p-4 text-white">
      <h1 className="text-2xl font-bold">Kinetix</h1>
      <p className="mb-4 text-sm text-slate-400">Movement feedback, not a medical diagnosis.</p>
      <ul className="grid grid-cols-2 gap-3">
        {Object.values(modules).map((m) => (
          <li key={m.id} className="rounded-xl bg-slate-800 p-4">
            <p className="font-semibold">{m.name}</p>
            <p className="text-xs text-slate-400">{m.description}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
