import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

window.addEventListener('vite:preloadError', () => {
  const key = 'finca_preload_reloaded';
  if (!sessionStorage.getItem(key)) {
    sessionStorage.setItem(key, '1');
    window.location.reload();
  }
});

if ('serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (registration && navigator.onLine) {
        void fetch('/', {cache: 'no-cache'}).catch(() => {});
      }
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
