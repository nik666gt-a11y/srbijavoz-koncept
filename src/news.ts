import type { LiveUpdate } from './live';

export type NewsCategory = 'cancel' | 'delay' | 'works' | 'info';

export type NewsArticle = {
  id: number;
  title: string;
  excerpt: string;
  publishedAt: string;
  url: string;
  /** Present only for official live service notices (WordPress `info_post`). */
  category?: NewsCategory;
  /** Train numbers named by a service notice. */
  trains?: number[];
  /** Delay in minutes when the notice explicitly states one. */
  delayMin?: number;
  /** Local service date (YYYY-MM-DD) stated by the notice, when any. */
  serviceDate?: string;
};

export type NewsFailureCode = 'source-blocked' | 'source-unavailable';

export type NewsFeed = {
  items: NewsArticle[];
  fetchedAt: number | null;
  available: boolean;
  isStale: boolean;
  failureCode?: NewsFailureCode;
};

const OFFICIAL_NEWS_HOSTS = new Set(['srbijavoz.rs', 'www.srbijavoz.rs', 'srbvoz.rs', 'www.srbvoz.rs']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const CYRILLIC_TO_LATIN: Record<string, string> = {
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
  Љ: 'Lj',
  љ: 'lj',
  М: 'M',
  м: 'm',
  Н: 'N',
  н: 'n',
  Њ: 'Nj',
  њ: 'nj',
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
  Џ: 'Dž',
  џ: 'dž',
  Ш: 'Š',
  ш: 'š',
};

function latinizeSerbian(value: string): string {
  return value.replace(/[А-Яа-яЂђЈјЉљЊњЋћЏџ]/g, (letter) => CYRILLIC_TO_LATIN[letter] ?? letter);
}

function normalizedWordPressKey(value: string): string {
  const normalized = latinizeSerbian(value)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  // The Serbian-Cyrillic spelling of English "excerpt" writes x as "кс".
  return normalized === 'ekscerpt' ? 'excerpt' : normalized;
}

function wordPressField(record: Record<string, unknown>, name: string): unknown {
  if (Object.prototype.hasOwnProperty.call(record, name)) return record[name];
  const normalized = normalizedWordPressKey(name);
  const match = Object.entries(record).find(([key]) => normalizedWordPressKey(key) === normalized);
  return match?.[1];
}

function officialNewsUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !OFFICIAL_NEWS_HOSTS.has(url.hostname.toLowerCase()) || url.username || url.password) return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

function decodeHtmlEntity(entity: string): string {
  const named: Record<string, string> = {
    amp: '&',
    apos: "'",
    gt: '>',
    hellip: '…',
    lt: '<',
    mdash: '—',
    nbsp: ' ',
    ndash: '–',
    quot: '"',
  };
  if (entity.startsWith('#')) {
    const hexadecimal = entity[1]?.toLowerCase() === 'x';
    const digits = entity.slice(hexadecimal ? 2 : 1);
    const codePoint = Number.parseInt(digits, hexadecimal ? 16 : 10);
    if (!Number.isInteger(codePoint) || codePoint < 0 || codePoint > 0x10ffff || (codePoint >= 0xd800 && codePoint <= 0xdfff)) return ' ';
    return String.fromCodePoint(codePoint);
  }
  return named[entity.toLowerCase()] ?? `&${entity};`;
}

