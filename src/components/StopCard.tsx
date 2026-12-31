import { ChevronRight } from 'lucide-react';
import type { Stop } from '../data/network';
import { formatDistance, walkMinutes } from '../utils/geo';
import { Upcoming, getUpcoming } from '../utils/schedule';
import { formatEta, formatTime } from '../utils/time';
import { FavoriteButton, LineBadge } from './ui';

/** Primero el siguiente bus de cada línea; así no los tapa una línea muy frecuente. */
function nextPerLine(stop: Stop, now: Date, count: number): Upcoming[] {
  const seen = new Set<string>();
  return getUpcoming(stop.id, now, 40)
    .filter((d) => {
      const key = d.trip.route.line.id + d.trip.route.headsign;
      if (d.secondsRemaining < -30 || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, count);
}

export const towards = (stop: Stop) =>
  stop.headsigns.length ? `Hacia ${stop.headsigns.slice(0, 2).join(' · ')}` : 'Final de línea';

export function StopCard({ stop, now, meters }: { stop: Stop; now: Date; meters?: number }) {
  const departures = nextPerLine(stop, now, 3);
  return (
    <article className="card overflow-hidden">
      <div className="flex items-center pr-1">
        <a href={`#/parada/${stop.id}`} className="min-w-0 flex-1 py-3 pl-4 active:opacity-60">
          <h3 className="flex items-center gap-1 text-base leading-snug font-bold">
            {stop.name}
            <ChevronRight className="size-4 shrink-0 text-stone-500" aria-hidden="true" />
          </h3>
          <p className="muted text-sm">
            {meters === undefined
              ? `Parada ${stop.id}`
              : `A ${formatDistance(meters)} · ${walkMinutes(meters)} min andando`}
          </p>
        </a>
        <FavoriteButton id={stop.id} name={stop.name} />
      </div>
      {departures.length > 0 ? (
        <ul className="border-t border-stone-100 dark:border-white/5">
          {departures.map((d) => (
            <li key={d.id}>
              <DepartureRow departure={d} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted px-4 pb-3 text-sm">No hay más buses previstos hoy ni mañana.</p>
      )}
    </article>
  );
}

export function DepartureRow({ departure: d, large }: { departure: Upcoming; large?: boolean }) {
  const past = d.secondsRemaining <= -60;
  const far = d.secondsRemaining >= 3600;
  const time = formatTime(d.minutes);
  return (
    <a
      href={`#/bus/${d.id}`}
      className={`flex items-center gap-3 px-4 active:bg-stone-100 dark:active:bg-white/5 ${
        large ? 'min-h-16 py-2' : 'min-h-12 py-1.5'
      } ${past ? 'opacity-65' : ''}`}
    >
      <LineBadge line={d.trip.route.line} />
      <span className="min-w-0 flex-1">
        <span className={`block leading-snug font-medium ${large ? '' : 'truncate text-[15px]'}`}>
          {d.trip.route.headsign}
        </span>
        {large && past && <span className="muted block text-sm">Quizá con retraso</span>}
      </span>
      <span className="shrink-0 text-right tabular-nums">
        <span className={`block font-bold ${large ? 'text-lg' : ''}`}>
          {far ? time : formatEta(d.secondsRemaining)}
        </span>
        <span className="muted block text-sm leading-tight">
          {far ? ['hoy', 'mañana'][d.daysAhead] ?? 'pasado mañana' : time}
        </span>
      </span>
    </a>
  );
}

/** Fila ligera para buscar o elegir una parada. */
export function StopRow({
  stop,
  meters,
  ...action
}: { stop: Stop; meters?: number } & ({ href: string } | { onPick: () => void })) {
  const content = (
    <>
      <span className="min-w-0 flex-1 text-left">
        <span className="block leading-snug font-semibold">{stop.name}</span>
        <span className="muted block text-sm">
          {meters !== undefined && `${formatDistance(meters)} · `}
          {towards(stop)} · {stop.id}
        </span>
        <span className="mt-1.5 flex flex-wrap gap-1">
          {stop.lines.map((l) => (
            <LineBadge key={l.id} line={l} small />
          ))}
        </span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-stone-500" aria-hidden="true" />
    </>
  );
  const className = 'flex w-full items-center gap-3 px-4 py-3 active:bg-stone-100 dark:active:bg-white/5';
  return 'href' in action ? (
    <a href={action.href} className={className}>
      {content}
    </a>
  ) : (
    <button type="button" onClick={action.onPick} className={className}>
      {content}
    </button>
  );
}
