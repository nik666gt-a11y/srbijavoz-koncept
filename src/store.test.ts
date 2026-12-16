import { mergePersistedState, useTracked, DEFAULT_SCHEDULE_STATION } from './store';

// AsyncStorage is not available in the Jest environment; the official mock is
// enough for the store module to initialize without touching native code.
jest.mock(
  '@react-native-async-storage/async-storage',
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

function currentState() {
  return useTracked.getState();
}

describe('store persisted-state merge', () => {
  it('keeps a valid persisted timetable station and direction', () => {
    const merged = mergePersistedState({ schedule: { stationId: 'ovca', arrivals: true } }, currentState());
    expect(merged.schedule.stationId).toBe('ovca');
    expect(merged.schedule.arrivals).toBe(true);
  });

  it('falls back to the default station when the persisted station is not in the active bundle', () => {
    const merged = mergePersistedState({ schedule: { stationId: 'novisad', arrivals: false } }, currentState());
    expect(merged.schedule.stationId).toBe(DEFAULT_SCHEDULE_STATION);
    expect(merged.schedule.arrivals).toBe(false);
  });

  it('applies default settings and quiet hours when the persisted payload is partial', () => {
    const merged = mergePersistedState({ settings: { language: 'en' } }, currentState());
    expect(merged.settings.language).toBe('en');
    expect(merged.settings.theme).toBe('system');
    expect(merged.settings.quietHours).toEqual({ enabled: false, startHour: 22, endHour: 7 });
    expect(merged.settings.minTransferMin).toBe(5);
  });

  it('never restores a persisted live-feed snapshot across launches', () => {
    const merged = mergePersistedState({ feed: { updates: [{ trainNumber: 1, publishedAt: new Date().toISOString() }], fetchedAt: 123, available: true } }, currentState());
    expect(merged.feed).toEqual(currentState().feed);
    expect(merged.feed.updates).toEqual([]);
  });

  it('tolerates a completely empty persisted payload', () => {
    const merged = mergePersistedState(undefined, currentState());
    expect(merged.schedule).toEqual(currentState().schedule);
    expect(merged.settings).toEqual(currentState().settings);
    expect(merged.savedRoutes).toEqual([]);
    expect(merged.activeSavedRouteId).toBeNull();
    expect(merged.lastSyncedAt).toBeNull();
  });

  it('migrates the legacy single myRoute into the first named saved route', () => {
    const merged = mergePersistedState(
      {
        myRoute: { from: 'knezevac', to: 'vukovspomenik', departureTime: '08:00', warnMinutes: 10, walkMinutes: 5, enabled: true },
      },
      currentState(),
    );
    expect(merged.savedRoutes).toHaveLength(1);
    expect(merged.savedRoutes[0]).toMatchObject({ id: 'legacy-route', name: '', from: 'knezevac', to: 'vukovspomenik', departureTime: '08:00', enabled: true });
    expect(merged.activeSavedRouteId).toBe('legacy-route');
  });

  it('keeps valid saved routes, drops invalid ones and validates the active route id', () => {
    const merged = mergePersistedState(
      {
        savedRoutes: [
          { id: 'home', name: 'Dom', from: 'batajnica', to: 'ovca', departureTime: '07:30', warnMinutes: 10, walkMinutes: 5, enabled: true },
          { id: 'broken', name: 'Broken', from: 'batajnica', to: 'batajnica', departureTime: '07:30', warnMinutes: 10, walkMinutes: 5, enabled: true },
          { id: 'work', name: 'Posao', from: 'beograd', to: 'batajnica', departureTime: '08:00', warnMinutes: 5, walkMinutes: 10, enabled: false },
        ],
        activeSavedRouteId: 'missing',
      },
      currentState(),
    );
    expect(merged.savedRoutes.map((route) => route.id)).toEqual(['home', 'work']);
    expect(merged.activeSavedRouteId).toBe('home');

    const selected = mergePersistedState(
      {
        savedRoutes: [{ id: 'home', name: 'Dom', from: 'batajnica', to: 'ovca', departureTime: '07:30', warnMinutes: 10, walkMinutes: 5, enabled: true }],
        activeSavedRouteId: 'home',
        lastSyncedAt: 1765700000000,
      },
      currentState(),
    );
    expect(selected.activeSavedRouteId).toBe('home');
    expect(selected.lastSyncedAt).toBe(1765700000000);
  });
});