function cleanRenderedText(value: string, maxLength: number): string {
  return value
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (_match, entity: string) => decodeHtmlEntity(entity))
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function parseArticle(value: unknown): NewsArticle | undefined {
  if (!isRecord(value)) return undefined;
  const { id, title, excerpt, publishedAt, url } = value;
  const safeUrl = officialNewsUrl(url);
  if (typeof id !== 'number' || !Number.isInteger(id) || id < 1) return undefined;
  if (typeof title !== 'string' || !title.trim()) return undefined;
  if (typeof publishedAt !== 'string' || Number.isNaN(Date.parse(publishedAt))) return undefined;
  if (!safeUrl) return undefined;
  const category: NewsCategory | undefined = value.category === 'cancel' || value.category === 'delay' || value.category === 'works' || value.category === 'info' ? value.category : undefined;
  const trains = Array.isArray(value.trains) ? [...new Set(value.trains.filter((item): item is number => typeof item === 'number' && Number.isInteger(item) && item > 0))].slice(0, 50) : [];
  const delayMin = typeof value.delayMin === 'number' && Number.isFinite(value.delayMin) && value.delayMin > 0 ? Math.min(600, Math.round(value.delayMin)) : undefined;
  const serviceDate = typeof value.serviceDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.serviceDate) ? value.serviceDate : undefined;
  return {
    id,
    title: cleanRenderedText(title, 220),
    excerpt: typeof excerpt === 'string' ? cleanRenderedText(excerpt, 500) : '',
    publishedAt,
    url: safeUrl,
    ...(category ? { category } : {}),
    ...(trains.length ? { trains } : {}),
    ...(delayMin !== undefined ? { delayMin } : {}),
    ...(serviceDate ? { serviceDate } : {}),
  };
}

/** Validate the small, sanitized news payload returned by the optional app server. */
export function parseNewsFeed(value: unknown): NewsFeed {
  if (!isRecord(value) || typeof value.available !== 'boolean' || !Array.isArray(value.items)) {
    throw new Error('Invalid official news response');
  }
  const items = value.items.map(parseArticle).filter((item): item is NewsArticle => item !== undefined);
  const fetchedAt = typeof value.fetchedAt === 'number' && Number.isFinite(value.fetchedAt) ? value.fetchedAt : null;
  const isStale = typeof value.isStale === 'boolean' ? value.isStale : fetchedAt === null || Date.now() - fetchedAt > 24 * 60 * 60 * 1000;
  const failureCode = value.failureCode === 'source-blocked' || value.failureCode === 'source-unavailable' ? value.failureCode : undefined;
  return { items, fetchedAt, available: value.available, isStale, ...(failureCode ? { failureCode } : {}) };
}

function wordpressRenderedField(value: unknown): string {
  if (typeof value === 'string') return value;
  if (!isRecord(value)) return '';
  const rendered = wordPressField(value, 'rendered');
  return typeof rendered === 'string' ? rendered : '';
}

function normalizeWordPressDate(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const raw = latinizeSerbian(value.trim());
  const zoned = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw) ? raw : `${raw}Z`;
  const parsed = Date.parse(zoned);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : undefined;
}

/** Parse the official public WordPress REST response for the client-side news fallback. */
export function parseOfficialWordPressNews(value: unknown, fetchedAt = Date.now()): NewsFeed {
  if (!Array.isArray(value)) throw new Error('Invalid official WordPress news response');
  const items = value
    .flatMap((post): NewsArticle[] => {
      if (!isRecord(post)) return [];
      const id = wordPressField(post, 'id');
      if (typeof id !== 'number' || !Number.isInteger(id) || id < 1) return [];
      const title = cleanRenderedText(wordpressRenderedField(wordPressField(post, 'title')), 220);
      const excerpt = cleanRenderedText(wordpressRenderedField(wordPressField(post, 'excerpt')), 500);
      const url = officialNewsUrl(wordPressField(post, 'link'));
      const publishedAt = normalizeWordPressDate(wordPressField(post, 'date_gmt')) ?? normalizeWordPressDate(wordPressField(post, 'date'));
      if (!title || !url || !publishedAt) return [];
      return [{ id, title, excerpt, publishedAt, url }];
    })
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, 30);
  if (value.length > 0 && items.length === 0) throw new Error('No valid official WordPress news items');
  return { items, fetchedAt: Number.isFinite(fetchedAt) ? fetchedAt : Date.now(), available: true, isStale: false };
}

