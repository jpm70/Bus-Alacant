import { STOPS, STOP_MAP, Stop } from '../data/network';
import { Point, distanceMeters, walkMinutes } from './geo';
import { Trip, getTripsForDate } from './schedule';
import { addDays } from './time';

export interface WalkLeg {
  kind: 'walk';
  minutes: number;
  /** null = el punto de origen o de destino */
  from: string | null;
  to: string | null;
}

export interface RideLeg {
  kind: 'ride';
  trip: Trip;
  board: number;
  alight: number;
  /** Minutos desde la medianoche del día consultado. */
  departure: number;
  arrival: number;
}

export type Leg = WalkLeg | RideLeg;

export interface Journey {
  legs: Leg[];
  departure: number;
  arrival: number;
  transfers: number;
}

/** Cuatro: desde los polígonos hay que ir primero hasta la cabecera y volver. */
const MAX_RIDES = 4;
const ACCESS_METERS = 600;
const TRANSFER_METERS = 300;
/** Margen en cada transbordo: el autobús no es puntual al minuto. */
const TRANSFER_SLACK = 3;
const CHUNK = 120;
/** El Turibús es turístico y lleva billete propio: no se propone para ir de un sitio a otro. */
const NOT_TRANSIT = new Set(['TURI']);

interface Label {
  arrival: number;
  /** Momento a partir del cual se puede subir a un bus aquí. */
  ready: number;
  leg: Leg | null;
  previous: Label | null;
}

interface DayTrip {
  trip: Trip;
  start: number;
}

/** Autobuses de ayer (madrugada), hoy y mañana, agrupados por recorrido. */
class Network {
  private byRoute = new Map<number, DayTrip[]>();
  private boardings = new Map<string, Array<{ time: number; trip: DayTrip }>>();

  constructor(dateKey: string) {
    for (const day of [-1, 0, 1]) {
      for (const trip of getTripsForDate(addDays(dateKey, day))) {
        if (NOT_TRANSIT.has(trip.route.line.id)) continue;
        const list = this.byRoute.get(trip.route.index);
        const entry = { trip, start: trip.start + day * 1440 };
        if (list) list.push(entry);
        else this.byRoute.set(trip.route.index, [entry]);
      }
    }
  }

  times(route: number, position: number) {
    const key = `${route}|${position}`;
    let list = this.boardings.get(key);
    if (!list) {
      list = (this.byRoute.get(route) ?? [])
        .map((trip) => ({ time: trip.start + trip.trip.offsets[position], trip }))
        .sort((a, b) => a.time - b.time);
      this.boardings.set(key, list);
    }
    return list;
  }

  /** Primer bus del recorrido que pasa por esa posición a partir de una hora. */
  next(route: number, position: number, from: number) {
    const list = this.times(route, position);
    let low = 0;
    let high = list.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (list[mid].time < from) low = mid + 1;
      else high = mid;
    }
    return list[low];
  }
}

let lastNetwork: { dateKey: string; network: Network } | null = null;
function getNetwork(dateKey: string): Network {
  if (lastNetwork?.dateKey !== dateKey) lastNetwork = { dateKey, network: new Network(dateKey) };
  return lastNetwork.network;
}

let neighbours: Map<string, Array<{ id: string; minutes: number }>> | null = null;
function getNeighbours(id: string) {
  neighbours ??= new Map(
    STOPS.map((a) => [
      a.id,
      STOPS.filter((b) => b !== a && distanceMeters(a, b) <= TRANSFER_METERS).map((b) => ({
        id: b.id,
        minutes: walkMinutes(distanceMeters(a, b)),
      })),
    ])
  );
  return neighbours.get(id)!;
}

/** Paradas a las que se llega andando; si no hay ninguna cerca, las tres más próximas. */
function reachable(point: Point): Map<string, number> {
  const near = STOPS.map((s) => ({ id: s.id, meters: distanceMeters(point, s) })).sort(
    (a, b) => a.meters - b.meters
  );
  const inRange = near.filter((s) => s.meters <= ACCESS_METERS);
  const chosen = inRange.length ? inRange : near.slice(0, 3).filter((s) => s.meters <= 2500);
  return new Map(chosen.map((s) => [s.id, walkMinutes(s.meters)]));
}

function toJourney(last: Label, egress: number): Journey {
  const legs: Leg[] = [];
  for (let l: Label | null = last; l; l = l.previous) if (l.leg) legs.unshift(l.leg);
  const rides = legs.filter((l): l is RideLeg => l.kind === 'ride');
  const access = legs[0].kind === 'walk' ? legs[0].minutes : 0;
  const lastRide = rides[rides.length - 1];
  if (egress > 0) {
    legs.push({ kind: 'walk', minutes: egress, from: lastRide.trip.route.stops[lastRide.alight], to: null });
  }
  return {
    legs,
    departure: rides[0].departure - access,
    arrival: lastRide.arrival + egress,
    transfers: rides.length - 1,
  };
}

/** Lo que cuenta para elegir: andar pesa el doble que ir en el bus. */
interface Candidate {
  journey: Journey;
  departure: number;
  arrival: number;
}

/**
 * Viajes que salen en [from, to). Es un RAPTOR por rangos: prueba las horas de salida de la
 * última a la primera y aprovecha lo ya calculado, así solo quedan viajes que mejoran algo.
 */
