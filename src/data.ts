import publishedTimetable from './bgvoz-2026-timetable.json';

export type Station = { id: string; name: string; lat: number; lng: number; closedUntil?: string };
export type TrainType = 'Soko' | 'Regio' | 'InterCity' | 'BG:VOZ';
export type Status = 'scheduled' | 'onTime' | 'delayed' | 'cancelled';
export type Stop = { station: Station; time: number; departureTime?: number };
export type Trip = {
  id: string; number: number; type: TrainType; from: Station; to: Station;
  depart: number; arrive: number; duration: number;
  status: Status; delay: number; platform?: number; dayOffset: number; stops: Stop[]; publishedSchedule?: boolean;
};

export type TripFilters = { types: TrainType[]; statuses: Status[]; sort: 'time' | 'duration' };
export function filterTrips(trips: Trip[], filters: TripFilters): Trip[] {
  return trips
    .filter((trip) => (!filters.types.length || filters.types.includes(trip.type)) && (!filters.statuses.length || filters.statuses.includes(trip.status)))
    .sort((a, b) => filters.sort === 'duration' ? a.duration - b.duration : a.depart - b.depart);
}

export const STATIONS: Station[] = [
  { id: 'beograd', name: 'Beograd Centar', lat: 44.8044, lng: 20.4527 },
  { id: 'novisad', name: 'Novi Sad', lat: 45.2646, lng: 19.8346 },
  { id: 'subotica', name: 'Subotica', lat: 46.099, lng: 19.6686 },
  { id: 'nis', name: 'Niš', lat: 43.3263, lng: 21.906 },
  { id: 'kraljevo', name: 'Kraljevo', lat: 43.725, lng: 20.689 },
  { id: 'krusevac', name: 'Kruševac', lat: 43.581, lng: 21.334 },
  { id: 'valjevo', name: 'Valjevo', lat: 44.274, lng: 19.886 },
  { id: 'sid', name: 'Šid', lat: 45.127, lng: 19.226 },
  { id: 'pozega', name: 'Požega', lat: 43.847, lng: 20.038 },
  { id: 'uzice', name: 'Užice', lat: 43.857, lng: 19.845 },
  { id: 'bar', name: 'Bar', lat: 42.093, lng: 19.1 },
  { id: 'vranje', name: 'Vranje', lat: 42.551, lng: 21.9 },
  { id: 'leskovac', name: 'Leskovac', lat: 42.998, lng: 21.946 },
  { id: 'lapovo', name: 'Lapovo', lat: 44.186, lng: 21.09 },
  { id: 'starapazova', name: 'Stara Pazova', lat: 44.985, lng: 20.159 },
  { id: 'indjija', name: 'Inđija', lat: 45.048, lng: 20.083 },
  { id: 'ruma', name: 'Ruma', lat: 45.008, lng: 19.822 },
  { id: 'zrenjanin', name: 'Zrenjanin', lat: 45.383, lng: 20.381 },
  { id: 'sombor', name: 'Sombor', lat: 45.774, lng: 19.115 },
  { id: 'pancevo', name: 'Pančevo', lat: 44.873, lng: 20.65 },
  { id: 'kragujevac', name: 'Kragujevac', lat: 44.012, lng: 20.911 },
  { id: 'jagodina', name: 'Jagodina', lat: 43.978, lng: 21.258 },
  { id: 'pozarevac', name: 'Požarevac', lat: 44.622, lng: 21.187 },
  { id: 'smederevo', name: 'Smederevo', lat: 44.664, lng: 20.928 },
  { id: 'zajecar', name: 'Zaječar', lat: 43.903, lng: 22.285 },
  { id: 'pirot', name: 'Pirot', lat: 43.155, lng: 22.586 },
  { id: 'batajnica', name: 'Batajnica', lat: 44.9047, lng: 20.2796 },
  { id: 'kamendin', name: 'Kamendin', lat: 44.86722, lng: 20.32056 },
  { id: 'zemunpolje', name: 'Zemunsko polje', lat: 44.8628, lng: 20.3342 },
  { id: 'altina', name: 'Altina', lat: 44.8502, lng: 20.34555 },
  { id: 'zemun', name: 'Zemun', lat: 44.8511, lng: 20.4092 },
  { id: 'tosinbunar', name: 'Tošin bunar', lat: 44.8178, lng: 20.3984 },
  { id: 'novibeograd', name: 'Novi Beograd', lat: 44.8081, lng: 20.4229, closedUntil: '2026-12-31' },
  { id: 'karadjordjevpark', name: 'Karađorđev park', lat: 44.7954, lng: 20.4661 },
  { id: 'vukovspomenik', name: 'Vukov spomenik', lat: 44.8022, lng: 20.4774 },
  { id: 'pancevackimost', name: 'Pančevački most', lat: 44.8184, lng: 20.4896 },
  { id: 'krnjacamost', name: 'Krnjača most', lat: 44.8351, lng: 20.5164 },
  { id: 'krnjaca', name: 'Krnjača', lat: 44.8511, lng: 20.5262 },
  { id: 'sebes', name: 'Sebeš', lat: 44.8751, lng: 20.5418 },
  { id: 'ovca', name: 'Ovča', lat: 44.9019, lng: 20.5541 },
  { id: 'rakovica', name: 'Rakovica', lat: 44.7384, lng: 20.4478 },
  { id: 'knezevac', name: 'Kneževac', lat: 44.7224, lng: 20.4459 },
  { id: 'kijevo', name: 'Kijevo', lat: 44.7029, lng: 20.4386 },
  { id: 'resnik', name: 'Resnik', lat: 44.7007, lng: 20.4937 },
  { id: 'rzanje', name: 'Ržanje', lat: 44.6918, lng: 20.4614 },
  { id: 'ripanjkolonija', name: 'Ripanj kolonija', lat: 44.6598, lng: 20.5184 },
  { id: 'ripanj', name: 'Ripanj', lat: 44.6334, lng: 20.5312 },
  { id: 'klenje', name: 'Klenje', lat: 44.6156, lng: 20.5481 },
  { id: 'ripanjtunel', name: 'Ripanj tunel', lat: 44.6002, lng: 20.5621 },
  { id: 'remuna', name: 'Remuna', lat: 44.5864, lng: 20.5731 },
  { id: 'ralja', name: 'Ralja', lat: 44.5737, lng: 20.5948 },
  { id: 'sopotkosmajski', name: 'Sopot Kosmajski', lat: 44.5194, lng: 20.5785 },
  { id: 'vlaskopolje', name: 'Vlaško Polje', lat: 44.4682, lng: 20.6506 },
  { id: 'mladenovac', name: 'Mladenovac', lat: 44.4386, lng: 20.6952 },
  { id: 'belareka', name: 'Bela Reka', lat: 44.6722, lng: 20.491 },
  { id: 'pinosava', name: 'Pinosava', lat: 44.6712, lng: 20.4117 },
  { id: 'nenadovac', name: 'Nenadovac', lat: 44.6438, lng: 20.3484 },
  { id: 'barajevo', name: 'Barajevo', lat: 44.6324, lng: 20.3421 },
  { id: 'barajevocentar', name: 'Barajevo Centar', lat: 44.5761, lng: 20.4125 },
  { id: 'velikiborak', name: 'Veliki Borak', lat: 44.5181, lng: 20.3745 },
  { id: 'leskovackolubarski', name: 'Leskovac Kolubarski', lat: 44.4854, lng: 20.2924 },
  { id: 'stepojevac', name: 'Stepojevac', lat: 44.4767, lng: 20.2521 },
  { id: 'vreoci', name: 'Vreoci', lat: 44.4476, lng: 20.2634 },
  { id: 'lazarevac', name: 'Lazarevac', lat: 44.3838, lng: 20.2542 },
];

