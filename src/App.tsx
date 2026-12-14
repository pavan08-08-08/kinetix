import { Route, Routes } from 'react-router-dom';
import Gym from './ui/Gym';
import History from './ui/History';
import Home from './ui/Home';
import LiveMonitor from './ui/LiveMonitor';
import Result from './ui/Result';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/gym" element={<Gym />} />
      <Route path="/monitor/:id" element={<LiveMonitor />} />
      <Route path="/result/:id" element={<Result />} />
      <Route path="/history" element={<History />} />
    </Routes>
  );
}
