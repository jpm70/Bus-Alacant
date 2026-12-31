import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Point } from './geo';

// ---------------- Navegación con #/…: el botón atrás de Android y el gesto de iPhone funcionan ----

const scrolls = new Map<number, number>();
let entry = 0;
let last = 0;
let hash = '';
const listeners = new Set<() => void>();

function onHashChange() {
  const known = (history.state as { n?: number } | null)?.n;
  if (known === undefined) {
    entry = ++last;
    history.replaceState({ n: entry }, '');
  } else {
    entry = known;
  }
  hash = location.hash;
  listeners.forEach((l) => l());
  const y = known === undefined ? 0 : (scrolls.get(entry) ?? 0);
  requestAnimationFrame(() => window.scrollTo(0, y));
}

if (typeof window !== 'undefined') {
  history.scrollRestoration = 'manual';
  const n = (history.state as { n?: number } | null)?.n;
  // Al recargar se conserva la posición en el historial.
  entry = last = n ?? 0;
  history.replaceState({ n: entry }, '');
  hash = location.hash;
  window.addEventListener('hashchange', onHashChange);
  window.addEventListener('scroll', () => scrolls.set(entry, window.scrollY), { passive: true });
}

export function useRoute(): string[] {
  const current = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => hash
  );
  return current
    .replace(/^#\/?/, '')
    .split('/')
    .filter(Boolean)
    .map((part) => {
      try {
        return decodeURIComponent(part);
      } catch {
        return part;
      }
    });
}

/** Vuelve atrás o, si se ha entrado por un enlace directo, a la pantalla indicada. */
export function goBack(fallback: string) {
  if (entry > 0) history.back();
  else location.replace(fallback);
}

// ---------------- Reloj ----------------

export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => document.visibilityState === 'visible' && setNow(new Date());
    const id = window.setInterval(tick, 5000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return now;
}

export function useOnline(): boolean {
  return useSyncExternalStore(
    (l) => {
      window.addEventListener('online', l);
      window.addEventListener('offline', l);
      return () => {
        window.removeEventListener('online', l);
        window.removeEventListener('offline', l);
      };
    },
    () => navigator.onLine
  );
}

// ---------------- Ubicación: solo en el móvil, y solo si se pide ----------------

export interface Location {
  status: 'idle' | 'loading' | 'ready' | 'error';
  point: Point | null;
  accuracy: number;
  error: string;
}

let place: Location = { status: 'idle', point: null, accuracy: 0, error: '' };
let locatedAt = 0;
const placeListeners = new Set<() => void>();
const setPlace = (patch: Partial<Location>) => {
  place = { ...place, ...patch };
  placeListeners.forEach((l) => l());
};

export function locate() {
  if (place.status === 'loading') return;
  if (!('geolocation' in navigator)) {
    setPlace({ status: 'error', error: 'Este navegador no permite usar la ubicación.' });
    return;
  }
  setPlace({ status: 'loading', error: '' });
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      locatedAt = Date.now();
      setPlace({
        status: 'ready',
        point: { lat: coords.latitude, lng: coords.longitude },
        accuracy: coords.accuracy,
      });
    },
    (e) =>
      setPlace({
        status: 'error',
        error:
          e.code === e.PERMISSION_DENIED
            ? 'No hay permiso para usar la ubicación. Puedes activarlo en los ajustes del navegador o buscar la parada por su nombre.'
            : 'No se ha podido obtener la ubicación. Prueba otra vez o busca la parada por su nombre.',
      }),
    { enableHighAccuracy: true, timeout: 12_000, maximumAge: 20_000 }
  );
}

/** Si ya se dio permiso, se localiza al abrir y al volver a la app. */
export function useAutoLocate() {
  useEffect(() => {
    const refresh = async () => {
      if (document.visibilityState !== 'visible' || Date.now() - locatedAt < 60_000) return;
      try {
        const permission = await navigator.permissions.query({ name: 'geolocation' });
        if (permission.state === 'granted') locate();
      } catch {
        // Navegador sin esta consulta: se espera a que se pulse el botón.
      }
    };
    void refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);
}

export function useLocation(): Location {
  return useSyncExternalStore(
    (l) => {
      placeListeners.add(l);
      return () => placeListeners.delete(l);
    },
    () => place
  );
}

// ---------------- Instalación ----------------

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}

let installEvent: InstallEvent | null = null;
const installListeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEvent = e as InstallEvent;
    installListeners.forEach((l) => l());
  });
  window.addEventListener('appinstalled', () => {
    installEvent = null;
    installListeners.forEach((l) => l());
  });
}

export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as unknown as { standalone?: boolean }).standalone === true;

/** Los iPad recientes se presentan como un Mac con pantalla táctil. */
export const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1);

export function useInstall() {
  const event = useSyncExternalStore(
    (l) => {
      installListeners.add(l);
      return () => installListeners.delete(l);
    },
    () => installEvent
  );
  return {
    canPrompt: event !== null,
    prompt: async () => {
      if (!event) return;
      await event.prompt();
      await event.userChoice;
      installEvent = null;
      installListeners.forEach((l) => l());
    },
  };
}
