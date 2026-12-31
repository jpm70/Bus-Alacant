import { STOPS, Stop } from '../data/network';

export interface Point {
  lat: number;
  lng: number;
}

/** Distancia en metros; aproximación plana, de sobra para una ciudad. */
export function distanceMeters(a: Point, b: Point): number {
  const y = (b.lat - a.lat) * 111_195;
  const x = (b.lng - a.lng) * 111_195 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(x, y);
}

/** Minutos andando: 4,5 km/h y un 30 % más que en línea recta por las calles. */
export const walkMinutes = (meters: number) => Math.ceil((meters * 1.3) / 75);

export const formatDistance = (meters: number) =>
  meters < 1000
    ? `${Math.round(meters / 10) * 10} m`
    : `${(meters / 1000).toFixed(1).replace('.', ',')} km`;

export function nearestStops(from: Point, limit = 12): Array<{ stop: Stop; meters: number }> {
  return STOPS.filter((s) => s.boardings.length > 0)
    .map((stop) => ({ stop, meters: distanceMeters(from, stop) }))
    .sort((a, b) => a.meters - b.meters)
    .slice(0, limit);
}
