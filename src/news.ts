export type NewsArticle = {
  id: number;
  title: string;
  excerpt: string;
  publishedAt: string;
  url: string;
};

export type NewsFailureCode = 'source-blocked' | 'source-unavailable';

export type NewsFeed = {
  items: NewsArticle[];
  fetchedAt: number | null;
  available: boolean;
  isStale: boolean;
  failureCode?: NewsFailureCode;
};

const OFFICIAL_NEWS_HOSTS = new Set(['srbijavoz.rs', 'www.srbijavoz.rs']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const CYRILLIC_TO_LATIN: Record<string, string> = {
  А: 'A', а: 'a', Б: 'B', б: 'b', В: 'V', в: 'v', Г: 'G', г: 'g', Д: 'D', д: 'd', Ђ: 'Đ', ђ: 'đ',
  Е: 'E', е: 'e', Ж: 'Ž', ж: 'ž', З: 'Z', з: 'z', И: 'I', и: 'i', Ј: 'J', ј: 'j', К: 'K', к: 'k',
  Л: 'L', л: 'l', Љ: 'Lj', љ: 'lj', М: 'M', м: 'm', Н: 'N', н: 'n', Њ: 'Nj', њ: 'nj', О: 'O', о: 'o',
  П: 'P', п: 'p', Р: 'R', р: 'r', С: 'S', с: 's', Т: 'T', т: 't', Ћ: 'Ć', ћ: 'ć', У: 'U', у: 'u',
  Ф: 'F', ф: 'f', Х: 'H', х: 'h', Ц: 'C', ц: 'c', Ч: 'Č', ч: 'č', Џ: 'Dž', џ: 'dž', Ш: 'Š', ш: 'š',
};

function latinizeSerbian(value: string): string {
  return value.replace(/[А-Яа-яЂђЈјЉљЊњЋћЏџ]/g, (letter) => CYRILLIC_TO_LATIN[letter] ?? letter);
}

function normalizedWordPressKey(value: string): string {
  const normalized = latinizeSerbian(value).toLowerCase().replace(/[^a-z0-9]/g, '');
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
  return {
    id,
    title: cleanRenderedText(title, 220),
    excerpt: typeof excerpt === 'string' ? cleanRenderedText(excerpt, 500) : '',
    publishedAt,
    url: safeUrl,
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
  const items = value.flatMap((post): NewsArticle[] => {
    if (!isRecord(post)) return [];
    const id = wordPressField(post, 'id');
    if (typeof id !== 'number' || !Number.isInteger(id) || id < 1) return [];
    const title = cleanRenderedText(wordpressRenderedField(wordPressField(post, 'title')), 220);
    const excerpt = cleanRenderedText(wordpressRenderedField(wordPressField(post, 'excerpt')), 500);
    const url = officialNewsUrl(wordPressField(post, 'link'));
    const publishedAt = normalizeWordPressDate(wordPressField(post, 'date_gmt'))
      ?? normalizeWordPressDate(wordPressField(post, 'date'));
    if (!title || !url || !publishedAt) return [];
    return [{ id, title, excerpt, publishedAt, url }];
  }).sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)).slice(0, 30);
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
  return (hash >>> 0) || 1;
}

/** Parse the official WordPress RSS feed if the REST endpoint is unavailable. */
export function parseOfficialRssNews(value: unknown, fetchedAt = Date.now()): NewsFeed {
  if (typeof value !== 'string') throw new Error('Invalid official RSS news response');
  const xml = value.replace(/<(\/?)([^\s/>!?]+)(?=[\s/>])/g, (_match, close: string, tag: string) => `<${close}${latinizeSerbian(tag)}`);
  if (!/<rss\b/i.test(xml) || !/<channel\b/i.test(xml)) throw new Error('Invalid official RSS document');
  const entries = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item\s*>/gi)];
  const items = entries.flatMap((entry): NewsArticle[] => {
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
  }).sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)).slice(0, 30);
  if (entries.length > 0 && items.length === 0) throw new Error('No valid official RSS news items');
  return { items, fetchedAt: Number.isFinite(fetchedAt) ? fetchedAt : Date.now(), available: true, isStale: false };
}

export function formatNewsDate(value: string, locale: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date);
}
