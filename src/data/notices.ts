import { TIMETABLE } from './network';

export interface Notice {
  from: string;
  to: string;
  /** Sin líneas = afecta a todas. */
  lines?: string[];
  text: string;
  url: string;
}

const NEWS = 'https://www.alicante.es/es/noticias/';
export const ALERTS_URL = 'https://alicante.vectalia.es/alertas/';

/** Avisos del Ayuntamiento copiados a mano. Los pasados no molestan, pero se pueden borrar. */
export const NOTICES: Notice[] = [
  {
    from: '20261231',
    to: '20261231',
    text: 'Nochevieja: las últimas salidas de cabecera son a las 21:00 y no hay buses nocturnos.',
    url: `${NEWS}modificacion-horarios-autobus-nochebuena-y-nochevieja`,
  },
  {
    from: '20261231',
    to: '20261231',
    lines: ['02', '05', '08', '10', '12', '13', '22'],
    text: 'Rambla cortada: las líneas 2, 5, 8, 10, 12, 13 y 22 van desviadas y se saltan paradas.',
    url: `${NEWS}modificacion-recorridos-autobus-motivo-fiesta-nochevieja`,
  },
  {
    from: '20261218',
    to: '20270106',
    lines: ['02', '12', '22'],
    text: 'Las líneas 2, 12 y 22 van desviadas por el corte de la calle Rafael Altamira.',
    url: `${NEWS}modificacion-recorridos-autobus-lineas-2-12-21-y-22-1`,
  },
  ...['20270102', '20270105'].map((day) => ({
    from: day,
    to: day,
    lines: ['05', '12'],
    text: 'Las líneas 5 y 12 van desviadas por la cabalgata de San Blas.',
    url: `${NEWS}modificacion-recorridos-autobus-lineas-5-y-12-1`,
  })),
  {
    from: '20270104',
    to: '20270104',
    lines: ['01', '02', '03', '05', '06', '08', '09', '10', '12', '13', '22'],
    text: 'Cabalgata de Carteras Reales: desde las 16:00 hay desvíos en casi todas las líneas del centro.',
    url: `${NEWS}modificacion-recorridos-autobus-motivo-cabalgata-carteras-y-reyes-magos`,
  },
  {
    from: '20270105',
    to: '20270105',
    lines: ['01', '02', '03', '04', '05', '06', '08', '09', '10', '12', '13', '22', '27', 'ESP'],
    text: 'Cabalgata de Reyes: hay desvíos en casi todas las líneas del centro.',
    url: `${NEWS}modificacion-recorridos-autobus-motivo-cabalgata-carteras-y-reyes-magos`,
  },
];

/** Días en que suele haber cambios que el horario no recoge: Navidad, Reyes y Hogueras. */
const UNUSUAL_DAYS = new Set(['1224', '1225', '1231', '0101', '0105', '0106', '0619', '0620', '0621', '0622', '0623', '0624']);

export function getNotices(date: string, lines?: string[]): Notice[] {
  const found = NOTICES.filter(
    (n) => date >= n.from && date <= n.to && (!lines || !n.lines || n.lines.some((l) => lines.includes(l)))
  );
  if (!found.length && (TIMETABLE.holidays.includes(date) || UNUSUAL_DAYS.has(date.slice(4)))) {
    found.push({
      from: date,
      to: date,
      text: 'Es un día especial y puede haber cambios que este horario no recoja. Mira los avisos de Vectalia.',
      url: ALERTS_URL,
    });
  }
  return found;
}
