import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

type Tags = Record<string, string>;
type OsmNode = { type: 'node'; id: number; lat: number; lon: number; tags?: Tags };
type OsmWay = { type: 'way'; id: number; nodes: number[]; tags: Tags };
type OsmElement = OsmNode | OsmWay | { type: string; id: number; tags?: Tags };
type OsmResponse = { elements: OsmElement[]; osm3s?: { timestamp_osm_base?: string } };
type Point = { id: string; lat: number; lon: number };
type RawEdge = { a: Point; b: Point; wayIds: number[]; tags: Tags };
type StationOut = { id: string; osmId: number; name: string; nameSr?: string; nameSrLatn?: string; uicRef?: string; lat: number; lng: number; rank: number; snapDistanceM?: number };
type GraphNode = { id: string; lat: number; lng: number; stationId?: string };
type GraphEdge = {
  id: string;
  from: string;
  to: string;
  lengthM: number;
  wayIds: number[];
  major: boolean;
  lod: { overview: [number, number][]; medium: [number, number][]; detailed: [number, number][] };
};

const root = resolve(import.meta.dirname, '..');
const rawDir = resolve(root, 'data/raw');
const endpoints = process.env.OVERPASS_URL ? [process.env.OVERPASS_URL] : ['https://overpass.kumi.systems/api/interpreter', 'https://overpass-api.de/api/interpreter'];
const refresh = process.argv.includes('--refresh');
const wait = (ms: number) => new Promise<void>((resolveWait) => setTimeout(resolveWait, ms));

const routeQuery = `[out:json][timeout:180];\narea["ISO3166-1"="RS"][admin_level=2]->.rs;\nrelation["route"="train"](area.rs);\nway(r);\nout body;\n>;\nout skel qt;`;
const stationQuery = `[out:json][timeout:180];\narea["ISO3166-1"="RS"][admin_level=2]->.rs;\nnode["railway"~"^(station|halt)$"](area.rs);\nout body;`;
const fallbackQuery = `[out:json][timeout:180];\narea["ISO3166-1"="RS"][admin_level=2]->.rs;\nway["railway"="rail"](area.rs)[!"service"];\nout body;\n>;\nout skel qt;`;

async function loadQuery(file: string, query: string): Promise<OsmResponse> {
  const target = resolve(rawDir, file);
  if (!refresh) {
    try {
      const cached = JSON.parse(await readFile(target, 'utf8')) as OsmResponse;
      if (cached.elements.length > 0) return cached;
    } catch {
      /* fetch the missing snapshot */
    }
  }
  let lastError: unknown;
  for (const [attempt, apiEndpoint] of endpoints.entries()) {
    try {
      const response = await fetch(apiEndpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'SrbijaVoz-koncept-map-builder/0.1 (offline repository data)' },
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(240_000),
      });
      if (!response.ok) throw new Error(`Overpass returned HTTP ${response.status} from ${apiEndpoint}`);
      const content = await response.text();
      const result = JSON.parse(content) as OsmResponse;
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, `${JSON.stringify(result)}\n`, 'utf8');
      return result;
    } catch (error) {
      lastError = error;
      if (attempt < endpoints.length - 1) await wait((attempt + 1) * 4_000);
    }
  }
  throw new Error(`Unable to fetch ${file}: ${String(lastError)}`);
}

