import { generate, isPublishedBgStation, STATIONS, type Station, type Trip } from './data';

export type TransferOption = {
  first: Trip;
  second: Trip;
  via: Station;
  slackMin: number;
  arrivalMin: number;
};

/**
 * Build transfer choices only from published BG:VOZ timetable data.
 * The concept timetable is incomplete elsewhere, so the function deliberately
 * refuses to invent transfer connections for illustrative routes.
 */
export function findPublishedTransferOptions(
  fromId: string,
  toId: string,
  dayOffset: number,
  minTransferMin = 5,
  nowMin = 0,
  limit = 5,
  now = new Date(),
): TransferOption[] {
  if (!isPublishedBgStation(fromId) || !isPublishedBgStation(toId) || fromId === toId) return [];
  const options: TransferOption[] = [];
  const viaStations = STATIONS.filter((station) => station.id !== fromId && station.id !== toId && isPublishedBgStation(station.id));
  for (const via of viaStations) {
    const firstTrips = generate(fromId, via.id, dayOffset, now).filter((trip) => trip.status !== 'cancelled' && (dayOffset !== 0 || trip.depart >= nowMin));
    const secondTrips = generate(via.id, toId, dayOffset, now).filter((trip) => trip.status !== 'cancelled');
    for (const first of firstTrips) {
      for (const second of secondTrips) {
        if (first.number === second.number) continue; // same through train is not a transfer
        const slackMin = second.depart - first.arrive;
        if (slackMin < minTransferMin) continue;
        options.push({ first, second, via, slackMin, arrivalMin: second.arrive });
      }
    }
  }
  const unique = new Map<string, TransferOption>();
  for (const option of options.sort((a, b) => a.first.depart - b.first.depart || a.arrivalMin - b.arrivalMin)) {
    const key = `${option.first.number}:${option.first.depart}:${option.via.id}:${option.second.number}:${option.second.depart}`;
    if (!unique.has(key)) unique.set(key, option);
  }
  return [...unique.values()].sort((a, b) => a.arrivalMin - b.arrivalMin || a.first.depart - b.first.depart).slice(0, limit);
}
