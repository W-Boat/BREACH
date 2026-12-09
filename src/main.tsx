import { lazy, Suspense } from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const MechanicsLab = lazy(() => import('./components/MechanicsLab').then(module => ({ default: module.MechanicsLab })));
const debug = new URLSearchParams(window.location.search).has('debug');
createRoot(document.getElementById('root')!).render(debug ? (
  <Suspense fallback={<div role="status" className="grid min-h-dvh place-items-center text-sm font-bold">正在打开调试工作台…</div>}>
    <MechanicsLab />
  </Suspense>
) : <App />);
