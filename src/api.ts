import { BG_VOZ_PUBLISHED_RUNS, departuresFrom, generate, isBgVozStation, isPublishedBgStation, STATIONS, tripFromId, Trip } from './data';

export type TrainApi = {
  search(from: string, to: string, day: number): Promise<Trip[]>;
  departures(station: string, arrivals: boolean): Promise<Trip[]>;
  trip(id: string): Promise<Trip | null>;
};

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class MockTrainApi implements TrainApi {
  private async latency(): Promise<void> {
    await wait(300 + Math.floor(Math.random() * 501));
    if (Math.random() < 0.035) throw new Error('mock-network');
  }
  async search(from: string, to: string, day: number): Promise<Trip[]> {
    await this.latency();
    return generate(from, to, day);
  }
  async departures(station: string, arrivals: boolean): Promise<Trip[]> {
    await this.latency();
    if (!arrivals) return departuresFrom(station, new Date().getHours() * 60 + new Date().getMinutes());
    const now = new Date().getHours() * 60 + new Date().getMinutes();
    if (isBgVozStation(station)) {
      if (!isPublishedBgStation(station)) return [];
      const trips = BG_VOZ_PUBLISHED_RUNS.flatMap((run) => {
        const index = run.stops.findIndex((stop) => stop.stationId === station);
        if (index <= 0) return [];
        const origin = run.stops[0];
        if (!origin) return [];
        return generate(origin.stationId, station, 0).filter((trip) => trip.number === run.number && trip.arrive >= now);
      });
      const unique = new Map<string, Trip>();
      for (const trip of trips) unique.set(`${trip.number}:${trip.arrive}`, trip);
      return [...unique.values()].sort((a, b) => a.arrive - b.arrive).slice(0, 15);
    }
    const trips = STATIONS.filter((source) => source.id !== station).flatMap((source) => generate(source.id, station, 0)).filter((trip) => trip.arrive >= now).sort((a, b) => a.arrive - b.arrive);
    return isBgVozStation(station) ? trips.filter((trip) => trip.publishedSchedule).slice(0, 15) : trips.slice(0, 15);
  }
  async trip(id: string): Promise<Trip | null> {
    await this.latency();
    return tripFromId(id) ?? null;
  }
}

export const trainApi: TrainApi = new MockTrainApi();
