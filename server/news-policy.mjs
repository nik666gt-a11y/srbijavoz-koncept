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

function normalize(value) {
  return String(value ?? '')
    .replace(/[А-Яа-яЂђЈјЉљЊњЋћЏџ]/g, (letter) => CYRILLIC_TO_LATIN[letter] ?? letter)
    .toLocaleLowerCase('sr-Latn')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'dj')
    .replace(/\s+/g, ' ')
    .trim();
}

export function officialSrbijaVozUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && ['srbijavoz.rs', 'www.srbijavoz.rs', 'srbvoz.rs', 'www.srbvoz.rs'].includes(url.hostname.toLowerCase())
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

const TRAIN_NOUN = String.raw`voz(?:|a|u|om|ovi|ova|ove|ovima|evima)`;
const TRAIN_DISRUPTION = new RegExp(
  String.raw`\b(?:otkaz\w*|obustav\w*)\s+(?:(?:je|su|svi|svih|pojedini|pojedinih|odredjeni|odredjenih)\s+){0,3}\b${TRAIN_NOUN}\b|\b${TRAIN_NOUN}\b\s+(?:je\s+)?(?:otkaz\w*|obustav\w*)\b`,
);
const STATION_PASSENGER_CONTEXT = /\bstanic\w*\b.{0,60}\b(?:putnik\w*|ulazak|izlazak|ukrc\w*|iskrc\w*|peron\w*)\b|\b(?:putnik\w*|ulazak|izlazak|ukrc\w*|iskrc\w*|peron\w*)\b.{0,60}\bstanic\w*\b/;
const REPLACEMENT_TRANSPORT = /\b(?:alternativn\w*|zamensk\w*) prevoz\w*\b|\bautobus\w* prevoz\w* (?:umesto|zbog)\b/;
const ORGANIZED_TRAFFIC_CHANGE = /\b(?:izmen\w*|promen\w*) (?:u )?organizacij\w* (?:saobrac\w*|voz\w*)/;
const EXPLICIT_TRAFFIC_CHANGE =
  /\b(?:ne saobrac\w*|uspostavljanj\w* saobrac\w*|(?:obustav\w*|prekid\w*|zatvaranj\w*|zatvoren\w*).{0,60}(?:saobrac\w*|prug\w*|relacij\w*|linij\w*)|(?:saobrac\w*|prug\w*|relacij\w*|linij\w*).{0,60}(?:obustav\w*|prekid\w*|zatvaranj\w*|zatvoren\w*))\b/;
const TICKET_OR_SALES_CONTEXT = /\b(?:kart\w*|karat\w*|prodaj\w*|cen\w*|blagajn\w*|rezervacij\w*)\b/;
const MOVEMENT_CONTEXT = new RegExp(String.raw`\b(?:saobrac\w*|${TRAIN_NOUN}|prug\w*|relacij\w*|linij\w*|stanic\w*|putnick\w*|polazak\w*|dolas\w*|prevoz\w*|autobus\w*|kolosek\w*)\b`);

/** Strict allowlist-style classifier: only passenger traffic disruptions/restorations alert. */
export function isCriticalServiceNotice(article) {
  const text = normalize(`${article?.title ?? ''} ${article?.excerpt ?? ''}`);
  if (!text) return false;
  // Freight-only service notices are not relevant to this passenger app.
  if (/\bteretn\w*/.test(text) && !/\bputnick\w*/.test(text)) return false;

  const criticalChange =
    /\botkaz\w*|\bobustav\w*|\bzatvaranj\w*|\bzatvoren\w*|\bprekid\w*|\bne saobrac\w*|\bzaustavlj\w*/.test(text) ||
    ORGANIZED_TRAFFIC_CHANGE.test(text) ||
    REPLACEMENT_TRANSPORT.test(text) ||
    /\buspostavljanj\w* saobrac\w*/.test(text);
  if (!criticalChange || !MOVEMENT_CONTEXT.test(text)) return false;

  // Don't mistake cancelled ticket sales, closed ticket offices, or fare notices for service changes.
  // A ticket-related article must also name an explicit operating change or a train cancellation.
  if (
    TICKET_OR_SALES_CONTEXT.test(text) &&
    !EXPLICIT_TRAFFIC_CHANGE.test(text) &&
    !REPLACEMENT_TRANSPORT.test(text) &&
    !ORGANIZED_TRAFFIC_CHANGE.test(text) &&
    !STATION_PASSENGER_CONTEXT.test(text) &&
    !TRAIN_DISRUPTION.test(text)
  )
    return false;
  return true;
}

/** Select newly published, unseen critical notices; the initial fetch is a baseline, not an alert. */
export function selectNewCriticalServiceNotices(articles, knownIds, previousFetchedAt, now = Date.now(), maxAgeMs = 24 * 60 * 60 * 1000) {
  if (!Array.isArray(articles) || !Number.isFinite(previousFetchedAt) || !Number.isFinite(now)) return [];
  const seen = knownIds instanceof Set ? knownIds : new Set(Array.isArray(knownIds) ? knownIds : []);
  return articles.filter((article) => {
    if (!Number.isInteger(article?.id) || article.id < 1 || seen.has(article.id)) return false;
    const publishedAt = Date.parse(article.publishedAt);
    if (!Number.isFinite(publishedAt) || publishedAt <= previousFetchedAt || publishedAt > now || now - publishedAt > maxAgeMs) return false;
    return isCriticalServiceNotice(article);
  });
}
