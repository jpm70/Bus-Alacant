// Correcciones al calendario del GTFS, que trae bien las horas pero falla en qué días circula
// cada línea. Todas salen de lo que publican Vectalia o el Ayuntamiento, y son prudentes: quitan
// buses que no van a pasar, nunca añaden uno que no esté en el fichero.
// Si el operador arregla el fichero, estas reglas dejan de tener efecto.

/** Festivos fijos, por si el fichero no los trata como tales (el 1 de mayo, por ejemplo). */
const FIXED_HOLIDAYS = ['0101', '0106', '0501', '0815', '1009', '1012', '1101', '1206', '1208', '1225'];
/** Festivos locales de Alicante (BOP n.º 210, de 4/11/2026). Añadir los de cada año. */
const LOCAL_HOLIDAYS = ['20270408', '20270624'];

/** Líneas que en el fichero sí cambian en festivo: sirven para detectarlos. */
const HOLIDAY_PROBES = ['01', '02', '03', '05', '08'];

/** Solo en días de partido (PDF de Vectalia de la 191), sin fecha en el fichero. */
const MATCH_DAY = new Set(['191', '192']);
/** Lanzadera del castillo: no hay forma de confirmar sus días ni sus horas. */
const UNCONFIRMED = new Set(['CSB']);
/** Mercadillo de Teulada: jueves y sábados (web de Vectalia, línea 17). */
const MARKET = new Set(['16', '17']);
/** Noches de viernes, sábados y vísperas de festivo (web de Vectalia, líneas 3N, 13N y 22N). */
const NIGHT = new Set(['03N', '13N', '22N']);

/** Avisos con fecha publicados por el Ayuntamiento en alicante.es/es/noticias. */
const DATED = [
  {
    // «Las últimas salidas de todas las cabeceras se realizarán a las 21:00 horas.»
    source: 'https://www.alicante.es/es/noticias/modificacion-horarios-autobus-nochebuena-y-nochevieja',
    dates: ['20261224', '20261231'],
    lastStart: 21 * 60,
  },
  {
    source: 'https://www.alicante.es/es/noticias/fin-servicio-linea-39-autobus-vacaciones-escolares',
    from: '20261218',
    to: '20270106',
    suspend: ['39'],
  },
];

const weekday = (k) => new Date(Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8))).getUTCDay();

/**
 * @param calendar fecha -> servicios
 * @param services servicio -> perfil -> salidas (se añaden variantes recortadas)
 * @param lineOf   servicio -> número de línea
 * @param shift    suma días a una fecha AAAAMMDD
 */
export function correctCalendar({ calendar, services, lineOf, shift }) {
  const dates = Object.keys(calendar);
  const original = structuredClone(calendar);
  const ofLine = (date, line) => (original[date] ?? []).filter((id) => lineOf(id) === line);
  const trips = (ids) => ids.flatMap((id) => Object.values(services[id])).reduce((n, s) => n + s.length, 0);
  const nearest = (date, day) => {
    for (let i = 0; i < 28; i++) {
      for (const d of [shift(date, i), shift(date, -i)]) {
        if (original[d] && weekday(d) === day && !FIXED_HOLIDAYS.includes(d.slice(4))) return d;
      }
    }
    throw new Error(`Sin día de referencia para el ${date}`);
  };

  const isHoliday = (date) => {
    if (FIXED_HOLIDAYS.includes(date.slice(4)) || LOCAL_HOLIDAYS.includes(date)) return true;
    if (!original[date] || [0, 6].includes(weekday(date))) return false;
    const sunday = nearest(date, 0);
    return HOLIDAY_PROBES.every((l) => trips(ofLine(date, l)) === trips(ofLine(sunday, l)));
  };
  const holidays = dates.filter(isHoliday);

  for (const date of dates) {
    const day = weekday(date);
    const holiday = isHoliday(date);
    const dated = DATED.filter((c) => (c.dates ? c.dates.includes(date) : date >= c.from && date <= c.to));
    const suspended = new Set(dated.flatMap((c) => c.suspend ?? []));
    const nightOut = day === 5 || day === 6 || isHoliday(shift(date, 1));
    const lines = [...new Set(original[date].map(lineOf))];
    const result = [];

    for (const line of lines) {
      if (MATCH_DAY.has(line) || UNCONFIRMED.has(line) || suspended.has(line)) continue;
      let ids = ofLine(date, line);
      if (NIGHT.has(line)) {
        if (!nightOut) continue;
        // Viernes y sábado el fichero superpone varios horarios; el que coincide con el
        // publicado (23:30 a 6:30) es el que trae solo los jueves.
        ids = ofLine(nearest(date, 4), line);
      } else if (MARKET.has(line)) {
        if (holiday || (day !== 4 && day !== 6)) continue;
      } else if (line === '39') {
        if (holiday || day === 0 || day === 6) continue; // solo laborables
      } else if (holiday && line !== 'ESP' && line !== 'TURI') {
        // Vectalia publica un único horario para «domingos y festivos».
        ids = ofLine(nearest(date, 0), line);
      }
      result.push(...ids);
    }

    const cutoff = Math.min(...dated.map((c) => c.lastStart ?? Infinity));
    calendar[date] =
      cutoff === Infinity
        ? result
        : result.flatMap((id) => {
            const cut = `${id}<${cutoff}`;
            services[cut] ??= Object.fromEntries(
              Object.entries(services[id])
                .map(([p, starts]) => [p, starts.filter((s) => s <= cutoff)])
                .filter(([, starts]) => starts.length)
            );
            return Object.keys(services[cut]).length ? [cut] : [];
          });
    calendar[date].sort();
  }
  return holidays;
}
