import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { ThemeName } from './theme';

export type Language = 'sr-Latn' | 'sr-Cyrl' | 'en' | 'ru';
type Settings = { language: Language; theme: ThemeName; largeText: boolean; notifications: boolean };
type State = { tracked: string[]; recent: Array<{ from: string; to: string; day: number }>; recentStations: string[]; settings: Settings; toggle: (id: string) => void; addRecent: (from: string, to: string, day: number) => void; addRecentStation: (id: string) => void; setSettings: (settings: Partial<Settings>) => void; clearRecent: () => void; clearData: () => void };

export const useTracked = create<State>()(persist((set) => ({
  tracked: [], recent: [], recentStations: [], settings: { language: 'sr-Latn', theme: 'system', largeText: false, notifications: false },
  toggle: (id) => set((s) => ({ tracked: s.tracked.includes(id) ? s.tracked.filter((x) => x !== id) : [...s.tracked, id] })),
  addRecent: (from, to, day) => set((s) => ({ recent: [{ from, to, day }, ...s.recent.filter((x) => x.from !== from || x.to !== to)].slice(0, 10) })),
  addRecentStation: (id) => set((s) => ({ recentStations: [id, ...s.recentStations.filter((stationId) => stationId !== id)].slice(0, 5) })),
  setSettings: (settings) => set((s) => ({ settings: { ...s.settings, ...settings } })),
  clearRecent: () => set({ recent: [], recentStations: [] }),
  clearData: () => set({ tracked: [], recent: [], recentStations: [] }),
}), { name: 'srbijavoz-storage', storage: createJSONStorage(() => AsyncStorage), partialize: (s) => ({ tracked: s.tracked, recent: s.recent, recentStations: s.recentStations, settings: s.settings }) }));