// Stop sequences transcribed from the published BG:VOZ 2025/2026 timetables.
export const BG_VOZ_ROUTES: string[][] = [
  ['batajnica', 'kamendin', 'zemunpolje', 'altina', 'zemun', 'tosinbunar', 'novibeograd', 'beograd', 'karadjordjevpark', 'vukovspomenik', 'pancevackimost', 'krnjacamost', 'krnjaca', 'sebes', 'ovca'],
  ['ovca', 'sebes', 'krnjaca', 'krnjacamost', 'pancevackimost', 'vukovspomenik', 'karadjordjevpark', 'beograd', 'rakovica', 'knezevac', 'kijevo', 'resnik'],
  ['beograd', 'rakovica', 'knezevac', 'kijevo', 'rzanje', 'resnik', 'ripanjkolonija', 'ripanj', 'klenje', 'ripanjtunel', 'remuna', 'ralja', 'sopotkosmajski', 'vlaskopolje', 'mladenovac'],
  ['beograd', 'pinosava', 'belareka', 'nenadovac', 'barajevo', 'barajevocentar', 'velikiborak', 'leskovackolubarski', 'stepojevac', 'vreoci', 'lazarevac'],
];

export const bgVozPathBetween = (fromId: string, toId: string): string[] | undefined => {
  for (const route of BG_VOZ_ROUTES) {
    const fromIndex = route.indexOf(fromId);
    const toIndex = route.indexOf(toId);
    if (fromIndex >= 0 && toIndex >= 0 && fromIndex !== toIndex) {
      const segment = route.slice(Math.min(fromIndex, toIndex), Math.max(fromIndex, toIndex) + 1);
      return fromIndex < toIndex ? segment : segment.reverse();
    }
  }
  return undefined;
};

