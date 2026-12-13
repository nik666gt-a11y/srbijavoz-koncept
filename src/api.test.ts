jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: { serverUrl: '' } } },
}));

import Constants from 'expo-constants';
import { fetchOfficialNews } from './api';

const mockExpoConstants = Constants as unknown as { expoConfig: { extra: { serverUrl: string } } };
const WORDPRESS_NEWS_URL = 'https://srbijavoz.rs/wp-json/wp/v2/posts?per_page=20&_fields=id,date,date_gmt,link,title,excerpt,categories&rstr_script=lat';
const RSS_NEWS_URL = 'https://srbijavoz.rs/feed/?rstr_script=lat';

describe('official news fetching', () => {
  const originalFetch = global.fetch;
  const mockFetch = jest.fn();

  beforeEach(() => {
    mockFetch.mockReset();
    mockExpoConstants.expoConfig.extra.serverUrl = '';
    global.fetch = mockFetch as unknown as typeof fetch;
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('uses the official WordPress endpoint directly when no Worker is configured', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => [{
        id: 7495,
        title: { rendered: '<p>Ред вожње 2026/2027</p>' },
        excerpt: { rendered: '<p>Званично обавештење</p>' },
        date_gmt: '2026-12-11T08:39:14',
        link: 'https://srbijavoz.rs/novi-red-voznje/',
      }],
    });

    const feed = await fetchOfficialNews();

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledWith(WORDPRESS_NEWS_URL, expect.objectContaining({
      signal: expect.any(AbortSignal),
      headers: { Accept: 'application/json', Cookie: 'rstr_script=lat' },
    }));
    expect(feed).toMatchObject({ available: true, isStale: false });
    expect(feed.items[0]).toMatchObject({ id: 7495, title: 'Ред вожње 2026/2027', url: 'https://srbijavoz.rs/novi-red-voznje/' });
  });

  it('bypasses an empty Worker cache and consults WordPress directly', async () => {
    mockExpoConstants.expoConfig.extra.serverUrl = 'https://worker.example';
    mockFetch
      .mockResolvedValueOnce({ ok: true, json: async () => ({ available: true, isStale: false, fetchedAt: Date.now(), items: [] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => [{
        id: 7495,
        title: { rendered: '<p>Ред вожње 2026/2027</p>' },
        excerpt: { rendered: '<p>Званично обавештење</p>' },
        date_gmt: '2026-12-11T08:39:14',
        link: 'https://srbijavoz.rs/novi-red-voznje/',
      }] });

    const feed = await fetchOfficialNews();

    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(mockFetch.mock.calls[0]?.[0]).toBe('https://worker.example/news');
    expect(mockFetch.mock.calls[1]?.[0]).toBe(WORDPRESS_NEWS_URL);
    expect(feed).toMatchObject({ available: true, isStale: false });
    expect(feed.items[0]).toMatchObject({ id: 7495, url: 'https://srbijavoz.rs/novi-red-voznje/' });
  });

  it('falls back to the official RSS feed when the WordPress endpoint fails', async () => {
    const rss = `<rss><channel><item><title>Обавештење</title><link>https://srbijavoz.rs/vesti/obavestenje/</link><pubDate>Fri, 11 Dec 2026 08:39:14 +0000</pubDate><guid>https://srbijavoz.rs/?p=7495</guid><description>Проверите званичне информације.</description></item></channel></rss>`;
    mockFetch
      .mockResolvedValueOnce({ ok: false, status: 403 })
      .mockResolvedValueOnce({ ok: true, text: async () => rss });

    const feed = await fetchOfficialNews();

    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(mockFetch.mock.calls[0]?.[0]).toBe(WORDPRESS_NEWS_URL);
    expect(mockFetch.mock.calls[1]?.[0]).toBe(RSS_NEWS_URL);
    expect(mockFetch.mock.calls[1]?.[1]).toMatchObject({
      headers: { Accept: 'application/rss+xml, application/xml;q=0.9, text/xml;q=0.8', Cookie: 'rstr_script=lat' },
    });
    expect(feed.items[0]).toMatchObject({ id: 7495, title: 'Обавештење' });
  });

  it('fails closed when the direct official endpoint returns invalid data', async () => {
    mockFetch.mockResolvedValue({ ok: true, json: async () => ({ posts: [] }) });

    await expect(fetchOfficialNews()).resolves.toMatchObject({
      items: [],
      available: false,
      isStale: true,
      failureCode: 'source-unavailable',
    });
  });
});
