import timetable from './timetable.json';

/** Generado desde el GTFS oficial por scripts/update-timetable.mjs. No editar a mano. */
export interface Timetable {
  /** Fecha (AAAAMMDD) en que se descargó el horario. */
  checkedAt: string;
  validFrom: string;
  validTo: string;
  /** Días con horario de domingos y festivos. */
  holidays: string[];
  lines: Array<{ id: string; name: string; color: string }>;
  /** número de parada -> [nombre, latitud, longitud] */
  stops: Record<string, [string, number, number]>;
  /** [índice de línea, destino, paradas] */
  routes: Array<[number, string, string[]]>;
  /** [índice de recorrido, minutos desde la salida en cada parada] */
  profiles: Array<[number, number[]]>;
  /** servicio -> índice de perfil -> minutos de salida desde medianoche */
  services: Record<string, Record<string, number[]>>;
  /** fecha -> servicios que circulan */
  calendar: Record<string, string[]>;
}

export const TIMETABLE = timetable as unknown as Timetable;

export interface Line {
  id: string;
  name: string;
  color: string;
  text: string;
  /** Línea búho o servicio especial, para agrupar la lista. */
  group: 'diaria' | 'nocturna' | 'especial';
  routes: Route[];
}

export interface Route {
  index: number;
  line: Line;
  headsign: string;
  stops: string[];
}

export interface Stop {
  id: string;
  name: string;
  lat: number;
  lng: number;
  /** Recorridos en los que se puede subir aquí (no cuenta el final de línea). */
  boardings: Array<{ route: Route; position: number }>;
  lines: Line[];
  /** Destinos a los que se va desde aquí; distingue las dos aceras de una misma calle. */
  headsigns: string[];
}

/** Texto blanco o negro según el que mejor contraste sobre el color de la línea (WCAG). */
export function readableText(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (luminance + 0.05) >= (luminance + 0.05) / 0.05 ? '#FFFFFF' : '#000000';
}

const SPECIAL = new Set(['ESP', 'TURI']);

const allLines: Line[] = TIMETABLE.lines.map((l) => ({
  ...l,
  text: readableText(l.color),
  group: SPECIAL.has(l.id) ? 'especial' : l.id.endsWith('N') ? 'nocturna' : 'diaria',
  routes: [],
}));

export const ROUTES: Route[] = TIMETABLE.routes.map(([line, headsign, stops], index) => ({
  index,
  line: allLines[line],
  headsign,
  stops,
}));
for (const route of ROUTES) route.line.routes.push(route);

export const LINES = allLines
  .filter((l) => l.routes.length > 0)
  .sort((a, b) => a.id.localeCompare(b.id, 'es', { numeric: true }));
export const LINE_MAP = new Map(LINES.map((l) => [l.id, l]));

export const STOPS: Stop[] = Object.entries(TIMETABLE.stops).map(([id, [name, lat, lng]]) => ({
  id,
  name,
  lat,
  lng,
  boardings: [],
  lines: [],
  headsigns: [],
}));
export const STOP_MAP = new Map(STOPS.map((s) => [s.id, s]));

for (const route of ROUTES) {
  route.stops.forEach((id, position) => {
    const stop = STOP_MAP.get(id)!;
    if (!stop.lines.includes(route.line)) stop.lines.push(route.line);
    if (position === route.stops.length - 1) return;
    stop.boardings.push({ route, position });
    if (!stop.headsigns.includes(route.headsign)) stop.headsigns.push(route.headsign);
  });
}
for (const stop of STOPS) stop.lines.sort((a, b) => LINES.indexOf(a) - LINES.indexOf(b));

export const stopName = (id: string) => STOP_MAP.get(id)?.name ?? id;
