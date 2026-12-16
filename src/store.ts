import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { ThemeName } from './theme';
import type { LiveUpdate, Observation, QuietHours } from './live';
import { isCurrentTimetableStation } from './data';

export type Language = 'sr-Latn' | 'sr-Cyrl' | 'en' | 'ru';
type Settings = {
  language: Language;
  theme: ThemeName;
  largeText: boolean;
  notifications: boolean;
  quietHours: QuietHours;
  /** minutes to reach the platform */
  walkMin: number;
  /** safety buffer before departure for leave-now */
  bufferMin: number;
  /** minimum safe transfer time */
  minTransferMin: number;
};

export type SearchState = { from: string; to: string; day: number };
export type ScheduleState = { stationId: string; arrivals: boolean };
export const DEFAULT_SCHEDULE_STATION = 'beograd';
export type MyRoute = { from: string; to: string; departureTime: string; warnMinutes: number; walkMinutes: number; enabled: boolean };
export type QuickRoute = { from: string; to: string };
export type MapState = { fromId: string | null; toId: string | null; scale: number; centerX: number; centerY: number };

type State = {
  tracked: string[];
  recent: Array<{ from: string; to: string; day: number }>;
  recentStations: string[];
  settings: Settings;
  search: SearchState;
  /** Last station and direction chosen on the timetable tab. */
  schedule: ScheduleState;
  myRoute: MyRoute | null;
  quick: { home: QuickRoute | null; work: QuickRoute | null };
  /** trains the user meets ("Vrijedam voz") — trip ids */
  watched: string[];
  map: MapState;
  /** reliability history per train number (local observations) */
  reliability: Record<string, Observation[]>;
  /** last feed snapshot + when it was fetched */
  feed: { updates: LiveUpdate[]; fetchedAt: number | null; available: boolean };
  /** timetable cache info (offline schedule) */
  timetable: { version: string; validFrom: string; validTo: string; updatedAt: number | null; source: 'bundled' | 'server' };
  /** last notified signature per trip id (push anti-spam) */
  lastNotified: Record<string, string>;
  toggle: (id: string) => void;
  addRecent: (from: string, to: string, day: number) => void;
  addRecentStation: (id: string) => void;
  setSettings: (settings: Partial<Settings>) => void;
  setSearch: (search: Partial<SearchState>) => void;
  setSchedule: (schedule: Partial<ScheduleState>) => void;
  setMyRoute: (route: MyRoute | null) => void;
  setQuick: (kind: 'home' | 'work', route: QuickRoute | null) => void;
  toggleWatched: (id: string) => void;
  setMap: (map: Partial<MapState>) => void;
  setReliability: (reliability: Record<string, Observation[]>) => void;
  setFeed: (feed: { updates: LiveUpdate[]; fetchedAt: number; available: boolean }) => void;
  setTimetable: (timetable: Partial<State['timetable']>) => void;
  setLastNotified: (tripId: string, key: string) => void;
  clearRecent: () => void;
  clearData: () => void;
};

const defaultSettings: Settings = {
  language: 'sr-Latn',
  theme: 'system',
  largeText: false,
  notifications: false,
  quietHours: { enabled: false, startHour: 22, endHour: 7 },
  walkMin: 5,
  bufferMin: 5,
  minTransferMin: 5,
};

/**
 * Merge persisted state over the current defaults so newly added fields survive
 * upgrades and invalid/expired persisted values (e.g. a station removed from the
 * active timetable bundle) fall back to safe defaults. Exported for tests.
 */
