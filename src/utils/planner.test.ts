import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROUTES, STOPS, STOP_MAP, TIMETABLE, stopName } from '../data/network';
import { distanceMeters } from './geo';
import { Journey, planJourneys } from './planner';
import { findTrip, getDayDepartures, getUpcoming, searchStops, tripId } from './schedule';
import { addDays, formatEta, formatTime, getLocalNow, hasTimetable } from './time';

const dates = Object.keys(TIMETABLE.calendar);
/** Un miércoles cualquiera dentro del horario guardado. */
const weekday = dates.slice(7).find((d) => new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}T12:00Z`).getUTCDay() === 3)!;
const at = (dateKey: string, hhmm: string) => new Date(`${dateKey.slice(0, 4)}-${dateKey.slice(4, 6)}-${dateKey.slice(6)}T${hhmm}:00+01:00`);

test('hora de Alicante sea cual sea la zona del móvil, también en verano', () => {
  assert.deepEqual(getLocalNow(new Date('2027-01-13T23:30:05Z')), { dateKey: '20270114', seconds: 1805, minutes: 30 });
  assert.equal(getLocalNow(new Date('2027-06-10T10:00:00Z')).minutes, 720);
  assert.equal(addDays('20261231', 1), '20270101');
});

test('formatos: madrugada y tiempo restante sin prometer de más', () => {
  assert.equal(formatTime(1505), '01:05');
  assert.equal(formatEta(119), '1 min');
  assert.equal(formatEta(40), 'Ahora');
  assert.equal(formatEta(-130), 'Hace 2 min');
});

test('el horario guardado es coherente', () => {
  for (const [route, offsets] of TIMETABLE.profiles) {
    assert.equal(offsets.length, ROUTES[route].stops.length);
    assert.ok(offsets.every((o, i) => i === 0 || o >= offsets[i - 1]));
  }
  assert.ok(STOPS.every((s) => s.lines.length > 0));
  assert.ok(hasTimetable(weekday));
});

test('las próximas salidas coinciden con el horario del día, en orden', () => {
  const stop = STOPS.find((s) => s.name === 'Luceros')!;
  const list = getUpcoming(stop.id, at(weekday, '10:00'), 5);
  const expected = getDayDepartures(stop.id, weekday).filter((d) => d.minutes > 596).slice(0, 5);
  assert.deepEqual(list.map((d) => d.minutes), expected.map((d) => d.minutes));
});

test('de madrugada se ven los búhos del día anterior', () => {
  const date = dates.find((d) => getAll22N(d).some((m) => m >= 1500))!;
  const stop = ROUTES.find((r) => r.line.id === '22N')!.stops[0];
  const list = getUpcoming(stop, at(addDays(date, 1), '00:30'), 3, '22N');
  assert.ok(list.length > 0);
  assert.equal(list[0].serviceDate, date);
  assert.equal(list[0].daysAhead, 0);
});
function getAll22N(date: string) {
  return getDayDepartures(ROUTES.find((r) => r.line.id === '22N')!.stops[0], date).map((d) => d.minutes);
}

test('en el final de línea no se ofrecen salidas', () => {
  for (const route of ROUTES) {
    const last = route.stops.length - 1;
    for (const d of getDayDepartures(route.stops[last], weekday)) {
      assert.ok(d.position < d.trip.route.stops.length - 1);
    }
  }
});

test('un viaje enlazado se recupera, y uno roto no rompe nada', () => {
  const d = getDayDepartures(STOPS[0].id, weekday)[0];
  assert.equal(findTrip(tripId(weekday, d))?.minutes, d.minutes);
  for (const bad of ['', 'x', '20270113-9999-1-1', `${weekday}-0-1`, 'a-b-c-d']) assert.equal(findTrip(bad), null);
});

test('busca sin tildes, por número y por el nombre de calle', () => {
  const names = (q: string) => searchStops(q).map((s) => s.name);
  assert.ok(names('oscar espla').some((n) => n.includes('Esplá')));
  assert.equal(searchStops('2501')[0].id, '2501');
  assert.equal(names('luceros')[0], 'Luceros');
  assert.ok(names('hospital san juan').includes('Hospital Sant Joan'));
  assert.deepEqual(searchStops('zzzz'), []);
  assert.deepEqual(searchStops('  '), []);
});

/** Cada tramo tiene que existir en el horario y encajar con el anterior. */
function assertValid(j: Journey, from: number) {
  let clock = j.departure;
  let rides = 0;
  assert.ok(j.departure >= from, 'sale antes de la hora pedida');
  for (const leg of j.legs) {
    if (leg.kind === 'walk') {
      clock += leg.minutes;
      continue;
    }
    const slack = rides++ ? 3 : 0;
    assert.ok(leg.departure >= clock + slack, `no da tiempo a coger el ${leg.trip.route.line.id}`);
    assert.ok(leg.alight > leg.board);
    assert.equal(leg.arrival - leg.departure, leg.trip.offsets[leg.alight] - leg.trip.offsets[leg.board]);
    clock = leg.arrival;
  }
  assert.equal(j.arrival, clock);
  assert.ok(!j.legs.some((l) => l.kind === 'ride' && l.trip.route.line.id === 'TURI'));
  assert.equal(j.transfers, rides - 1);
}

test('viaje directo: Estación - Playa de San Juan con la 22 o la 09', () => {
  const from = STOPS.find((s) => s.name === 'Estación-Óscar Esplá')!;
  const to = STOPS.find((s) => s.name === 'PAU 5-Constitución')!;
  const { journeys } = planJourneys(from, to, weekday, 600);
  assert.ok(journeys.length >= 3);
  journeys.forEach((j) => assertValid(j, 600));
  assert.ok(journeys.some((j) => j.transfers === 0));
});

test('viajes entre pares al azar: válidos y nunca peores que el mejor directo', () => {
  let seed = 7;
  const pick = () => STOPS[(seed = (seed * 16807) % 2147483647) % STOPS.length];
  let withResult = 0;
  let slowest = 0;
  for (let n = 0; n < 60; n++) {
    const [a, b] = [pick(), pick()];
    if (distanceMeters(a, b) < 900) continue;
    const t0 = performance.now();
    const { journeys, walk } = planJourneys(a, b, weekday, 540);
    slowest = Math.max(slowest, performance.now() - t0);
    journeys.forEach((j) => assertValid(j, 540));
    if (journeys.length) withResult++;
    // Si andando se tarda poco, puede no compensar ningún bus.
    else if (walk > 20) assert.fail(`sin viaje de ${a.name} a ${b.name}`);
    // Fuerza bruta: el directo que antes llega saliendo de la propia parada.
    const direct = getDayDepartures(a.id, weekday)
      .filter((d) => d.minutes >= 540)
      .flatMap((d) => {
        const i = d.trip.route.stops.indexOf(b.id, d.position + 1);
        return i > 0 ? [d.trip.start + d.trip.offsets[i]] : [];
      });
    if (direct.length && journeys.length) {
      const best = Math.min(...journeys.map((j) => j.arrival));
      assert.ok(best <= Math.min(...direct) + 6, `${a.name} -> ${b.name}: ${best} frente a ${Math.min(...direct)}`);
    }
  }
  assert.ok(withResult > 40);
  assert.ok(slowest < 1500, `el más lento tardó ${Math.round(slowest)} ms`);
  console.log(`# ${withResult} viajes, el más lento ${Math.round(slowest)} ms`);
});

