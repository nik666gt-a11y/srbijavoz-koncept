import { laneOffset, type BgVozRouteId } from './routes';

export type NetworkStation = {
  id: string;
  x: number;
  y: number;
  label: { dx: number; dy: number; anchor: 'start' | 'middle' | 'end' };
};

export type NetworkLink = {
  from: string;
  to: string;
  routes: BgVozRouteId[];
};

export type RoutePoint = { stationId: string; x: number; y: number };

export const NETWORK_WIDTH = 390;
export const NETWORK_HEIGHT = 700;
export const RAIL_WIDTH = 8;
export const LANE_WIDTH = 3.5;

export const NETWORK_STATIONS: NetworkStation[] = [
  { id: 'batajnica', x: 60, y: 60, label: { dx: 10, dy: 4, anchor: 'start' } },
  { id: 'kamendin', x: 83, y: 103, label: { dx: 10, dy: 4, anchor: 'start' } },
  { id: 'zemunpolje', x: 105, y: 147, label: { dx: 10, dy: 4, anchor: 'start' } },
  { id: 'altina', x: 128, y: 190, label: { dx: 10, dy: 4, anchor: 'start' } },
  { id: 'zemun', x: 150, y: 233, label: { dx: 10, dy: 4, anchor: 'start' } },
  { id: 'tosinbunar', x: 173, y: 277, label: { dx: -14, dy: 6, anchor: 'end' } },
  // Beograd Centar is the interchange where all three routes meet.
  { id: 'beograd', x: 195, y: 320, label: { dx: -12, dy: 4, anchor: 'end' } },
  { id: 'karadjordjevpark', x: 221, y: 289, label: { dx: 10, dy: 8, anchor: 'start' } },
  { id: 'vukovspomenik', x: 246, y: 257, label: { dx: 10, dy: 8, anchor: 'start' } },
  { id: 'pancevackimost', x: 272, y: 226, label: { dx: 10, dy: 8, anchor: 'start' } },
  { id: 'krnjacamost', x: 298, y: 194, label: { dx: 10, dy: 8, anchor: 'start' } },
  { id: 'krnjaca', x: 323, y: 163, label: { dx: 10, dy: 8, anchor: 'start' } },
  { id: 'sebes', x: 349, y: 131, label: { dx: -8, dy: -16, anchor: 'end' } },
  { id: 'ovca', x: 375, y: 100, label: { dx: -8, dy: -16, anchor: 'end' } },
  { id: 'rakovica', x: 195, y: 353, label: { dx: 12, dy: 4, anchor: 'start' } },
  { id: 'knezevac', x: 195, y: 385, label: { dx: 12, dy: 4, anchor: 'start' } },
  { id: 'kijevo', x: 195, y: 417, label: { dx: 12, dy: 4, anchor: 'start' } },
  { id: 'resnik', x: 195, y: 450, label: { dx: 12, dy: 4, anchor: 'start' } },
  { id: 'belareka', x: 195, y: 482, label: { dx: 12, dy: 4, anchor: 'start' } },
  { id: 'barajevocentar', x: 195, y: 514, label: { dx: 12, dy: 4, anchor: 'start' } },
  { id: 'velikiborak', x: 195, y: 547, label: { dx: 12, dy: 4, anchor: 'start' } },
  { id: 'leskovackolubarski', x: 195, y: 579, label: { dx: 12, dy: 4, anchor: 'start' } },
  { id: 'stepojevac', x: 195, y: 611, label: { dx: 12, dy: 4, anchor: 'start' } },
  { id: 'vreoci', x: 195, y: 644, label: { dx: 12, dy: 4, anchor: 'start' } },
  { id: 'lazarevac', x: 195, y: 676, label: { dx: 12, dy: 4, anchor: 'start' } },
];

export const ROUTE_PATHS: Record<BgVozRouteId, string[]> = {
  b: ['batajnica', 'kamendin', 'zemunpolje', 'altina', 'zemun', 'tosinbunar', 'beograd', 'karadjordjevpark', 'vukovspomenik', 'pancevackimost', 'krnjacamost', 'krnjaca', 'sebes', 'ovca'],
  o: [
    'ovca',
    'sebes',
    'krnjaca',
    'krnjacamost',
    'pancevackimost',
    'vukovspomenik',
    'karadjordjevpark',
    'beograd',
    'rakovica',
    'knezevac',
    'kijevo',
    'resnik',
    'belareka',
    'barajevocentar',
    'velikiborak',
    'leskovackolubarski',
    'stepojevac',
    'vreoci',
    'lazarevac',
  ],
  r: ['beograd', 'rakovica', 'knezevac', 'kijevo', 'resnik', 'belareka', 'barajevocentar', 'velikiborak', 'leskovackolubarski', 'stepojevac', 'vreoci', 'lazarevac'],
};

const ROUTE_ORDER: BgVozRouteId[] = ['b', 'o', 'r'];
const STATION_BY_ID = new Map(NETWORK_STATIONS.map((station) => [station.id, station]));
const linkKey = (a: string, b: string): string => [a, b].sort().join('~');

