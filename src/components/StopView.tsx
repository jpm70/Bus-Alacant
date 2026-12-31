import { ChevronLeft, ChevronRight, MapPin, Route as RouteIcon, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Stop, TIMETABLE } from '../data/network';
import { Departure, getDayDepartures, getUpcoming, tripId } from '../utils/schedule';
import { addRecent, update } from '../utils/store';
import { addDays, formatDateLong, formatTime, getLocalNow, hasTimetable, isoToKey, keyToIso } from '../utils/time';
import { DayNotices } from './DayNotices';
import { DepartureRow, towards } from './StopCard';
import { Empty, FavoriteButton, LineBadge, Page, PageHeader } from './ui';

export function StopView({ stop, line, now }: { stop: Stop; line?: string; now: Date }) {
  const boardable = stop.lines.filter((l) => stop.boardings.some((b) => b.route.line === l));
  const [filter, setFilter] = useState(boardable.some((l) => l.id === line) ? line : undefined);
  const [tab, setTab] = useState<'next' | 'day'>('next');
  const [copied, setCopied] = useState(false);

  useEffect(() => addRecent(stop.id), [stop.id]);

  const share = async () => {
    const url = `${location.origin}${location.pathname}#/parada/${stop.id}`;
    try {
      if (navigator.share) await navigator.share({ title: `Bus Alacant · ${stop.name}`, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // Se ha cerrado el menú de compartir.
    }
  };

  return (
    <>
      <PageHeader title={stop.name} subtitle={`Parada ${stop.id} · ${towards(stop)}`} back="#/">
        <FavoriteButton id={stop.id} name={stop.name} />
      </PageHeader>
      <Page>
        {boardable.length > 1 && (
          <div role="group" aria-label="Filtrar por línea" className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none]">
            <button type="button" aria-pressed={!filter} onClick={() => setFilter(undefined)} className={`chip ${filter ? '' : 'chip-on'}`}>
              Todas
            </button>
            {boardable.map((l) => (
              <button
                key={l.id}
                type="button"
                aria-pressed={filter === l.id}
                aria-label={`Línea ${l.id}`}
                onClick={() => setFilter(filter === l.id ? undefined : l.id)}
                className={`chip px-2.5 ${filter === l.id ? 'chip-on' : ''}`}
              >
                <LineBadge line={l} small />
              </button>
            ))}
          </div>
        )}

        <div role="group" aria-label="Qué ver" className="grid grid-cols-2 gap-1 rounded-xl bg-stone-200/70 p-1 dark:bg-white/10">
          {(['next', 'day'] as const).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tab === t}
              onClick={() => setTab(t)}
              className={`min-h-11 rounded-lg text-[15px] font-semibold ${tab === t ? 'bg-white shadow-sm dark:bg-stone-700' : ''}`}
            >
              {t === 'next' ? 'Próximos' : 'Horario del día'}
            </button>
          ))}
        </div>

        {tab === 'next' && <DayNotices date={getLocalNow(now).dateKey} lines={stop.lines.map((l) => l.id)} />}
        {boardable.length === 0 ? (
          <Empty>Aquí terminan sus líneas: no salen buses.</Empty>
        ) : tab === 'next' ? (
          <NextList stop={stop} filter={filter} now={now} />
        ) : (
          <DayTable stop={stop} filter={filter} now={now} />
        )}

        <div className="grid grid-cols-3 gap-2">
          <a
            className="btn-soft flex-col gap-1 px-2 py-3 text-sm"
            href={`https://www.google.com/maps/dir/?api=1&destination=${stop.lat},${stop.lng}&travelmode=walking`}
            target="_blank"
            rel="noreferrer"
          >
            <MapPin className="size-5" aria-hidden="true" />
            Mapa
          </a>
          <a className="btn-soft flex-col gap-1 px-2 py-3 text-sm" href="#/ir" onClick={() => update({ from: stop.id, when: null })}>
            <RouteIcon className="size-5" aria-hidden="true" />
            Ir desde aquí
          </a>
          <button type="button" className="btn-soft flex-col gap-1 px-2 py-3 text-sm" onClick={share}>
            <Share2 className="size-5" aria-hidden="true" />
            <span aria-live="polite">{copied ? 'Copiado' : 'Compartir'}</span>
          </button>
        </div>
      </Page>
    </>
  );
}