const radians = (value: number) => (value * Math.PI) / 180;
function distanceM(a: Point, b: Point): number {
  const lat = radians((a.lat + b.lat) / 2);
  const x = radians(b.lon - a.lon) * Math.cos(lat);
  const y = radians(b.lat - a.lat);
  return Math.hypot(x, y) * 6_371_000;
}
function interpolate(a: Point, b: Point, t: number, id: string): Point {
  return { id, lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t };
}
function project(point: Point, a: Point, b: Point): { t: number; point: Point; distance: number } {
  const cosLat = Math.cos(radians(point.lat));
  const vx = radians(b.lon - a.lon) * cosLat;
  const vy = radians(b.lat - a.lat);
  const wx = radians(point.lon - a.lon) * cosLat;
  const wy = radians(point.lat - a.lat);
  const vv = vx * vx + vy * vy;
  const t = vv === 0 ? 0 : Math.max(0, Math.min(1, (wx * vx + wy * vy) / vv));
  const projected = interpolate(a, b, t, `snap:${a.id}:${b.id}`);
  return { t, point: projected, distance: distanceM(point, projected) };
}
function pointLineDistance(p: Point, a: Point, b: Point): number {
  return project(p, a, b).distance;
}
function simplify(points: Point[], toleranceM: number): Point[] {
  if (points.length <= 2) return points;
  let maxDistance = 0;
  let maxIndex = 0;
  const start = points[0];
  const end = points[points.length - 1];
  if (!start || !end) return points;
  for (let i = 1; i < points.length - 1; i += 1) {
    const point = points[i];
    if (!point) continue;
    const d = pointLineDistance(point, start, end);
    if (d > maxDistance) {
      maxDistance = d;
      maxIndex = i;
    }
  }
  if (maxDistance <= toleranceM) return [start, end];
  const left = simplify(points.slice(0, maxIndex + 1), toleranceM);
  const right = simplify(points.slice(maxIndex), toleranceM);
  return [...left.slice(0, -1), ...right];
}
function rounded(point: Point): [number, number] {
  return [Number(point.lon.toFixed(5)), Number(point.lat.toFixed(5))];
}
function nameOf(tags: Tags): string | undefined {
  return tags['name:sr-Latn'] ?? tags['name'] ?? tags['name:sr'] ?? tags['name:en'];
}
function transliterate(value: string): string {
  return value
    .replace(/Љ/g, 'Lj')
    .replace(/љ/g, 'lj')
    .replace(/Њ/g, 'Nj')
    .replace(/њ/g, 'nj')
    .replace(/Џ/g, 'Dž')
    .replace(/џ/g, 'dž')
    .replace(
      /[А-Яа-яЂђЈјЋћЏџЉљЊњ]/g,
      (letter) =>
        ({
          А: 'A',
          а: 'a',
          Б: 'B',
          б: 'b',
          В: 'V',
          в: 'v',
          Г: 'G',
          г: 'g',
          Д: 'D',
          д: 'd',
          Ђ: 'Đ',
          ђ: 'đ',
          Е: 'E',
          е: 'e',
          Ж: 'Ž',
          ж: 'ž',
          З: 'Z',
          з: 'z',
          И: 'I',
          и: 'i',
          Ј: 'J',
          ј: 'j',
          К: 'K',
          к: 'k',
          Л: 'L',
          л: 'l',
          М: 'M',
          м: 'm',
          Н: 'N',
          н: 'n',
          О: 'O',
          о: 'o',
          П: 'P',
          п: 'p',
          Р: 'R',
          р: 'r',
          С: 'S',
          с: 's',
          Т: 'T',
          т: 't',
          Ћ: 'Ć',
          ћ: 'ć',
          У: 'U',
          у: 'u',
          Ф: 'F',
          ф: 'f',
          Х: 'H',
          х: 'h',
          Ц: 'C',
          ц: 'c',
          Ч: 'Č',
          ч: 'č',
          Ш: 'Š',
          ш: 'š',
        })[letter] ?? letter,
    );
}
function stationRank(tags: Tags): number {
  if (tags.uic_ref || tags.railway === 'station') return tags.public_transport === 'station' ? 1 : 2;
  return tags.railway === 'halt' ? 3 : 4;
}
function allowedWay(way: OsmWay, relationWayIds: Set<number>, exclusions: Set<number>, manualIncludes: Set<number>): boolean {
  if (exclusions.has(way.id)) return false;
  const tags = way.tags;
  if (tags.railway !== 'rail' || tags.service || ['industrial', 'military'].includes(tags.usage ?? '')) return false;
  if (['abandoned', 'disused', 'construction', 'razed', 'proposed'].includes(tags.disused ?? tags.abandoned ?? tags.construction ?? '')) return false;
  return relationWayIds.has(way.id) || manualIncludes.has(way.id) || tags.passenger === 'yes';
}

