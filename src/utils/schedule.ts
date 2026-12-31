import { ROUTES, Route, STOP_MAP, TIMETABLE } from '../data/network';
import { addDays, getLocalNow } from './time';

/** Un autobús concreto: su recorrido, los minutos entre paradas y la hora de salida. */
export interface Trip {
  profile: number;
  route: Route;
  offsets: number[];
  /** Minutos desde la medianoche del día de servicio. */
  start: number;
}

export interface Departure {
  trip: Trip;
  position: number;
  /** Minutos desde la medianoche del día de servicio (≥ 1440 de madrugada). */
  minutes: number;
}

export interface Upcoming extends Departure {
  id: string;
  serviceDate: string;
  secondsRemaining: number;
  /** Día del calendario en que pasa: 0 = hoy, 1 = mañana… */
  daysAhead: number;
}

/** Un bus que ya debía haber pasado puede venir con retraso: se muestra unos minutos más. */
const KEEP_PAST_SECONDS = 4 * 60;

const tripsCache = new Map<string, Trip[]>();

export function getTripsForDate(dateKey: string): Trip[] {
  const cached = tripsCache.get(dateKey);
  if (cached) return cached;
  const trips: Trip[] = [];
  for (const service of TIMETABLE.calendar[dateKey] ?? []) {
    for (const [key, starts] of Object.entries(TIMETABLE.services[service] ?? {})) {
      const profile = Number(key);
      const [route, offsets] = TIMETABLE.profiles[profile];
      for (const start of starts) trips.push({ profile, route: ROUTES[route], offsets, start });
    }
  }
  trips.sort((a, b) => a.start - b.start);
  if (tripsCache.size > 12) tripsCache.clear();
  tripsCache.set(dateKey, trips);
  return trips;
}

const departuresCache = new Map<string, Map<string, Departure[]>>();

/** Salidas de cada parada en una fecha. En el final de línea no se puede subir. */
function getDeparturesByStop(dateKey: string): Map<string, Departure[]> {
  const cached = departuresCache.get(dateKey);
  if (cached) return cached;
  const byStop = new Map<string, Departure[]>();
  for (const trip of getTripsForDate(dateKey)) {
    const { stops } = trip.route;
    for (let position = 0; position < stops.length - 1; position++) {
      const departure = { trip, position, minutes: trip.start + trip.offsets[position] };
      const list = byStop.get(stops[position]);
      if (list) list.push(departure);
      else byStop.set(stops[position], [departure]);
    }
  }
  for (const list of byStop.values()) list.sort((a, b) => a.minutes - b.minutes);
  if (departuresCache.size > 5) departuresCache.clear();
  departuresCache.set(dateKey, byStop);
  return byStop;
}

export const getDayDepartures = (stopId: string, dateKey: string): Departure[] =>
  getDeparturesByStop(dateKey).get(stopId) ?? [];

export function getUpcoming(stopId: string, now: Date, count = 12, lineId?: string): Upcoming[] {
  const { dateKey, seconds } = getLocalNow(now);
  const results: Upcoming[] = [];
  // Ayer (búhos de madrugada), hoy y mañana.
  for (const day of [-1, 0, 1]) {
    const serviceDate = addDays(dateKey, day);
    for (const departure of getDayDepartures(stopId, serviceDate)) {
      const secondsRemaining = (departure.minutes + day * 1440) * 60 - seconds;
      if (secondsRemaining <= -KEEP_PAST_SECONDS) continue;
      if (lineId && departure.trip.route.line.id !== lineId) continue;
      results.push({
        ...departure,
        id: tripId(serviceDate, departure),
        serviceDate,
        secondsRemaining,
        daysAhead: Math.floor((departure.minutes + day * 1440) / 1440),
      });
    }
  }
  return results.sort((a, b) => a.secondsRemaining - b.secondsRemaining).slice(0, count);
}

// ---------------- Un viaje concreto, para poder enlazarlo ----------------

