import { useEffect } from 'react';
import { AppState } from 'react-native';
import * as Network from 'expo-network';
import i18n from './i18n';
import { fetchLiveUpdates } from './api';
import { feedDate, indexFeed, recordObservation, shouldNotify, signatureOf, signatureKey, isApproaching, type LiveUpdate, type Observation } from './live';
import { notifyChange, notifyMeeting, notifyPlatformChange } from './notify';
import { scheduledServiceHours, tripFromId, type Trip } from './data';
import { matchingRouteTrips } from './saved-routes';
import { useTracked } from './store';

const POLL_MS = 30_000;
const MINUTES_PER_DAY = 24 * 60;

function currentMinute(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

function matchingTrips(update: LiveUpdate): Array<{ trip: Trip; isMyRoute: boolean }> {
  const state = useTracked.getState();
  const subscriptions = new Map<string, { trip: Trip; isMyRoute: boolean }>();
  for (const id of [...state.tracked, ...state.watched]) {
    const trip = tripFromId(id);
    if (trip?.number === update.trainNumber) subscriptions.set(trip.id, { trip, isMyRoute: false });
  }
  for (const { route, trip } of matchingRouteTrips(state.savedRoutes, update.trainNumber)) {
    subscriptions.set(`${route.id}:${trip.id}`, { trip, isMyRoute: true });
  }
  return [...subscriptions.values()];
}

function observationsFor(update: LiveUpdate): Observation[] {
  const serviceDate = update.serviceDate ?? feedDate(update.publishedAt);
  return scheduledServiceHours(update.trainNumber, serviceDate).map((hour) => ({
    trainNumber: update.trainNumber,
    delayMin: update.delayMin ?? 0,
    cancelled: update.status === 'cancelled',
    hour,
    serviceDate,
    at: update.publishedAt,
  }));
}

async function refresh(): Promise<void> {
  const result = await fetchLiveUpdates();
  const stateBefore = useTracked.getState();
  if (!result.available) {
    if (stateBefore.feed.available || stateBefore.feed.updates.length > 0) {
      useTracked.getState().setFeed({ updates: [], fetchedAt: result.fetchedAt, available: false });
    }
    return;
  }
  const oldByTrain = indexFeed(stateBefore.feed.updates);
  const newByTrain = indexFeed(result.updates);
  const nextHistory = result.updates.reduce((history, update) => observationsFor(update).reduce((next, observation) => recordObservation(next, observation), history), stateBefore.reliability);
  if (nextHistory !== stateBefore.reliability) useTracked.getState().setReliability(nextHistory);
  useTracked.getState().setFeed({ updates: result.updates, fetchedAt: result.fetchedAt, available: true });
  useTracked.getState().setLastSyncedAt(result.fetchedAt);

  if (!stateBefore.settings.notifications) return;
  const nowMin = currentMinute();
  for (const update of newByTrain.values()) {
    const previous = oldByTrain.get(update.trainNumber);
    if (
      !previous ||
      !shouldNotify(
        signatureOf({ status: previous.status ?? 'scheduled', delay: previous.delayMin ?? 0, platform: previous.platform }),
        signatureOf({ status: update.status ?? 'scheduled', delay: update.delayMin ?? 0, platform: update.platform }),
      )
    )
      continue;
    const matches = matchingTrips(update);
    for (const { trip, isMyRoute } of matches) {
      const signature = signatureKey(signatureOf({ status: update.status ?? trip.status, delay: update.delayMin ?? trip.delay, platform: update.platform ?? trip.platform }));
      const notificationKey = `${trip.id}:${update.serviceDate ?? feedDate(update.publishedAt)}`;
      if (stateBefore.lastNotified[notificationKey] === signature) continue;
      const isCancellation = update.status === 'cancelled';
      const departsWithinHour = trip.depart + (update.delayMin ?? 0) - nowMin <= 60;
      const quiet = stateBefore.settings.quietHours;
      if (update.platform !== undefined && update.platform !== previous.platform) {
        await notifyPlatformChange(update.trainNumber, update.platform, quiet);
      } else {
        const title = isCancellation ? i18n.t('trainCancelledTitle') : i18n.t('trainStatusTitle', { number: update.trainNumber });
        const body = update.reason ?? (isCancellation ? i18n.t('trainCancelledBody') : update.delayMin ? i18n.t('delayNotificationBody', { minutes: update.delayMin }) : i18n.t('statusChangedBody'));
        await notifyChange({ title, body, quiet, isCancellation, isMyRoute, departsWithinHour });
      }
      useTracked.getState().setLastNotified(notificationKey, signature);
    }
  }

  // Meeting alerts are local while the app is active; with server configured,
  // watched train numbers are also included in push subscription preferences.
  const state = useTracked.getState();
  for (const id of state.watched) {
    const trip = tripFromId(id);
    if (!trip || trip.dayOffset !== 0) continue;
    const update = newByTrain.get(trip.number);
    const lastStop = trip.stops.at(-1);
    if (!lastStop || !isApproaching(lastStop.time, update?.delayMin ?? trip.delay, nowMin, 10)) continue;
    const key = `meeting:${feedDate(update?.publishedAt ?? new Date().toISOString())}:${trip.number}:${lastStop.station.id}`;
    if (state.lastNotified[key]) continue;
    await notifyMeeting(trip.number, lastStop.station.name, state.settings.quietHours);
    useTracked.getState().setLastNotified(key, 'sent');
  }
}

/** Poll while open; unverified or unavailable feed responses are discarded. */
export function useLiveSync(): void {
  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let active = AppState.currentState === 'active';
    let running = false;
    let failures = 0;

    function schedule(delay: number): void {
      if (disposed) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void run();
      }, delay);
    }

    async function run(): Promise<void> {
      if (disposed || !active || running) return;
      running = true;
      try {
        await refresh();
        failures = 0;
        schedule(POLL_MS);
      } catch {
        // Back off after failures instead of hammering an unreachable feed.
        failures = Math.min(failures + 1, 5);
        schedule(Math.min(POLL_MS * 2 ** failures, 10 * 60_000));
      } finally {
        running = false;
      }
    }

    const start = (): void => {
      if (active) return;
      active = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      void run();
    };
    const stop = (): void => {
      active = false;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') start();
      else stop();
    });
    const networkSubscription = Network.addNetworkStateListener((state) => {
      if (state.isConnected === true && state.isInternetReachable !== false) {
        failures = 0;
        if (active) {
          if (timer) clearTimeout(timer);
          timer = null;
          void run();
        }
      }
    });
    if (active) void run();
    return () => {
      disposed = true;
      stop();
      subscription.remove();
      networkSubscription.remove();
    };
  }, []);
}

export function minutesNow(): number {
  return currentMinute() % MINUTES_PER_DAY;
}