const routes = await loadQuery('train-routes.json', routeQuery);
await wait(5_000);
const stationsResponse = await loadQuery('stations.json', stationQuery);
await wait(5_000);
let fallback: OsmResponse = { elements: [] };
let fallbackQueryError: string | null = null;
if (process.argv.includes('--fetch-fallback')) {
  try {
    fallback = await loadQuery('rail-fallback.json', fallbackQuery);
  } catch (error) {
    fallbackQueryError = String(error);
  }
} else {
  try {
    fallback = JSON.parse(await readFile(resolve(rawDir, 'rail-fallback.json'), 'utf8')) as OsmResponse;
  } catch {
    fallbackQueryError = 'Not fetched yet. Run npm run build:map-data -- --fetch-fallback to compare unclassified railways.';
  }
}
const routeWays = routes.elements.filter((item): item is OsmWay => item.type === 'way');
const fallbackWays = fallback.elements.filter((item): item is OsmWay => item.type === 'way');
const relationWayIds = new Set(routeWays.map((way) => way.id));
const exclusionsData = JSON.parse(await readFile(resolve(root, 'data/map-exclusions.json'), 'utf8')) as { excludeWayIds: number[]; includeWayIds: number[] };
const exclusions = new Set(exclusionsData.excludeWayIds);
const manualIncludes = new Set(exclusionsData.includeWayIds);
const nodes = new Map<number, Point>();
for (const element of [...routes.elements, ...fallback.elements]) {
  if (element.type === 'node' && 'lat' in element && 'lon' in element) nodes.set(element.id, { id: String(element.id), lat: element.lat, lon: element.lon });
}
const uniqueWays = new Map<number, OsmWay>();
for (const way of [...routeWays, ...fallbackWays]) uniqueWays.set(way.id, way);
const includedWays = [...uniqueWays.values()].filter((way) => allowedWay(way, relationWayIds, exclusions, manualIncludes));
const segments = new Map<string, RawEdge>();
for (const way of includedWays) {
  for (let i = 0; i < way.nodes.length - 1; i += 1) {
    const aid = way.nodes[i];
    const bid = way.nodes[i + 1];
    if (aid === undefined || bid === undefined) continue;
    const a = nodes.get(aid);
    const b = nodes.get(bid);
    if (!a || !b || distanceM(a, b) > 5_000) continue;
    const key = aid < bid ? `${aid}:${bid}` : `${bid}:${aid}`;
    const prior = segments.get(key);
    if (prior) prior.wayIds.push(way.id);
    else segments.set(key, { a, b, wayIds: [way.id], tags: way.tags });
  }
}

const stationElements = stationsResponse.elements.filter((item): item is OsmNode => item.type === 'node' && 'lat' in item && 'lon' in item && item.tags !== undefined);
const stationOut: StationOut[] = [];
const unmatched: Array<{ osmId: number; name: string; distanceM: number }> = [];
const edgeCuts = new Map<string, Array<{ t: number; point: Point; stationId: string }>>();
for (const item of stationElements) {
  const tags = item.tags ?? {};
  const sourceName = nameOf(tags);
  if (!sourceName) continue;
  const name = transliterate(sourceName);
  const sourcePoint: Point = { id: String(item.id), lat: item.lat, lon: item.lon };
  let closest: { edgeKey: string; t: number; point: Point; distance: number } | undefined;
  for (const [edgeKey, edge] of segments) {
    const candidate = project(sourcePoint, edge.a, edge.b);
    if (!closest || candidate.distance < closest.distance) closest = { edgeKey, ...candidate };
  }
  const stationId = `osm-${item.id}`;
  const rank = stationRank(tags);
  const station: StationOut = {
    id: stationId,
    osmId: item.id,
    name,
    ...((tags['name:sr'] ?? (/[А-Яа-яЂђЈјЋћЏџЉљЊњ]/.test(sourceName) ? sourceName : undefined)) ? { nameSr: tags['name:sr'] ?? sourceName } : {}),
    nameSrLatn: tags['name:sr-Latn'] ?? name,
    ...(tags.uic_ref ? { uicRef: tags.uic_ref } : {}),
    lat: Number(item.lat.toFixed(5)),
    lng: Number(item.lon.toFixed(5)),
    rank,
  };
  if (!closest || closest.distance > 150) {
    unmatched.push({ osmId: item.id, name, distanceM: closest ? Math.round(closest.distance) : -1 });
    stationOut.push(station);
    continue;
  }
  station.snapDistanceM = Math.round(closest.distance);
  const cuts = edgeCuts.get(closest.edgeKey) ?? [];
  cuts.push({ t: closest.t, point: { ...closest.point, id: stationId }, stationId });
  edgeCuts.set(closest.edgeKey, cuts);
  station.lat = Number(closest.point.lat.toFixed(5));
  station.lng = Number(closest.point.lon.toFixed(5));
  stationOut.push(station);
}

