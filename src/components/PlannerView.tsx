import { ArrowUpDown, ChevronDown, Footprints, LocateFixed, MapPin } from 'lucide-react';
import { useMemo, useState } from 'react';
import { STOP_MAP, TIMETABLE, stopName } from '../data/network';
import { nearestStops } from '../utils/geo';
import { goBack, locate, useLocation } from '../utils/hooks';
import { Journey, RideLeg, planJourneys, toPoint } from '../utils/planner';
import { searchStops } from '../utils/schedule';
import { Place, getState, update, useStore } from '../utils/store';
import { formatDuration, formatTime, getLocalNow, hasTimetable, isoToKey, keyToIso } from '../utils/time';
import { DayNotices } from './DayNotices';
import { SearchBox } from './SearchBox';
import { StopRow } from './StopCard';
import { Empty, LineBadge, Page, PageHeader } from './ui';

const placeName = (p: Place) => (p === 'gps' ? 'Mi ubicación' : p ? stopName(p) : null);

export function PlannerView({ now }: { now: Date }) {
  const { from, to, when } = useStore();
  const location = useLocation();
  const local = getLocalNow(now);
  const dateKey = when ? isoToKey(when.date) : local.dateKey;
  const minutes = when ? Number(when.time.slice(0, 2)) * 60 + Number(when.time.slice(3, 5)) : local.minutes;

  const point = (p: Place) => (p === 'gps' ? location.point : p ? toPoint(STOP_MAP.get(p)!) : null);
  const origin = point(from);
  const target = point(to);
  const [oLat, oLng, tLat, tLng] = [origin?.lat, origin?.lng, target?.lat, target?.lng];
  const plan = useMemo(
    () =>
      oLat !== undefined && oLng !== undefined && tLat !== undefined && tLng !== undefined && hasTimetable(dateKey)
        ? planJourneys({ lat: oLat, lng: oLng }, { lat: tLat, lng: tLng }, dateKey, minutes)
        : null,
    [oLat, oLng, tLat, tLng, dateKey, minutes]
  );
  const needsGps = (from === 'gps' || to === 'gps') && !location.point;

  return (
    <>
      <header className="x-safe mx-auto max-w-2xl pt-[max(1.25rem,env(safe-area-inset-top))]">
        <h1 className="px-1 pt-2 text-2xl font-extrabold tracking-tight">Cómo ir</h1>
      </header>
      <Page>
        <div className="card relative">
          <PlaceButton label="Desde" value={from} href="#/elegir/desde" />
          <div className="ml-4 border-t border-stone-100 dark:border-white/10" />
          <PlaceButton label="Hasta" value={to} href="#/elegir/hasta" />
          <button
            type="button"
            onClick={() => update({ from: to, to: from })}
            aria-label="Intercambiar origen y destino"
            className="absolute top-1/2 right-3 flex size-12 -translate-y-1/2 items-center justify-center rounded-full bg-white ring-1 ring-stone-300 active:bg-stone-100 dark:bg-stone-800 dark:ring-white/20"
          >
            <ArrowUpDown className="size-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-2">
          <div role="group" aria-label="Cuándo" className="flex gap-2">
            <button type="button" aria-pressed={!when} onClick={() => update({ when: null })} className={`chip ${when ? '' : 'chip-on'}`}>
              Salir ahora
            </button>
            <button
              type="button"
              aria-pressed={!!when}
              onClick={() => when || update({ when: { date: keyToIso(local.dateKey), time: formatTime(local.minutes) } })}
              className={`chip ${when ? 'chip-on' : ''}`}
            >
              Otro momento
            </button>
          </div>
          {when && (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                aria-label="Fecha del viaje"
                className="field"
                value={when.date}
                min={keyToIso(local.dateKey)}
                max={keyToIso(TIMETABLE.validTo)}
                onChange={(e) => e.target.value && update({ when: { ...when, date: e.target.value } })}
              />
              <input
                type="time"
                aria-label="Hora de salida"
                className="field"
                value={when.time}
                onChange={(e) => e.target.value && update({ when: { ...when, time: e.target.value } })}
              />
            </div>
          )}
        </div>

        {!from || !to ? (
          <Empty>Elige {from ? 'a dónde vas' : 'desde dónde sales'} para ver qué bus coger.</Empty>
        ) : needsGps ? (
          <div className="space-y-2">
            <button type="button" onClick={locate} disabled={location.status === 'loading'} className="btn-primary min-h-14 w-full">
              <LocateFixed className="size-5" aria-hidden="true" />
              {location.status === 'loading' ? 'Buscando dónde estás…' : 'Usar mi ubicación'}
            </button>
            {location.error && <p role="alert" className="px-1 text-sm">{location.error}</p>}
          </div>
        ) : !hasTimetable(dateKey) ? (
          <Empty>El horario publicado no incluye esa fecha.</Empty>
        ) : (
          plan && (
            <section aria-label="Viajes" className="space-y-3">
              <DayNotices
                date={dateKey}
                lines={plan.journeys.flatMap((j) => j.legs.flatMap((l) => (l.kind === 'ride' ? [l.trip.route.line.id] : [])))}
              />
              {plan.walk <= 45 && (
                <p className="flex items-center gap-2 px-1 text-[15px]">
                  <Footprints className="size-5 shrink-0" aria-hidden="true" />
                  {plan.walk <= 2 ? 'Ya estás ahí.' : `Andando tardarías unos ${plan.walk} min.`}
                </p>
              )}
              {plan.journeys.map((j, i) => (
                <JourneyCard key={`${j.departure}-${j.arrival}-${i}`} journey={j} to={to} open={i === 0} />
              ))}
              {plan.journeys.length === 0 && plan.walk > 2 && (
                <Empty>
                  {plan.walk <= 20
                    ? 'Está cerca: ningún bus te ahorra tiempo.'
                    : 'No hay buses urbanos para ese viaje en las próximas 24 horas.'}
                </Empty>
              )}
              {plan.journeys.length > 0 && (
                <p className="muted px-1 text-sm">
                  Horas previstas. En los transbordos se dejan al menos 3 min, pero un retraso puede hacerte perder el
                  segundo bus. Los tiempos andando son aproximados.
                </p>
              )}
            </section>
          )
        )}
      </Page>
    </>
  );
}

