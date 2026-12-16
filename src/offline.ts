import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as Network from 'expo-network';
import * as TaskManager from 'expo-task-manager';
import { fetchTimetableVersion, getServerUrl } from './api';
import { BG_VOZ_TIMETABLE_VALID_FROM, BG_VOZ_TIMETABLE_VALID_TO, isCompatiblePublishedTimetableReplacement, PublishedTimetable, setPublishedTimetable, TIMETABLE_VERSION } from './data';
import { useTracked } from './store';

const CACHE_KEY = 'srbijavoz-timetable-v1';
const TASK_NAME = 'srbijavoz-wifi-timetable-refresh';

type CachedTimetable = PublishedTimetable & { version: string; cachedAt: number };

function isTimetable(value: unknown): value is PublishedTimetable {
  if (typeof value !== 'object' || value === null) return false;
  const data = value as Partial<PublishedTimetable>;
  return typeof data.validFrom === 'string' && typeof data.validTo === 'string' && Array.isArray(data.noServiceDates) && Array.isArray(data.runs);
}

function syncTimetableState(source: 'bundled' | 'server', updatedAt: number | null): void {
  useTracked.getState().setTimetable({
    version: TIMETABLE_VERSION,
    validFrom: BG_VOZ_TIMETABLE_VALID_FROM,
    validTo: BG_VOZ_TIMETABLE_VALID_TO,
    updatedAt,
    source,
  });
  if (source === 'server' && updatedAt) useTracked.getState().setLastSyncedAt(updatedAt);
}

async function discardCachedTimetable(): Promise<void> {
  await AsyncStorage.removeItem(CACHE_KEY).catch(() => undefined);
  syncTimetableState('bundled', null);
}

/** Read the last successful, provenance-checked download before timetable queries. */
export async function loadCachedTimetable(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (!raw) {
      syncTimetableState('bundled', null);
      return false;
    }
    const cache = JSON.parse(raw) as CachedTimetable;
    if (!isTimetable(cache) || typeof cache.version !== 'string' || !Number.isFinite(cache.cachedAt) || !isCompatiblePublishedTimetableReplacement(cache.validFrom, cache.validTo)) {
      await discardCachedTimetable();
      return false;
    }
    if (!setPublishedTimetable(cache)) {
      await discardCachedTimetable();
      return false;
    }
    syncTimetableState('server', cache.cachedAt);
    return true;
  } catch {
    await discardCachedTimetable();
    return false;
  }
}

async function downloadTimetable(requireWifi: boolean): Promise<boolean> {
  const base = getServerUrl();
  if (!base) return false;
  try {
    const network = await Network.getNetworkStateAsync();
    if (network.isConnected !== true) return false;
    if (requireWifi && network.type !== Network.NetworkStateType.WIFI) return false;
    const current = useTracked.getState().timetable;
    const version = await fetchTimetableVersion({
      version: current.version || TIMETABLE_VERSION,
      validFrom: current.validFrom || BG_VOZ_TIMETABLE_VALID_FROM,
      validTo: current.validTo || BG_VOZ_TIMETABLE_VALID_TO,
      source: current.source,
    });
    if (version.source !== 'server' || version.version === current.version || !isCompatiblePublishedTimetableReplacement(version.validFrom, version.validTo)) return false;
    const response = await fetch(`${base}/timetable`, { headers: { Accept: 'application/json' } });
    if (!response.ok) return false;
    const json = (await response.json()) as unknown;
    if (!isTimetable(json) || json.validFrom !== version.validFrom || json.validTo !== version.validTo) return false;
    const next: CachedTimetable = { ...json, version: version.version, cachedAt: Date.now() };
    if (!setPublishedTimetable(next)) return false;
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(next));
    syncTimetableState('server', next.cachedAt);
    return true;
  } catch {
    // Retain the previously bundled/cached timetable; offline never blanks the screen.
    return false;
  }
}

/** Download and atomically cache a newer timetable, only on Wi-Fi. */
export async function refreshTimetableOnWifi(): Promise<boolean> {
  return downloadTimetable(true);
}

/** Retry a timetable update as soon as any working connection returns. */
export async function refreshTimetableOnReconnect(): Promise<boolean> {
  return downloadTimetable(false);
}

TaskManager.defineTask(TASK_NAME, async ({ error }) => {
  if (error) return BackgroundTask.BackgroundTaskResult.Failed;
  await refreshTimetableOnWifi();
  return BackgroundTask.BackgroundTaskResult.Success;
});

/** Register a low-frequency OS background task (best-effort, minimum 6 h). */
export async function registerTimetableBackgroundRefresh(): Promise<void> {
  if (!getServerUrl()) return;
  try {
    await BackgroundTask.registerTaskAsync(TASK_NAME, { minimumInterval: 360 });
  } catch {
    // iOS/Android may defer or disable background work; foreground refresh remains available.
  }
}