export const bgVozNetworkPath = (fromId: string, toId: string): string[] | undefined => {
  if (fromId === toId) return [fromId];
  const visited = new Set([fromId]);
  const queue: string[][] = [[fromId]];
  while (queue.length > 0) {
    const path = queue.shift();
    const current = path?.at(-1);
    if (!path || !current) continue;
    const neighbors = BG_VOZ_ROUTES.flatMap((route) => {
      const index = route.indexOf(current);
      return index < 0 ? [] : [route[index - 1], route[index + 1]].filter((id): id is string => Boolean(id));
    });
    for (const next of neighbors) {
      if (visited.has(next)) continue;
      const nextPath = [...path, next];
      if (next === toId) return nextPath;
      visited.add(next);
      queue.push(nextPath);
    }
  }
  return undefined;
};

export const BG_VOZ_TIMETABLE_VALID_TO = publishedTimetable.validTo;
export const BG_VOZ_TIMETABLE_VALID_FROM = publishedTimetable.validFrom;
export type PublishedStop = { stationId: string; time: number; departureTime?: number };
export type PublishedRun = { number: number; group: string; stops: PublishedStop[]; weekdays?: number[] };
export const BG_VOZ_PUBLISHED_RUNS: PublishedRun[] = publishedTimetable.runs;
const PUBLISHED_STATION_IDS = new Set(BG_VOZ_PUBLISHED_RUNS.flatMap((run) => run.stops.map((stop) => stop.stationId)));
export function isPublishedBgPath(fromId: string, toId: string): boolean {
  return PUBLISHED_STATION_IDS.has(fromId) && PUBLISHED_STATION_IDS.has(toId) && fromId !== toId;
}
export function isPublishedBgStation(stationId: string): boolean {
  return PUBLISHED_STATION_IDS.has(stationId);
}
export function isBgVozStation(stationId: string): boolean {
  return BG_VOZ_ROUTES.some((route) => route.includes(stationId));
}
export function isPublishedBgTimetableValid(dayOffset: number, now = new Date()): boolean {
  const travelDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset);
  return travelDate >= new Date(`${BG_VOZ_TIMETABLE_VALID_FROM}T00:00:00`) && travelDate <= new Date(`${BG_VOZ_TIMETABLE_VALID_TO}T23:59:59`);
}

