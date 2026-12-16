import {
  applyLive,
  buildAlternative,
  checkTransfer,
  computeLeaveNow,
  computeReliability,
  feedDate,
  feedTime,
  indexFeed,
  isQuietHours,
  leaveNowText,
  nowFraction,
  parseFeed,
  positionAlongTrip,
  recordObservation,
  shouldDeliverPush,
  shouldNotify,
  signatureOf,
  sourceMark,
  type Observation,
} from './live';
import type { Trip } from './data';

const testTrip = (overrides: Partial<Trip> = {}): Trip => ({
  id: 'resnik~ovca~0~bg7100',
  number: 7100,
  type: 'BG:VOZ',
  from: { id: 'resnik', name: 'Resnik', lat: 44.7, lng: 20.49 },
  to: { id: 'ovca', name: 'Ovča', lat: 44.9, lng: 20.55 },
  depart: 600,
  arrive: 660,
  duration: 60,
  status: 'scheduled',
  delay: 0,
  platform: 2,
  dayOffset: 0,
  stops: [
    { station: { id: 'resnik', name: 'Resnik', lat: 44.7, lng: 20.49 }, time: 600 },
    { station: { id: 'ovca', name: 'Ovča', lat: 44.9, lng: 20.55 }, time: 660 },
  ],
  ...overrides,
});

