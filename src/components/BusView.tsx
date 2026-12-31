import { STOP_MAP, stopName } from '../data/network';
import { findTrip } from '../utils/schedule';
import { addDays, formatDateLong, formatTime, getLocalNow } from '../utils/time';
import { StopTimeline } from './StopTimeline';
import { Empty, LineBadge, Page, PageHeader } from './ui';

export function BusView({ id, now }: { id: string; now: Date }) {
  const found = findTrip(id);
  if (!found) {
    return (
      <>
        <PageHeader title="Autobús" back="#/" />
        <Page>
          <Empty>Ese viaje ya no está en el horario. Puede haber cambiado: busca otra vez la parada.</Empty>
        </Page>
      </>
    );
  }
  const { trip, position, serviceDate } = found;
  const { route, offsets, start } = trip;
  const local = getLocalNow(now);
  // Minutos de «ahora» en el día de servicio del viaje.
  const clock =
    serviceDate === local.dateKey
      ? local.minutes
      : serviceDate === addDays(local.dateKey, -1)
        ? local.minutes + 1440
        : serviceDate < local.dateKey
          ? Infinity
          : -1;
  const passed = offsets.filter((o) => start + o < clock).length;
  const running = passed > 0 && passed < offsets.length;

  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <LineBadge line={route.line} small />
            {route.headsign}
          </span>
        }
        subtitle={`${formatTime(found.minutes)} en ${stopName(route.stops[position])}`}
        back={`#/parada/${route.stops[position]}`}
      />
      <Page>
        <p className="px-1 text-[15px]">
          <span className="block font-semibold first-letter:uppercase">{formatDateLong(serviceDate)}</span>
          <span className="muted">
            {running
              ? `Según el horario, ahora iría hacia ${stopName(route.stops[passed])}. No es su posición real.`
              : passed
                ? 'Este viaje ya ha terminado.'
                : `Sale de ${stopName(route.stops[0])} a las ${formatTime(start)}.`}
          </span>
        </p>
        <StopTimeline
          line={route.line}
          items={route.stops.map((stopId, i) => ({
            stop: STOP_MAP.get(stopId)!,
            time: formatTime(start + offsets[i]),
            dim: i < position || start + offsets[i] < clock,
            current: i === position,
          }))}
        />
      </Page>
    </>
  );
}
