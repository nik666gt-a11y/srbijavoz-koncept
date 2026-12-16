import { fmt, generate } from './data';
import { matchingRouteTrips, routeDepartureMinute, routePreferredTrip, sanitizeSavedRoute, savedRouteLabel, upcomingRouteTrips, type SavedRoute } from './saved-routes';

const MONDAY = new Date('2026-12-14T00:00:00');

describe('saved routes', () => {
  it('sanitizes valid routes, clamps minute fields and rejects unusable input', () => {
    const route = sanitizeSavedRoute({
      id: ' work ',
      name: '  Posao  ',
      from: 'batajnica',
      to: 'ovca',
      departureTime: '08:15',
      warnMinutes: 500,
      walkMinutes: -2,
      enabled: true,
    });
    expect(route).toEqual({
      id: 'work',
      name: 'Posao',
      from: 'batajnica',
      to: 'ovca',
      departureTime: '08:15',
      warnMinutes: 120,
      walkMinutes: 0,
      enabled: true,
    });
    expect(sanitizeSavedRoute({ from: 'beograd', to: 'beograd', departureTime: '08:00' })).toBeNull();
    expect(sanitizeSavedRoute({ from: 'batajnica', to: 'ovca', departureTime: '8:00' })).toBeNull();
    expect(sanitizeSavedRoute({ from: 'novisad', to: 'ovca', departureTime: '08:00' })).toBeNull();
    expect(sanitizeSavedRoute(null)).toBeNull();
  });

  it('computes departure minutes and readable labels', () => {
    expect(routeDepartureMinute('08:15')).toBe(495);
    expect(routeDepartureMinute('invalid')).toBe(0);
    expect(savedRouteLabel({ name: 'Posao', from: 'batajnica', to: 'ovca' }, 'en')).toBe('Posao');
    expect(savedRouteLabel({ name: '', from: 'batajnica', to: 'ovca' }, 'en')).toContain('→');
  });

  it('selects the closest preferred train and applies live updates to upcoming trips', () => {
    const trips = generate('batajnica', 'ovca', 0, MONDAY);
    expect(trips.length).toBeGreaterThan(0);
    const chosen = trips[Math.floor(trips.length / 2)];
    expect(chosen).toBeDefined();
    if (!chosen) return;
    const route: SavedRoute = {
      id: 'test',
      name: '',
      from: 'batajnica',
      to: 'ovca',
      departureTime: fmt(chosen.depart),
      warnMinutes: 10,
      walkMinutes: 5,
      enabled: true,
    };
    expect(routePreferredTrip(route, MONDAY)?.number).toBe(chosen.number);

    const upcoming = upcomingRouteTrips(route, [{ trainNumber: chosen.number, status: 'delayed', delayMin: 7, publishedAt: MONDAY.toISOString() }], MONDAY);
    const updated = upcoming.find((trip) => trip.number === chosen.number);
    expect(updated?.status).toBe('delayed');
    expect(updated?.delay).toBe(7);
  });

  it('matches live updates only to enabled routes whose preferred train matches', () => {
    const trips = generate('batajnica', 'ovca', 0, MONDAY);
    const first = trips[0];
    const second = trips.find((trip) => trip.number !== first?.number);
    expect(first && second).toBeTruthy();
    if (!first || !second) return;
    const route: SavedRoute = {
      id: 'r1',
      name: 'Posao',
      from: 'batajnica',
      to: 'ovca',
      departureTime: fmt(first.depart),
      warnMinutes: 10,
      walkMinutes: 5,
      enabled: true,
    };
    expect(matchingRouteTrips([route], first.number, MONDAY)).toHaveLength(1);
    expect(matchingRouteTrips([route], second.number, MONDAY)).toHaveLength(0);
    expect(matchingRouteTrips([{ ...route, enabled: false }], first.number, MONDAY)).toHaveLength(0);
  });
});
