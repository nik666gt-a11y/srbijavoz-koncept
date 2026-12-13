import Constants from 'expo-constants';
import { departuresFrom, generate, getPublishedBgRuns, isPublishedBgStation, serviceDateKey, tripFromId, Trip } from './data';
import { parseFeed, type LiveUpdate, type Reliability } from './live';
import { infoPostsToLiveUpdates, mergeNewsFeeds, parseNewsFeed, parseOfficialInfoPosts, parseOfficialRssNews, parseOfficialWordPressNews, type NewsFeed } from './news';


export type TrainApi = {
  search(from: string, to: string, day: number): Promise<Trip[]>;
  departures(station: string, arrivals: boolean): Promise<Trip[]>;
  trip(id: string): Promise<Trip | null>;
};

export class LocalTimetableApi implements TrainApi {
  async search(from: string, to: string, day: number): Promise<Trip[]> {
    return generate(from, to, day);
  }
  async departures(station: string, arrivals: boolean): Promise<Trip[]> {
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    if (!arrivals) return departuresFrom(station, nowMin);
    if (!isPublishedBgStation(station)) return [];
    const serviceDate = serviceDateKey(0, now);
    const trips = getPublishedBgRuns(serviceDate).flatMap((run) => {
      const index = run.stops.findIndex((stop) => stop.stationId === station);
      if (index <= 0) return [];
      const origin = run.stops[0];
      if (!origin) return [];
      return generate(origin.stationId, station, 0, now).filter((trip) => trip.number === run.number && trip.arrive >= nowMin);
    });
    const unique = new Map<string, Trip>();
    for (const trip of trips) unique.set(`${trip.number}:${trip.arrive}`, trip);
    return [...unique.values()].sort((a, b) => a.arrive - b.arrive).slice(0, 15);
  }
  async trip(id: string): Promise<Trip | null> {
    return tripFromId(id) ?? null;
  }
}

export const trainApi: TrainApi = new LocalTimetableApi();

// ---------------------------------------------------------------------------
// Live feed + reliability + timetable version (server-backed, offline-safe)
// ---------------------------------------------------------------------------

/** Server base URL from app.json extra.serverUrl (empty = no server). */
export function getServerUrl(): string {
  const extra = (Constants.expoConfig?.extra ?? {}) as { serverUrl?: string };
  const configured = typeof extra.serverUrl === 'string' ? extra.serverUrl : process.env.EXPO_PUBLIC_SERVER_URL ?? '';
  return configured.replace(/\/$/, '');
}

export const hasServer = (): boolean => getServerUrl().length > 0;

async function fetchJson(url: string, timeoutMs = 8000, headers?: Record<string, string>): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, ...(headers ? { headers } : {}) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchText(url: string, timeoutMs = 8000, headers?: Record<string, string>): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, ...(headers ? { headers } : {}) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export type LiveResult = { updates: LiveUpdate[]; fetchedAt: number; available: boolean };

/** Official Srbija Voz news and service notices served through the optional proxy. */
// Use both forms: native/server fetch can send the cookie; the query also works where browsers suppress manual Cookie headers.
const OFFICIAL_WORDPRESS_NEWS_URL = 'https://srbijavoz.rs/wp-json/wp/v2/posts?per_page=20&_fields=id,date,date_gmt,link,title,excerpt,categories&rstr_script=lat';
const OFFICIAL_INFO_POSTS_URL = 'https://www.srbvoz.rs/wp-json/wp/v2/info_post?per_page=30&rstr_script=lat&_fields=id,date,date_gmt,link,title,content';
const OFFICIAL_NEWS_RSS_URL = 'https://srbijavoz.rs/feed/?rstr_script=lat';