const linkMap = new Map<string, NetworkLink>();
for (const routeId of ROUTE_ORDER) {
  const path = ROUTE_PATHS[routeId];
  for (let index = 0; index < path.length - 1; index += 1) {
    const from = path[index];
    const to = path[index + 1];
    if (!from || !to) continue;
    const key = linkKey(from, to);
    const existing = linkMap.get(key);
    if (existing) {
      if (!existing.routes.includes(routeId)) existing.routes.push(routeId);
    } else {
      linkMap.set(key, { from, to, routes: [routeId] });
    }
  }
}
for (const link of linkMap.values()) {
  link.routes.sort((a, b) => ROUTE_ORDER.indexOf(a) - ROUTE_ORDER.indexOf(b));
}

export const NETWORK_LINKS: NetworkLink[] = [...linkMap.values()];
const LINK_BY_KEY = new Map(NETWORK_LINKS.map((link) => [linkKey(link.from, link.to), link]));

const stationPoint = (stationId: string): NetworkStation => {
  const station = STATION_BY_ID.get(stationId);
  if (!station) throw new Error(`Unknown BG:VOZ map station: ${stationId}`);
  return station;
};

const linkNormal = (link: NetworkLink): { x: number; y: number } => {
  const from = stationPoint(link.from);
  const to = stationPoint(link.to);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  return { x: -dy / length, y: dx / length };
};

const routesByStation = new Map<string, Set<BgVozRouteId>>();
for (const link of NETWORK_LINKS) {
  for (const stationId of [link.from, link.to]) {
    const routes = routesByStation.get(stationId) ?? new Set<BgVozRouteId>();
    for (const routeId of link.routes) routes.add(routeId);
    routesByStation.set(stationId, routes);
  }
}

export function stationRoutes(stationId: string): BgVozRouteId[] {
  const routes = routesByStation.get(stationId);
  return ROUTE_ORDER.filter((routeId) => routes?.has(routeId));
}

/** Points for one route, offset from the shared rail centreline on shared links. */
export function routePoints(routeId: BgVozRouteId): RoutePoint[] {
  const path = ROUTE_PATHS[routeId];
  return path.map((stationId, index) => {
    const station = stationPoint(stationId);
    const previous = path[index - 1];
    const next = path[index + 1];
    const offsets: number[] = [];
    const normals: { x: number; y: number }[] = [];

    for (const neighbour of [previous, next]) {
      if (!neighbour) continue;
      const link = LINK_BY_KEY.get(linkKey(stationId, neighbour));
      if (!link) continue;
      const laneIndex = link.routes.indexOf(routeId);
      if (laneIndex < 0) continue;
      offsets.push(laneOffset(laneIndex, link.routes.length));
      normals.push(linkNormal(link));
    }

    const offset = offsets.length ? offsets.reduce((sum, value) => sum + value, 0) / offsets.length : 0;
    let nx = normals.reduce((sum, normal) => sum + normal.x, 0);
    let ny = normals.reduce((sum, normal) => sum + normal.y, 0);
    const length = Math.hypot(nx, ny) || 1;
    nx /= length;
    ny /= length;

    return { stationId, x: station.x + nx * offset, y: station.y + ny * offset };
  });
}

export function routePath(routeId: BgVozRouteId): string {
  return routePoints(routeId)
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(2)},${point.y.toFixed(2)}`)
    .join(' ');
}

/** Tangent through a station, used to rotate the white station capsule. */
export function stationTangent(stationId: string): number {
  const station = stationPoint(stationId);
  const links = NETWORK_LINKS.filter((link) => link.from === stationId || link.to === stationId);
  if (links.length <= 1) {
    const link = links[0];
    if (!link) return 0;
    const other = stationPoint(link.from === stationId ? link.to : link.from);
    return Math.atan2(other.y - station.y, other.x - station.x);
  }

  const vectors = links.map((link) => {
    const other = stationPoint(link.from === stationId ? link.to : link.from);
    return { x: other.x - station.x, y: other.y - station.y };
  });
  let bestDot = Number.POSITIVE_INFINITY;
  let tangent = 0;
  for (let i = 0; i < vectors.length; i += 1) {
    for (let j = i + 1; j < vectors.length; j += 1) {
      const a = vectors[i];
      const b = vectors[j];
      if (!a || !b) continue;
      const dot = (a.x * b.x + a.y * b.y) / (Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y) || 1);
      if (dot < bestDot) {
        bestDot = dot;
        tangent = Math.atan2(a.y, a.x);
      }
    }
  }
  return bestDot < -0.35 ? tangent : 0;
}

export function stationCapsuleSpan(stationId: string): number {
  return stationRoutes(stationId).length >= 2 ? 15 : 10;
}

export function stationCapsuleHeight(): number {
  return 7;
}

/** The interchange is drawn as a ring, not as a capsule across one link. */
export function isInterchange(stationId: string): boolean {
  return stationId === 'beograd';
}

/** Rotation for a capsule whose long axis runs across the tracks. */
export function stationCapsuleRotation(stationId: string): number {
  return (stationTangent(stationId) * 180) / Math.PI + 90;
}