describe('live feed integration helpers', () => {
  it('accepts the existing feed fields and extracts status, delay, platform and time', () => {
    const updates = parseFeed({
      updates: [
        { train_number: '7100', reason: 'Voz kasni 8 min, peron 3', published_at: '2026-12-12T10:15:00+01:00' },
        { number: 7101, reason: 'Otkazano zbog kvara', time: '14:32' },
        { trainNumber: 'bad', reason: 'bad', publishedAt: 'not-a-date' },
      ],
    });
    expect(updates).toHaveLength(2);
    expect(updates[0]).toMatchObject({ trainNumber: 7100, status: 'delayed', delayMin: 8, platform: 3 });
    expect(updates[1]).toMatchObject({ trainNumber: 7101, status: 'cancelled' });
    expect(feedTime(updates[1]!.publishedAt)).toBe('14:32');
  });

  it('buckets feed timestamps by the Serbian service date rather than UTC date', () => {
    expect(feedDate('2026-12-11T23:30:00Z')).toBe('2026-12-12');
  });

  it('rejects unavailable, legacy sample and marked synthetic payloads', () => {
    const stalePayload = {
      feedConfigured: false,
      isSample: true,
      updates: [{ trainNumber: 7100, status: 'delayed', delayMin: 5, publishedAt: '2026-12-11T05:30:00+01:00' }],
    };
    expect(parseFeed(stalePayload)).toEqual([]);
    expect(parseFeed([{ trainNumber: 7100, status: 'delayed', delayMin: 5, publishedAt: '2026-12-11T05:30:00+01:00', simulated: true }])).toEqual([]);
    const result = applyLive([testTrip()], parseFeed(stalePayload))[0]!;
    expect(result).toMatchObject({ status: 'scheduled', delay: 0, source: 'schedule' });
    expect(sourceMark(result)).toBe('iz rasporeda');
  });

  it('uses the newest feed item per train and overlays cancellation without fabricating a status', () => {
    const trip = testTrip();
    const updates = parseFeed([
      { trainNumber: 7100, reason: 'Kasni 7 min', publishedAt: '2026-12-12T10:01:00+01:00' },
      { trainNumber: 7100, reason: 'Otkazano', publishedAt: '2026-12-12T10:02:00+01:00' },
    ]);
    expect(indexFeed(updates).get(7100)?.status).toBe('cancelled');
    const result = applyLive([trip], updates)[0]!;
    expect(result.status).toBe('cancelled');
    expect(result.source).toBe('feed');
    expect(sourceMark(result)).toMatch(/^iz fida · \d\d:\d\d$/);
    expect(applyLive([trip], [])[0]?.source).toBe('schedule');
  });

  it('requires ten observations before showing reliability and deduplicates poll repeats', () => {
    const obs = (i: number) => ({ trainNumber: 7100, delayMin: i % 2 ? 8 : 0, cancelled: i === 9, hour: 7, at: `2026-12-${String(i + 1).padStart(2, '0')}T07:00:00+01:00` });
    let history: Record<string, Observation[]> = {};
    for (let i = 0; i < 9; i += 1) history = recordObservation(history, obs(i));
    expect(computeReliability(history, 7100, 7)).toBeNull();
    history = recordObservation(history, obs(9));
    history = recordObservation(history, obs(9));
    expect(history['7100']).toHaveLength(10);
    expect(computeReliability(history, 7100, 7)).toMatchObject({ count: 10, delayedCount: 5, cancelledCount: 1 });
  });

  it('counts one reliability observation per train, service date and departure hour', () => {
    const base: Observation = { trainNumber: 7100, delayMin: 5, cancelled: false, hour: 6, serviceDate: '2026-12-10', at: '2026-12-10T06:00:00+01:00' };
    let history: Record<string, Observation[]> = {};
    history = recordObservation(history, base);
    history = recordObservation(history, { ...base, delayMin: 12, at: '2026-12-10T06:25:00+01:00' });
    history = recordObservation(history, { ...base, delayMin: 1, at: '2026-12-10T06:10:00+01:00' });
    history = recordObservation(history, { ...base, hour: 7, delayMin: 0, at: '2026-12-10T07:00:00+01:00' });
    expect(history['7100']).toHaveLength(2);
    expect(history['7100']?.find((item) => item.hour === 6)).toMatchObject({ delayMin: 12, at: '2026-12-10T06:25:00+01:00' });
  });

  it('does not let legacy same-day feed updates inflate the ten-observation threshold', () => {
    const repeatedDay: Observation[] = Array.from({ length: 10 }, (_, index) => ({
      trainNumber: 7100,
      delayMin: index,
      cancelled: false,
      hour: 6,
      at: `2026-12-10T06:${String(index).padStart(2, '0')}:00+01:00`,
    }));
    expect(computeReliability({ '7100': repeatedDay }, 7100, 6)).toBeNull();
  });

  it('ignores a couple of minutes of delay jitter but not a platform or status change', () => {
    expect(shouldNotify(signatureOf({ status: 'delayed', delay: 7, platform: 2 }), signatureOf({ status: 'delayed', delay: 9, platform: 2 }))).toBe(false);
    expect(shouldNotify(signatureOf({ status: 'delayed', delay: 7, platform: 2 }), signatureOf({ status: 'delayed', delay: 10, platform: 2 }))).toBe(true);
    expect(shouldNotify(signatureOf({ status: 'onTime', delay: 0, platform: 2 }), signatureOf({ status: 'cancelled', delay: 0, platform: 2 }))).toBe(true);
    expect(shouldNotify(signatureOf({ status: 'onTime', delay: 0, platform: 2 }), signatureOf({ status: 'onTime', delay: 0, platform: 3 }))).toBe(true);
  });

  it('computes recalculated leave-now reminders and transfer risk', () => {
    const leave = computeLeaveNow(720, 8, 10, 5, 700);
    expect(leave).toMatchObject({ untilDepartureMin: 28, leaveInMin: 13, effectiveDepart: 728 });
    const translate = (key: string, options?: Record<string, string | number>): string =>
      key === 'leaveNowPlatform' ? `, peron ${options?.number}` : `Voz za ${options?.minutes} min${options?.platform}, krenite za ${options?.leave} min`;
    expect(leaveNowText(leave, 700, 3, translate)).toBe('Voz za 28 min, peron 3, krenite za 13 min');
    expect(leaveNowText(leave, 700, undefined, translate)).toBe('Voz za 28 min, krenite za 13 min');
    expect(checkTransfer(700, 7, 712, 6)).toMatchObject({ atRisk: true, slackMin: 5 });
    expect(checkTransfer(700, 0, 712, 6)).toMatchObject({ atRisk: false, slackMin: 12 });
  });

  it('mutes quiet hours except an imminent My route cancellation and draws the now marker safely', () => {
    const quiet = { enabled: true, startHour: 22, endHour: 7 };
    expect(isQuietHours(new Date('2026-12-12T23:00:00'), quiet)).toBe(true);
    expect(shouldDeliverPush({ now: new Date('2026-12-12T23:00:00'), quiet, isCancellation: true, isMyRoute: true, departsWithinHour: true })).toBe(true);
    expect(shouldDeliverPush({ now: new Date('2026-12-12T23:00:00'), quiet, isCancellation: false, isMyRoute: true, departsWithinHour: true })).toBe(false);
    expect(nowFraction(630, 600, 660)).toBe(0.5);
    expect(nowFraction(700, 600, 660)).toBe(1);
  });

  it('moves an estimated train marker along the selected segment', () => {
    const position = positionAlongTrip(testTrip(), 630);
    expect(position).toMatchObject({ segmentIndex: 0, fraction: 0.5, lat: 44.8, lng: 20.52 });
  });
});

describe('replacement order', () => {
  it('raises ground transport above a distant next train', () => {
    const cancelled = testTrip({ depart: 600, status: 'cancelled' });
    const next = testTrip({ id: 'next', number: 7102, depart: 700, status: 'scheduled' });
    const result = buildAlternative([cancelled, next], cancelled, 35, 600);
    expect(result.nextTrain?.number).toBe(7102);
    expect(result.ground.groundFirst).toBe(true);
  });
});
