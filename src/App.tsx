import { BusFront, Info, MapPin, Route as RouteIcon, TriangleAlert, WifiOff } from 'lucide-react';
import { useEffect } from 'react';
import { BusView } from './components/BusView';
import { HomeView } from './components/HomeView';
import { InfoView } from './components/InfoView';
import { LineView, LinesView } from './components/LinesView';
import { PickerView, PlannerView } from './components/PlannerView';
import { StopView } from './components/StopView';
import { LINE_MAP, STOP_MAP, TIMETABLE } from './data/network';
import { useAutoLocate, useNow, useOnline, useRoute } from './utils/hooks';
import { useStore } from './utils/store';
import { addDays, formatDateShort, getLocalNow, hasTimetable } from './utils/time';

const STALE_DAYS = 14;

const TABS = [
  { href: '#/', label: 'Paradas', icon: MapPin, views: ['', 'parada', 'bus'] },
  { href: '#/ir', label: 'Cómo ir', icon: RouteIcon, views: ['ir', 'elegir'] },
  { href: '#/lineas', label: 'Líneas', icon: BusFront, views: ['lineas', 'linea'] },
  { href: '#/info', label: 'Info', icon: Info, views: ['info'] },
];

export default function App() {
  const now = useNow();
  const [view = '', arg = '', extra] = useRoute();
  const { theme } = useStore();
  useAutoLocate();

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () =>
      document.documentElement.classList.toggle('dark', theme === 'dark' || (theme === 'auto' && media.matches));
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);

  const stop = STOP_MAP.get(arg);
  const line = LINE_MAP.get(arg);
  const title =
    view === 'parada' && stop ? stop.name : view === 'linea' && line ? `Línea ${line.id}` : TABS.find((t) => t.views.includes(view))?.label;
  useEffect(() => {
    document.title = view && title ? `${title} · Bus Alacant` : 'Bus Alacant · Próximos autobuses';
  }, [view, title]);

  return (
    <>
      <Notices now={now} />
      {view === 'parada' && stop ? (
        <StopView key={stop.id + (extra ?? '')} stop={stop} line={extra} now={now} />
      ) : view === 'bus' ? (
        <BusView id={arg} now={now} />
      ) : view === 'ir' ? (
        <PlannerView now={now} />
      ) : view === 'elegir' ? (
        <PickerView key={arg} field={arg === 'hasta' ? 'to' : 'from'} />
      ) : view === 'linea' && line ? (
        <LineView key={line.id} line={line} now={now} />
      ) : view === 'lineas' || view === 'linea' ? (
        <LinesView now={now} />
      ) : view === 'info' ? (
        <InfoView />
      ) : (
        <HomeView now={now} />
      )}
      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-white/10 dark:bg-coal/95"
      >
        <ul className="mx-auto grid max-w-2xl grid-cols-4">
          {TABS.map(({ href, label, icon: Icon, views }) => {
            const active = views.includes(view);
            return (
              <li key={href}>
                <a
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-15 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${
                    active ? 'text-brand dark:text-rose-300' : 'text-stone-600 dark:text-stone-400'
                  }`}
                >
                  <Icon className="size-6" aria-hidden="true" />
                  {label}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}

/** Avisa si no hay conexión, o si el horario guardado ya no es de fiar. */
function Notices({ now }: { now: Date }) {
  const online = useOnline();
  const today = getLocalNow(now).dateKey;
  const expired = !hasTimetable(today);
  const stale = today > addDays(TIMETABLE.checkedAt, STALE_DAYS);
  if (online && !expired && !stale) return null;
  const text = expired
    ? 'El horario guardado no cubre el día de hoy. Abre la app con conexión para renovarlo.'
    : stale
      ? `El horario guardado es del ${formatDateShort(TIMETABLE.checkedAt)} y puede haber cambiado. Abre la app con conexión para renovarlo.`
      : `Sin conexión. Ves el horario del ${formatDateShort(TIMETABLE.checkedAt)}.`;
  const Icon = expired || stale ? TriangleAlert : WifiOff;
  return (
    <div role="status" className="x-safe bg-amber-100 pt-[env(safe-area-inset-top)] text-amber-950">
      <p className="mx-auto flex max-w-2xl items-center gap-2 py-2 text-sm font-medium">
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        {text}
      </p>
    </div>
  );
}
