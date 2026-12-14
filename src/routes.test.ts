import { BG_VOZ_ROUTE_B, BG_VOZ_ROUTE_O, BG_VOZ_ROUTE_R, laneOffset, routeById, routeColor, routeForGroup, routeForTrip, routeLabel } from './routes';
import { NETWORK_LINKS, NETWORK_STATIONS, routePoints, stationRoutes } from './network';
import { darkColors, lightColors } from './theme';
import { generate } from './data';
import activeTimetable from './bgvoz-2026-2027-timetable.json';
import fallbackTimetable from './bgvoz-2025-2026-timetable.json';

const linkBetween = (a: string, b: string) => NETWORK_LINKS.find((link) => [link.from, link.to].sort().join('~') === [a, b].sort().join('~'));

describe('BG:VOZ route colours', () => {
  it('maps every real bundle group to one of the three fixed routes', () => {
    expect(routeForGroup('batajnica-ovca')?.id).toBe('b');
    expect(routeForGroup('main-batajnica-ovca')?.id).toBe('b');
    expect(routeForGroup('main-ovca-batajnica')?.id).toBe('b');
    expect(routeForGroup('ovca-resnik')?.id).toBe('o');
    expect(routeForGroup('south-ovca-lazarevac')?.id).toBe('o');
    expect(routeForGroup('beograd-lazarevac')?.id).toBe('r');
    expect(routeForGroup('zemun-lazarevac')?.id).toBe('r');
    expect(routeForGroup(undefined)).toBeUndefined();
    expect(routeForGroup('some-future-group')).toBeUndefined();
  });

  it('covers every group in the bundled timetables', () => {
    const groups = [...activeTimetable.runs, ...fallbackTimetable.runs].map((run) => run.group);
    expect(groups.length).toBeGreaterThan(0);
    for (const group of groups) expect(routeForGroup(group)).toBeDefined();
  });

  it('resolves a trip group and falls back to the published train number', () => {
    expect(routeForTrip({ group: 'ovca-resnik', number: 7903 })?.id).toBe('o');
    expect(routeForTrip({ group: 'batajnica-ovca', number: 8001 })?.id).toBe('b');
    expect(routeForTrip({ number: 8001 })?.id).toBe('b');
  });

  it('keeps the through route colour even when only a city segment is generated', () => {
    const blueSegment = generate('beograd', 'ovca', 0, new Date('2026-12-14T12:00:00'))[0];
    const southSegment = generate('beograd', 'resnik', 0, new Date('2026-12-14T12:00:00'))[0];
    expect(blueSegment?.group).toBe('batajnica-ovca');
    expect(blueSegment ? routeForTrip(blueSegment)?.id : undefined).toBe('b');
    expect(southSegment ? routeForTrip(southSegment)?.id : undefined).toBe('r');
  });

  it('uses the fixed light and dark palette', () => {
    expect(routeColor(BG_VOZ_ROUTE_B, lightColors)).toBe('#1D63DC');
    expect(routeColor(BG_VOZ_ROUTE_B, darkColors)).toBe('#5B9BFF');
    expect(routeColor(BG_VOZ_ROUTE_O, lightColors)).toBe('#D9383A');
    expect(routeColor(BG_VOZ_ROUTE_O, darkColors)).toBe('#FF6B6D');
    expect(routeColor(BG_VOZ_ROUTE_R, lightColors)).toBe('#1E8E5A');
    expect(routeColor(BG_VOZ_ROUTE_R, darkColors)).toBe('#4CD08A');
    expect(routeById('r')).toBe(BG_VOZ_ROUTE_R);
  });

  it('builds a localised legend label from real station names', () => {
    expect(routeLabel(BG_VOZ_ROUTE_B, 'sr-Latn')).toBe('Batajnica – Beograd Centar – Ovča');
    expect(routeLabel(BG_VOZ_ROUTE_O, 'sr-Latn')).toContain('Resnik / Lazarevac');
    expect(routeLabel(BG_VOZ_ROUTE_R, 'sr-Latn')).toContain('Beograd Centar');
  });

  it('spaces one, two and three parallel lanes exactly as specified', () => {
    expect([0].map((index) => laneOffset(index, 1))).toEqual([0]);
    expect([0, 1].map((index) => laneOffset(index, 2))).toEqual([-2.5, 2.5]);
    expect([0, 1, 2].map((index) => laneOffset(index, 3))).toEqual([-4, 0, 4]);
  });
});

describe('BG:VOZ network geometry', () => {
  it('uses one, two and three routes on the expected shared links', () => {
    expect(linkBetween('tosinbunar', 'beograd')?.routes).toEqual(['b']);
    expect(linkBetween('beograd', 'karadjordjevpark')?.routes).toEqual(['b', 'o']);
    expect(linkBetween('beograd', 'rakovica')?.routes).toEqual(['o', 'r']);
    expect(linkBetween('resnik', 'belareka')?.routes).toEqual(['o', 'r']);
    expect(stationRoutes('beograd')).toEqual(['b', 'o', 'r']);
    expect(stationRoutes('ovca')).toEqual(['b', 'o']);
    expect(stationRoutes('lazarevac')).toEqual(['o', 'r']);
  });

  it('draws every real bundle station once and keeps the three routes connected', () => {
    const ids = NETWORK_STATIONS.map((station) => station.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(stationRoutes('batajnica')).toEqual(['b']);
    expect(stationRoutes('vukovspomenik')).toEqual(['b', 'o']);
    expect(stationRoutes('barajevocentar')).toEqual(['o', 'r']);
  });

  it('offsets parallel route lines away from the rail centre on shared links', () => {
    const b = routePoints('b');
    const o = routePoints('o');
    const bAtPark = b.find((point) => point.stationId === 'karadjordjevpark');
    const oAtPark = o.find((point) => point.stationId === 'karadjordjevpark');
    expect(bAtPark).toBeDefined();
    expect(oAtPark).toBeDefined();
    if (bAtPark && oAtPark) {
      expect(Math.hypot(bAtPark.x - oAtPark.x, bAtPark.y - oAtPark.y)).toBeCloseTo(5, 5);
    }
  });

  it('keeps a route centred where it runs alone', () => {
    const b = routePoints('b');
    const atZemun = b.find((point) => point.stationId === 'zemun');
    const station = NETWORK_STATIONS.find((item) => item.id === 'zemun');
    expect(atZemun).toBeDefined();
    expect(station).toBeDefined();
    if (atZemun && station) {
      expect(atZemun.x).toBeCloseTo(station.x, 5);
      expect(atZemun.y).toBeCloseTo(station.y, 5);
    }
  });
});