export const stationById = (id: string): Station => STATIONS.find((s) => s.id === id) ?? STATIONS[0];
export const stationClosedNow = (station: Station, date = new Date()): boolean => Boolean(station.closedUntil && date <= new Date(`${station.closedUntil}T23:59:59`));
export function stationName(station: Station, locale: string): string {
  if (!locale.startsWith('sr-Cyrl')) return station.name;
  return station.name
    .replace(/Dž/g, 'Џ').replace(/dž/g, 'џ').replace(/Lj/g, 'Љ').replace(/lj/g, 'љ').replace(/Nj/g, 'Њ').replace(/nj/g, 'њ')
    .replace(/[A-Za-zŠšČčĆćŽžĐđ]/g, (letter) => ({ A: 'А', a: 'а', B: 'Б', b: 'б', C: 'Ц', c: 'ц', Č: 'Ч', č: 'ч', Ć: 'Ћ', ć: 'ћ', D: 'Д', d: 'д', Đ: 'Ђ', đ: 'ђ', E: 'Е', e: 'е', F: 'Ф', f: 'ф', G: 'Г', g: 'г', H: 'Х', h: 'х', I: 'И', i: 'и', J: 'Ј', j: 'ј', K: 'К', k: 'к', L: 'Л', l: 'л', M: 'М', m: 'м', N: 'Н', n: 'н', O: 'О', o: 'о', P: 'П', p: 'п', R: 'Р', r: 'р', S: 'С', s: 'с', Š: 'Ш', š: 'ш', T: 'Т', t: 'т', U: 'У', u: 'у', V: 'В', v: 'в', Z: 'З', z: 'з', Ž: 'Ж', ž: 'ж' })[letter] ?? letter);
}
export function nearestStation(latitude: number, longitude: number): Station {
  const distance = (station: Station) => {
    const radians = (degrees: number) => degrees * Math.PI / 180;
    const dLat = radians(station.lat - latitude);
    const dLng = radians(station.lng - longitude);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(latitude)) * Math.cos(radians(station.lat)) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };
  return STATIONS.reduce((closest, station) => distance(station) < distance(closest) ? station : closest, STATIONS[0]);
}
export const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'dj').toLowerCase();
export const fmt = (m: number) => {
  const x = ((m % 1440) + 1440) % 1440;
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
};
export const dur = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`);

export function dayInfo(offset: number, locale = 'sr-Latn') {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const dayWords: Record<string, [string, string]> = { 'sr-Latn': ['Danas', 'Sutra'], 'sr-Cyrl': ['Данас', 'Сутра'], en: ['Today', 'Tomorrow'], ru: ['Сегодня', 'Завтра'] };
  const normalizedLocale = locale.startsWith('sr-Cyrl') ? 'sr-Cyrl' : locale.startsWith('en') ? 'en' : locale.startsWith('ru') ? 'ru' : 'sr-Latn';
  const [today, tomorrow] = dayWords[normalizedLocale];
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(d);
  const month = new Intl.DateTimeFormat(locale, { month: 'short' }).format(d);
  const label = offset === 0 ? today : offset === 1 ? tomorrow : weekday;
  return { dow: weekday, dom: d.getDate(), label: `${label}, ${d.getDate()} ${month}` };
}

const hash = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h;
};

const km = (a: Station, b: Station) => {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
};

function between(a: Station, b: Station): { s: Station; t: number }[] {
  const k = Math.cos((a.lat * Math.PI) / 180);
  const vx = (b.lng - a.lng) * k, vy = b.lat - a.lat, vv = vx * vx + vy * vy;
  const out: { s: Station; t: number }[] = [];
  for (const s of STATIONS) {
    if (s.id === a.id || s.id === b.id) continue;
    const wx = (s.lng - a.lng) * k, wy = s.lat - a.lat;
    const t = (wx * vx + wy * vy) / vv;
    const perp = Math.abs(wx * vy - wy * vx) / Math.sqrt(vv);
    if (t > 0.1 && t < 0.9 && perp < 0.12) out.push({ s, t });
  }
  return out.sort((p, q) => p.t - q.t).slice(0, 4);
}

const DEPARTS = [330, 430, 560, 725, 915, 1060, 1210];

// Mock podaci: deterministički generisani, ne odgovaraju stvarnom redu vožnje.
export function generate(fromId: string, toId: string, dayOffset: number, now = new Date()): Trip[] {
  const from = stationById(fromId), to = stationById(toId);
  if (isPublishedBgPath(fromId, toId)) return generatePublishedBgVoz(from, to, dayOffset, now);
  const bgPath = bgVozPathBetween(fromId, toId);
  if (bgPath || (isBgVozStation(fromId) && isBgVozStation(toId))) return [];
  const dist = km(from, to) * 1.25;
  const shift = hash(fromId + toId) % 25;
  const mid = between(from, to);
  return DEPARTS.map((base, i) => {
    const id = `${fromId}~${toId}~${dayOffset}~${i}`;
    const h = hash(id);
    const type: TrainType = i % 3 === 0 ? 'Soko' : i % 3 === 1 ? 'InterCity' : 'Regio';
    const speed = type === 'Soko' ? 95 : type === 'InterCity' ? 80 : 55;
    const duration = Math.max(15, Math.round((dist / speed) * 60) + 8);
    const depart = base + shift;
    const status: Status = h % 17 === 0 ? 'cancelled' : h % 10 >= 7 ? 'delayed' : 'onTime';
    return {
      id, number: 7000 + (h % 999), type, from, to, depart, arrive: depart + duration, duration,
      status, delay: status === 'delayed' ? 5 + (h % 20) : 0, platform: 1 + (h % 6), dayOffset,
      stops: [
        { station: from, time: depart },
        ...mid.map((m) => ({ station: m.s, time: depart + Math.round(m.t * duration) })),
        { station: to, time: depart + duration },
      ],
    };
  });
}

function isPublishedBgServiceDay(dayOffset: number, now: Date): boolean {
  const travelDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset);
  if (travelDate.getDay() === 0 || travelDate.getDay() === 6) return false;
  const key = `${travelDate.getFullYear()}-${String(travelDate.getMonth() + 1).padStart(2, '0')}-${String(travelDate.getDate()).padStart(2, '0')}`;
  return !(publishedTimetable.noServiceDates as string[]).includes(key);
}

function generatePublishedBgVoz(from: Station, to: Station, dayOffset: number, now: Date): Trip[] {
  if (!isPublishedBgTimetableValid(dayOffset, now) || !isPublishedBgServiceDay(dayOffset, now)) return [];
  const travelDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset);
  if (stationClosedNow(from, travelDate) || stationClosedNow(to, travelDate)) return [];
  return BG_VOZ_PUBLISHED_RUNS.flatMap((run) => {
    if (run.weekdays && !run.weekdays.includes(travelDate.getDay())) return [];
    const fromIndex = run.stops.findIndex((stop) => stop.stationId === from.id);
    if (fromIndex < 0) return [];
    const toIndex = run.stops.findIndex((stop, index) => index > fromIndex && stop.stationId === to.id);
    if (toIndex < 0) return [];
    const selectedStops = run.stops.slice(fromIndex, toIndex + 1);
    if (selectedStops.some((stop) => stationClosedNow(stationById(stop.stationId), travelDate))) return [];
    const departure = selectedStops[0]?.departureTime ?? selectedStops[0]?.time;
    const arrival = selectedStops.at(-1)?.time;
    if (departure === undefined || arrival === undefined || arrival <= departure) return [];
    const stops = selectedStops.map((stop) => ({ station: stationById(stop.stationId), time: stop.time, ...(stop.departureTime !== undefined ? { departureTime: stop.departureTime } : {}) }));
    return [{
      id: `${from.id}~${to.id}~${dayOffset}~bg${run.number}`, number: run.number, type: 'BG:VOZ' as const,
      from, to, depart: departure, arrive: arrival, duration: arrival - departure,
      status: 'scheduled' as const, delay: 0, dayOffset, stops, publishedSchedule: true,
    }];
  }).sort((a, b) => a.depart - b.depart || a.number - b.number);
}

export function tripFromId(id: string): Trip | undefined {
  const [f, t, d, i] = id.split('~');
  if (!f || !t || !d || !i) return undefined;
  const indexMatch = /^(?:bg)?(\d+)$/.exec(i);
  if (!indexMatch?.[1]) return undefined;
  const trips = generate(f, t, Number(d));
  return i.startsWith('bg') ? trips.find((trip) => trip.number === Number(indexMatch[1])) : trips[Number(indexMatch[1])];
}

export function departuresFrom(stationId: string, nowMin: number): Trip[] {
  if (isBgVozStation(stationId)) {
    if (!isPublishedBgStation(stationId)) return [];
    const runs = BG_VOZ_PUBLISHED_RUNS.flatMap((run) => {
      const index = run.stops.findIndex((stop) => stop.stationId === stationId);
      const terminal = run.stops.at(-1);
      if (index < 0 || index >= run.stops.length - 1 || !terminal) return [];
      return generate(stationId, terminal.stationId, 0).filter((trip) => trip.number === run.number && trip.depart >= nowMin - 5);
    });
    const unique = new Map<string, Trip>();
    for (const trip of runs) unique.set(`${trip.number}:${trip.depart}`, trip);
    return [...unique.values()].sort((a, b) => a.depart - b.depart).slice(0, 15);
  }
  const bgDests = BG_VOZ_ROUTES.flatMap((route) => {
    const index = route.indexOf(stationId);
    if (index < 0) return [];
    return [route[index - 1], route[index + 1]].filter((id): id is string => Boolean(id));
  });
  const dests = [...new Set([...bgDests, ...STATIONS.filter((s) => s.id !== stationId).slice(0, 8).map((s) => s.id)])].map(stationById);
  const departures = dests
    .flatMap((d) => generate(stationId, d.id, 0))
    .filter((t) => t.depart >= nowMin - 5)
    .sort((a, b) => a.depart - b.depart)
    .slice(0, 15);
  return departures;
}