const graphSegments: RawEdge[] = [];
for (const [edgeKey, edge] of segments) {
  const cuts = (edgeCuts.get(edgeKey) ?? []).sort((x, y) => x.t - y.t);
  const points = [edge.a, ...cuts.filter((cut) => cut.t > 0.00001 && cut.t < 0.99999).map((cut) => cut.point), edge.b];
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    if (a && b && a.id !== b.id) graphSegments.push({ ...edge, a, b });
  }
}

const adjacency = new Map<string, Array<{ edge: RawEdge; next: Point }>>();
for (const edge of graphSegments) {
  adjacency.set(edge.a.id, [...(adjacency.get(edge.a.id) ?? []), { edge, next: edge.b }]);
  adjacency.set(edge.b.id, [...(adjacency.get(edge.b.id) ?? []), { edge, next: edge.a }]);
}
const stationIds = new Map(stationOut.map((station) => [station.id, station.id]));
const critical = new Set([...adjacency].filter(([id, links]) => links.length !== 2 || stationIds.has(id)).map(([id]) => id));
const nodesOut = new Map<string, GraphNode>();
for (const id of critical) {
  const point = [...(adjacency.get(id) ?? [])][0]?.edge.a.id === id ? [...(adjacency.get(id) ?? [])][0]?.edge.a : [...(adjacency.get(id) ?? [])][0]?.edge.b;
  if (point) nodesOut.set(id, { id, lat: Number(point.lat.toFixed(5)), lng: Number(point.lon.toFixed(5)), ...(stationIds.has(id) ? { stationId: id } : {}) });
}
const visited = new Set<RawEdge>();
const graphEdges: GraphEdge[] = [];
for (const start of critical) {
  for (const link of adjacency.get(start) ?? []) {
    if (visited.has(link.edge)) continue;
    const path: Point[] = [link.edge.a.id === start ? link.edge.a : link.edge.b];
    let previous: string | undefined;
    let current = start;
    let edge = link.edge;
    let wayIds = new Set<number>();
    let major = false;
    while (!visited.has(edge)) {
      visited.add(edge);
      wayIds = new Set([...wayIds, ...edge.wayIds]);
      major ||= edge.tags.usage === 'main' || Number(edge.tags.tracks ?? '1') >= 2;
      const next = edge.a.id === current ? edge.b : edge.a;
      path.push(next);
      if (critical.has(next.id)) {
        const from = start;
        const to = next.id;
        const lengthM = path.slice(1).reduce((sum, point, index) => sum + distanceM(path[index]!, point), 0);
        const id = `${from}>${to}:${graphEdges.length}`;
        graphEdges.push({
          id,
          from,
          to,
          lengthM: Math.round(lengthM),
          wayIds: [...wayIds],
          major,
          lod: {
            overview: simplify(path, 100).map(rounded),
            medium: simplify(path, 30).map(rounded),
            detailed: simplify(path, 5).map(rounded),
          },
        });
        break;
      }
      const nextLink = (adjacency.get(next.id) ?? []).find((candidate) => candidate.next.id !== current && candidate.edge !== edge);
      if (!nextLink) break;
      previous = current;
      current = next.id;
      edge = nextLink.edge;
      if (previous === current) break;
    }
  }
}
const graph = { source: 'OpenStreetMap', generatedAt: new Date().toISOString(), osmTimestamp: routes.osm3s?.timestamp_osm_base ?? null, nodes: [...nodesOut.values()], edges: graphEdges };
const stationFile = { source: 'OpenStreetMap', generatedAt: new Date().toISOString(), stations: stationOut };
const timetable = JSON.parse(await readFile(resolve(root, 'src/bgvoz-2026-2027-timetable.json'), 'utf8')) as { runs: Array<{ stops: Array<{ stationId: string }> }> };
const appData = await readFile(resolve(root, 'src/data.ts'), 'utf8');
const appStations = [...appData.matchAll(/\{ id: '([^']+)', name: '([^']+)', lat: ([0-9.]+), lng: ([0-9.]+)/g)].map((match) => ({
  id: match[1] ?? '',
  name: match[2] ?? '',
  lat: Number(match[3]),
  lng: Number(match[4]),
}));
const normalizeName = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'dj')
    .toLocaleLowerCase('sr-Latn');