function PlaceButton({ label, value, href }: { label: string; value: Place; href: string }) {
  return (
    <a href={href} className="flex min-h-16 items-center gap-3 py-2 pr-18 pl-4">
      {value === 'gps' ? (
        <LocateFixed className="size-5 shrink-0 text-brand dark:text-rose-300" aria-hidden="true" />
      ) : (
        <MapPin className="size-5 shrink-0 text-brand dark:text-rose-300" aria-hidden="true" />
      )}
      <span className="min-w-0">
        <span className="muted block text-sm">{label}</span>
        <span className={`block leading-snug font-semibold ${value ? '' : 'muted'}`}>{placeName(value) ?? 'Elige una parada'}</span>
      </span>
    </a>
  );
}

const dayNote = (m: number) => (m >= 1440 ? ' (mañana)' : '');

function JourneyCard({ journey: j, to, open }: { journey: Journey; to: Place; open: boolean }) {
  const [expanded, setExpanded] = useState(open);
  const rides = j.legs.filter((l): l is RideLeg => l.kind === 'ride');
  return (
    <article className="card overflow-hidden">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-stone-100 dark:active:bg-white/5"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-lg leading-tight font-bold tabular-nums">
            {formatTime(j.departure)} – {formatTime(j.arrival)}
            <span className="text-sm font-medium">{dayNote(j.departure)}</span>
          </span>
          <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {rides.map((r, i) => (
              <LineBadge key={i} line={r.trip.route.line} small />
            ))}
            <span className="muted text-sm">
              {j.transfers === 0 ? 'Directo' : j.transfers === 1 ? '1 transbordo' : `${j.transfers} transbordos`}
            </span>
          </span>
        </span>
        <span className="shrink-0 font-semibold">{formatDuration(j.arrival - j.departure)}</span>
        <ChevronDown className={`size-5 shrink-0 text-stone-500 ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {expanded && (
        <ol className="space-y-4 border-t border-stone-100 px-4 py-4 dark:border-white/10">
          {j.legs.map((leg, i) =>
            leg.kind === 'walk' ? (
              <li key={i} className="flex items-center gap-3 text-[15px]">
                <span className="flex w-12 shrink-0 justify-center">
                  <Footprints className="size-5" aria-hidden="true" />
                </span>
                <span>
                  Anda {leg.minutes} min hasta{' '}
                  <strong className="font-semibold">
                    {leg.to ? stopName(leg.to) : to === 'gps' ? 'tu ubicación' : placeName(to)}
                  </strong>
                </span>
              </li>
            ) : (
              <li key={i} className="flex gap-3 text-[15px]">
                <LineBadge line={leg.trip.route.line} />
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="block">
                    <strong className="font-bold tabular-nums">{formatTime(leg.departure)}</strong> Sube en{' '}
                    <a className="font-semibold underline underline-offset-2" href={`#/parada/${leg.trip.route.stops[leg.board]}/${leg.trip.route.line.id}`}>
                      {stopName(leg.trip.route.stops[leg.board])}
                    </a>
                  </span>
                  <span className="muted block text-sm">
                    Dirección {leg.trip.route.headsign} ·{' '}
                    {leg.alight - leg.board === 1 ? '1 parada' : `${leg.alight - leg.board} paradas`}
                  </span>
                  <span className="block">
                    <strong className="font-bold tabular-nums">{formatTime(leg.arrival)}</strong> Baja en{' '}
                    <strong className="font-semibold">{stopName(leg.trip.route.stops[leg.alight])}</strong>
                  </span>
                </span>
              </li>
            )
          )}
        </ol>
      )}
    </article>
  );
}