function searchRange(
  network: Network,
  access: Map<string, number>,
  egress: Map<string, number>,
  from: number,
  to: number,
  earliest: number
): Candidate[] {
  const departures = new Set<number>();
  for (const [id, walk] of access) {
    for (const { route, position } of STOP_MAP.get(id)!.boardings) {
      for (const { time } of network.times(route.index, position)) {
        if (time - walk >= from && time - walk < to) departures.add(time - 2 * walk);
      }
    }
  }

  const rounds: Array<Map<string, Label>> = Array.from({ length: MAX_RIDES + 1 }, () => new Map());
  const bestTarget: number[] = Array(MAX_RIDES + 1).fill(Infinity);
  const found: Candidate[] = [];

  for (const departAt of [...departures].sort((a, b) => b - a)) {
    let marked = new Set<string>();
    for (const [id, walk] of access) {
      const ready = Math.max(departAt + 2 * walk, earliest + walk);
      const leg: Leg | null = walk > 0 ? { kind: 'walk', minutes: walk, from: null, to: id } : null;
      rounds[0].set(id, { arrival: ready, ready, leg, previous: null });
      marked.add(id);
    }

    for (let ride = 1; ride <= MAX_RIDES && marked.size; ride++) {
      const before = rounds[ride - 1];
      const current = rounds[ride];
      const improved = new Map<string, Label>();
      const limit = Math.min(...bestTarget.slice(0, ride + 1));

      const queue = new Map<number, { stops: string[]; first: number }>();
      for (const id of marked) {
        for (const { route, position } of STOP_MAP.get(id)!.boardings) {
          const entry = queue.get(route.index);
          if (!entry) queue.set(route.index, { stops: route.stops, first: position });
          else if (position < entry.first) entry.first = position;
        }
      }

      for (const [route, { stops, first }] of queue) {
        let on: DayTrip | null = null;
        let board = 0;
        let boardLabel: Label | null = null;
        for (let i = first; i < stops.length; i++) {
          const id = stops[i];
          if (on) {
            const arrival = on.start + on.trip.offsets[i];
            if (arrival < limit && arrival < (current.get(id)?.arrival ?? Infinity)) {
              const label: Label = {
                arrival,
                ready: arrival + TRANSFER_SLACK,
                previous: boardLabel,
                leg: {
                  kind: 'ride',
                  trip: on.trip,
                  board,
                  alight: i,
                  departure: on.start + on.trip.offsets[board],
                  arrival,
                },
              };
              current.set(id, label);
              improved.set(id, label);
            }
          }
          const label = before.get(id);
          if (label && i < stops.length - 1) {
            const next = network.next(route, i, label.ready);
            if (next && (!on || next.time < on.start + on.trip.offsets[i])) {
              on = next.trip;
              board = i;
              boardLabel = label;
            }
          }
        }
      }

      let best: { label: Label; walk: number } | null = null;
      for (const [id, label] of improved) {
        const walk = egress.get(id);
        if (walk !== undefined && label.arrival + 2 * walk < Math.min(...bestTarget.slice(0, ride + 1))) {
          bestTarget[ride] = label.arrival + 2 * walk;
          best = { label, walk };
        }
      }
      if (best) {
        const journey = toJourney(best.label, best.walk);
        const first = journey.legs[0];
        found.push({
          journey,
          departure: journey.departure - (first.kind === 'walk' ? first.minutes : 0),
          arrival: bestTarget[ride],
        });
      }

      marked = new Set(improved.keys());
      for (const [id, label] of improved) {
        for (const { id: other, minutes } of getNeighbours(id)) {
          const arrival = label.arrival + minutes;
          if (arrival >= (current.get(other)?.arrival ?? Infinity)) continue;
          current.set(other, {
            arrival,
            ready: arrival + TRANSFER_SLACK,
            leg: { kind: 'walk', minutes, from: id, to: other },
            previous: label,
          });
          marked.add(other);
        }
      }
    }
  }
  return found;
}

export interface Plan {
  journeys: Journey[];
  /** Minutos si se va andando todo el camino. */
  walk: number;
}

/** Próximos viajes entre dos puntos, con los autobuses de esa fecha. */
export function planJourneys(
  origin: Point,
  destination: Point,
  dateKey: string,
  fromMinutes: number,
  limit = 5
): Plan {
  const walk = walkMinutes(distanceMeters(origin, destination));
  const network = getNetwork(dateKey);
  const access = reachable(origin);
  const egress = reachable(destination);
  const all: Candidate[] = [];

  for (let from = fromMinutes; from < fromMinutes + 1440 && all.length < limit; from += CHUNK) {
    all.push(...searchRange(network, access, egress, from, from + CHUNK, fromMinutes));
    // Con algo encontrado basta mirar un tramo más; de madrugada puede haber huecos de horas.
    if (all.length && from > fromMinutes) break;
  }

  // En trayectos cortos no se propone un bus que tarda más que ir andando.
  const journeys = all
    .filter((c) => c.journey.arrival - c.journey.departure < walk || walk > 20)
    .filter(
      (c, i, list) =>
        !list.some((o, j) => {
          if (o === c) return false;
          const better =
            o.departure >= c.departure &&
            o.arrival <= c.arrival &&
            o.journey.transfers <= c.journey.transfers;
          const equal =
            o.departure === c.departure &&
            o.arrival === c.arrival &&
            o.journey.transfers === c.journey.transfers;
          if (better) return !equal || j < i;
          // Un transbordo más tiene que ahorrar tiempo de verdad.
          return (
            o.journey.transfers < c.journey.transfers &&
            o.departure >= c.departure - 3 &&
            o.arrival <= c.arrival + 5
          );
        })
    )
    .map((c) => c.journey)
    .sort((a, b) => a.departure - b.departure || a.arrival - b.arrival)
    .slice(0, limit);
  return { journeys, walk };
}

export const toPoint = (stop: Stop): Point => ({ lat: stop.lat, lng: stop.lng });
