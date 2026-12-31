// Convierte el GTFS oficial del autobús urbano de Alicante en src/data/timetable.json.
// Uso: node scripts/update-timetable.mjs [ruta-a-un-zip-local]
// Si algo no cuadra termina con error y NO toca el fichero existente.
//
// Lo publica el operador (Vectalia, UTE MIA) en el Punto de Acceso Nacional del Ministerio de
// Transportes (fichero 1607), que exige clave. MobilityData lo copia cada día sin modificarlo.
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { correctCalendar } from './corrections.mjs';

const FEED_URL = 'https://files.mobilitydatabase.org/mdb-2822/latest.zip';
const AGENCY = 'UTE MIA';
const OUT = new URL('../src/data/timetable.json', import.meta.url);
/** Líneas diarias: si falta alguna, el fichero no es de fiar. */
const CORE_LINES = ['01', '02', '03', '04', '05', '06', '08', '09', '10', '12', '13', '14', '22'];

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function unzip(buf) {
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  check(eocd >= 0, 'La descarga no es un ZIP válido');
  const files = {};
  let p = buf.readUInt32LE(eocd + 16);
  for (let i = buf.readUInt16LE(eocd + 10); i > 0; i--) {
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + size);
    files[name] = (method === 8 ? inflateRawSync(data) : data).toString('utf8');
    p += 46 + nameLen + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
  }
  return files;
}

function parseCsv(text, name) {
  check(text, `Falta ${name} en el GTFS`);
  const split = (line) =>
    line.includes('"')
      ? (line.match(/("([^"]|"")*"|[^,]*)(,|$)/g) ?? []).map((c) =>
          c.replace(/,$/, '').trim().replace(/^"|"$/g, '').replace(/""/g, '"')
        )
      : line.split(',').map((c) => c.trim());
  const [head, ...rows] = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  const keys = split(head);
  return rows.map((r) => {
    const cells = split(r);
    return Object.fromEntries(keys.map((k, i) => [k, cells[i] ?? '']));
  });
}

const toSeconds = (t) => {
  const m = /^(\d{1,2}):([0-5]\d):([0-5]\d)$/.exec(t);
  check(m, `Hora no válida: «${t}»`);
  return +m[1] * 3600 + +m[2] * 60 + +m[3];
};
const dayKey = (d) => d.toISOString().slice(0, 10).replaceAll('-', '');
const keyToUtc = (k) => new Date(Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8)));
const shift = (k, days) => {
  const d = keyToUtc(k);
  d.setUTCDate(d.getUTCDate() + days);
  return dayKey(d);
};
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' })
  .format(new Date())
  .replaceAll('-', '');

// ---------------- Nombres: vienen en mayúsculas ----------------

const KEEP_UPPER = new Set([
  'TRAM', 'IES', 'PAU', 'EUIPO', 'ONCE', 'ITV', 'CFPA', 'UNICEF', 'NASA', 'MARQ',
  'II', 'III', 'XII', 'XXIII', 'P1', 'P9', '8A',
]);
const KEEP_LOWER = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'a', 'por']);
const FIXES = [
  [/\bVia\b/g, 'Vía'],
  [/\bSanta Barbara\b/g, 'Santa Bárbara'],
  [/\bSan Agustin\b/g, 'San Agustín'],
  [/\bOscar\b/g, 'Óscar'],
  [/\bEspla\b/g, 'Esplá'],
  [/\bAsis\b/g, 'Asís'],
  [/\bGomez\b/g, 'Gómez'],
  [/\bPerez\b/g, 'Pérez'],
  [/\bAv\.(?=\S)/g, 'Av. '],
];

