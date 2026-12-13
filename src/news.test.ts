import { formatNewsDate, parseNewsFeed, parseOfficialRssNews, parseOfficialWordPressNews } from './news';

describe('official news payload validation', () => {
  it('accepts sanitized Srbija Voz articles and keeps server freshness metadata', () => {
    const fetchedAt = Date.parse('2026-12-12T08:00:00Z');
    const result = parseNewsFeed({
      available: true,
      isStale: false,
      fetchedAt,
      items: [
        { id: 7495, title: 'Red vožnje 2026/2027', excerpt: 'New timetable notice', publishedAt: '2026-12-11T08:39:14Z', url: 'https://srbijavoz.rs/vesti/raspored/' },
      ],
    });
    expect(result).toMatchObject({ available: true, isStale: false, fetchedAt });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.id).toBe(7495);
  });

  it('rejects malformed and non-official links rather than opening them', () => {
    const result = parseNewsFeed({
      available: true,
      fetchedAt: Date.now(),
      items: [
        { id: 1, title: 'bad host', publishedAt: '2026-12-11T08:00:00Z', url: 'https://srbijavoz.rs.attacker.example/fake' },
        { id: 2, title: 'bad protocol', publishedAt: '2026-12-11T08:00:00Z', url: 'http://srbijavoz.rs/example' },
        { id: 3, title: 'bad date', publishedAt: 'yesterdayish', url: 'https://srbijavoz.rs/example' },
        { id: 4, title: '', publishedAt: '2026-12-11T08:00:00Z', url: 'https://srbijavoz.rs/example' },
      ],
    });
    expect(result.items).toEqual([]);
    expect(result.isStale).toBe(false);
  });

  it('preserves a recognized source-blocked hint without trusting arbitrary server text', () => {
    expect(parseNewsFeed({ available: false, isStale: true, fetchedAt: null, items: [], failureCode: 'source-blocked' }).failureCode).toBe('source-blocked');
    expect(parseNewsFeed({ available: false, isStale: true, fetchedAt: null, items: [], failureCode: 'internal-error' }).failureCode).toBeUndefined();
  });

  it('parses and sanitizes the official WordPress response for direct news fallback', () => {
    const fetchedAt = Date.parse('2026-12-12T10:00:00Z');
    const result = parseOfficialWordPressNews([
      {
        id: 7495,
        title: { rendered: '<p>РЕД&nbsp;ВОЖЊЕ &#8211; 2026/2027</p>' },
        excerpt: { rendered: '<p>Званично <strong>обавештење</strong> &amp; детаљи.</p>' },
        date_gmt: '2026-12-11T08:39:14',
        link: 'https://srbijavoz.rs/novi-red-voznje/',
      },
      {
        id: 7496,
        title: { rendered: 'Untrusted URL' },
        date_gmt: '2026-12-11T09:00:00',
        link: 'https://srbijavoz.rs.attacker.example/fake',
      },
    ], fetchedAt);

    expect(result).toMatchObject({ available: true, isStale: false, fetchedAt });
    expect(result.items).toEqual([expect.objectContaining({
      id: 7495,
      title: 'РЕД ВОЖЊЕ – 2026/2027',
      excerpt: 'Званично обавештење & детаљи.',
      publishedAt: '2026-12-11T08:39:14.000Z',
      url: 'https://srbijavoz.rs/novi-red-voznje/',
    })]);
  });

  it('normalizes Serbian-Cyrillic WordPress keys and a transliterated date separator', () => {
    const result = parseOfficialWordPressNews([{
      ид: 7495,
      титле: { рендеред: '<p>РЕД ВОЖЊЕ 2026/2027</p>' },
      ексцерпт: { рендеред: '<p>Званично обавештење</p>' },
      дате_гмт: '2026-12-11Т08:39:14',
      линк: 'https://srbijavoz.rs/novi-red-voznje/',
      статус: 'публисх',
    }]);

    expect(result.items).toEqual([expect.objectContaining({
      id: 7495,
      title: 'РЕД ВОЖЊЕ 2026/2027',
      excerpt: 'Званично обавештење',
      publishedAt: '2026-12-11T08:39:14.000Z',
      url: 'https://srbijavoz.rs/novi-red-voznje/',
    })]);
  });

  it('parses the official RSS representation and safely derives an article id', () => {
    const rss = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0"><channel><item>
        <title>Обавештење о саобраћају</title>
        <link>https://srbijavoz.rs/vesti/obavestenje/</link>
        <pubDate>Fri, 11 Dec 2026 08:39:14 +0000</pubDate>
        <guid isPermaLink="false">https://srbijavoz.rs/?p=7495</guid>
        <description><![CDATA[<p>Проверите <strong>званичне</strong> информације &amp; детаље.</p>]]></description>
      </item></channel></rss>`;
    const result = parseOfficialRssNews(rss, Date.parse('2026-12-12T10:00:00Z'));

    expect(result).toMatchObject({ available: true, isStale: false });
    expect(result.items).toEqual([expect.objectContaining({
      id: 7495,
      title: 'Обавештење о саобраћају',
      excerpt: 'Проверите званичне информације & детаље.',
      publishedAt: '2026-12-11T08:39:14.000Z',
      url: 'https://srbijavoz.rs/vesti/obavestenje/',
    })]);
  });

  it('rejects an invalid WordPress response instead of presenting it as fresh official news', () => {
    expect(() => parseOfficialWordPressNews({ items: [] })).toThrow('Invalid official WordPress news response');
    expect(() => parseOfficialWordPressNews([{ id: 1, title: {}, link: 'https://evil.example', date_gmt: 'bad' }])).toThrow('No valid official WordPress news items');
  });

  it('formats valid publication dates and ignores invalid timestamps', () => {
    expect(formatNewsDate('not-a-date', 'sr-Latn')).toBe('');
    expect(formatNewsDate('2026-12-11T08:39:14Z', 'sr-Latn')).toContain('2026');
  });
});
