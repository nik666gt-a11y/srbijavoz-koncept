import { bgVozNetworkPath, bgVozPathBetween, filterTrips, generate, isPublishedBgTimetableValid, nearestStation, norm, stationClosedNow, STATIONS, tripFromId } from './data';

describe('mock timetable helpers', () => {
  it('generates deterministic trips and stops', () => {
    const first = generate('beograd', 'novisad', 2);
    expect(first).toEqual(generate('beograd', 'novisad', 2));
    expect(first).toHaveLength(7);
    expect(first.every((trip) => trip.stops.length >= 2)).toBe(true);
  });

  it('normalizes Serbian diacritics for station search', () => {
    expect(norm('Niš')).toBe(norm('nis'));
    expect(norm('Inđija')).toBe(norm('indjija'));
    expect(STATIONS.filter((station) => norm(station.name).includes(norm('indj'))).map((station) => station.id)).toContain('indjija');
  });

  it('filters and sorts trips by type, status, and duration', () => {
    const trips = generate('beograd', 'novisad', 2);
    const selected = trips.find((trip) => trip.type === 'Soko');
    expect(selected).toBeDefined();
    const results = filterTrips(trips, { types: ['Soko'], statuses: [], sort: 'duration' });
    expect(results.every((trip) => trip.type === 'Soko')).toBe(true);
    expect(results.map((trip) => trip.duration)).toEqual([...results].map((trip) => trip.duration).sort((a, b) => a - b));
    if (selected) expect(results).toContain(selected);
  });

  it('picks the closest station to an explicit location', () => {
    const beograd = STATIONS.find((station) => station.id === 'beograd');
    expect(beograd).toBeDefined();
    if (beograd) expect(nearestStation(beograd.lat, beograd.lng).id).toBe('beograd');
  });

  it('includes the published urban BG:VOZ stop sequence in mock results', () => {
    const path = bgVozPathBetween('batajnica', 'ovca');
    expect(path?.[0]).toBe('batajnica');
    expect(path?.at(-1)).toBe('ovca');
    expect(path).toContain('kamendin');
    expect(path).toContain('tosinbunar');
    expect(path).toContain('vukovspomenik');
    expect(path).toContain('krnjaca');
    const trips = generate('batajnica', 'ovca', 0, new Date('2026-12-10T12:00:00'));
    expect(trips.every((trip) => trip.type === 'BG:VOZ')).toBe(true);
    expect(trips).toHaveLength(23);
    expect(trips[0]).toMatchObject({ number: 8001, depart: 360, arrive: 408, status: 'scheduled', publishedSchedule: true });
    expect(trips[0]?.stops.map((stop) => stop.station.id)).toEqual(path?.filter((id) => id !== 'novibeograd'));
    expect(trips[0]?.stops.find((stop) => stop.station.id === 'vukovspomenik')?.time).toBe(391);
    expect(isPublishedBgTimetableValid(0, new Date('2026-12-10T12:00:00'))).toBe(true);
    expect(isPublishedBgTimetableValid(0, new Date('2026-09-08T12:00:00'))).toBe(false);
    expect(generate('batajnica', 'ovca', 3, new Date('2026-12-10T12:00:00'))).toHaveLength(0);
    expect(generate('batajnica', 'ovca', 0, new Date('2026-12-13T12:00:00'))).toHaveLength(0);
    const citySegment = generate('beograd', 'ovca', 0, new Date('2026-12-10T12:00:00'))[0];
    expect(citySegment).toMatchObject({ number: 8001, depart: 383, arrive: 408, publishedSchedule: true, status: 'scheduled' });
    const reverseSegment = generate('ovca', 'beograd', 0, new Date('2026-12-10T12:00:00'))[0];
    expect(reverseSegment).toMatchObject({ number: 8000, depart: 340, arrive: 365, publishedSchedule: true });
    const reverseToLazarevac = generate('ovca', 'lazarevac', 0, new Date('2026-12-10T12:00:00'));
    expect(reverseToLazarevac.find((trip) => trip.number === 7103)).toMatchObject({ depart: 350, arrive: 453, publishedSchedule: true });
  });

  it('marks Novi Beograd closed during the published closure and open after it', () => {
    const station = STATIONS.find((item) => item.id === 'novibeograd');
    expect(station).toBeDefined();
    if (station) {
      expect(stationClosedNow(station, new Date('2026-12-09T12:00:00'))).toBe(true);
      expect(stationClosedNow(station, new Date('2027-01-01T00:00:00'))).toBe(false);
    }
  });

  it('uses the supplied schedule for the Lazarevac-Resnik-Ovča corridor', () => {
    const day = new Date('2026-12-10T12:00:00');
    const fullRoute = generate('lazarevac', 'ovca', 0, day);
    expect(fullRoute.find((trip) => trip.number === 7100)).toMatchObject({ depart: 340, arrive: 427, publishedSchedule: true });
    expect(fullRoute.find((trip) => trip.number === 7100)?.stops.find((stop) => stop.station.id === 'resnik')).toMatchObject({ time: 385, departureTime: 390 });
    expect(generate('resnik', 'ovca', 0, day).find((trip) => trip.number === 7100)?.depart).toBe(390);
    expect(generate('beograd', 'lazarevac', 0, day).find((trip) => trip.number === 7101)).toMatchObject({ depart: 260, arrive: 320 });
    expect(tripFromId('lazarevac~ovca~0~bg7100')?.number).toBe(7100);
  });

  it('applies the user supplied operating days to the Kneževac–Vukov trains', () => {
    const tripsFor = (train: number, date: string) => generate('knezevac', 'vukovspomenik', 0, new Date(`${date}T08:00:00`)).find((trip) => trip.number === train);
    expect(tripsFor(7102, '2026-12-10')).toMatchObject({ depart: 424, arrive: 438 });
    expect(tripsFor(7102, '2026-12-11')).toBeUndefined();
    expect(tripsFor(8303, '2026-12-09')).toMatchObject({ depart: 485, arrive: 501 });
    expect(tripsFor(8317, '2026-12-08')).toMatchObject({ depart: 775, arrive: 791 });
    expect(tripsFor(8325, '2026-12-07')).toMatchObject({ depart: 905, arrive: 921 });
    expect(tripsFor(8321, '2026-12-11')).toMatchObject({ depart: 845, arrive: 861 });
  });

  it('excludes weekends and the listed public holiday from published services', () => {
    expect(generate('batajnica', 'ovca', 0, new Date('2026-12-12T08:00:00'))).toEqual([]);
    expect(generate('batajnica', 'ovca', 0, new Date('2026-11-11T08:00:00'))).toEqual([]);
  });

  it('does not invent times for BG:VOZ map branches absent from the PDF', () => {
    expect(generate('rakovica', 'mladenovac', 0, new Date('2026-12-10T08:00:00'))).toEqual([]);
  });

  it('finds a connected highlighted path between branches of the map', () => {
    expect(bgVozNetworkPath('batajnica', 'lazarevac')).toEqual(expect.arrayContaining(['batajnica', 'beograd', 'pinosava', 'lazarevac']));
    expect(bgVozNetworkPath('batajnica', 'batajnica')).toEqual(['batajnica']);
    expect(bgVozNetworkPath('batajnica', 'nis')).toBeUndefined();
  });
});
