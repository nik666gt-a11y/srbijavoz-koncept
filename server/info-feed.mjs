import { officialSrbijaVozUrl } from './news-policy.mjs';

// Parser for Srbija Voz's official WordPress `info_post` live service notices.
// Kept in plain ESM so the local Node server keeps working on Node >= 20.

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTH_NUMBERS = {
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

const CYRILLIC_TO_LATIN = {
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

function latinize(value) {
  return String(value ?? '').replace(/[А-Яа-яЂђЈјЉљЊњЋћЏџ]/g, (letter) => CYRILLIC_TO_LATIN[letter] ?? letter);
}

function normalizedKey(value) {
  const normalized = latinize(value)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  return normalized === 'ekscerpt' ? 'excerpt' : normalized;
}

function field(record, name) {
  if (record && Object.hasOwn(record, name)) return record[name];
  const target = normalizedKey(name);
  return Object.entries(record ?? {}).find(([key]) => normalizedKey(key) === target)?.[1];
}

function decodePoint(value, radix) {
  const code = Number.parseInt(value, radix);
  if (!Number.isInteger(code) || code < 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return ' ';
  return String.fromCodePoint(code);
}

function cleanText(value, limit) {
  const raw = typeof value === 'string' ? value : value && typeof value === 'object' ? field(value, 'rendered') : '';
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_match, hex) => decodePoint(hex, 16))
    .replace(/&#(\d+);/g, (_match, decimal) => decodePoint(decimal, 10))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&hellip;/gi, '…')
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, limit);
}

function normalizeDate(value) {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const raw = latinize(value.trim());
  const zoned = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw) ? raw : `${raw}Z`;
  const timestamp = Date.parse(zoned);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : undefined;
}

function foldSerbian(value) {
  return latinize(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'dj')
    .replace(/\s+/g, ' ')
    .trim();
}

const TRAIN_LIST_RE = /\b(?:(?:voz(?:ovi|ova|ove|u|om|em|evi|eva|evima|ovima)?)\s+br(?:oj|oja)?\.?\s*|br(?:oj|oja)?\.?\s*)(\d{2,5}(?:\s*(?:,|\/|\bi\b)\s*\d{2,5})*)(?![:.]\d)/gi;
const TRAIN_BARE_RE = /\bvoz(?:ovi|ova|ove|u|om|em|evi|eva|evima|ovima)?\s+(\d{3,5}(?:\s*(?:,|\/|\bi\b)\s*\d{3,5})*)(?![:.]\d)/gi;
const EXPLICIT_CANCELLATION = /\b(?:nece saobracati|ne saobracaju|nece saobracat|otkazan[oa]?|ukida se|izostaje|izostaju|izostati|obustavljen[ao]?|obustavljena)\b/;
const DELAY_MARKER = /\b(?:kasnjenje|kasnjenja|kasni|kasne|kasnio|zakasnjenje|zadrzavanje)\b/;
const WORKS_MARKER = /\b(?:radovi|radova|radovima|izmena saobracaja|izmena organizacije|remont|rekonstrukcija|zatvor koloseka|prekid saobracaja|vanredno|poledica|smetnje|obustava saobracaja)\b/;

export function classifyServiceNotice(title, content) {
  const text = foldSerbian(`${title ?? ''} ${content ?? ''}`);
  if (!text) return 'info';
  if (EXPLICIT_CANCELLATION.test(text)) return 'cancel';
  if (DELAY_MARKER.test(text)) return 'delay';
  if (WORKS_MARKER.test(text)) return 'works';
  return 'info';
}

export function extractNoticeTrains(title, content) {
  const text = `${title ?? ''} ${content ?? ''}`;
  const found = new Set();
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

export function extractNoticeDelay(content) {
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

function isoServiceDate(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day) || year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return undefined;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function extractNoticeServiceDate(content, publishedAt) {
  const text = foldSerbian(content);
  const numeric = /\b([0-3]?\d)\.\s*([01]?\d)\.\s*(20\d{2})\b/.exec(text);
  const named = /\b([0-3]?\d)\.?\s*(januara|februara|marta|aprila|maja|juna|jula|avgusta|septembra|oktobra|novembra|decembra)\s*(20\d{2})\b/.exec(text);
  let serviceDate;
  if (numeric) serviceDate = isoServiceDate(Number(numeric[3]), Number(numeric[2]), Number(numeric[1]));
  if (!serviceDate && named) {
    const month = MONTH_NUMBERS[named[2] ?? ''];
    if (month) serviceDate = isoServiceDate(Number(named[3]), month, Number(named[1]));
  }
  if (!serviceDate) return undefined;
  const published = Date.parse(publishedAt);
  const target = Date.parse(`${serviceDate}T12:00:00Z`);
  if (!Number.isFinite(published) || !Number.isFinite(target)) return undefined;
  return target >= published - 30 * DAY_MS && target <= published + 30 * DAY_MS ? serviceDate : undefined;
}

export function parseOfficialInfoPosts(value, fetchedAt = Date.now()) {
  if (!Array.isArray(value)) throw new Error('Invalid official info feed response');
  const now = Number.isFinite(fetchedAt) ? fetchedAt : Date.now();
  const items = value
    .flatMap((post) => {
      if (!post || typeof post !== 'object' || Array.isArray(post)) return [];
      const id = field(post, 'id');
      if (!Number.isSafeInteger(id) || id < 1) return [];
      const title = cleanText(field(post, 'title'), 220);
      const content = cleanText(field(post, 'content'), 8_000);
      const url = officialSrbijaVozUrl(field(post, 'link'));
      const publishedAt = normalizeDate(field(post, 'date_gmt')) ?? normalizeDate(field(post, 'date'));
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

export function infoPostsToLiveUpdates(items, now = Date.now(), maxAgeMs = DAY_MS) {
  const byTrain = new Map();
  for (const item of items) {
    if (!item?.trains?.length) continue;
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

export function mergeNewsFeeds(...feeds) {
  const byUrl = new Map();
  for (const feed of feeds) {
    for (const item of feed.items ?? []) {
      const key = item.url || String(item.id);
      const previous = byUrl.get(key);
      if (!previous || Date.parse(item.publishedAt) >= Date.parse(previous.publishedAt)) byUrl.set(key, item);
    }
  }
  const items = [...byUrl.values()].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)).slice(0, 30);
  const fetchedAt = feeds.reduce((max, feed) => (typeof feed.fetchedAt === 'number' && Number.isFinite(feed.fetchedAt) && (max === null || feed.fetchedAt > max) ? feed.fetchedAt : max), null);
  const availableFeeds = feeds.filter((feed) => feed.available);
  const available = availableFeeds.length > 0 && items.length > 0;
  const failureCode = available ? undefined : feeds.some((feed) => feed.failureCode === 'source-blocked') ? 'source-blocked' : 'source-unavailable';
  return { items, fetchedAt, available, isStale: !available, ...(failureCode ? { failureCode } : {}) };
}
