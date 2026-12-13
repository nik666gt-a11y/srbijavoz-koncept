import * as Notifications from 'expo-notifications';
import { computeLeaveNow, leaveNowText, shouldDeliverPush, signatureKey, signatureOf, type QuietHours } from './live';
import type { Trip } from './data';

/**
 * Local notification helpers. All scheduling goes through these functions so
 * quiet-hours + anti-spam rules live in one place.
 *
 * Notes:
 * - Local notifications work in Expo Go. The ongoing (persistent) countdown
 *   notification and the home-screen widget need a development build
 *   (see README). The helpers below degrade gracefully without one.
 * - Pushes while the app is closed need the server (it polls the feed and
 *   sends Expo Push notifications). Without a server only in-app scheduling
 *   is available — the UI shows a "needs server" note.
 */

export async function ensureNotificationPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const next = await Notifications.requestPermissionsAsync();
  return next.granted;
}

export async function setNotificationHandler(): Promise<void> {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

type DeliverOpts = {
  quiet: QuietHours;
  isCancellation: boolean;
  isMyRoute: boolean;
  departsWithinHour: boolean;
  /** last notified signature key for this trip (anti-spam) */
  lastKey: string | null;
  trip: Pick<Trip, 'status' | 'delay' | 'platform'>;
};

/** True when a push may be delivered right now (quiet hours + anti-spam). */
export function mayDeliver(opts: DeliverOpts, now = new Date()): boolean {
  if (!shouldDeliverPush({ now, quiet: opts.quiet, isCancellation: opts.isCancellation, isMyRoute: opts.isMyRoute, departsWithinHour: opts.departsWithinHour })) {
    return false;
  }
  // Anti-spam: same signature key as last time = same change, no new push.
  // Delay jitter inside the same 5-min bucket produces the same key.
  return opts.lastKey !== signatureKey(signatureOf(opts.trip));
}

/**
 * Schedule a "leave now" notification: "Voz za 12 min, peron 3, krenite za 5 min".
 * Recalculated whenever the delay changes — call again with the new delay.
 */
export async function scheduleLeaveNow(opts: {
  trip: Trip;
  nowMin: number;
  walkMin: number;
  bufferMin: number;
  quiet: QuietHours;
}): Promise<string | null> {
  const { trip, nowMin, walkMin, bufferMin, quiet } = opts;
  const leave = computeLeaveNow(trip.depart, trip.delay ?? 0, walkMin, bufferMin, nowMin);
  const body = leaveNowText(leave, nowMin, trip.platform);
  const departsWithinHour = leave.effectiveDepart - nowMin <= 60;
  if (!shouldDeliverPush({ now: new Date(), quiet, isCancellation: false, isMyRoute: false, departsWithinHour })) {
    return null;
  }
  const fireInSec = Math.max(1, leave.leaveInMin * 60);
  return Notifications.scheduleNotificationAsync({
    content: { title: 'SrbijaVoz', body },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: fireInSec, repeats: false },
  });
}

/** Immediate push for a significant change (cancellation, delay bucket, platform). */
export async function notifyChange(opts: {
  title: string;
  body: string;
  quiet: QuietHours;
  isCancellation: boolean;
  isMyRoute: boolean;
  departsWithinHour: boolean;
}): Promise<void> {
  if (
    !shouldDeliverPush({
      now: new Date(),
      quiet: opts.quiet,
      isCancellation: opts.isCancellation,
      isMyRoute: opts.isMyRoute,
      departsWithinHour: opts.departsWithinHour,
    })
  ) {
    return;
  }
  await Notifications.scheduleNotificationAsync({ content: { title: opts.title, body: opts.body }, trigger: null });
}

/** Platform-change push (separate, noticeable). */
export async function notifyPlatformChange(trainNumber: number, platform: number, quiet: QuietHours): Promise<void> {
  await notifyChange({
    title: 'Promena perona',
    body: `Voz ${trainNumber}: peron ${platform}`,
    quiet,
    isCancellation: false,
    isMyRoute: false,
    departsWithinHour: true,
  });
}

/** "Vrijedam voz" — push when the watched train approaches. */
export async function notifyMeeting(trainNumber: number, stationName: string, quiet: QuietHours): Promise<void> {
  await notifyChange({
    title: 'Voz stiže',
    body: `Voz ${trainNumber} stiže na ${stationName}`,
    quiet,
    isCancellation: false,
    isMyRoute: false,
    departsWithinHour: true,
  });
}

/**
 * Ongoing countdown notification (Android). Best-effort: requires a
 * development build with the notifications plugin; in Expo Go it may not
 * stay persistent. Returns the notification id or null.
 */
export async function showOngoingCountdown(text: string): Promise<string | null> {
  try {
    const id = await Notifications.scheduleNotificationAsync({
      content: { title: 'SrbijaVoz', body: text, sticky: true },
      trigger: null,
    });
    return id;
  } catch {
    return null;
  }
}

export async function dismissOngoingCountdown(id: string | null): Promise<void> {
  if (!id) return;
  try {
    await Notifications.dismissNotificationAsync(id);
  } catch {
    /* already gone */
  }
}
