import { officialSrbijaVozUrl } from './news-policy.mjs';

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
  return value.replace(/[А-Яа-яЂђЈјЉљЊњЋћЏџ]/g, (letter) => CYRILLIC_TO_LATIN[letter] ?? letter);
}

function normalizedKey(value) {
  const normalized = latinize(value)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  return normalized === 'ekscerpt' ? 'excerpt' : normalized;
}

function field(record, name) {
  if (Object.hasOwn(record, name)) return record[name];
  const target = normalizedKey(name);
  return Object.entries(record).find(([key]) => normalizedKey(key) === target)?.[1];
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

function decodePoint(value, radix) {
  const code = Number.parseInt(value, radix);
  if (!Number.isInteger(code) || code < 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return ' ';
  return String.fromCodePoint(code);
}

function normalizeDate(value) {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const raw = latinize(value.trim());
  const zoned = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw) ? raw : `${raw}Z`;
  const timestamp = Date.parse(zoned);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : undefined;
}

export function normalizeOfficialWordPressPosts(value) {
  if (!Array.isArray(value)) throw new Error('News response is not a list');
  const items = value
    .flatMap((post) => {
      if (!post || typeof post !== 'object' || Array.isArray(post)) return [];
      const id = field(post, 'id');
      if (!Number.isSafeInteger(id) || id < 1) return [];
      const title = cleanText(field(post, 'title'), 220);
      const excerpt = cleanText(field(post, 'excerpt'), 500);
      const url = officialSrbijaVozUrl(field(post, 'link'));
      const publishedAt = normalizeDate(field(post, 'date_gmt')) ?? normalizeDate(field(post, 'date'));
      if (!title || !url || !publishedAt) return [];
      return [{ id, title, excerpt, publishedAt, url }];
    })
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, 30);
  if (value.length > 0 && items.length === 0) throw new Error('No valid official WordPress news items');
  return items;
}

function readXmlTag(block, tagName) {
  const match = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)</${tagName}\\s*>`, 'i').exec(block);
  if (!match?.[1]) return '';
  return match[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1');
}

function stableId(identity) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < identity.length; index += 1) {
    hash ^= identity.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0 || 1;
}

export function normalizeOfficialRssPosts(value) {
  if (typeof value !== 'string') throw new Error('RSS response is not text');
  const xml = value.replace(/<(\/?)([^\s/>!?]+)(?=[\s/>])/g, (_match, close, tag) => `<${close}${latinize(tag)}`);
  if (!/<rss\b/i.test(xml) || !/<channel\b/i.test(xml)) throw new Error('Invalid official RSS document');
  const entries = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item\s*>/gi)];
  const items = entries
    .flatMap((entry) => {
      const block = entry[1] ?? '';
      const title = cleanText(readXmlTag(block, 'title'), 220);
      const excerpt = cleanText(readXmlTag(block, 'description') || readXmlTag(block, 'content:encoded'), 500);
      const url = officialSrbijaVozUrl(readXmlTag(block, 'link').replace(/&amp;/gi, '&'));
      const rawDate = latinize(readXmlTag(block, 'pubDate') || readXmlTag(block, 'date')).trim();
      const timestamp = Date.parse(rawDate);
      if (!title || !url || !Number.isFinite(timestamp)) return [];
      const guid = readXmlTag(block, 'guid').trim();
      const numericId = `${guid} ${url}`.match(/(?:[?&](?:p|post_id)=|\/)(\d+)(?:[/?#\s]|$)/i)?.[1];
      const id = numericId ? Number(numericId) : stableId(guid || url);
      if (!Number.isSafeInteger(id) || id < 1) return [];
      return [{ id, title, excerpt, publishedAt: new Date(timestamp).toISOString(), url }];
    })
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, 30);
  if (entries.length > 0 && items.length === 0) throw new Error('No valid official RSS news items');
  return items;
}