function titleCase(raw) {
  // Se respeta lo que ya venga en minúsculas («Directo», «Por»).
  let atStart = true;
  let out = raw.replace(/[\p{L}\p{N}]+/gu, (word, at) => {
    const before = raw.slice(0, at);
    const start = atStart || /[-(]\s*$/.test(before);
    const afterAbbr = /\.\s*$/.test(before); // «C.P. El Faro», pero «C. de la Luz»
    atStart = false;
    if (KEEP_UPPER.has(word)) return word;
    if (word === 'Y' && !start) return 'y';
    if (word.length === 1) return /[LD]/.test(word) && raw[at + 1] === "'" ? word.toLowerCase() : word;
    const lower = word.toLowerCase();
    if (!start && KEEP_LOWER.has(lower) && !(afterAbbr && /^(el|la|las|los)$/.test(lower))) return lower;
    return lower[0].toUpperCase() + lower.slice(1);
  });
  for (const [from, to] of FIXES) out = out.replace(from, to);
  return out.replace(/\s+/g, ' ').trim();
}

// ---------------- Lectura ----------------

async function loadFeed() {
  if (process.argv[2]) return readFileSync(process.argv[2]);
  const res = await fetch(FEED_URL, { signal: AbortSignal.timeout(60_000) });
  check(res.ok, `La descarga respondió ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

const files = unzip(await loadFeed());
const csv = (n) => parseCsv(files[`${n}.txt`], `${n}.txt`);

check(csv('agency').some((a) => a.agency_name === AGENCY), `El GTFS no es de ${AGENCY}`);
check(!files['frequencies.txt'], 'El GTFS usa frecuencias: el importador no las contempla');

const lines = csv('routes').map((r) => ({
  id: r.route_short_name,
  name: titleCase(r.route_long_name),
  color: `#${r.route_color || '475569'}`,
}));
const lineIndex = new Map(csv('routes').map((r, i) => [r.route_id, i]));
check(new Set(lines.map((l) => l.id)).size === lines.length, 'Hay dos líneas con el mismo número');
for (const l of lines) {
  check(/^[\w-]+$/.test(l.id) && /^#[0-9A-Fa-f]{6}$/.test(l.color), `Línea no válida: ${l.id}`);
}

const allStops = new Map();
for (const s of csv('stops')) {
  const lat = Number(Number(s.stop_lat).toFixed(5));
  const lng = Number(Number(s.stop_lon).toFixed(5));
  check(lat > 38.2 && lat < 38.6 && lng > -0.8 && lng < -0.2, `Parada fuera de Alicante: ${s.stop_id}`);
  allStops.set(s.stop_id, [titleCase(s.stop_name), lat, lng]);
}

// Calendario: fecha -> servicios activos (base semanal, si la hay, y excepciones).
const active = new Map();
const setDay = (date, service, on) => {
  if (!active.has(date)) active.set(date, new Set());
  if (on) active.get(date).add(service);
  else active.get(date).delete(service);
};
const WEEK = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
for (const c of files['calendar.txt'] ? csv('calendar') : []) {
  for (let d = c.start_date; d <= c.end_date; d = shift(d, 1)) {
    if (c[WEEK[keyToUtc(d).getUTCDay()]] === '1') setDay(d, c.service_id, true);
  }
}
for (const c of files['calendar_dates.txt'] ? csv('calendar_dates') : []) {
  setDay(c.date, c.service_id, c.exception_type === '1');
}

const byTrip = new Map();
for (const s of csv('stop_times')) {
  if (!byTrip.has(s.trip_id)) byTrip.set(s.trip_id, []);
  byTrip.get(s.trip_id).push([Number(s.stop_sequence), s.stop_id, toSeconds(s.departure_time)]);
}

// ---------------- Conversión ----------------
// routes   = [línea, destino, paradas]        un recorrido concreto
// profiles = [recorrido, minutos desde la salida]
// services = servicio -> perfil -> minutos de salida desde medianoche

const calendar = {};
// Desde ayer: los búhos de madrugada pertenecen al día anterior.
for (const [date, set] of [...active].sort(([a], [b]) => (a < b ? -1 : 1))) {
  if (date >= shift(today, -1) && set.size) calendar[date] = [...set].sort();
}
const usedServices = new Set(Object.values(calendar).flat());

const routes = [];
const routeIndex = new Map();
const profiles = [];
const profileIndex = new Map();
const services = {};
const serviceLine = new Map();

function indexOf(map, list, value) {
  const key = JSON.stringify(value);
  if (!map.has(key)) {
    map.set(key, list.length);
    list.push(value);
  }
  return map.get(key);
}

for (const t of csv('trips')) {
  if (!usedServices.has(t.service_id)) continue;
  check(lineIndex.has(t.route_id), `Línea desconocida: ${t.route_id}`);
  const rows = (byTrip.get(t.trip_id) ?? []).sort((a, b) => a[0] - b[0]);
  check(rows.length > 1, `Viaje sin paradas: ${t.trip_id}`);
  for (let i = 0; i < rows.length; i++) {
    check(allStops.has(rows[i][1]), `Parada desconocida: ${rows[i][1]}`);
    check(i === 0 || rows[i][2] >= rows[i - 1][2], `Horas desordenadas: ${t.trip_id}`);
  }
  // Se quitan los segundos hacia abajo: mejor llegar antes a la parada que tarde.
  const minutes = rows.map((r) => Math.floor(r[2] / 60));
  // Algunos rótulos repiten al final el número de la línea («AVDA. DENIA (JESUITAS) 11»).
  const headsign = titleCase(t.trip_headsign.replace(/\s+\d+H?$/, '')) || allStops.get(rows.at(-1)[1])[0];
  const route = indexOf(routeIndex, routes, [lineIndex.get(t.route_id), headsign, rows.map((r) => r[1])]);
  const profile = indexOf(profileIndex, profiles, [route, minutes.map((m) => m - minutes[0])]);
  const line = lines[lineIndex.get(t.route_id)].id;
  check((serviceLine.get(t.service_id) ?? line) === line, `El servicio ${t.service_id} mezcla líneas`);
  serviceLine.set(t.service_id, line);
  ((services[t.service_id] ??= {})[profile] ??= []).push(minutes[0]);
}
for (const s of Object.values(services)) for (const k of Object.keys(s)) s[k].sort((a, b) => a - b);

const holidays = correctCalendar({ calendar, services, lineOf: (id) => serviceLine.get(id), shift });
const inUse = new Set(Object.values(calendar).flat());
for (const id of Object.keys(services)) if (!inUse.has(id)) delete services[id];

// Se quitan perfiles, recorridos y paradas que se han quedado sin ningún viaje.
const keptProfiles = [...new Set(Object.values(services).flatMap((s) => Object.keys(s).map(Number)))].sort((a, b) => a - b);
const keptRoutes = [...new Set(keptProfiles.map((p) => profiles[p][0]))].sort((a, b) => a - b);
const usedStops = new Set(keptRoutes.flatMap((r) => routes[r][2]));
for (const id of Object.keys(services)) {
  services[id] = Object.fromEntries(Object.entries(services[id]).map(([p, v]) => [keptProfiles.indexOf(Number(p)), v]));
}
const outProfiles = keptProfiles.map((p) => [keptRoutes.indexOf(profiles[p][0]), profiles[p][1]]);
const outRoutes = keptRoutes.map((r) => routes[r]);

// ---------------- Controles: mejor no publicar que publicar un horario roto ----------------

const dates = Object.keys(calendar);
check(calendar[today], 'El GTFS no cubre el día de hoy');
for (let i = 0; i < 7; i++) check(calendar[shift(today, i)], `El GTFS no cubre el ${shift(today, i)}`);
check(usedStops.size >= 500, `Solo hay ${usedStops.size} paradas con servicio`);
for (const date of dates) {
  const perLine = new Map();
  for (const id of calendar[date]) {
    for (const [p, starts] of Object.entries(services[id] ?? {})) {
      const line = lines[outRoutes[outProfiles[p][0]][0]].id;
      perLine.set(line, (perLine.get(line) ?? 0) + starts.length);
    }
  }
  const total = [...perLine.values()].reduce((a, b) => a + b, 0);
  check(total >= 800 && total <= 5000, `Número de viajes sospechoso el ${date}: ${total}`);
  for (const l of CORE_LINES) check(perLine.get(l), `La línea ${l} no tiene servicio el ${date}`);
}

const out = {
  checkedAt: today,
  validFrom: dates[0],
  validTo: dates.at(-1),
  /** Días con horario de domingos y festivos. */
  holidays,
  lines,
  stops: Object.fromEntries([...usedStops].sort().map((id) => [id, allStops.get(id)])),
  routes: outRoutes,
  profiles: outProfiles,
  services,
  calendar,
};
writeFileSync(OUT, JSON.stringify(out) + '\n');
console.log(
  `Horario actualizado: ${dates.length} días (${dates[0]} a ${dates.at(-1)}), ` +
    `${usedStops.size} paradas, ${outRoutes.length} recorridos.`
);