function readXmlTag(value: string, tagName: string): string {
  const match = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)</${tagName}\\s*>`, 'i').exec(value);
  if (!match?.[1]) return '';
  return match[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1');
}

function stableRssId(identity: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < identity.length; index += 1) {
    hash ^= identity.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0 || 1;
}

/** Parse the official WordPress RSS feed if the REST endpoint is unavailable. */
export function parseOfficialRssNews(value: unknown, fetchedAt = Date.now()): NewsFeed {
  if (typeof value !== 'string') throw new Error('Invalid official RSS news response');
  const xml = value.replace(/<(\/?)([^\s/>!?]+)(?=[\s/>])/g, (_match, close: string, tag: string) => `<${close}${latinizeSerbian(tag)}`);
  if (!/<rss\b/i.test(xml) || !/<channel\b/i.test(xml)) throw new Error('Invalid official RSS document');
  const entries = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item\s*>/gi)];
  const items = entries
    .flatMap((entry): NewsArticle[] => {
      const block = entry[1] ?? '';
      const title = cleanRenderedText(readXmlTag(block, 'title'), 220);
      const excerpt = cleanRenderedText(readXmlTag(block, 'description') || readXmlTag(block, 'content:encoded'), 500);
      const url = officialNewsUrl(readXmlTag(block, 'link'));
      const rawDate = latinizeSerbian(readXmlTag(block, 'pubDate') || readXmlTag(block, 'date')).trim();
      const timestamp = Date.parse(rawDate);
      if (!title || !url || !Number.isFinite(timestamp)) return [];
      const guid = readXmlTag(block, 'guid').trim();
      const numericId = `${guid} ${url}`.match(/(?:[?&](?:p|post_id)=|\/)(\d+)(?:[/?#\s]|$)/i)?.[1];
      const id = numericId ? Number(numericId) : stableRssId(guid || url);
      if (!Number.isSafeInteger(id) || id < 1) return [];
      return [{ id, title, excerpt, publishedAt: new Date(timestamp).toISOString(), url }];
    })
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, 30);
  if (entries.length > 0 && items.length === 0) throw new Error('No valid official RSS news items');
  return { items, fetchedAt: Number.isFinite(fetchedAt) ? fetchedAt : Date.now(), available: true, isStale: false };
}

// ---------------------------------------------------------------------------
// Official live service notices (WordPress `info_post` post type)
// ---------------------------------------------------------------------------

const TRAIN_LIST_RE = /\b(?:(?:voz(?:ovi|ova|ove|u|om|em|evi|eva|evima|ovima)?)\s+br(?:oj|oja)?\.?\s*|br(?:oj|oja)?\.?\s*)(\d{2,5}(?:\s*(?:,|\/|\bi\b)\s*\d{2,5})*)(?![:.]\d)/gi;
const TRAIN_BARE_RE = /\bvoz(?:ovi|ova|ove|u|om|em|evi|eva|evima|ovima)?\s+(\d{3,5}(?:\s*(?:,|\/|\bi\b)\s*\d{3,5})*)(?![:.]\d)/gi;
const EXPLICIT_CANCELLATION = /\b(?:nece saobracati|ne saobracaju|nece saobracat|otkazan[oa]?|ukida se|izostaje|izostaju|izostati|obustavljen[ao]?|obustavljena)\b/;
const DELAY_MARKER = /\b(?:kasnjenje|kasnjenja|kasni|kasne|kasnio|zakasnjenje|zadrzavanje)\b/;
const WORKS_MARKER = /\b(?:radovi|radova|radovima|izmena saobracaja|izmena organizacije|remont|rekonstrukcija|zatvor koloseka|prekid saobracaja|vanredno|poledica|smetnje|obustava saobracaja)\b/;
const MONTH_NUMBERS: Record<string, number> = {
  januara: 1,
  februara: 2,
  marta: 3,
  aprila: 4,
  maja: 5,
  juna: 6,
  jula: 7,
  avgusta: 8,
  septembra: 9,
  oktobra: 10,
  novembra: 11,
  decembra: 12,
};
const DAY_MS = 24 * 60 * 60 * 1000;

function foldSerbian(value: string): string {
  return latinizeSerbian(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'dj')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Classify an official `info_post` notice into the four app categories. */
export function classifyServiceNotice(title: string, content: string): NewsCategory {
  const text = foldSerbian(`${title} ${content}`);
  if (!text) return 'info';
  if (EXPLICIT_CANCELLATION.test(text)) return 'cancel';
  if (DELAY_MARKER.test(text)) return 'delay';
  if (WORKS_MARKER.test(text)) return 'works';
  return 'info';
}

/** Extract every explicitly named train number from a notice ("voz br. 2760 i 2762"). */
export function extractNoticeTrains(title: string, content: string): number[] {
  const text = `${title} ${content}`;
  const found = new Set<number>();
  for (const regex of [TRAIN_LIST_RE, TRAIN_BARE_RE]) {
    for (const match of text.matchAll(regex)) {
      const list = match[1] ?? '';
      for (const token of list.split(/\s*(?:,|\/|\bi\b)\s*/i)) {
        const value = Number(token);
        if (Number.isInteger(value) && value >= 10 && value <= 99_999) found.add(value);
      }
    }
  }
  return [...found].sort((a, b) => a - b).slice(0, 50);
}

/** Read an explicitly stated delay ("kasni oko 55 minuta", "kašnjenje 180 min"). */
export function extractNoticeDelay(content: string): number | undefined {
  const text = foldSerbian(content);
  const patterns = [
    /(?:kasni|kasnjenje|kasnjenja|zakasnjenje|zadrzavanje)[^\d]{0,40}?(\d{1,3})\s*(?:min|minuta|m\b)/,
    /(?:ocekivano\s+)?(?:kasnjenje|zadrzavanje)[^\d]{0,25}?(\d{1,3})\s*(?:min|minuta)/,
    /(\d{1,3})\s*(?:min|minuta)\s*(?:kasnjenja|zakasnjenja)/,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    const value = match ? Number(match[1]) : Number.NaN;
    if (Number.isInteger(value) && value > 0 && value <= 600) return value;
  }
  return undefined;
}

function isoServiceDate(year: number, month: number, day: number): string | undefined {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day) || year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return undefined;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Parse the service date the notice talks about, so old notices do not cancel today's trains. */
export function extractNoticeServiceDate(content: string, publishedAt: string): string | undefined {
  const text = foldSerbian(content);
  const numeric = /\b([0-3]?\d)\.\s*([01]?\d)\.\s*(20\d{2})\b/.exec(text);
  const named = /\b([0-3]?\d)\.?\s*(januara|februara|marta|aprila|maja|juna|jula|avgusta|septembra|oktobra|novembra|decembra)\s*(20\d{2})\b/.exec(text);
  let serviceDate: string | undefined;
  if (numeric) serviceDate = isoServiceDate(Number(numeric[3]), Number(numeric[2]), Number(numeric[1]));
  if (!serviceDate && named) {
    const month = MONTH_NUMBERS[named[2] ?? ''];
    if (month) serviceDate = isoServiceDate(Number(named[3]), month, Number(named[1]));
  }
  if (!serviceDate) return undefined;
  const published = Date.parse(publishedAt);
  const target = Date.parse(`${serviceDate}T12:00:00Z`);
  if (!Number.isFinite(published) || !Number.isFinite(target)) return undefined;
  // Ignore unrelated dates far outside the notice's publication window.
  return target >= published - 30 * DAY_MS && target <= published + 30 * DAY_MS ? serviceDate : undefined;
}

/** Parse the official public `info_post` REST response into news articles with live metadata. */
export function parseOfficialInfoPosts(value: unknown, fetchedAt = Date.now()): NewsFeed {
  if (!Array.isArray(value)) throw new Error('Invalid official info feed response');
  const now = Number.isFinite(fetchedAt) ? fetchedAt : Date.now();
  const items = value
    .flatMap((post): NewsArticle[] => {
      if (!isRecord(post)) return [];
      const id = wordPressField(post, 'id');
      if (typeof id !== 'number' || !Number.isInteger(id) || id < 1) return [];
      const title = cleanRenderedText(wordpressRenderedField(wordPressField(post, 'title')), 220);
      const content = cleanRenderedText(wordpressRenderedField(wordPressField(post, 'content')), 8_000);
      const url = officialNewsUrl(wordPressField(post, 'link'));
      const publishedAt = normalizeWordPressDate(wordPressField(post, 'date_gmt')) ?? normalizeWordPressDate(wordPressField(post, 'date'));
      if (!title || !url || !publishedAt) return [];
      const category = classifyServiceNotice(title, content);
      const trains = extractNoticeTrains(title, content);
      const delayMin = category === 'delay' ? extractNoticeDelay(content) : undefined;
      const serviceDate = extractNoticeServiceDate(content, publishedAt);
      return [
        {
          id,
          title,
          excerpt: content.slice(0, 500),
          publishedAt,
          url,
          category,
          ...(trains.length ? { trains } : {}),
          ...(delayMin !== undefined ? { delayMin } : {}),
          ...(serviceDate ? { serviceDate } : {}),
        },
      ];
    })
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, 30);
  if (value.length > 0 && items.length === 0) throw new Error('No valid official info feed items');
  return { items, fetchedAt: now, available: true, isStale: false };
}

/**
 * Turn official service notices into app-compatible live updates.
 * Only explicit cancellations/delays change a trip status; other notices still
 * surface the official reason on matching trains. Unnamed notices stay news only.
 */
export function infoPostsToLiveUpdates(items: NewsArticle[], now = Date.now(), maxAgeMs = DAY_MS): LiveUpdate[] {
  const byTrain = new Map<number, LiveUpdate>();
  for (const item of items) {
    if (!item.trains?.length) continue;
    const published = Date.parse(item.publishedAt);
    if (!Number.isFinite(published) || published > now + 5 * 60_000 || now - published > maxAgeMs) continue;
    const status = item.category === 'cancel' ? 'cancelled' : item.category === 'delay' ? 'delayed' : undefined;
    const reason = (item.excerpt ? `${item.title}: ${item.excerpt}` : item.title).slice(0, 300);
    for (const trainNumber of item.trains) {
      const previous = byTrain.get(trainNumber);
      if (previous && Date.parse(previous.publishedAt) > published) continue;
      byTrain.set(trainNumber, {
        trainNumber,
        publishedAt: item.publishedAt,
        ...(status ? { status } : {}),
        ...(item.delayMin !== undefined ? { delayMin: item.delayMin } : {}),
        ...(item.serviceDate ? { serviceDate: item.serviceDate } : {}),
        ...(reason ? { reason } : {}),
      });
    }
  }
  return [...byTrain.values()].sort((a, b) => a.trainNumber - b.trainNumber);
}

/** Merge regular site news and live service notices without duplicating the same URL. */
export function mergeNewsFeeds(...feeds: NewsFeed[]): NewsFeed {
  const byUrl = new Map<string, NewsArticle>();
  for (const feed of feeds) {
    for (const item of feed.items) {
      const key = item.url || String(item.id);
      const previous = byUrl.get(key);
      if (!previous || Date.parse(item.publishedAt) >= Date.parse(previous.publishedAt)) byUrl.set(key, item);
    }
  }
  const items = [...byUrl.values()].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)).slice(0, 30);
  const fetchedAt = feeds.reduce<number | null>((max, feed) => (feed.fetchedAt !== null && (max === null || feed.fetchedAt > max) ? feed.fetchedAt : max), null);
  const availableFeeds = feeds.filter((feed) => feed.available);
  const available = availableFeeds.length > 0 && items.length > 0;
  const failureCode: NewsFailureCode | undefined = available ? undefined : feeds.some((feed) => feed.failureCode === 'source-blocked') ? 'source-blocked' : 'source-unavailable';
  return {
    items,
    fetchedAt,
    available,
    isStale: !available,
    ...(failureCode ? { failureCode } : {}),
  };
}

export function formatNewsDate(value: string, locale: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date);
}