const stationOverrides = JSON.parse(await readFile(resolve(root, 'data/station-overrides.json'), 'utf8')) as Record<string, number>;
const stationsByOsmId = new Map(stationOut.map((station) => [station.osmId, station]));
const stationByNormalizedName = new Map<string, StationOut>();
for (const station of stationOut) {
  for (const candidate of [station.name, station.nameSr, station.nameSrLatn].filter((value): value is string => Boolean(value))) {
    stationByNormalizedName.set(normalizeName(candidate), station);
  }
}
const cityRouteMatch = /export const BG_VOZ_ROUTES: string\[\]\[\] = \[([\s\S]*?)\];/.exec(appData);
const allServiceStations = cityRouteMatch?.[1]?.match(/'([^']+)'/g)?.map((value) => value.slice(1, -1)) ?? [];
const scheduleStationIds = [...new Set(timetable.runs.flatMap((run) => run.stops.map((stop) => stop.stationId)))];
const userRouteStationIds = [...new Set(allServiceStations)];
const scheduleMapping = Object.fromEntries(
  scheduleStationIds.flatMap((id) => {
    const appStation = appStations.find((station) => station.id === id);
    if (!appStation) return [];
    const override = stationOverrides[id] ? stationsByOsmId.get(stationOverrides[id]) : undefined;
    const match = override ?? stationByNormalizedName.get(normalizeName(appStation.name));
    return match ? [[id, match.id]] : [];
  }),
);
const unmatchedScheduleStations = scheduleStationIds.filter((id) => !(id in scheduleMapping));
const unmatchedUserRouteStations = userRouteStationIds.filter(
  (id) => !(id in scheduleMapping) && !stationByNormalizedName.has(normalizeName(appStations.find((station) => station.id === id)?.name ?? '')),
);
const unmatchedStationDetails = unmatchedScheduleStations.map((id) => {
  const appStation = appStations.find((station) => station.id === id);
  if (!appStation) return { id, name: 'No existing station record' };
  const nearest = stationOut
    .map((station) => ({ station, distance: distanceM({ id, lat: appStation.lat, lon: appStation.lng }, { id: station.id, lat: station.lat, lon: station.lng }) }))
    .sort((a, b) => a.distance - b.distance)[0];
  return { id, name: appStation.name, nearestCandidate: nearest?.station.name ?? null, nearestOsmId: nearest?.station.osmId ?? null, distanceM: nearest ? Math.round(nearest.distance) : null };
});
const geojson = {
  type: 'FeatureCollection',
  features: [
    ...graphEdges.map((edge) => ({ type: 'Feature', properties: { id: edge.id, wayIds: edge.wayIds.join(','), major: edge.major }, geometry: { type: 'LineString', coordinates: edge.lod.medium } })),
    ...stationOut.map((station) => ({ type: 'Feature', properties: { id: station.id, name: station.name, rank: station.rank }, geometry: { type: 'Point', coordinates: [station.lng, station.lat] } })),
  ],
};
const fallbackUnverified = fallbackWays
  .filter((way) => !relationWayIds.has(way.id) && !manualIncludes.has(way.id) && !exclusions.has(way.id) && !['industrial', 'military'].includes(way.tags.usage ?? '') && !way.tags.service)
  .map((way) => way.id);
