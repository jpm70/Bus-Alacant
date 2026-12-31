import { useSyncExternalStore } from 'react';
import { STOP_MAP } from '../data/network';

export type Theme = 'auto' | 'light' | 'dark';
/** Un extremo del viaje: la ubicación del móvil o una parada. */
export type Place = 'gps' | string | null;

interface Saved {
  favorites: string[];
  recents: string[];
  theme: Theme;
  hideInstall: boolean;
}

interface State extends Saved {
  from: Place;
  to: Place;
  /** null = salir ahora */
  when: { date: string; time: string } | null;
}

const KEY = 'bus-alacant:v1';

export function parseSaved(raw: string | null): Saved {
  let data: Partial<Saved> | null = null;
  try {
    data = JSON.parse(raw ?? 'null');
  } catch {
    // Datos dañados: se empieza de cero.
  }
  const ids = (v: unknown) =>
    Array.isArray(v) ? [...new Set(v.filter((id): id is string => STOP_MAP.has(id)))] : [];
  return {
    favorites: ids(data?.favorites),
    recents: ids(data?.recents).slice(0, 5),
    theme: data?.theme === 'light' || data?.theme === 'dark' ? data.theme : 'auto',
    hideInstall: data?.hideInstall === true,
  };
}

function read(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

let state: State = { ...parseSaved(read()), from: 'gps', to: null, when: null };
const listeners = new Set<() => void>();

export function update(patch: Partial<State>) {
  state = { ...state, ...patch };
  const { favorites, recents, theme, hideInstall } = state;
  try {
    localStorage.setItem(KEY, JSON.stringify({ favorites, recents, theme, hideInstall }));
  } catch {
    // Modo privado o sin espacio: funciona igual, sin recordar.
  }
  listeners.forEach((l) => l());
}

// Otra pestaña ha cambiado los favoritos.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    state = { ...state, ...parseSaved(e.newValue) };
    listeners.forEach((l) => l());
  });
}

export const getState = () => state;

export function useStore(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state
  );
}

export const toggleFavorite = (id: string) =>
  update({
    favorites: state.favorites.includes(id)
      ? state.favorites.filter((f) => f !== id)
      : [...state.favorites, id],
  });

export const addRecent = (id: string) =>
  update({ recents: [id, ...state.recents.filter((r) => r !== id)].slice(0, 5) });
