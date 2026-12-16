import test from 'node:test';
import assert from 'node:assert/strict';
import { extractNoticeDelay, extractNoticeServiceDate, extractNoticeTrains, infoPostsToLiveUpdates, mergeNewsFeeds, parseOfficialInfoPosts } from './info-feed.mjs';

const post = (overrides = {}) => ({
  id: 41042,
  date_gmt: '2026-12-12T20:55:04',
  link: 'https://www.srbvoz.rs/info_post/izmena-organizacije/',
  title: { rendered: 'Izmena organizacije saobraćaja na relaciji Zaječar-Majdanpek-Zaječar' },
  content: { rendered: '<p>Vozovi br. 2760 i 2762 koji iz Zaječara za Majdanpek polaze u 06:20 i 14:40 časova, neće saobraćati.</p>' },
  ...overrides,
});

test('extracts explicitly named trains and ignores dates, times and the BG:VOZ label', () => {
  assert.deepEqual(extractNoticeTrains('', '<p>Vozovi br. 2760 i 2762 neće saobraćati.</p>'), [2760, 2762]);
  assert.deepEqual(extractNoticeTrains('', '<p>Voz br.2741 kasni.</p>'), [2741]);
  assert.deepEqual(extractNoticeTrains('', '<p>BG:VOZ 12:07 dana 12.12.2026. Voz br. 8022 neće saobraćati.</p>'), [8022]);
  assert.deepEqual(extractNoticeTrains('', '<p>Red vožnje 2026/2027.</p>'), []);
});

test('reads explicit delays and the service date stated by the notice', () => {
  assert.equal(extractNoticeDelay('Voz kasni u dolasku oko 55 minuta.'), 55);
  assert.equal(extractNoticeDelay('Očekivano kašnjenje voza je oko 180 minuta.'), 180);
  assert.equal(extractNoticeServiceDate('dana 12.12.2026. godine', '2026-12-12T10:00:00.000Z'), '2026-12-12');
  assert.equal(extractNoticeServiceDate('nema datuma', '2026-12-12T10:00:00.000Z'), undefined);
});

test('parses official notices into classified news items', () => {
  const feed = parseOfficialInfoPosts([post()], Date.parse('2026-12-13T08:00:00Z'));
  assert.equal(feed.items.length, 1);
  assert.equal(feed.items[0].category, 'cancel');
  assert.deepEqual(feed.items[0].trains, [2760, 2762]);
  assert.equal(feed.items[0].url, 'https://www.srbvoz.rs/info_post/izmena-organizacije/');
});

test('derives live updates from notice trains within the age window', () => {
  const feed = parseOfficialInfoPosts([post()], Date.parse('2026-12-13T08:00:00Z'));
  const updates = infoPostsToLiveUpdates(feed.items, Date.parse('2026-12-13T08:00:00Z'));
  assert.deepEqual(
    updates.map((item) => [item.trainNumber, item.status]),
    [
      [2760, 'cancelled'],
      [2762, 'cancelled'],
    ],
  );
});

test('merges news feeds and keeps both official sources', () => {
  const notices = parseOfficialInfoPosts([post()], Date.parse('2026-12-13T08:00:00Z'));
  const site = {
    items: [
      {
        id: 7495,
        title: 'Red vožnje 2026/2027',
        excerpt: '',
        publishedAt: '2026-12-12T20:55:04.000Z',
        url: 'https://srbijavoz.rs/vesti/raspored/',
      },
    ],
    fetchedAt: Date.parse('2026-12-13T08:00:00Z'),
    available: true,
    isStale: false,
  };
  const merged = mergeNewsFeeds(site, notices);
  assert.equal(merged.available, true);
  assert.deepEqual(
    merged.items.map((item) => item.id).sort((a, b) => a - b),
    [7495, 41042],
  );
});
