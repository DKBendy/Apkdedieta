import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { isRunningInCapacitorNative } from './utils/notifications';

if (
  'serviceWorker' in navigator &&
  window.location.protocol.startsWith('http') &&
  !isRunningInCapacitorNative()
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(<App />);