test('sin viaje posible o cerca, no inventa', () => {
  const a = STOP_MAP.get('2501')!;
  assert.deepEqual(planJourneys(a, { lat: 40.4, lng: -3.7 }, weekday, 600).journeys, []);
  assert.equal(planJourneys(a, a, weekday, 600).journeys.length, 0);
  assert.equal(stopName('nada'), 'nada');
});

// ---------------- Correcciones del calendario (scripts/corrections.mjs) ----------------

const service: Record<string, number[]> = { '01': [600, 1260, 1290], '10': [600], '16': [500], '39': [500], '191': [700], CSB: [400], '03N': [1410], '03N-extra': [1420] };
const lineOf = (id: string) => id.split('|')[0].replace('-extra', '');
/** Calendario inventado con los mismos fallos que el fichero: 16, 39 y nocturnos a diario. */
function fakeFeed() {
  const calendar: Record<string, string[]> = {};
  const services: Record<string, Record<string, number[]>> = {};
  for (let d = '20261220'; d <= '20270131'; d = addDays(d, 1)) {
    const day = new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}T12:00Z`).getUTCDay();
    const holiday = d === '20270101' || d === '20270106';
    const ids = ['16', '39', '191', 'CSB', '03N', ...(day === 5 || day === 6 ? ['03N-extra'] : [])];
    calendar[d] = [
      ...['01', '02', '03', '05', '08'].map((l) => `${l}|${day === 0 || holiday ? 'dom' : 'lab'}`),
      `10|${day === 0 ? 'dom' : 'lab'}`, // en festivo se queda en laborable, como en el fichero real
      ...ids.map((l) => `${l}|x`),
    ];
    for (const id of calendar[d]) {
      const starts = service[lineOf(id)] ?? service['01'];
      services[id] = { 0: id.endsWith('dom') ? starts.slice(0, 1) : [...starts, 1300] };
    }
  }
  return { calendar, services };
}

test('corrige los días de servicio sin añadir buses', async () => {
  const { correctCalendar } = await import('../../scripts/corrections.mjs');
  const { calendar, services } = fakeFeed();
  const holidays = correctCalendar({ calendar, services, lineOf, shift: addDays });
  assert.deepEqual(holidays, ['20261225', '20270101', '20270106']);
  const has = (d: string, l: string) => calendar[d].some((id) => id.split('|')[0] === l);
  assert.ok(calendar['20270106'].includes('10|dom'), 'festivo = domingo también en la 10');
  assert.ok(calendar['20270107'].includes('10|lab'));
  assert.deepEqual(['20270113', '20270114', '20270116', '20270117'].map((d) => has(d, '16')), [false, true, true, false]);
  assert.deepEqual(['20270104', '20270107', '20270109'].map((d) => has(d, '39')), [false, true, false]);
  assert.deepEqual(['20270113', '20270115', '20270116', '20270117', '20270105'].map((d) => has(d, '03N')), [false, true, true, false, true]);
  assert.ok(!Object.values(calendar).flat().some((id) => /^(191|CSB|03N-extra)/.test(id)));
  const eve = calendar['20261231'].flatMap((id) => Object.values(services[id]).flat());
  assert.equal(Math.max(...eve), 1260);
});

test('el horario publicado cumple las correcciones', () => {
  const lines = (d: string) => new Set(STOPS.flatMap((s) => getDayDepartures(s.id, d).map((x) => x.trip.route.line.id)));
  const wd = (d: string) => new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}T12:00Z`).getUTCDay();
  for (const d of dates.filter((_, i) => i % 9 === 0)) {
    const l = lines(d);
    if (!l.size) continue;
    assert.ok(!l.has('191') && !l.has('CSB'));
    if (![4, 6].includes(wd(d))) assert.ok(!l.has('16') && !l.has('17'), d);
    if ([0, 6].includes(wd(d))) assert.ok(!l.has('39'), d);
    if (![5, 6].includes(wd(d)) && !TIMETABLE.holidays.includes(addDays(d, 1))) assert.ok(!l.has('22N'), d);
  }
});