export const tripId = (serviceDate: string, d: Departure) =>
  `${serviceDate}-${d.trip.profile}-${d.trip.start}-${d.position}`;

export function findTrip(id: string): (Departure & { serviceDate: string }) | null {
  const [serviceDate, profile, start, position] = id.split('-');
  const trip = getTripsForDate(serviceDate ?? '').find(
    (t) => t.profile === Number(profile) && t.start === Number(start)
  );
  const index = Number(position);
  if (!trip || !Number.isInteger(index) || trip.offsets[index] === undefined) return null;
  return { trip, position: index, minutes: trip.start + trip.offsets[index], serviceDate };
}

// ---------------- Resumen por línea ----------------

export interface RouteSummary {
  route: Route;
  trips: number;
  first: number;
  last: number;
  /** Minutos entre buses (mediana) desde la cabecera; null si hay muy pocos. */
  headway: number | null;
}

/** Recorridos de una línea en una fecha, del más habitual al menos. */
export function getRouteSummaries(lineId: string, dateKey: string): RouteSummary[] {
  const byRoute = new Map<Route, number[]>();
  for (const { route, start } of getTripsForDate(dateKey)) {
    if (route.line.id !== lineId) continue;
    const list = byRoute.get(route);
    if (list) list.push(start);
    else byRoute.set(route, [start]);
  }
  return [...byRoute]
    .map(([route, starts]) => {
      const gaps = starts.slice(1).map((s, i) => s - starts[i]).sort((a, b) => a - b);
      return {
        route,
        trips: starts.length,
        first: starts[0],
        last: starts[starts.length - 1],
        headway: gaps.length >= 4 ? gaps[Math.floor(gaps.length / 2)] : null,
      };
    })
    .sort((a, b) => b.trips - a.trips);
}

// ---------------- Búsqueda de paradas ----------------

export const normalizeText = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Cómo busca la gente lo que el horario abrevia o escribe en valenciano. */
const SYNONYMS: Array<[RegExp, string]> = [
  [/\bo espla\b/, 'oscar espla'],
  [/\bc p\b/, 'colegio'],
  [/\bies\b/, 'instituto'],
  [/\bc salud\b/, 'centro de salud ambulatorio'],
  [/\bc c\b/, 'centro comercial'],
  [/\bc social\b/, 'centro social'],
  [/\bdenia\b/, 'avenida de denia'],
  [/\bpl\b/, 'plaza'],
  [/\bhospital sant joan\b/, 'hospital san juan'],
  [/\bhospital (alonso|gran via|pintor baeza)\b/, 'hospital general doctor balmis'],
  [/\bestacion (o espla|oscar espla|maisonnave|salamanca|aguilera|avenida)\b/, 'renfe tren ave'],
  [/\bcastillo santa barbara\b/, 'castillo de santa barbara'],
];

const searchIndex = [...STOP_MAP.values()].map((stop) => {
  const name = normalizeText(stop.name);
  const extra = SYNONYMS.filter(([re]) => re.test(name)).map(([, words]) => words);
  return { stop, name, words: `${name} ${extra.join(' ')}`.split(' ') };
});

export function searchStops(query: string, limit = 30) {
  const q = normalizeText(query);
  if (!q) return [];
  if (/^\d{3,}$/.test(q)) {
    const byNumber = searchIndex.filter((e) => e.stop.id.startsWith(q));
    if (byNumber.length) return byNumber.slice(0, limit).map((e) => e.stop);
  }
  const tokens = q.split(' ');
  return searchIndex
    .filter((e) => tokens.every((t) => e.words.some((w) => w.startsWith(t))))
    .map((e) => ({ e, score: e.name === q ? 0 : e.name.startsWith(q) ? 1 : 2 }))
    .sort(
      (a, b) =>
        a.score - b.score ||
        b.e.stop.lines.length - a.e.stop.lines.length ||
        a.e.name.localeCompare(b.e.name)
    )
    .slice(0, limit)
    .map(({ e }) => e.stop);
}
