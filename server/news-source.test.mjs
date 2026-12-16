import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeOfficialRssPosts, normalizeOfficialWordPressPosts } from './news-source.mjs';

test('normalizes transliterated official WordPress keys and date separators', () => {
  const result = normalizeOfficialWordPressPosts([
    {
      ид: 7495,
      титле: { рендеред: '<p>РЕД ВОЖЊЕ 2026/2027</p>' },
      ексцерпт: { рендеред: '<p>Званично обавештење</p>' },
      дате_гмт: '2026-12-11Т08:39:14',
      линк: 'https://srbijavoz.rs/novi-red-voznje/',
    },
  ]);
  assert.deepEqual(result, [
    {
      id: 7495,
      title: 'РЕД ВОЖЊЕ 2026/2027',
      excerpt: 'Званично обавештење',
      publishedAt: '2026-12-11T08:39:14.000Z',
      url: 'https://srbijavoz.rs/novi-red-voznje/',
    },
  ]);
});

test('parses official RSS items and derives the numeric WordPress id from guid', () => {
  const rss = `<rss version="2.0"><channel><item>
    <title>Обавештење</title>
    <link>https://srbijavoz.rs/vesti/obavestenje/</link>
    <pubDate>Fri, 11 Dec 2026 08:39:14 +0000</pubDate>
    <guid isPermaLink="false">https://srbijavoz.rs/?p=7495</guid>
    <description><![CDATA[<p>Проверите <strong>званичне</strong> информације.</p>]]></description>
  </item></channel></rss>`;
  assert.deepEqual(normalizeOfficialRssPosts(rss), [
    {
      id: 7495,
      title: 'Обавештење',
      excerpt: 'Проверите званичне информације.',
      publishedAt: '2026-12-11T08:39:14.000Z',
      url: 'https://srbijavoz.rs/vesti/obavestenje/',
    },
  ]);
});

test('rejects RSS responses that are not official feed documents', () => {
  assert.throws(() => normalizeOfficialRssPosts('<html><body>blocked</body></html>'), /Invalid official RSS document/);
  assert.throws(() => normalizeOfficialWordPressPosts([{ id: 1, title: {}, link: 'https://evil.example', date: 'bad' }]), /No valid official WordPress news items/);
});
