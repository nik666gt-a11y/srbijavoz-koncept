import { findPublishedTransferOptions } from './transfers';

describe('published BG:VOZ transfer planning', () => {
  it('does not invent connection itineraries for illustrative routes', () => {
    expect(findPublishedTransferOptions('beograd', 'novisad', 0, 5, 0, 5, new Date('2026-12-10T08:00:00'))).toEqual([]);
  });

  it('finds continuous, same-day connections from the published timetable', () => {
    const options = findPublishedTransferOptions('batajnica', 'lazarevac', 0, 5, 0, 5, new Date('2026-12-14T08:00:00'));
    expect(options.length).toBeGreaterThan(0);
    for (const option of options) {
      expect(option.first.to.id).toBe(option.via.id);
      expect(option.second.from.id).toBe(option.via.id);
      expect(option.slackMin).toBeGreaterThanOrEqual(5);
      expect(option.first.number).not.toBe(option.second.number);
    }
  });
});
