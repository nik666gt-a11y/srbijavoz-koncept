import { serviceDateKey, type Trip } from './data';

/**
 * Live feed adapter.
 *
 * The feed JSON shape (same as the one already used by the app):
 *   { trainNumber: number, reason?: string, publishedAt: string (ISO),
 *     status?: 'onTime'|'delayed'|'cancelled', delayMin?: number, platform?: number }
 * Accepts either a bare array or { updates: [...] }.
 * The app never invents live data: without a server/feed the UI shows
 * "iz rasporeda" (scheduled) and a "needs server" note.
 */

export type LiveStatus = 'onTime' | 'delayed' | 'cancelled';

export type LiveUpdate = {
  trainNumber: number;
  reason?: string;
  publishedAt: string; // ISO string from the feed
  status?: LiveStatus;
  delayMin?: number;
  platform?: number;
  /** Local service date (YYYY-MM-DD) the notice applies to, when known. */
  serviceDate?: string;
};

export type DataSource = 'feed' | 'schedule';

export type EnrichedTrip = Trip & {
  live?: LiveUpdate;
  source: DataSource;
  sourceTime?: string; // HH:MM from publishedAt when source === 'feed'
};

const LIVE_STATUSES: LiveStatus[] = ['onTime', 'delayed', 'cancelled'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function publicationTimestamp(value: string): number {
  const direct = Date.parse(value);
  if (!Number.isNaN(direct)) return direct;
  const clock = value.match(/^(?:[01]?\d|2[0-3]):[0-5]\d$/);
  if (clock) {
    const [hours = '0', minutes = '0'] = value.split(':');
    const now = new Date();
    now.setHours(Number(hours), Number(minutes), 0, 0);
    return now.getTime();
  }
  return Number.NaN;
}

function statusFromText(statusValue: unknown, reason: string): LiveStatus | undefined {
  const normal = typeof statusValue === 'string' ? statusValue.toLocaleLowerCase() : '';
  if (['cancelled', 'canceled', 'cancel', 'otkazan', 'otkazano', 'otkaz'].includes(normal)) return 'cancelled';
  if (['delayed', 'late', 'kasni', 'delay'].includes(normal)) return 'delayed';
  if (['ontime', 'on_time', 'on-time', 'scheduled', 'na vreme', 'po redu vožnje', 'po redu voznje'].includes(normal)) return 'onTime';
  if (LIVE_STATUSES.includes(normal as LiveStatus)) return normal as LiveStatus;
  const text = reason.toLocaleLowerCase();
  if (/otkaz|cancel|отказ/.test(text)) return 'cancelled';
  if (/kasni|zakašn|delay|касни|кашњ/.test(text)) return 'delayed';
  if (/po redu vožnje|po redu voznje|na vreme|na vrijeme|онтиме|по реду|на време/.test(text)) return 'onTime';
  return undefined;
}

/** Parse the feed JSON. Invalid entries are skipped, never thrown. */
export function parseFeed(json: unknown): LiveUpdate[] {
  if (isRecord(json) && (json.feedConfigured === false || json.isSample === true || json.source === 'simulation')) return [];
  const raw: unknown[] = Array.isArray(json)
    ? json
    : isRecord(json) && Array.isArray(json.updates)
      ? (json.updates as unknown[])
      : [];
  const out: LiveUpdate[] = [];
  for (const entry of raw) {
    if (!isRecord(entry) || entry.simulated === true || entry.isSample === true || entry.source === 'simulation') continue;
    const numberRaw = entry.trainNumber ?? entry.train_number ?? entry.trainNo ?? entry.train_no ?? entry.number ?? entry.train;
    const trainNumber = typeof numberRaw === 'string' && /^\d+$/.test(numberRaw) ? Number(numberRaw) : numberRaw;
    const publicationRaw = entry.publishedAt ?? entry.published_at ?? entry.publishTime ?? entry.publish_time ?? entry.published ?? entry.createdAt ?? entry.timestamp ?? entry.time;
    const publishedAt = typeof publicationRaw === 'number' ? new Date(publicationRaw < 1_000_000_000_000 ? publicationRaw * 1000 : publicationRaw).toISOString() : publicationRaw;
    if (typeof trainNumber !== 'number' || !Number.isFinite(trainNumber)) continue;
    if (typeof publishedAt !== 'string' || Number.isNaN(publicationTimestamp(publishedAt))) continue;
    const reasonRaw = entry.reason ?? entry.cause ?? entry.message;
    const reason = typeof reasonRaw === 'string' ? reasonRaw.trim() : '';
    const status = statusFromText(entry.status, reason);
    const delayRaw = entry.delayMin ?? entry.delay ?? entry.delay_min;
    const delayText = reason.match(/(?:kasni|zakašn(?:jenje|juje)?|delay(?:ed)?|касни|кашњење)[^\d]{0,12}(\d{1,3})\s*(?:min|m|мин)?/i);
    const delayMin = typeof delayRaw === 'number' && Number.isFinite(delayRaw)
      ? Math.max(0, Math.round(delayRaw))
      : delayText?.[1]
        ? Number(delayText[1])
        : undefined;
    const platformRaw = entry.platform ?? entry.peron;
    const platformText = reason.match(/(?:peron|platform|перон)[^\d]{0,8}(\d{1,2})/i);
    const platform = typeof platformRaw === 'number' && Number.isFinite(platformRaw)
      ? Math.round(platformRaw)
      : platformText?.[1]
        ? Number(platformText[1])
        : undefined;
    const serviceDateRaw = entry.serviceDate ?? entry.service_date;
    const serviceDate = typeof serviceDateRaw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(serviceDateRaw) ? serviceDateRaw : undefined;
    out.push({
      trainNumber,
      publishedAt,
      ...(status ? { status } : {}),
      ...(delayMin !== undefined ? { delayMin } : {}),
      ...(platform !== undefined ? { platform } : {}),
      ...(serviceDate ? { serviceDate } : {}),
      ...(reason ? { reason } : {}),
    });
  }
  return out;
}

/** HH:MM (local) from an ISO timestamp or time-only value for the feed mark. */
export function feedTime(publishedAt: string): string {
  const clock = publishedAt.match(/^(?:[01]?\d|2[0-3]):[0-5]\d$/);
  if (clock) return publishedAt.padStart(5, '0');
  const d = new Date(publicationTimestamp(publishedAt));
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Latest update per train number wins. */
export function indexFeed(updates: LiveUpdate[]): Map<number, LiveUpdate> {
  const map = new Map<number, LiveUpdate>();
  for (const u of updates) {
    const prev = map.get(u.trainNumber);
    if (!prev || publicationTimestamp(u.publishedAt) >= publicationTimestamp(prev.publishedAt)) {
      map.set(u.trainNumber, u);
    }
  }
  return map;
}

/**
 * Overlay feed updates on scheduled trips.
 * - cancelled -> status 'cancelled'
 * - delayed (delayMin > 0) -> status 'delayed', delay = delayMin
 * - onTime -> status 'onTime', delay 0
 * - platform override when present
 * Trips without an update keep their scheduled status and source 'schedule'.
 */
export function applyLive(trips: Trip[], updates: LiveUpdate[], now = new Date()): EnrichedTrip[] {
  const byNumber = new Map<number, LiveUpdate[]>();
  for (const update of updates) {
    const list = byNumber.get(update.trainNumber);
    if (list) list.push(update);
    else byNumber.set(update.trainNumber, [update]);
  }
  return trips.map((trip) => {
    const tripDate = serviceDateKey(trip.dayOffset, now);
    // Dated official notices apply only to the service date they mention, so
    // yesterday's cancellation cannot cancel today's same-number run.
    const candidates = (byNumber.get(trip.number) ?? [])
      .filter((update) => !update.serviceDate || update.serviceDate === tripDate);
    let live: LiveUpdate | undefined;
    for (const candidate of candidates) {
      if (!live || publicationTimestamp(candidate.publishedAt) >= publicationTimestamp(live.publishedAt)) live = candidate;
    }
    if (!live) return { ...trip, source: 'schedule' as const };
    const status: Trip['status'] =
      live.status === 'cancelled'
        ? 'cancelled'
        : live.status === 'delayed' || (live.delayMin ?? 0) > 0
          ? 'delayed'
          : live.status === 'onTime'
            ? 'onTime'
            : trip.status;
    const delay = status === 'delayed' ? Math.max(live.delayMin ?? trip.delay, 1) : 0;
    return {
      ...trip,
      status,
      delay,
      ...(live.platform !== undefined ? { platform: live.platform } : {}),
      live,
      source: 'feed' as const,
      sourceTime: feedTime(live.publishedAt),
    };
  });
}

/** Distinguish an actual configured feed record from the published timetable. */
export function sourceMark(trip: EnrichedTrip): string {
  return trip.source === 'feed' && trip.sourceTime ? `iz fida · ${trip.sourceTime}` : 'iz rasporeda';
}

// ---------------------------------------------------------------------------
// Reliability statistics (per concrete run, e.g. train 7102 at ~07:04)
// ---------------------------------------------------------------------------

export type Observation = {
  trainNumber: number;
  /** minutes after scheduled departure, or -1 when cancelled */
  delayMin: number;
  cancelled: boolean;
  /** hour bucket 0-23 of the selected stop's scheduled departure */
  hour: number;
  /** one observation per train number, service date and scheduled departure hour */
  serviceDate?: string;
  at: string; // timestamp of the newest feed record for that service date
};

/** The Serbian service date in which a feed timestamp was published. */
export function feedDate(publishedAt: string): string {
  const date = new Date(publicationTimestamp(publishedAt));
  if (Number.isNaN(date.getTime())) return publishedAt.slice(0, 10);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Belgrade', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const get = (type: string): string => parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export type Reliability = {
  count: number;
  delayedCount: number;
  cancelledCount: number;
  /** % of runs delayed or cancelled (0-100, rounded) */
  pctDelayed: number;
  avgDelayMin: number;
};

export const RELIABILITY_MIN_OBSERVATIONS = 10;

/** Append an observation, keeping at most `cap` per train (default 500). */
export function recordObservation(
  history: Record<string, Observation[]>,
  obs: Observation,
  cap = 500,
): Record<string, Observation[]> {
  const key = String(obs.trainNumber);
  const existing = history[key] ?? [];
  const serviceDate = obs.serviceDate ?? feedDate(obs.at);
  const index = existing.findIndex((item) => (item.serviceDate ?? feedDate(item.at)) === serviceDate && item.hour === obs.hour);
  if (index >= 0) {
    const previous = existing[index];
    if (!previous || previous.at === obs.at) return history;
    const previousAt = publicationTimestamp(previous.at);
    const nextAt = publicationTimestamp(obs.at);
    if (Number.isFinite(previousAt) && Number.isFinite(nextAt) && nextAt <= previousAt) return history;
    const updated = [...existing];
    updated[index] = { ...obs, serviceDate };
    return { ...history, [key]: updated };
  }
  const list = [...existing, { ...obs, serviceDate }].slice(-cap);
  return { ...history, [key]: list };
}

/**
 * Reliability for one train number. Returns null while observations < 10,
 * in which case the UI must show "Nema dovoljno podataka" instead of a %.
 */
export function computeReliability(
  history: Record<string, Observation[]>,
  trainNumber: number,
  hour?: number,
): Reliability | null {
  const raw = history[String(trainNumber)] ?? [];
  const byServiceDate = new Map<string, Observation>();
  for (const observation of raw) {
    const date = observation.serviceDate ?? feedDate(observation.at);
    const key = hour === undefined ? date : `${date}|${observation.hour}`;
    const previous = byServiceDate.get(key);
    if (!previous || publicationTimestamp(observation.at) >= publicationTimestamp(previous.at)) byServiceDate.set(key, observation);
  }
  const all = [...byServiceDate.values()];
  const list = hour === undefined ? all : all.filter((observation) => observation.hour === hour);
  if (list.length < RELIABILITY_MIN_OBSERVATIONS) return null;
  const delayedCount = list.filter((o) => o.cancelled || o.delayMin > 2).length;
  const cancelledCount = list.filter((o) => o.cancelled).length;
  const delays = list.filter((o) => !o.cancelled).map((o) => o.delayMin);
  const avgDelayMin = delays.length ? Math.round(delays.reduce((a, b) => a + b, 0) / delays.length) : 0;
  return {
    count: list.length,
    delayedCount,
    cancelledCount,
    pctDelayed: Math.round((delayedCount / list.length) * 100),
    avgDelayMin,
  };
}

// ---------------------------------------------------------------------------
// Push anti-spam: one change = one push, ±2 min jitter is not a change
// ---------------------------------------------------------------------------

export type NotifySignature = {
  status: string;
  delayBucket: number;
  delayMin: number;
  platform?: number;
};

export function signatureOf(trip: Pick<Trip, 'status' | 'delay' | 'platform'>): NotifySignature {
  const delayMin = Math.max(0, trip.delay ?? 0);
  return {
    status: trip.status,
    delayBucket: Math.round(delayMin / 5),
    delayMin,
    ...(trip.platform !== undefined ? { platform: trip.platform } : {}),
  };
}

export function signatureKey(sig: NotifySignature): string {
  return `${sig.status}|${sig.delayBucket}|${sig.platform ?? ''}`;
}

/** True when the change is significant enough for a push. */
export function shouldNotify(prev: NotifySignature | null, next: NotifySignature): boolean {
  if (!prev) return true;
  if (prev.status !== next.status) return true;
  if (prev.platform !== next.platform) return true;
  // Explicit threshold prevents ±2 minute delay jitter from generating a push,
  // including when the values fall on opposite sides of a 5-minute bucket.
  return Math.abs(prev.delayMin - next.delayMin) > 2;
}

// ---------------------------------------------------------------------------
// Quiet hours: nothing at night except a "Moj put" cancellation within 1 h
// ---------------------------------------------------------------------------

export type QuietHours = { enabled: boolean; startHour: number; endHour: number };

export function isQuietHours(now: Date, quiet: QuietHours): boolean {
  if (!quiet.enabled) return false;
  const h = now.getHours();
  if (quiet.startHour <= quiet.endHour) return h >= quiet.startHour && h < quiet.endHour;
  return h >= quiet.startHour || h < quiet.endHour; // wraps midnight
}

export function shouldDeliverPush(opts: {
  now: Date;
  quiet: QuietHours;
  isCancellation: boolean;
  isMyRoute: boolean;
  departsWithinHour: boolean;
}): boolean {
  if (!isQuietHours(opts.now, opts.quiet)) return true;
  // Only exception: cancellation of a "Moj put" train departing within the next hour.
  return opts.isCancellation && opts.isMyRoute && opts.departsWithinHour;
}

// ---------------------------------------------------------------------------
// "Sada izlazim" / leave-now: "Voz za 12 min, peron 3, krenite za 5 min"
// ---------------------------------------------------------------------------

export type LeaveNow = {
  /** minutes until (effective) departure */
  untilDepartureMin: number;
  /** minutes until the user should leave (walk + buffer before departure) */
  leaveInMin: number;
  /** effective departure minute-of-day incl. delay */
  effectiveDepart: number;
};

/**
 * @param departMin scheduled departure (minute of day)
 * @param delayMin current delay in minutes (recalculated on every delay change)
 * @param walkMin minutes to reach the platform
 * @param bufferMin safety buffer before departure
 */
export function computeLeaveNow(
  departMin: number,
  delayMin: number,
  walkMin: number,
  bufferMin: number,
  nowMin = 0,
): LeaveNow {
  const effectiveDepart = departMin + Math.max(0, delayMin);
  const untilDepartureMin = Math.max(0, effectiveDepart - nowMin);
  const leaveInMin = Math.max(0, untilDepartureMin - walkMin - bufferMin);
  return { untilDepartureMin, leaveInMin, effectiveDepart };
}

export function leaveNowText(leave: LeaveNow, nowMin: number, platform?: number): string {
  const until = Math.max(0, leave.effectiveDepart - nowMin);
  const peron = platform !== undefined ? `, peron ${platform}` : '';
  return `Voz za ${until} min${peron}, krenite za ${leave.leaveInMin} min`;
}

// ---------------------------------------------------------------------------
// Transfer protection
// ---------------------------------------------------------------------------

export type TransferCheck = {
  atRisk: boolean;
  /** slack minutes between first arrival (+delay) and second departure */
  slackMin: number;
};

/**
 * @param firstArrive scheduled arrival of the first train
 * @param firstDelay its current delay
 * @param secondDepart scheduled departure of the connecting train
 * @param minTransferMin minimum safe transfer time
 */
export function checkTransfer(
  firstArrive: number,
  firstDelay: number,
  secondDepart: number,
  minTransferMin: number,
): TransferCheck {
  const slackMin = secondDepart - (firstArrive + Math.max(0, firstDelay));
  return { atRisk: slackMin < minTransferMin, slackMin };
}

// ---------------------------------------------------------------------------
// Replacement on cancellation: next train + ground alternative
// ---------------------------------------------------------------------------

export type GroundAlternative = {
  mode: 'bus' | 'car';
  minutes: number;
  /** true when ground should be shown above the next train */
  groundFirst: boolean;
};

export function findNextTrain<T extends Pick<Trip, 'depart' | 'status'>>(
  trips: T[],
  afterMin: number,
): T | undefined {
  return trips
    .filter((t) => t.status !== 'cancelled' && t.depart >= afterMin)
    .sort((a, b) => a.depart - b.depart)[0];
}

/**
 * Decide the replacement order. Ground goes first when there is no next
 * train, or the next train is cancelled/far (> 45 min away).
 */
export function buildAlternative(
  trips: Trip[],
  cancelledTrip: Trip,
  groundMinutes: number,
  nowMin = cancelledTrip.depart + 1,
): { nextTrain?: Trip; ground: GroundAlternative } {
  const nextTrain = findNextTrain(trips, Math.max(cancelledTrip.depart + 1, nowMin));
  const gapMin = nextTrain ? nextTrain.depart - nowMin : Number.POSITIVE_INFINITY;
  const groundFirst = !nextTrain || gapMin > 45;
  return {
    ...(nextTrain ? { nextTrain } : {}),
    ground: { mode: 'bus', minutes: groundMinutes, groundFirst },
  };
}

// ---------------------------------------------------------------------------
// Countdown + "now" marker helpers
// ---------------------------------------------------------------------------

/** Minutes from nowMin until departMin (negative = already gone). */
export function countdownMin(departMin: number, nowMin: number): number {
  return departMin - nowMin;
}

/** Fraction 0..1 of `nowMin` inside [startMin, endMin] for the "sada" marker. */
export function nowFraction(nowMin: number, startMin: number, endMin: number): number {
  if (endMin <= startMin) return 0;
  return Math.max(0, Math.min(1, (nowMin - startMin) / (endMin - startMin)));
}

// ---------------------------------------------------------------------------
// Meeting a train ("Vrijedam voz"): approaching when within `withinMin`
// ---------------------------------------------------------------------------

export function isApproaching(arriveMin: number, delayMin: number, nowMin: number, withinMin = 10): boolean {
  const effective = arriveMin + Math.max(0, delayMin);
  const diff = effective - nowMin;
  return diff >= 0 && diff <= withinMin;
}

// ---------------------------------------------------------------------------
// Train position along its stops (used by the map, step 8).
// Fraction is by scheduled time between neighbouring stops, shifted by delay.
// ---------------------------------------------------------------------------

export type TripPosition = {
  segmentIndex: number;
  /** 0..1 along the segment */
  fraction: number;
  lat: number;
  lng: number;
};

export function positionAlongTrip(trip: Trip, nowMin: number): TripPosition | null {
  const stops = trip.stops;
  if (stops.length < 2) return null;
  const effectiveNow = nowMin - (trip.delay ?? 0);
  const first = stops[0];
  const last = stops[stops.length - 1];
  if (!first || !last) return null;
  if (effectiveNow <= first.time) return { segmentIndex: 0, fraction: 0, lat: first.station.lat, lng: first.station.lng };
  if (effectiveNow >= last.time) {
    return { segmentIndex: stops.length - 2, fraction: 1, lat: last.station.lat, lng: last.station.lng };
  }
  for (let i = 0; i < stops.length - 1; i += 1) {
    const a = stops[i];
    const b = stops[i + 1];
    if (!a || !b) continue;
    if (effectiveNow >= a.time && effectiveNow <= b.time) {
      const span = Math.max(1, b.time - a.time);
      const fraction = (effectiveNow - a.time) / span;
      return {
        segmentIndex: i,
        fraction,
        lat: a.station.lat + (b.station.lat - a.station.lat) * fraction,
        lng: a.station.lng + (b.station.lng - a.station.lng) * fraction,
      };
    }
  }
  return null;
}
