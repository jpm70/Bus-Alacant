import '@fontsource-variable/plus-jakarta-sans';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './index.css';

registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    // Instalada, la app puede pasar días abierta en segundo plano: al volver se busca horario nuevo.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && navigator.onLine) registration?.update().catch(() => {});
    });
  },
});

createRoot(document.getElementById('root')!).render(<App />);
