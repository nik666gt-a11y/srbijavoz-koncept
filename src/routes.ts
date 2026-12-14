import { getPublishedBgRuns, stationById, stationName, type Trip } from './data';
import type { Colors } from './theme';

/** Fixed colour keys for the three real BG:VOZ route classes. */
export type BgVozRouteId = 'b' | 'o' | 'r';

export type BgVozRoute = {
  id: BgVozRouteId;
  /** Single-letter marker used on the map and in compact badges. */
  code: string;
  colorKey: 'routeBlue' | 'routeRed' | 'routeGreen';
  /** Station order used to compose a localised legend label. */
  label: { main: string[]; alternate?: string[] };
};

export const BG_VOZ_ROUTE_B: BgVozRoute = {
  id: 'b',
  code: 'B',
  colorKey: 'routeBlue',
  label: { main: ['batajnica', 'beograd', 'ovca'] },
};

export const BG_VOZ_ROUTE_O: BgVozRoute = {
  id: 'o',
  code: 'O',
  colorKey: 'routeRed',
  label: { main: ['ovca', 'beograd', 'resnik'], alternate: ['lazarevac'] },
};

export const BG_VOZ_ROUTE_R: BgVozRoute = {
  id: 'r',
  code: 'R',
  colorKey: 'routeGreen',
  label: { main: ['beograd', 'resnik'], alternate: ['lazarevac'] },
};

export const BG_VOZ_ROUTE_LIST: BgVozRoute[] = [BG_VOZ_ROUTE_B, BG_VOZ_ROUTE_O, BG_VOZ_ROUTE_R];

const ROUTE_BY_ID: Record<BgVozRouteId, BgVozRoute> = {
  b: BG_VOZ_ROUTE_B,
  o: BG_VOZ_ROUTE_O,
  r: BG_VOZ_ROUTE_R,
};

export const routeById = (id: BgVozRouteId): BgVozRoute => ROUTE_BY_ID[id];

/** Resolve a fixed route from an official bundle group such as "ovca-resnik". */
export function routeForGroup(group: string | undefined): BgVozRoute | undefined {
  if (!group) return undefined;
  // Check Batajnica first: "main-batajnica-ovca" belongs to the blue through line.
  if (group.includes('batajnica')) return BG_VOZ_ROUTE_B;
  if (group.includes('ovca')) return BG_VOZ_ROUTE_O;
  if (group.includes('resnik') || group.includes('lazarevac')) return BG_VOZ_ROUTE_R;
  return undefined;
}

/**
 * Resolve a route for a generated trip. Trips created from the active bundle
 * carry `group`; older persisted trips fall back to the train number.
 */
export function routeForTrip(trip: Pick<Trip, 'group' | 'number'>): BgVozRoute | undefined {
  const direct = routeForGroup(trip.group);
  if (direct) return direct;
  const run = getPublishedBgRuns().find((item) => item.number === trip.number);
  return routeForGroup(run?.group);
}

export function routeColor(route: BgVozRoute, colors: Colors): string {
  return colors[route.colorKey];
}

/** Legend text with station names localised by the caller's language. */
export function routeLabel(route: BgVozRoute, locale: string): string {
  const name = (id: string): string => stationName(stationById(id), locale);
  const main = route.label.main.map(name).join(' – ');
  const alternate = route.label.alternate?.map(name).join(' / ');
  return alternate ? `${main} / ${alternate}` : main;
}

/**
 * Offset of one lane from the rail centreline.
 * One route stays centred; two routes sit at -2.5 / +2.5 px; three at -4 / 0 / +4 px.
 */
export function laneOffset(index: number, count: number): number {
  if (count <= 1) return 0;
  const clamped = Math.max(0, Math.min(index, count - 1));
  const spacing = count === 2 ? 5 : 4;
  return (clamped - (count - 1) / 2) * spacing;
}