export async function fetchOfficialNews(): Promise<NewsFeed> {
  const base = getServerUrl();
  let serverFeed: NewsFeed | undefined;
  if (base) {
    try {
      serverFeed = parseNewsFeed(await fetchJson(`${base}/news`));
      if (serverFeed.available && serverFeed.items.length > 0) return serverFeed;
    } catch {
      // The direct official endpoints below are independent fallbacks.
    }
  }
  const direct: NewsFeed[] = [];
  const [postsResult, noticesResult] = await Promise.allSettled([
    fetchJson(OFFICIAL_WORDPRESS_NEWS_URL, 8000, { Accept: 'application/json', Cookie: 'rstr_script=lat' }),
    fetchJson(OFFICIAL_INFO_POSTS_URL, 8000, { Accept: 'application/json', Cookie: 'rstr_script=lat' }),
  ]);
  if (postsResult.status === 'fulfilled') {
    try {
      direct.push(parseOfficialWordPressNews(postsResult.value, Date.now()));
    } catch {
      // Try the official RSS representation if the REST API is blocked or malformed.
    }
  }
  if (noticesResult.status === 'fulfilled') {
    try {
      direct.push(parseOfficialInfoPosts(noticesResult.value, Date.now()));
    } catch {
      // A rollout may expose only one of the two official streams.
    }
  }
  if (direct.length) {
    const merged = mergeNewsFeeds(...direct);
    if (merged.items.length > 0) return merged;
  }
  try {
    const rss = parseOfficialRssNews(
      await fetchText(OFFICIAL_NEWS_RSS_URL, 8000, {
        Accept: 'application/rss+xml, application/xml;q=0.9, text/xml;q=0.8',
        Cookie: 'rstr_script=lat',
      }),
      Date.now(),
    );
    if (rss.items.length > 0) return serverFeed?.items.length ? mergeNewsFeeds(serverFeed, rss) : rss;
  } catch {
    // Fall through to the cached server response.
  }
  if (serverFeed?.available) return serverFeed;
  if (serverFeed?.items.length) return { ...serverFeed, available: false, isStale: true, failureCode: serverFeed.failureCode ?? 'source-unavailable' };
  return { items: [], fetchedAt: null, available: false, isStale: true, failureCode: 'source-unavailable' };
}

async function fetchDirectLiveUpdates(): Promise<LiveResult> {
  try {
    const feed = parseOfficialInfoPosts(
      await fetchJson(OFFICIAL_INFO_POSTS_URL, 8000, { Accept: 'application/json', Cookie: 'rstr_script=lat' }),
      Date.now(),
    );
    return { updates: infoPostsToLiveUpdates(feed.items, Date.now()), fetchedAt: Date.now(), available: true };
  } catch {
    return { updates: [], fetchedAt: Date.now(), available: false };
  }
}

/**
 * Current live updates. Only an explicitly configured, non-synthetic feed is trusted.
 * Older Worker responses that contain demo samples are rejected, not surfaced as live data.
 * The official `info_post` notices are used as a direct fallback when no server is configured.
 */
export async function fetchLiveUpdates(): Promise<LiveResult> {
  const base = getServerUrl();
  if (!base) return fetchDirectLiveUpdates();
  try {
    const json = await fetchJson(`${base}/live`);
    const record = typeof json === 'object' && json !== null
      ? json as { feedConfigured?: unknown; available?: unknown; isSample?: unknown; source?: unknown }
      : {};
    const explicitlySynthetic = record.isSample === true || record.source === 'simulation' || record.source === 'demo';
    const available = record.feedConfigured === true && record.available !== false && !explicitlySynthetic;
    return { updates: available ? parseFeed(json) : [], fetchedAt: Date.now(), available };
  } catch {
    return fetchDirectLiveUpdates();
  }
}

/**
 * Reliability stats from the server (GET {serverUrl}/reliability?train=).
 * Returns null when there is no server or no data — the UI then falls back
 * to local history and finally to "Nema dovoljno podataka".
 */
export async function fetchServerReliability(trainNumber: number, hour?: number): Promise<Reliability | null> {
  const base = getServerUrl();
  if (!base) return null;
  try {
    const query = hour === undefined ? `train=${trainNumber}` : `train=${trainNumber}&hour=${hour}`;
    const json = (await fetchJson(`${base}/reliability?${query}`)) as {
      count?: number;
      delayedCount?: number;
      cancelledCount?: number;
      pctDelayed?: number;
      avgDelayMin?: number;
    };
    if (typeof json.count !== 'number' || json.count < 10) return null;
    return {
      count: json.count,
      delayedCount: json.delayedCount ?? 0,
      cancelledCount: json.cancelledCount ?? 0,
      pctDelayed: json.pctDelayed ?? 0,
      avgDelayMin: json.avgDelayMin ?? 0,
    };
  } catch {
    return null;
  }
}

export type TimetableVersion = {
  version: string;
  validFrom: string;
  validTo: string;
  source: 'bundled' | 'server';
};

/**
 * Timetable version check. The bundled timetable is always available offline;
 * when a server is configured we ask it for the newest version so the app can
 * download it in the background on Wi-Fi (see src/offline.ts).
 */
export async function fetchTimetableVersion(bundled: TimetableVersion): Promise<TimetableVersion> {
  const base = getServerUrl();
  if (!base) return bundled;
  try {
    const json = (await fetchJson(`${base}/timetable-version`)) as Partial<TimetableVersion>;
    if (typeof json.version === 'string' && typeof json.validFrom === 'string' && typeof json.validTo === 'string') {
      return { version: json.version, validFrom: json.validFrom, validTo: json.validTo, source: 'server' };
    }
  } catch {
    /* keep bundled */
  }
  return bundled;
}
