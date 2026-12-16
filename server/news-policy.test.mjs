import test from 'node:test';
import assert from 'node:assert/strict';
import { isCriticalServiceNotice, officialSrbijaVozUrl, selectNewCriticalServiceNotices } from './news-policy.mjs';

test('classifies Cyrillic route-organization notices as critical', () => {
  assert.equal(isCriticalServiceNotice({ title: 'Измена у организацији саобраћаја на релацији Лапово – Краљево' }), true);
});

test('classifies cancellations, station closures and replacement transport', () => {
  assert.equal(isCriticalServiceNotice({ title: 'Otkazivanje vozova na relaciji Beograd – Resnik' }), true);
  assert.equal(isCriticalServiceNotice({ title: 'Otkazivanje voza na relaciji Beograd – Resnik; karte važe za naredni polazak' }), true);
  assert.equal(isCriticalServiceNotice({ title: 'Zatvaranje stanice za ulazak i izlazak putnika' }), true);
  assert.equal(isCriticalServiceNotice({ title: 'Autobuski prevoz umesto voza zbog radova' }), true);
  assert.equal(isCriticalServiceNotice({ title: 'Uspostavljanje saobraćaja na relaciji Niš – Leskovac' }), true);
});

test('does not alert on general, freight-only, ticket or ticket-office notices', () => {
  assert.equal(isCriticalServiceNotice({ title: 'Red vožnje 2026/2027 stupa na snagu' }), false);
  assert.equal(isCriticalServiceNotice({ title: 'Izmena organizacije teretnih vozova na pruzi' }), false);
  assert.equal(isCriticalServiceNotice({ title: 'Cene karata od Beograda do Subotice' }), false);
  assert.equal(isCriticalServiceNotice({ title: 'Otkazivanje prodaje voznih karata' }), false);
  assert.equal(isCriticalServiceNotice({ title: 'Otkazivanje prodaje karata za voz' }), false);
  assert.equal(isCriticalServiceNotice({ title: 'Zatvaranje blagajne na železničkoj stanici' }), false);
});

test('restricts both news API endpoints and article links to Srbija Voz HTTPS hosts', () => {
  assert.equal(officialSrbijaVozUrl('https://srbijavoz.rs/vesti/'), 'https://srbijavoz.rs/vesti/');
  assert.equal(officialSrbijaVozUrl('https://www.srbijavoz.rs/wp-json/wp/v2/posts'), 'https://www.srbijavoz.rs/wp-json/wp/v2/posts');
  assert.equal(officialSrbijaVozUrl('http://srbijavoz.rs/vesti/'), null);
  assert.equal(officialSrbijaVozUrl('https://srbijavoz.rs.attacker.example/vesti/'), null);
  assert.equal(officialSrbijaVozUrl('https://example.com/vesti/?source=srbijavoz.rs'), null);
});

test('queues only newly published critical notices, not general, old, known or future posts', () => {
  const fetchedAt = Date.parse('2026-12-12T10:00:00.000Z');
  const now = Date.parse('2026-12-12T10:15:00.000Z');
  const articles = [
    { id: 1, publishedAt: '2026-12-12T10:05:00.000Z', title: 'Otkazivanje vozova na relaciji Beograd – Resnik' },
    { id: 2, publishedAt: '2026-12-12T10:06:00.000Z', title: 'Red vožnje 2026/2027 stupa na snagu' },
    { id: 3, publishedAt: '2026-12-12T10:07:00.000Z', title: 'Otkazivanje voza na relaciji Beograd – Resnik' },
    { id: 4, publishedAt: '2026-12-12T09:59:00.000Z', title: 'Otkazivanje vozova na relaciji Beograd – Resnik' },
    { id: 5, publishedAt: '2026-12-12T10:16:00.000Z', title: 'Otkazivanje vozova na relaciji Beograd – Resnik' },
    { id: 6, publishedAt: '2026-12-10T10:00:00.000Z', title: 'Otkazivanje vozova na relaciji Beograd – Resnik' },
  ];
  const selected = selectNewCriticalServiceNotices(articles, new Set([1]), fetchedAt, now);
  assert.deepEqual(
    selected.map((article) => article.id),
    [3],
  );
  assert.deepEqual(selectNewCriticalServiceNotices(articles, new Set(), null, now), []);
});
