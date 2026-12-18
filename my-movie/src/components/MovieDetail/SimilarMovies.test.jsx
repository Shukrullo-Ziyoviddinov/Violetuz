import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import SimilarMovies from './SimilarMovies';
import { MovieDetailRows, useMovieDetailRow } from './MovieDetailRows';

let mockVisible = false;
jest.mock('react-router-dom', () => ({ useNavigate: () => jest.fn(), Link: ({ children }) => children }), { virtual: true });
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key, i18n: { language: 'uz' } }) }));
jest.mock('../../api/apiBase', () => ({ resolveApiBaseUrl: () => '/api' }));
jest.mock('../../context/ContentLanguageContext', () => ({ useContentLanguage: () => ({ contentLang: 'uz' }) }));
jest.mock('../../context/WishlistContext', () => ({ useWishlist: () => ({ isInWishlist: () => false }) }));
jest.mock('../../paged-list/useSectionInView', () => ({ useSectionInView: () => mockVisible }));
jest.mock('../../paged-list/useVisibleCount', () => ({ useVisibleCount: () => 2 }));
jest.mock('../HorizontalScroll/HorizontalScroll', () => ({ children, onVisibleSlots }) => (
  <div><button type="button" onClick={() => onVisibleSlots(2)}>Scroll right</button>{children}</div>
));
jest.mock('../ShowMoreButton/ShowMoreButton', () => ({
  __esModule: true, default: () => null, DEFAULT_LIMIT: 10,
}));

test('loads only visible ranked cards and requests the next window when scrolled', async () => {
  const originalFetch = global.fetch;
  mockVisible = false;
  const card = (id) => ({ id, title: { uz: `Film ${id}` } });
  global.fetch = jest.fn(async (url) => ({
    ok: true,
    json: async () => ({ data: url.includes('offset=0')
      ? { movies: [card(9), card(3)], nextOffset: 2, total: 4, hasMore: true, version: 'rank' }
      : { movies: [card(8), card(6)], nextOffset: 4, total: 4, hasMore: false, version: 'rank' } }),
  }));
  const client = new QueryClient();
  const page = (show = true) => (
    <QueryClientProvider client={client}>
      {show && <MovieDetailRows><SimilarMovies currentMovie={{ id: 12 }} /></MovieDetailRows>}
    </QueryClientProvider>
  );
  const view = render(page());
  try {
    expect(fetch).not.toHaveBeenCalled();
    mockVisible = true;
    view.rerender(page());
    await screen.findByText('Film 9');
    expect(screen.queryByText('Film 8')).toBeNull();
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/api/movies/12/similar?limit=2&offset=0']);
    fireEvent.click(screen.getByRole('button', { name: 'Scroll right' }));
    await screen.findByText('Film 6');
    await waitFor(() => expect(screen.getAllByRole('heading', { name: /^Film/ }).map((node) => node.textContent))
      .toEqual(['Film 9', 'Film 3', 'Film 8', 'Film 6']));
    expect(fetch.mock.calls[1][0]).toBe('/api/movies/12/similar?limit=2&offset=2&version=rank');

    view.rerender(page(false));
    mockVisible = false;
    view.rerender(page());
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Film 6')).toBeNull();
    mockVisible = true;
    view.rerender(page());
    await screen.findByText('Film 9');
    expect(fetch.mock.calls[2][0]).toBe('/api/movies/12/similar?limit=2&offset=0');
    expect(screen.queryByText('Film 6')).toBeNull();
  } finally {
    view.unmount();
    client.clear();
    global.fetch = originalFetch;
  }
});

function PersonalRow({ movies }) {
  const visible = useMovieDetailRow('for-you', movies);
  return <div>{visible.map(({ id }) => <span key={id}>Personal {id}</span>)}</div>;
}

test('excludes already displayed personal recommendations before requesting similar cards', async () => {
  const originalFetch = global.fetch;
  mockVisible = false;
  const card = (id) => ({ id, title: { uz: `Film ${id}` } });
  global.fetch = jest.fn(async (url) => ({
    ok: true,
    json: async () => ({ data: url.includes('offset=0')
      ? { movies: [card(3), card(8)], nextOffset: 3, total: 5, remaining: 2, hasMore: true, version: 'rank' }
      : { movies: [card(5), card(5)], nextOffset: 5, total: 5, remaining: 0, hasMore: false, version: 'rank' } }),
  }));
  const client = new QueryClient();
  const page = (personal) => (
    <QueryClientProvider client={client}>
      <MovieDetailRows>
        <PersonalRow movies={personal} />
        <SimilarMovies currentMovie={{ id: 12 }} />
      </MovieDetailRows>
    </QueryClientProvider>
  );
  const view = render(page([{ id: 9 }]));
  try {
    expect(fetch).not.toHaveBeenCalled();
    mockVisible = true;
    view.rerender(page([{ id: 9 }]));
    await screen.findByText('Film 8');
    expect(fetch.mock.calls[0][0]).toBe('/api/movies/12/similar?limit=2&offset=0&exclude=9');
    expect(fetch).toHaveBeenCalledTimes(1);
    view.rerender(page([{ id: 9 }, { id: 6 }]));
    expect(fetch).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Scroll right' }));
    await screen.findByText('Film 5');
    expect(fetch.mock.calls[1][0]).toBe('/api/movies/12/similar?limit=2&offset=3&version=rank&exclude=9%2C6');
    expect(screen.getAllByRole('heading', { name: /^Film/ }).map((node) => node.textContent))
      .toEqual(['Film 3', 'Film 8', 'Film 5']);
    expect(screen.getByText('Personal 6')).toBeTruthy();
  } finally {
    view.unmount();
    client.clear();
    global.fetch = originalFetch;
  }
});
