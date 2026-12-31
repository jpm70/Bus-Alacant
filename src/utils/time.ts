import { TIMETABLE } from '../data/network';

const madridParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Madrid',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

/** Fecha AAAAMMDD y segundos desde medianoche en Alicante, sea cual sea la zona del móvil. */
export function getLocalNow(date: Date): { dateKey: string; seconds: number; minutes: number } {
  const p: Record<string, string> = {};
  for (const part of madridParts.formatToParts(date)) p[part.type] = part.value;
  const seconds = Number(p.hour) * 3600 + Number(p.minute) * 60 + Number(p.second);
  return { dateKey: `${p.year}${p.month}${p.day}`, seconds, minutes: Math.floor(seconds / 60) };
}

const keyToUtc = (k: string) =>
  new Date(Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8)));

export function addDays(dateKey: string, days: number): string {
  const d = keyToUtc(dateKey);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10).replaceAll('-', '');
}

export const keyToIso = (k: string) => `${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}`;
export const isoToKey = (iso: string) => iso.replaceAll('-', '');
export const hasTimetable = (dateKey: string) => dateKey in TIMETABLE.calendar;

export const formatDateLong = (k: string) =>
  new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(
    keyToUtc(k)
  );
export const formatDateShort = (k: string) => `${k.slice(6, 8)}/${k.slice(4, 6)}/${k.slice(0, 4)}`;

export function formatTime(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ''}`;
}

/** Tiempo que falta, redondeado hacia abajo: nunca promete más del que queda. */
export function formatEta(seconds: number): string {
  if (seconds <= -60) return `Hace ${Math.floor(-seconds / 60)} min`;
  if (seconds < 60) return 'Ahora';
  return formatDuration(Math.floor(seconds / 60));
}
