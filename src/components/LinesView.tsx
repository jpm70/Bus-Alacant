import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { LINES, Line, STOP_MAP, stopName } from '../data/network';
import { RouteSummary, getRouteSummaries } from '../utils/schedule';
import { formatTime, getLocalNow } from '../utils/time';
import { DayNotices } from './DayNotices';
import { StopTimeline } from './StopTimeline';
import { LineBadge, Page, PageHeader } from './ui';

const GROUPS: Array<[Line['group'], string]> = [
  ['diaria', 'Líneas de día'],
  ['nocturna', 'Líneas nocturnas'],
  ['especial', 'Servicios especiales'],
];

const NIGHT_NOTE =
  'Circula las noches de viernes, sábado y víspera de festivo. Confírmalo en Vectalia si es tu última opción para volver.';

const LINE_NOTES: Record<string, string> = {
  '03N': NIGHT_NOTE,
  '13N': NIGHT_NOTE,
  '22N': NIGHT_NOTE,
  '16': 'Solo los días de mercadillo: jueves y sábados.',
  '17': 'Solo los días de mercadillo: jueves y sábados.',
  '39': 'Solo laborables del periodo lectivo. En vacaciones escolares no circula.',
};

function serviceText(summaries: RouteSummary[]): string {
  if (!summaries.length) return 'Hoy no circula';
  const first = Math.min(...summaries.map((s) => s.first));
  const last = Math.max(...summaries.map((s) => s.last));
  return `Hoy, de ${formatTime(first)} a ${formatTime(last)}`;
}

export function LinesView({ now }: { now: Date }) {
  const { dateKey } = getLocalNow(now);
  return (
    <>
      <header className="x-safe mx-auto max-w-2xl pt-[max(1.25rem,env(safe-area-inset-top))]">
        <h1 className="px-1 pt-2 text-2xl font-extrabold tracking-tight">Líneas</h1>
      </header>
      <Page>
        {GROUPS.map(([group, title]) => (
          <section key={group} className="space-y-2">
            <h2 className="section-title">{title}</h2>
            <ul className="card divide-y divide-stone-100 overflow-hidden dark:divide-white/5">
              {LINES.filter((l) => l.group === group).map((line) => (
                <li key={line.id}>
                  <a href={`#/linea/${line.id}`} className="flex min-h-16 items-center gap-3 px-4 py-2 active:bg-stone-100 dark:active:bg-white/5">
                    <LineBadge line={line} />
                    <span className="min-w-0 flex-1">
                      <span className="block leading-snug font-semibold">{line.name}</span>
                      <span className="muted block text-sm">{serviceText(getRouteSummaries(line.id, dateKey))}</span>
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-stone-500" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </Page>
    </>
  );
}

export function LineView({ line, now }: { line: Line; now: Date }) {
  const { dateKey } = getLocalNow(now);
  const today = getRouteSummaries(line.id, dateKey);
  const options: Array<Partial<RouteSummary> & Pick<RouteSummary, 'route'>> = today.length
    ? today
    : line.routes.map((route) => ({ route }));
  const [index, setIndex] = useState(0);
  const chosen = options[Math.min(index, options.length - 1)];
  const { route } = chosen;

  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <LineBadge line={line} small />
            {line.name}
          </span>
        }
        subtitle={serviceText(today)}
        back="#/lineas"
      />
      <Page>
        <DayNotices date={dateKey} lines={[line.id]} />
        {LINE_NOTES[line.id] && <p className="px-1 text-[15px]">{LINE_NOTES[line.id]}</p>}
        {options.length > 1 && (
          <div role="group" aria-label="Recorrido" className="grid gap-2 sm:grid-cols-2">
            {options.map((o, i) => (
              <button
                key={o.route.index}
                type="button"
                aria-pressed={o === chosen}
                onClick={() => setIndex(i)}
                className={`min-h-14 rounded-xl px-4 py-2 text-left ring-1 ${
                  o === chosen ? 'chip-on' : 'bg-white ring-stone-300 dark:bg-coal dark:ring-white/20'
                }`}
              >
                <span className="block leading-snug font-semibold">Hacia {o.route.headsign}</span>
                <span className="block text-sm opacity-75">Desde {stopName(o.route.stops[0])}</span>
              </button>
            ))}
          </div>
        )}
        {chosen.trips !== undefined && (
          <p className="px-1 text-[15px]">
            {chosen.trips === 1
              ? `Un solo viaje hoy, a las ${formatTime(chosen.first!)}.`
              : `${chosen.trips} viajes hoy: el primero a las ${formatTime(chosen.first!)} y el último a las ${formatTime(chosen.last!)}.`}
            {chosen.headway ? ` Suele pasar cada ${chosen.headway} min.` : ''}
          </p>
        )}
        <StopTimeline line={line} items={route.stops.map((id) => ({ stop: STOP_MAP.get(id)! }))} />
      </Page>
    </>
  );
}
