import { generate, isCurrentTimetableStation, isPublishedBgPath, stationById, stationName, type Trip } from './data';
import { applyLive, type EnrichedTrip, type LiveUpdate } from './live';

/** A named route the user follows regularly, optionally with push notifications. */
export type SavedRoute = {
  id: string;
  name: string;
  from: string;
  to: string;
  departureTime: string;
  warnMinutes: number;
  walkMinutes: number;
  enabled: boolean;
};

const ROUTE_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidRouteTime(value: string): boolean {
  return ROUTE_TIME.test(value);
}

/** Minutes since midnight for an HH:MM route departure time. */
export function routeDepartureMinute(value: string): number {
  if (!isValidRouteTime(value)) return 0;
  const [hours = '0', minutes = '0'] = value.split(':');
  return Number(hours) * 60 + Number(minutes);
}

/** User-defined route name, falling back to its station pair. */
export function savedRouteLabel(route: Pick<SavedRoute, 'name' | 'from' | 'to'>, locale: string): string {
  const name = route.name.trim();
  if (name) return name;
  return `${stationName(stationById(route.from), locale)} → ${stationName(stationById(route.to), locale)}`;
}

function finiteMinutes(value: unknown, fallback: number, min: number, max: number): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, Math.round(number)));
}

/** Validate a persisted or submitted route, returning null when it cannot be used. */
export function sanitizeSavedRoute(value: unknown, fallbackId = 'route'): SavedRoute | null {
  if (typeof value !== 'object' || value === null) return null;
  const raw = value as Partial<SavedRoute>;
  if (typeof raw.from !== 'string' || typeof raw.to !== 'string' || raw.from === raw.to) return null;
  if (!isCurrentTimetableStation(raw.from) || !isCurrentTimetableStation(raw.to) || !isPublishedBgPath(raw.from, raw.to)) return null;
  if (typeof raw.departureTime !== 'string' || !isValidRouteTime(raw.departureTime)) return null;
  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 64) : fallbackId,
    name: typeof raw.name === 'string' ? raw.name.trim().slice(0, 60) : '',
    from: raw.from,
    to: raw.to,
    departureTime: raw.departureTime,
    warnMinutes: finiteMinutes(raw.warnMinutes, 10, 1, 120),
    walkMinutes: finiteMinutes(raw.walkMinutes, 5, 0, 120),
    enabled: raw.enabled === true,
  };
}

/** Today's run for a route that departs closest to its configured time (within one hour). */
export function routePreferredTrip(route: Pick<SavedRoute, 'from' | 'to' | 'departureTime'>, now = new Date()): Trip | undefined {
  const target = routeDepartureMinute(route.departureTime);
  const preferred = [...generate(route.from, route.to, 0, now)].sort((a, b) => Math.abs(a.depart - target) - Math.abs(b.depart - target) || a.depart - b.depart)[0];
  return preferred && Math.abs(preferred.depart - target) <= 60 ? preferred : undefined;
}

/** Upcoming, non-cancelled departures for a saved route today, with live status applied. */
export function upcomingRouteTrips(route: Pick<SavedRoute, 'from' | 'to'>, updates: LiveUpdate[], now = new Date()): EnrichedTrip[] {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return applyLive(generate(route.from, route.to, 0, now), updates, now)
    .filter((trip) => trip.status !== 'cancelled' && trip.depart + (trip.delay ?? 0) >= nowMin - 1)
    .sort((a, b) => a.depart + (a.delay ?? 0) - (b.depart + (b.delay ?? 0)) || a.number - b.number);
}

/** Enabled routes whose preferred train number matches an incoming live update. */
export function matchingRouteTrips(routes: SavedRoute[], trainNumber: number, now = new Date()): Array<{ route: SavedRoute; trip: Trip }> {
  const matches: Array<{ route: SavedRoute; trip: Trip }> = [];
  for (const route of routes) {
    if (!route.enabled) continue;
    const preferred = routePreferredTrip(route, now);
    if (preferred?.number === trainNumber) matches.push({ route, trip: preferred });
  }
  return matches;
}