export function mergePersistedState(persisted: unknown, current: State): State {
  const p = (persisted ?? {}) as Partial<State>;
  const persistedSchedule = p.schedule;
  return {
    ...current,
    ...p,
    settings: { ...defaultSettings, ...(p.settings ?? {}), quietHours: { ...defaultSettings.quietHours, ...(p.settings?.quietHours ?? {}) } },
    search: { ...current.search, ...(p.search ?? {}) },
    schedule: {
      stationId: persistedSchedule?.stationId && isCurrentTimetableStation(persistedSchedule.stationId) ? persistedSchedule.stationId : current.schedule.stationId,
      arrivals: typeof persistedSchedule?.arrivals === 'boolean' ? persistedSchedule.arrivals : current.schedule.arrivals,
    },
    quick: { home: p.quick?.home ?? null, work: p.quick?.work ?? null },
    map: { ...current.map, ...(p.map ?? {}) },
    // Live feed snapshots are intentionally not persisted across app launches.
    feed: current.feed,
    timetable: { ...current.timetable, ...(p.timetable ?? {}) },
  };
}

export const useTracked = create<State>()(
  persist(
    (set) => ({
      tracked: [],
      recent: [],
      recentStations: [],
      settings: defaultSettings,
      search: { from: 'beograd', to: 'batajnica', day: 0 },
      schedule: { stationId: DEFAULT_SCHEDULE_STATION, arrivals: false },
      myRoute: { from: 'knezevac', to: 'vukovspomenik', departureTime: '08:00', warnMinutes: 10, walkMinutes: 5, enabled: false },
      quick: { home: null, work: null },
      watched: [],
      map: { fromId: null, toId: null, scale: 1, centerX: 0, centerY: 0 },
      reliability: {},
      feed: { updates: [], fetchedAt: null, available: false },
      timetable: { version: '2026/2027 BG:VOZ · provisional 36-date sample', validFrom: '2026-12-13', validTo: '2027-12-11', updatedAt: null, source: 'bundled' as const },
      lastNotified: {},
      toggle: (id) => set((s) => ({ tracked: s.tracked.includes(id) ? s.tracked.filter((x) => x !== id) : [...s.tracked, id] })),
      addRecent: (from, to, day) => set((s) => ({ recent: [{ from, to, day }, ...s.recent.filter((x) => x.from !== from || x.to !== to)].slice(0, 10) })),
      addRecentStation: (id) => set((s) => ({ recentStations: [id, ...s.recentStations.filter((stationId) => stationId !== id)].slice(0, 5) })),
      setSettings: (settings) => set((s) => ({ settings: { ...s.settings, ...settings } })),
      setSearch: (search) => set((s) => ({ search: { ...s.search, ...search } })),
      setSchedule: (schedule) => set((s) => ({ schedule: { ...s.schedule, ...schedule } })),
      setMyRoute: (route) => set({ myRoute: route }),
      setQuick: (kind, route) => set((s) => ({ quick: { ...s.quick, [kind]: route } })),
      toggleWatched: (id) => set((s) => ({ watched: s.watched.includes(id) ? s.watched.filter((x) => x !== id) : [...s.watched, id] })),
      setMap: (map) => set((s) => ({ map: { ...s.map, ...map } })),
      setReliability: (reliability) => set({ reliability }),
      setFeed: (feed) => set({ feed }),
      setTimetable: (timetable) => set((s) => ({ timetable: { ...s.timetable, ...timetable } })),
      setLastNotified: (tripId, key) => set((s) => ({ lastNotified: { ...s.lastNotified, [tripId]: key } })),
      clearRecent: () => set({ recent: [], recentStations: [] }),
      clearData: () => set({ tracked: [], recent: [], recentStations: [], watched: [], lastNotified: {}, reliability: {} }),
    }),
    {
      name: 'srbijavoz-storage',
      version: 2,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        tracked: s.tracked,
        recent: s.recent,
        recentStations: s.recentStations,
        settings: s.settings,
        search: s.search,
        schedule: s.schedule,
        myRoute: s.myRoute,
        quick: s.quick,
        watched: s.watched,
        map: s.map,
        reliability: s.reliability,
        timetable: s.timetable,
        lastNotified: s.lastNotified,
      }),
      // Merge persisted state over defaults so new fields survive old installs.
      merge: (persisted, current) => mergePersistedState(persisted, current),
    },
  ),
);
