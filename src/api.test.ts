jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: { serverUrl: '' } } },
}));

import Constants from 'expo-constants';
import { fetchOfficialNews } from './api';

const mockExpoConstants = Constants as unknown as { expoConfig: { extra: { serverUrl: string } } };
const WORDPRESS_NEWS_URL = 'https://srbijavoz.rs/wp-json/wp/v2/posts?per_page=20&_fields=id,date,date_gmt,link,title,excerpt,categories&rstr_script=lat';
const INFO_POSTS_URL = 'https://www.srbvoz.rs/wp-json/wp/v2/info_post?per_page=30&rstr_script=lat&_fields=id,date,date_gmt,link,title,content';
const RSS_NEWS_URL = 'https://srbijavoz.rs/feed/?rstr_script=lat';

const wordPressPost = (overrides: Record<string, unknown> = {}) => ({
  id: 7495,
  title: { rendered: '<p>Ред вожње 2026/2027</p>' },
  excerpt: { rendered: '<p>Званично обавештење</p>' },
  date_gmt: '2026-12-11T08:39:14',
  link: 'https://srbijavoz.rs/novi-red-voznje/',
  ...overrides,
});

function infoPost(overrides: Record<string, unknown> = {}) {
  return {
    id: 41042,
    title: { rendered: 'Izmena organizacije saobraćaja' },
    content: { rendered: '<p>Voz br. 2760 neće saobraćati.</p>' },
    date_gmt: '2026-12-11T10:00:00',
    link: 'https://www.srbvoz.rs/info_post/izmena-organizacije/',
    ...overrides,
  };
}

describe('official news fetching', () => {
  const originalFetch = global.fetch;
  const mockFetch = jest.fn();

  function respondByUrl(routes: Record<string, () => unknown>): void {
    mockFetch.mockImplementation(async (input: unknown) => {
      const url = String(input);
      const route = routes[url];
      if (!route) throw new Error(`Unexpected fetch: ${url}`);
      return route();
    });
  }

  beforeEach(() => {
    mockFetch.mockReset();
    mockExpoConstants.expoConfig.extra.serverUrl = '';
    global.fetch = mockFetch as unknown as typeof fetch;
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('uses the official WordPress endpoint and merges live service notices', async () => {
    respondByUrl({
      [WORDPRESS_NEWS_URL]: () => ({ ok: true, json: async () => [wordPressPost()] }),
      [INFO_POSTS_URL]: () => ({ ok: true, json: async () => [infoPost()] }),
    });

    const feed = await fetchOfficialNews();

    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(mockFetch).toHaveBeenCalledWith(
      WORDPRESS_NEWS_URL,
      expect.objectContaining({
        signal: expect.any(AbortSignal),
        headers: { Accept: 'application/json', Cookie: 'rstr_script=lat' },
      }),
    );
    expect(feed).toMatchObject({ available: true, isStale: false });
    expect(feed.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 7495, title: 'Ред вожње 2026/2027', url: 'https://srbijavoz.rs/novi-red-voznje/' }),
        expect.objectContaining({ id: 41042, category: 'cancel', trains: [2760] }),
      ]),
    );
  });

  it('bypasses an empty Worker cache and consults the official sources directly', async () => {
    mockExpoConstants.expoConfig.extra.serverUrl = 'https://worker.example';
    respondByUrl({
      'https://worker.example/news': () => ({ ok: true, json: async () => ({ available: true, isStale: false, fetchedAt: Date.now(), items: [] }) }),
      [WORDPRESS_NEWS_URL]: () => ({ ok: true, json: async () => [wordPressPost()] }),
      [INFO_POSTS_URL]: () => ({ ok: true, json: async () => [infoPost()] }),
    });

    const feed = await fetchOfficialNews();

    expect(mockFetch).toHaveBeenCalledTimes(3);
    expect(mockFetch.mock.calls[0]?.[0]).toBe('https://worker.example/news');
    expect(feed).toMatchObject({ available: true, isStale: false });
    expect(feed.items[0]).toMatchObject({ id: 41042, category: 'cancel' });
  });

  it('falls back to the official RSS feed when the WordPress endpoint fails', async () => {
    const rss = `<rss><channel><item><title>Обавештење</title><link>https://srbijavoz.rs/vesti/obavestenje/</link><pubDate>Fri, 11 Dec 2026 08:39:14 +0000</pubDate><guid>https://srbijavoz.rs/?p=7495</guid><description>Проверите званичне информације.</description></item></channel></rss>`;
    respondByUrl({
      [WORDPRESS_NEWS_URL]: () => ({ ok: false, status: 403 }),
      [INFO_POSTS_URL]: () => {
        throw new Error('offline');
      },
      [RSS_NEWS_URL]: () => ({ ok: true, text: async () => rss }),
    });

    const feed = await fetchOfficialNews();

    expect(mockFetch).toHaveBeenCalledTimes(3);
    expect(mockFetch.mock.calls[0]?.[0]).toBe(WORDPRESS_NEWS_URL);
    expect(mockFetch.mock.calls[1]?.[0]).toBe(INFO_POSTS_URL);
    expect(mockFetch.mock.calls[2]?.[0]).toBe(RSS_NEWS_URL);
    expect(mockFetch.mock.calls[2]?.[1]).toMatchObject({
      headers: { Accept: 'application/rss+xml, application/xml;q=0.9, text/xml;q=0.8', Cookie: 'rstr_script=lat' },
    });
    expect(feed.items[0]).toMatchObject({ id: 7495, title: 'Обавештење' });
  });

  it('fails closed when every direct official endpoint returns invalid data', async () => {
    mockFetch.mockResolvedValue({ ok: true, json: async () => ({ posts: [] }) });

    await expect(fetchOfficialNews()).resolves.toMatchObject({
      items: [],
      available: false,
      isStale: true,
      failureCode: 'source-unavailable',
    });
  });
});