const components: string[][] = [];
const connected = new Set<string>();
for (const start of adjacency.keys()) {
  if (connected.has(start)) continue;
  const component: string[] = [];
  const queue = [start];
  connected.add(start);
  while (queue.length) {
    const current = queue.pop();
    if (!current) continue;
    component.push(current);
    for (const edge of adjacency.get(current) ?? []) {
      if (!connected.has(edge.next.id)) {
        connected.add(edge.next.id);
        queue.push(edge.next.id);
      }
    }
  }
  components.push(component);
}
const graphAdjacency = new Map<string, string[]>();
for (const edge of graphEdges) {
  graphAdjacency.set(edge.from, [...(graphAdjacency.get(edge.from) ?? []), edge.to]);
  graphAdjacency.set(edge.to, [...(graphAdjacency.get(edge.to) ?? []), edge.from]);
}
function isConnected(start: string, target: string): boolean {
  const queue = [start];
  const visited = new Set(queue);
  while (queue.length > 0) {
    const current = queue.pop();
    if (!current) continue;
    if (current === target) return true;
    for (const next of graphAdjacency.get(current) ?? [])
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
  }
  return false;
}
const failedScheduleLegs = [
  ...new Set(
    timetable.runs.flatMap((run) =>
      run.stops.slice(1).flatMap((stop, index) => {
        const previousStop = run.stops[index];
        const from = previousStop ? scheduleMapping[previousStop.stationId] : undefined;
        const to = scheduleMapping[stop.stationId];
        return from && to && !isConnected(from, to) ? [`${previousStop?.stationId}>${stop.stationId}`] : [];
      }),
    ),
  ),
];
const componentStations = components
  .map((component) => ({ size: component.length, stations: component.flatMap((id) => stationOut.filter((station) => station.id === id).map((station) => station.name)) }))
  .sort((a, b) => b.size - a.size);
const report = {
  generatedAt: new Date().toISOString(),
  osmTimestamp: routes.osm3s?.timestamp_osm_base ?? null,
  stationOsmTimestamp: stationsResponse.osm3s?.timestamp_osm_base ?? null,
  routeRelationWays: routeWays.length,
  fallbackWays: fallbackWays.length,
  fallbackQueryError,
  includedWays: includedWays.length,
  graphNodes: graph.nodes.length,
  graphEdges: graph.edges.length,
  connectedComponents: components.length,
  componentSizes: components.map((component) => component.length).sort((a, b) => b - a),
  componentStations,
  stations: stationOut.length,
  unattachedStations: unmatched,
  scheduleStations: scheduleStationIds.length,
  unmatchedScheduleStations,
  unmatchedStationDetails,
  scheduleStationMapping: scheduleMapping,
  userRouteStations: userRouteStationIds.length,
  unmatchedUserRouteStations,
  failedScheduleLegs,
  fallbackUnverifiedWayIds: fallbackUnverified,
  graphBytes: Buffer.byteLength(JSON.stringify(graph)),
  geojsonBytes: Buffer.byteLength(JSON.stringify(geojson)),
};
if (process.argv.includes('--strict-schedule-map') && unmatchedScheduleStations.length > 0) throw new Error(`Schedule stations have no map match: ${unmatchedScheduleStations.join(', ')}`);
await mkdir(resolve(root, 'data'), { recursive: true });
await writeFile(resolve(root, 'data/graph.json'), `${JSON.stringify(graph)}\n`);
await writeFile(resolve(root, 'data/stations.json'), `${JSON.stringify(stationFile)}\n`);
await writeFile(resolve(root, 'data/railways.geojson'), `${JSON.stringify(geojson)}\n`);
await writeFile(resolve(root, 'data/schedule-station-map.json'), `${JSON.stringify(scheduleMapping, null, 2)}\n`);
await writeFile(resolve(root, 'data/map-report.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(
  JSON.stringify(
    {
      generatedAt: report.generatedAt,
      osmTimestamp: report.osmTimestamp,
      routeWays: report.routeRelationWays,
      includedWays: report.includedWays,
      fallbackWays: report.fallbackWays,
      unverifiedFallbackWayCount: report.fallbackUnverifiedWayIds.length,
      graphNodes: report.graphNodes,
      graphEdges: report.graphEdges,
      connectedComponents: report.connectedComponents,
      stationCount: report.stations,
      unmatchedScheduleStations: report.unmatchedScheduleStations,
      unmatchedUserRouteStations: report.unmatchedUserRouteStations,
      failedScheduleLegs: report.failedScheduleLegs,
      unattachedStationCount: report.unattachedStations.length,
      dataBytes: report.graphBytes + Buffer.byteLength(JSON.stringify(stationFile)),
    },
    null,
    2,
  ),
);