/** Pantalla propia para elegir parada: con el teclado abierto no cabe nada más. */
export function PickerView({ field }: { field: 'from' | 'to' }) {
  const [query, setQuery] = useState('');
  const { favorites, recents } = useStore();
  const location = useLocation();
  const saved = [...new Set([...favorites, ...recents])].map((id) => STOP_MAP.get(id)!);
  const near = location.point ? nearestStops(location.point, 5) : [];
  const results = searchStops(query);

  const pick = (place: Place) => {
    const other = field === 'from' ? 'to' : 'from';
    const state = getState();
    // Elegir lo mismo en los dos lados equivale a darles la vuelta.
    update({ [field]: place, ...(state[other] === place ? { [other]: state[field] } : {}) });
    if (place === 'gps' && !location.point) locate();
    goBack('#/ir');
  };

  return (
    <>
      <PageHeader title={field === 'from' ? '¿Desde dónde sales?' : '¿A dónde vas?'} back="#/ir" />
      <Page>
        <SearchBox value={query} onChange={setQuery} placeholder="Parada, calle o lugar" autoFocus />
        {query.trim() ? (
          results.length ? (
            <ul className="card divide-y divide-stone-100 overflow-hidden dark:divide-white/5">
              {results.map((stop) => (
                <li key={stop.id}>
                  <StopRow stop={stop} onPick={() => pick(stop.id)} />
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No hay paradas con «{query.trim()}».</Empty>
          )
        ) : (
          <>
            <button type="button" onClick={() => pick('gps')} className="btn-soft w-full justify-start">
              <LocateFixed className="size-5" aria-hidden="true" />
              Mi ubicación
            </button>
            {[
              ['Tus paradas', saved.map((stop) => ({ stop, meters: undefined }))] as const,
              ['Cerca de ti', near] as const,
            ].map(
              ([title, list]) =>
                list.length > 0 && (
                  <section key={title} className="space-y-2">
                    <h2 className="section-title">{title}</h2>
                    <ul className="card divide-y divide-stone-100 overflow-hidden dark:divide-white/5">
                      {list.map(({ stop, meters }) => (
                        <li key={stop.id}>
                          <StopRow stop={stop} meters={meters} onPick={() => pick(stop.id)} />
                        </li>
                      ))}
                    </ul>
                  </section>
                )
            )}
          </>
        )}
      </Page>
    </>
  );
}
