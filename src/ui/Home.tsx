import { Link } from 'react-router-dom';
import { modules } from '../modules';
import Screen from './Screen';

export default function Home() {
  return (
    <Screen title="Kinetix">
      <ul className="grid grid-cols-2 gap-3">
        {Object.values(modules).map((m) => (
          <li key={m.id}>
            <Link to={`/monitor/${m.id}`} className="block h-full rounded-xl bg-slate-800 p-4 active:bg-slate-700">
              <p className="font-semibold">{m.name}</p>
              <p className="text-xs text-slate-400">{m.description}</p>
            </Link>
          </li>
        ))}
      </ul>
    </Screen>
  );
}
