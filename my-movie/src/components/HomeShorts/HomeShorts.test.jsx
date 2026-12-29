import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HomeResourcesContext } from '../../context/HomeResourcesContext';
import HomeShorts from './HomeShorts';

jest.mock('react-router-dom', () => ({ Link: ({ to, children }) => <a href={to}>{children}</a> }), { virtual: true });
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key }) }));
jest.mock('../../api/apiBase', () => ({ resolveApiBaseUrl: () => '/api' }));
jest.mock('../../context/ContentLanguageContext', () => ({ useContentLanguage: () => ({ contentLang: 'uz' }) }));
jest.mock('../../context/MoviesApiContext', () => ({ useMoviesApi: () => ({ allMovies: [], allShortsVideos: [] }) }));
jest.mock('../../context/MusicApiContext', () => ({ useMusicApi: () => ({}) }));
jest.mock('../../store/hooks', () => ({ useAppSelector: (select) => select({}) }));
jest.mock('../../store/slices/userSlice', () => ({
  selectAuthReady: () => true, selectIsLoggedIn: () => false, selectProfile: () => null,
}));
jest.mock('../../paged-list/useSectionInView', () => ({ useSectionInView: () => true }));
jest.mock('../../paged-list/useVisibleCount', () => ({ useVisibleCount: () => 2 }));
jest.mock('../HorizontalScroll/HorizontalScroll', () => ({ children, onVisibleSlots }) => (
  <div><button type="button" onClick={() => onVisibleSlots(2)}>Scroll right</button>{children}</div>
));
jest.mock('../ViewCount/ViewCount', () => () => null);

test.each([
  ['default', 0],
  ['secondary', 1],
  ['tertiary', 2],
  ['quaternary', 3],
  ['quinary', 4],
])('%s Home Shorts requests only the visible preview windows in server order', async (variant, block) => {
  const originalFetch = global.fetch;
  const originalObserver = global.IntersectionObserver;
  global.IntersectionObserver = class { observe() {} disconnect() {} };
  global.fetch = jest.fn(async (url) => ({
    ok: true,
    json: async () => url.includes('/shorts-reco/shelf')
      ? { items: [{ id: 9 }, { id: 3 }, { id: 8 }, { id: 6 }] }
      : { data: (url.includes('9%2C3') ? [
        { id: 3, movieId: 102, video: { uz: '/three.mp4' } },
        { id: 9, movieId: 101, video: { uz: '/nine.mp4' } },
      ] : [
        { id: 6, movieId: 104, video: { uz: '/six.mp4' } },
        { id: 8, movieId: 103, video: { uz: '/eight.mp4' } },
      ]) },
  }));
  const client = new QueryClient();
  try {
    const view = render(
      <QueryClientProvider client={client}>
        <HomeResourcesContext.Provider value={{ home: true, keys: [], request: jest.fn() }}>
          <HomeShorts variant={variant} />
        </HomeResourcesContext.Provider>
      </QueryClientProvider>
    );
    await waitFor(() => expect(view.getAllByRole('link').map((link) => link.getAttribute('href')))
      .toEqual(['/shorts?shortId=9', '/shorts?shortId=3']));
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      `/api/shorts-reco/shelf?type=movieShorts&block=${block}&limit=10&hydrate=1`,
      '/api/shorts?ids=9%2C3&view=home',
    ]);
    fireEvent.click(view.getByRole('button', { name: 'Scroll right' }));
    await waitFor(() => expect(view.getAllByRole('link').map((link) => link.getAttribute('href')))
      .toEqual(['/shorts?shortId=9', '/shorts?shortId=3', '/shorts?shortId=8', '/shorts?shortId=6']));
    expect(fetch.mock.calls[2][0]).toBe('/api/shorts?ids=8%2C6&view=home');
    expect(fetch.mock.calls[0][1].signal).toBeDefined();
  } finally {
    client.clear();
    global.fetch = originalFetch;
    global.IntersectionObserver = originalObserver;
  }
});

test('failed Home shelf offers retry without downloading the full Shorts catalog', async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn(async () => ({ ok: false, status: 503, json: async () => ({}) }));
  const request = jest.fn();
  const client = new QueryClient();
  try {
    const view = render(
      <QueryClientProvider client={client}>
        <HomeResourcesContext.Provider value={{ home: true, keys: [], request }}>
          <HomeShorts />
        </HomeResourcesContext.Provider>
      </QueryClientProvider>
    );
    await waitFor(() => expect(view.getByRole('button', { name: 'trailerFeed.refresh' })).toBeTruthy());
    expect(request).not.toHaveBeenCalledWith(['shorts']);
    expect(fetch.mock.calls.every(([url]) => url.includes('/shorts-reco/shelf'))).toBe(true);
  } finally {
    client.clear();
    global.fetch = originalFetch;
  }
});

test('Music Home Shorts pages visible windows from /music-shorts without MAX_ACTIVE queue', async () => {
  const originalFetch = global.fetch;
  const originalObserver = global.IntersectionObserver;
  global.IntersectionObserver = class { observe() {} disconnect() {} };
  global.fetch = jest.fn(async (url) => ({
    ok: true,
    json: async () => url.includes('/shorts-reco/shelf')
      ? { items: [{ id: 12 }, { id: 5 }, { id: 19 }, { id: 2 }] }
      : {
        data: url.includes('12%2C5')
          ? [
            { id: 5, musicId: 201, contentType: 'music', video: { uz: '/five.mp4' } },
            { id: 12, musicId: 202, contentType: 'klip', video: { uz: '/twelve.mp4' } },
          ]
          : [
            { id: 2, musicId: 203, contentType: 'konsert', video: { uz: '/two.mp4' } },
            { id: 19, musicId: 204, contentType: 'music', video: { uz: '/nineteen.mp4' } },
          ],
      },
  }));
  const client = new QueryClient();
  try {
    const view = render(
      <QueryClientProvider client={client}>
        <HomeResourcesContext.Provider value={{ home: false, keys: [], request: jest.fn() }}>
          <HomeShorts source="music" variant="secondary" />
        </HomeResourcesContext.Provider>
      </QueryClientProvider>
    );
    await waitFor(() =>
      expect(view.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
        '/shorts?shortId=12',
        '/shorts?shortId=5',
      ])
    );
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      '/api/shorts-reco/shelf?type=musicshorts&block=1&limit=10&hydrate=1',
      '/api/music-shorts?ids=12%2C5&view=home',
    ]);
    fireEvent.click(view.getByRole('button', { name: 'Scroll right' }));
    await waitFor(() =>
      expect(view.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
        '/shorts?shortId=12',
        '/shorts?shortId=5',
        '/shorts?shortId=19',
        '/shorts?shortId=2',
      ])
    );
    expect(fetch.mock.calls[2][0]).toBe('/api/music-shorts?ids=19%2C2&view=home');
  } finally {
    client.clear();
    global.fetch = originalFetch;
    global.IntersectionObserver = originalObserver;
  }
});
