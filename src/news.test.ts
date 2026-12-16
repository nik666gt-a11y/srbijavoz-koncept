import {
  extractNoticeDelay,
  extractNoticeServiceDate,
  extractNoticeTrains,
  formatNewsDate,
  infoPostsToLiveUpdates,
  mergeNewsFeeds,
  parseNewsFeed,
  parseOfficialInfoPosts,
  parseOfficialRssNews,
  parseOfficialWordPressNews,
} from './news';

describe('official news payload validation', () => {
  it('accepts sanitized Srbija Voz articles and keeps server freshness metadata', () => {
    const fetchedAt = Date.parse('2026-12-12T08:00:00Z');
    const result = parseNewsFeed({
      available: true,
      isStale: false,
      fetchedAt,
      items: [{ id: 7495, title: 'Red vožnje 2026/2027', excerpt: 'New timetable notice', publishedAt: '2026-12-11T08:39:14Z', url: 'https://srbijavoz.rs/vesti/raspored/' }],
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
    const result = parseOfficialWordPressNews(
      [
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
      ],
      fetchedAt,
    );

    expect(result).toMatchObject({ available: true, isStale: false, fetchedAt });
    expect(result.items).toEqual([
      expect.objectContaining({
        id: 7495,
        title: 'РЕД ВОЖЊЕ – 2026/2027',
        excerpt: 'Званично обавештење & детаљи.',
        publishedAt: '2026-12-11T08:39:14.000Z',
        url: 'https://srbijavoz.rs/novi-red-voznje/',
      }),
    ]);
  });

  it('normalizes Serbian-Cyrillic WordPress keys and a transliterated date separator', () => {
    const result = parseOfficialWordPressNews([
      {
        ид: 7495,
        титле: { рендеред: '<p>РЕД ВОЖЊЕ 2026/2027</p>' },
        ексцерпт: { рендеред: '<p>Званично обавештење</p>' },
        дате_гмт: '2026-12-11Т08:39:14',
        линк: 'https://srbijavoz.rs/novi-red-voznje/',
        статус: 'публисх',
      },
    ]);

    expect(result.items).toEqual([
      expect.objectContaining({
        id: 7495,
        title: 'РЕД ВОЖЊЕ 2026/2027',
        excerpt: 'Званично обавештење',
        publishedAt: '2026-12-11T08:39:14.000Z',
        url: 'https://srbijavoz.rs/novi-red-voznje/',
      }),
    ]);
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
    expect(result.items).toEqual([
      expect.objectContaining({
        id: 7495,
        title: 'Обавештење о саобраћају',
        excerpt: 'Проверите званичне информације & детаље.',
        publishedAt: '2026-12-11T08:39:14.000Z',
        url: 'https://srbijavoz.rs/vesti/obavestenje/',
      }),
    ]);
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

describe('official info_post service notices', () => {
  const post = (overrides: Record<string, unknown> = {}) => ({
    id: 41042,
    date_gmt: '2026-12-12T20:55:04',
    link: 'https://www.srbvoz.rs/info_post/izmena-organizacije/',
    title: { rendered: 'Izmena organizacije saobraćaja na relaciji Zaječar-Majdanpek-Zaječar' },
    content: { rendered: '<p>Vozovi br. 2760 i 2762 koji iz Zaječara za Majdanpek polaze u 06:20 i 14:40 časova, neće saobraćati.</p>' },
    ...overrides,
  });

  it('extracts every explicitly named train and ignores dates, times and the BG:VOZ label', () => {
    expect(extractNoticeTrains('', '<p>Vozovi br. 2760 i 2762 neće saobraćati.</p>')).toEqual([2760, 2762]);
    expect(extractNoticeTrains('', '<p>Voz br.2741 kasni.</p>')).toEqual([2741]);
    expect(extractNoticeTrains('', '<p>BG:VOZ 12:07 dana 12.12.2026. Voz br. 8022 neće saobraćati.</p>')).toEqual([8022]);
    expect(extractNoticeTrains('', '<p>Red vožnje 2026/2027.</p>')).toEqual([]);
  });

  it('reads explicit delays and service dates without treating the publication date as service date', () => {
    expect(extractNoticeDelay('Voz kasni u dolasku oko 55 minuta.')).toBe(55);
    expect(extractNoticeDelay('Očekivano kašnjenje voza je oko 180 minuta.')).toBe(180);
    expect(extractNoticeServiceDate('dana 12.12.2026. godine', '2026-12-12T10:00:00.000Z')).toBe('2026-12-12');
    expect(extractNoticeServiceDate('nema datuma', '2026-12-12T10:00:00.000Z')).toBeUndefined();
  });

  it('parses official notices into classified news articles', () => {
    const feed = parseOfficialInfoPosts([post()], Date.parse('2026-12-13T08:00:00Z'));
    expect(feed.items).toEqual([
      expect.objectContaining({
        id: 41042,
        category: 'cancel',
        trains: [2760, 2762],
        url: 'https://www.srbvoz.rs/info_post/izmena-organizacije/',
      }),
    ]);
  });

  it('derives live updates only for notice trains and keeps the stated service date', () => {
    const feed = parseOfficialInfoPosts(
      [
        post(),
        post({
          id: 41021,
          date_gmt: '2026-12-12T04:40:34',
          title: { rendered: 'Kašnjenje međunarodnog voza' },
          content: { rendered: '<p>Međunarodni voz br. 432 kasni u dolasku oko 55 minuta.</p>' },
        }),
      ],
      Date.parse('2026-12-13T08:00:00Z'),
    );
    const updates = infoPostsToLiveUpdates(feed.items, Date.parse('2026-12-13T08:00:00Z'), 2 * 24 * 60 * 60_000);
    expect(updates).toEqual([
      expect.objectContaining({ trainNumber: 432, status: 'delayed', delayMin: 55 }),
      expect.objectContaining({ trainNumber: 2760, status: 'cancelled' }),
      expect.objectContaining({ trainNumber: 2762, status: 'cancelled' }),
    ]);
  });

  it('merges regular site news and notices without duplicating the same URL', () => {
    const notice = parseOfficialInfoPosts([post()], Date.parse('2026-12-13T08:00:00Z'));
    const site = parseOfficialWordPressNews(
      [
        {
          id: 7495,
          date_gmt: '2026-12-12T20:55:04',
          link: 'https://srbijavoz.rs/vesti/raspored/',
          title: { rendered: 'Red vožnje 2026/2027' },
        },
      ],
      Date.parse('2026-12-13T08:00:00Z'),
    );
    const merged = mergeNewsFeeds(site, notice);
    expect(merged.items).toHaveLength(2);
    expect(merged.items.map((item) => item.id)).toEqual(expect.arrayContaining([41042, 7495]));
    expect(merged.available).toBe(true);
  });
});
