import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import MovieSoundtracks from './MovieSoundtracks';
import MovieSoundtrackClips from './MovieSoundtrackClips';

let mockVisible = false;
jest.mock('react-router-dom', () => ({ useNavigate: () => jest.fn() }), { virtual: true });
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key }) }));
jest.mock('../../api/apiBase', () => ({ resolveApiBaseUrl: () => '/api' }));
jest.mock('../../context/WishlistContext', () => ({ useWishlist: () => ({ isInWishlist: () => false }) }));
jest.mock('../../paged-list/useSectionInView', () => ({ useSectionInView: () => mockVisible }));
jest.mock('../../paged-list/useVisibleCount', () => ({ useVisibleCount: () => 2 }));
jest.mock('../HorizontalScroll/HorizontalScroll', () => ({ children, onVisibleSlots }) => (
  <div><button type="button" onClick={() => onVisibleSlots(2)}>Scroll right</button>{children}</div>
));

test.each([
  ['music', 'movieSauntrik', MovieSoundtracks],
  ['video', 'movieSauntrikVideo', MovieSoundtrackClips],
])('%s loads only visible soundtrack windows from the selected movie', async (kind, field, Row) => {
  const originalFetch = global.fetch;
  mockVisible = false;
  const card = (id) => ({ id, title: `Card ${id}`, artistName: `Artist ${id}`, type: kind === 'video' ? 'konsert' : 'music' });
  global.fetch = jest.fn(async (url) => ({
    ok: true,
    json: async () => ({ data: url.includes('offset=0')
      ? { items: [card(9), card(3)], nextOffset: 2, total: 4, hasMore: true, version: 'order' }
      : { items: [card(8), card(6)], nextOffset: 4, total: 4, hasMore: false, version: 'order' } }),
  }));
  const client = new QueryClient();
  const page = (movie = { id: 12, [field]: [9, 3, 8, 6] }) => (
    <QueryClientProvider client={client}><Row movie={movie} /></QueryClientProvider>
  );
  const view = render(page());
  try {
    expect(fetch).not.toHaveBeenCalled();
    mockVisible = true;
    view.rerender(page());
    await screen.findByText('Card 3');
    expect(screen.queryByText('Card 8')).toBeNull();
    expect(screen.getByText('Artist 9')).toBeTruthy();
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      `/api/movies/12/soundtracks?kind=${kind}&offset=0&limit=2`,
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Scroll right' }));
    await screen.findByText('Card 6');
    expect(fetch.mock.calls[1][0]).toBe(`/api/movies/12/soundtracks?kind=${kind}&offset=2&limit=2&version=order`);
    expect(screen.getAllByText(/^Card /).map((node) => node.textContent)).toEqual(['Card 9', 'Card 3', 'Card 8', 'Card 6']);
    view.rerender(page({ id: 24, [field]: [] }));
    expect(screen.queryByText('Card 9')).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(2);
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: { items: [card(11), card(13)], nextOffset: 2, total: 2, hasMore: false, version: 'updated' } }),
    });
    view.rerender(page({ id: 24, [field]: [11, 13] }));
    await screen.findByText('Card 13');
    expect(fetch.mock.calls[2][0]).toBe(`/api/movies/24/soundtracks?kind=${kind}&offset=0&limit=2`);
    expect(screen.queryByText('Card 6')).toBeNull();
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: { items: [card(14)], nextOffset: 1, total: 1, hasMore: false, version: 'new-list' } }),
    });
    view.rerender(page({ id: 24, [field]: [14] }));
    await screen.findByText('Card 14');
    expect(screen.queryByText('Card 13')).toBeNull();
    expect(fetch.mock.calls[3][0]).toBe(`/api/movies/24/soundtracks?kind=${kind}&offset=0&limit=2`);
  } finally {
    view.unmount();
    client.clear();
    global.fetch = originalFetch;
  }
});
