import React from 'react';
import { act, render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HomeResourcesContext } from './HomeResourcesContext';
import { MoviesApiProvider } from './MoviesApiContext';
import { MusicApiProvider } from './MusicApiContext';
import { ActorsApiProvider } from './ActorsApiContext';
import { catalogRoutePolicy } from './catalogRoutePolicy';

const mount = (path, extraKeys = []) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const policy = catalogRoutePolicy(path);
  const view = render(
    <QueryClientProvider client={client}>
      <HomeResourcesContext.Provider value={{ ...policy, keys: [...policy.initialKeys, ...extraKeys], request: () => {} }}>
        <MoviesApiProvider><ActorsApiProvider><MusicApiProvider><div /></MusicApiProvider></ActorsApiProvider></MoviesApiProvider>
      </HomeResourcesContext.Provider>
    </QueryClientProvider>
  );
  return { ...view, client };
};

let originalFetch;
beforeEach(() => {
  originalFetch = global.fetch;
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ data: [] }) }));
});
afterEach(() => { global.fetch = originalFetch; });

test.each(['/messages', '/chats/42', '/groups/7', '/triller/9', '/music/10', '/music/video/5'])(
  '%s does not start unrelated catalogs',
  async (path) => {
    const view = mount(path);
    try {
      await act(async () => {});
      expect(global.fetch).not.toHaveBeenCalled();
    } finally {
      view.unmount();
      view.client.clear();
    }
  }
);

test('music home requests lightweight metadata and scoped video banners on demand without full catalogs', async () => {
  const view = mount('/music');
  try {
    await act(async () => {});
    const urls = global.fetch.mock.calls.map(([url]) => String(url));
    expect(urls.some((url) => url.includes('/music-sections'))).toBe(true);
    expect(urls.some((url) => url.includes('/music-banners'))).toBe(true);
    expect(urls.some((url) => /\/music(?:\?|$)/.test(url))).toBe(false);
    expect(urls.some((url) => /\/movies(?:\?|$)/.test(url))).toBe(false);
    expect(urls.some((url) => /\/actors(?:\?|$)/.test(url))).toBe(false);
    expect(urls.some((url) => url.includes('/artist-music-stories'))).toBe(false);
    expect(urls.some((url) => url.includes('/video-banners/type/music'))).toBe(false);
  } finally {
    view.unmount();
    view.client.clear();
  }

  const withVideoBanners = mount('/music', ['videoBanners']);
  try {
    await act(async () => {});
    const urls = global.fetch.mock.calls.map(([url]) => String(url));
    expect(urls.some((url) => url.includes('/video-banners/type/music'))).toBe(true);
    expect(urls.some((url) => url.includes('/video-banners/type/movie'))).toBe(false);
  } finally {
    withVideoBanners.unmount();
    withVideoBanners.client.clear();
  }
});
