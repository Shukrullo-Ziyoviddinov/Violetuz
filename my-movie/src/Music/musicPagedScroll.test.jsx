import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ForYouMusic from './ForYouMusic/ForYouMusic';
import WeeklyTopMusic from './WeeklyTopMusic/WeeklyTopMusic';

let mockVisibleCount = 0;

jest.mock(
  'react-router-dom',
  () => ({
    useNavigate: () => jest.fn(),
    Link: ({ to, children }) => <a href={to}>{children}</a>,
  }),
  { virtual: true }
);
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_k, d) => d || _k }) }));
jest.mock('../api/apiBase', () => ({ resolveApiBaseUrl: () => '/api' }));
jest.mock('../context/ContentLanguageContext', () => ({
  useContentLanguage: () => ({ contentLang: 'uz' }),
}));
jest.mock('../context/HomeResourcesContext', () => ({
  useHomeResourceRequest: () => {},
}));
jest.mock('../context/MusicApiContext', () => ({
  useOptionalMusicApi: () => null,
  useMusicApi: () => ({
    allMusic: [
      { id: 1, title: { uz: 'Song 1' }, artistId: ['a1'], img: '' },
      { id: 2, title: { uz: 'Song 2' }, artistId: ['a1'], img: '' },
      { id: 3, title: { uz: 'Song 3' }, artistId: ['a1'], img: '' },
      { id: 4, title: { uz: 'Song 4' }, artistId: ['a1'], img: '' },
    ],
    getArtistById: () => ({ id: 'a1', name: 'Artist 1' }),
    musicLoading: false,
  }),
}));
jest.mock('../context/MusicPlayerContext', () => ({
  useMusicPlayer: () => ({
    currentMusic: null,
    isPlaying: false,
    duration: 0,
    dominantColor: null,
    loadAndPlayTrack: jest.fn(),
    togglePlay: jest.fn(),
    getTitle: (item) => item?.title?.uz || '',
  }),
}));
jest.mock('../store/hooks', () => ({
  useAppSelector: (select) => select({}),
  useAppDispatch: () => jest.fn(),
}));
jest.mock('../context/WishlistContext', () => ({
  useWishlist: () => ({
    toggleWishlist: jest.fn(),
    isInWishlist: () => false,
  }),
}));
jest.mock('../store/slices/userSlice', () => ({
  selectAuthReady: () => true,
  selectIsLoggedIn: () => false,
  selectProfile: () => null,
}));
jest.mock('../paged-list/useSectionInView', () => ({ useSectionInView: () => true }));
jest.mock('../paged-list/useVisibleCount', () => ({
  useVisibleCount: () => mockVisibleCount,
}));
jest.mock('../components/cartochkaHoverModal', () => ({ children }) => <>{children}</>);
jest.mock('./AudioDuration/AudioDuration', () => () => null);
jest.mock('../components/ViewCount/ViewCount', () => () => null);
jest.mock('../components/HorizontalScroll/HorizontalScroll', () => ({ children, onVisibleSlots, pendingSlots }) => (
  <div data-testid="hscroll" data-pending-slots={pendingSlots}>
    <button type="button" onClick={() => onVisibleSlots?.(1)}>
      Scroll next
    </button>
    {children}
  </div>
));

test('ForYouMusic waits for visibleCount > 0 before fetching and pages on horizontal scroll', async () => {
  const originalFetch = global.fetch;
  mockVisibleCount = 0;
  global.fetch = jest.fn(async (url) => {
    const u = new URL(url, 'http://localhost');
    const offset = Number(u.searchParams.get('offset') || 0);
    const limit = Number(u.searchParams.get('limit') || 2);
    const all = [{ contentId: 1 }, { contentId: 2 }, { contentId: 3 }, { contentId: 4 }];
    const slice = all.slice(offset, offset + limit);
    return {
      ok: true,
      json: async () => ({
        success: true,
        data: {
          items: slice,
          hasMore: offset + slice.length < all.length,
          nextOffset: offset + slice.length,
          version: 'v1',
        },
      }),
    };
  });

  const client = new QueryClient();
  try {
    const view = render(
      <QueryClientProvider client={client}>
        <ForYouMusic />
      </QueryClientProvider>
    );

    // While visibleCount === 0, zero requests should fire and empty cache must NOT be stored
    expect(global.fetch).not.toHaveBeenCalled();

    // Once DOM measures 2 visible slots, page 1 (offset=0, limit=2) fires
    mockVisibleCount = 2;
    view.rerender(
      <QueryClientProvider client={client}>
        <ForYouMusic />
      </QueryClientProvider>
    );

    await waitFor(() => expect(view.getByText('Song 1')).toBeTruthy());
    expect(view.getByText('Song 2')).toBeTruthy();
    expect(view.queryByText('Song 3')).toBeNull();
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch.mock.calls[0][0]).toContain('/music-home-feed/guest?offset=0&limit=2');

    // Horizontal scroll fetches page 2 (offset=2, limit=2)
    fireEvent.click(view.getByRole('button', { name: 'Scroll next' }));
    await waitFor(() => expect(view.getByText('Song 3')).toBeTruthy());
    expect(view.getByText('Song 4')).toBeTruthy();
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(global.fetch.mock.calls[1][0]).toContain('offset=2&limit=2&version=v1');
  } finally {
    client.clear();
    global.fetch = originalFetch;
  }
});

test('WeeklyTopMusic pages independently from /music-recommendations/weekly-top', async () => {
  const originalFetch = global.fetch;
  mockVisibleCount = 2;
  global.fetch = jest.fn(async (url) => {
    const u = new URL(url, 'http://localhost');
    const offset = Number(u.searchParams.get('offset') || 0);
    const all = [
      { contentId: 1, rank: 1 },
      { contentId: 2, rank: 2 },
      { contentId: 3, rank: 3 },
    ];
    const slice = all.slice(offset, offset + 2);
    return {
      ok: true,
      json: async () => ({
        success: true,
        data: {
          items: slice,
          hasMore: offset + slice.length < all.length,
          nextOffset: offset + slice.length,
          total: all.length,
          version: 'w1',
        },
      }),
    };
  });

  const client = new QueryClient();
  try {
    const view = render(
      <QueryClientProvider client={client}>
        <WeeklyTopMusic />
      </QueryClientProvider>
    );

    await waitFor(() => expect(view.getByText('Song 1')).toBeTruthy());
    // 3 total items, 2 loaded -> exact 1 remaining pendingSlot (not 6 or 8!)
    expect(view.getByTestId('hscroll').getAttribute('data-pending-slots')).toBe('1');
    expect(global.fetch.mock.calls[0][0]).toContain(
      '/music-recommendations/weekly-top?offset=0&limit=2'
    );

    // Even when HorizontalScroll reports 1 missing slot on fast fling start, full visibleCount (2) is requested
    fireEvent.click(view.getByRole('button', { name: 'Scroll next' }));
    await waitFor(() => expect(view.getByText('Song 3')).toBeTruthy());
    expect(view.getByTestId('hscroll').getAttribute('data-pending-slots')).toBe('0');
    expect(global.fetch.mock.calls[1][0]).toContain(
      '/music-recommendations/weekly-top?offset=2&limit=2&version=w1'
    );
  } finally {
    client.clear();
    global.fetch = originalFetch;
  }
});
