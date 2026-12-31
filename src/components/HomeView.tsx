import { LoaderCircle, LocateFixed } from 'lucide-react';
import { useState } from 'react';
import { STOP_MAP } from '../data/network';
import { nearestStops } from '../utils/geo';
import { locate, useLocation } from '../utils/hooks';
import { searchStops } from '../utils/schedule';
import { useStore } from '../utils/store';
import { getLocalNow } from '../utils/time';
import { DayNotices } from './DayNotices';
import { InstallCard } from './InstallCard';
import { SearchBox } from './SearchBox';
import { StopCard, StopRow } from './StopCard';
import { Empty, Page } from './ui';

/** A más distancia que esto, no se está en Alicante. */
const CITY_METERS = 8000;

export function HomeView({ now }: { now: Date }) {
  const [query, setQuery] = useState('');
  const { favorites, recents } = useStore();
  const location = useLocation();
  const results = searchStops(query);
  const near = location.point ? nearestStops(location.point, 8) : [];
  const outside = near.length > 0 && near[0].meters > CITY_METERS;
  const recentOnly = recents.filter((id) => !favorites.includes(id));

  return (
    <>
      <header className="x-safe bg-brand pt-[env(safe-area-inset-top)] text-white">
        <div className="mx-auto max-w-2xl pt-4 pb-5">
          <h1 className="mb-3 text-2xl font-extrabold tracking-tight">Bus Alacant</h1>
          <SearchBox value={query} onChange={setQuery} placeholder="Busca parada o número" />
        </div>
      </header>
      <Page>
        {query.trim() ? (
          <section aria-label="Resultados" aria-live="polite">
            {results.length ? (
              <ul className="card divide-y divide-stone-100 overflow-hidden dark:divide-white/5">
                {results.map((stop) => (
                  <li key={stop.id}>
                    <StopRow stop={stop} href={`#/parada/${stop.id}`} />
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>No hay paradas con «{query.trim()}». Prueba con la calle, un lugar cercano o el número del poste.</Empty>
            )}
          </section>
        ) : (
          <>
            <DayNotices date={getLocalNow(now).dateKey} />
            {favorites.length > 0 && (
              <section className="space-y-3">
                <h2 className="section-title">Tus paradas</h2>
                {favorites.map((id) => (
                  <StopCard key={id} stop={STOP_MAP.get(id)!} now={now} />
                ))}
              </section>
            )}

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="section-title">Cerca de ti</h2>
                {location.point && (
                  <button type="button" onClick={locate} className="flex min-h-11 items-center gap-1.5 px-2 text-sm font-semibold text-brand dark:text-rose-300">
                    {location.status === 'loading' ? (
                      <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <LocateFixed className="size-4" aria-hidden="true" />
                    )}
                    Actualizar
                  </button>
                )}
              </div>
              {!location.point && (
                <button type="button" onClick={locate} disabled={location.status === 'loading'} className="btn-primary min-h-14 w-full">
                  {location.status === 'loading' ? (
                    <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
                  ) : (
                    <LocateFixed className="size-5" aria-hidden="true" />
                  )}
                  {location.status === 'loading' ? 'Buscando dónde estás…' : 'Ver paradas cercanas'}
                </button>
              )}
              {location.status === 'error' && (
                <p role="alert" className="px-1 text-sm">
                  {location.error}
                </p>
              )}
              {outside ? (
                <Empty>Estás fuera de la zona del bus urbano de Alicante.</Empty>
              ) : (
                near.map(({ stop, meters }) => <StopCard key={stop.id} stop={stop} meters={meters} now={now} />)
              )}
              {!location.point && location.status !== 'error' && (
                <p className="muted px-1 text-sm">Tu ubicación se usa solo en el móvil. No se envía a ningún sitio.</p>
              )}
            </section>

            {recentOnly.length > 0 && (
              <section className="space-y-3">
                <h2 className="section-title">Consultadas hace poco</h2>
                <ul className="card divide-y divide-stone-100 overflow-hidden dark:divide-white/5">
                  {recentOnly.map((id) => (
                    <li key={id}>
                      <StopRow stop={STOP_MAP.get(id)!} href={`#/parada/${id}`} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <InstallCard />
          </>
        )}
      </Page>
    </>
  );
}