function NextList({ stop, filter, now }: { stop: Stop; filter?: string; now: Date }) {
  const departures = getUpcoming(stop.id, now, 12, filter);
  if (!departures.length) return <Empty>No hay más buses previstos hoy ni mañana.</Empty>;
  return (
    <section className="space-y-2">
      <ul className="card divide-y divide-stone-100 overflow-hidden dark:divide-white/5">
        {departures.map((d) => (
          <li key={d.id}>
            <DepartureRow departure={d} large />
          </li>
        ))}
      </ul>
      <p className="muted px-1 text-sm">
        Horas previstas del horario oficial. El tráfico puede retrasar el bus: ve con unos minutos de margen.
      </p>
    </section>
  );
}

function DayTable({ stop, filter, now }: { stop: Stop; filter?: string; now: Date }) {
  const local = getLocalNow(now);
  const [date, setDate] = useState(local.dateKey);
  const [showPast, setShowPast] = useState(false);
  const all = getDayDepartures(stop.id, date).filter((d) => !filter || d.trip.route.line.id === filter);
  const byHour = new Map<number, Departure[]>();
  for (const d of all) {
    const hour = Math.floor(d.minutes / 60);
    byHour.set(hour, [...(byHour.get(hour) ?? []), d]);
  }
  const isToday = date === local.dateKey;
  const nowHour = Math.floor(local.minutes / 60);
  const earlier = isToday && !showPast ? [...byHour.keys()].filter((h) => h < nowHour).length : 0;
  const showLine = new Set(all.map((d) => d.trip.route.line.id)).size > 1;

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Día anterior" disabled={!hasTimetable(addDays(date, -1))} onClick={() => setDate(addDays(date, -1))} className="btn-soft px-3 disabled:opacity-40">
          <ChevronLeft className="size-5" aria-hidden="true" />
        </button>
        <input
          type="date"
          aria-label="Fecha"
          className="field flex-1 text-center"
          value={keyToIso(date)}
          min={keyToIso(TIMETABLE.validFrom)}
          max={keyToIso(TIMETABLE.validTo)}
          onChange={(e) => e.target.value && setDate(isoToKey(e.target.value))}
        />
        <button type="button" aria-label="Día siguiente" disabled={!hasTimetable(addDays(date, 1))} onClick={() => setDate(addDays(date, 1))} className="btn-soft px-3 disabled:opacity-40">
          <ChevronRight className="size-5" aria-hidden="true" />
        </button>
      </div>
      <p className="px-1 text-[15px] font-semibold first-letter:uppercase">
        {formatDateLong(date)}
        {isToday && ' (hoy)'}
      </p>
      <DayNotices date={date} lines={stop.lines.map((l) => l.id)} />
      {!hasTimetable(date) ? (
        <Empty>El horario publicado no incluye esa fecha.</Empty>
      ) : all.length === 0 ? (
        <Empty>Ese día no hay buses.</Empty>
      ) : (
        <div className="card divide-y divide-stone-100 overflow-hidden dark:divide-white/5">
          {earlier > 0 && (
            <button type="button" onClick={() => setShowPast(true)} className="min-h-12 w-full px-4 text-left text-[15px] font-semibold text-brand dark:text-rose-300">
              Ver las horas ya pasadas
            </button>
          )}
          {[...byHour].slice(earlier).map(([hour, list]) => (
            <div key={hour} className="flex gap-3 px-4 py-1.5">
              <h3 className="w-9 shrink-0 pt-2.5 text-lg leading-none font-extrabold tabular-nums">
                {String(hour % 24).padStart(2, '0')}
                {hour >= 24 && <span className="muted mt-1 block text-[11px] font-medium">noche</span>}
              </h3>
              <ul className="flex flex-1 flex-wrap gap-x-1">
                {list.map((d) => (
                  <li key={tripId(date, d)}>
                    <a
                      href={`#/bus/${tripId(date, d)}`}
                      aria-label={`${formatTime(d.minutes)}, línea ${d.trip.route.line.id} a ${d.trip.route.headsign}`}
                      className={`flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg px-1.5 tabular-nums active:bg-stone-100 dark:active:bg-white/10 ${
                        isToday && d.minutes < local.minutes ? 'opacity-50' : 'font-semibold'
                      }`}
                    >
                      {String(d.minutes % 60).padStart(2, '0')}
                      {showLine && <LineBadge line={d.trip.route.line} small />}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
