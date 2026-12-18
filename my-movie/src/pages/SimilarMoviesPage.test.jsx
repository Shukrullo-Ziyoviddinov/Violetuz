import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import SimilarMoviesPage from './SimilarMoviesPage';
import { fetchSimilarMovieFilters } from '../api/movieSimilarApi';
import { fetchHomeMovieCards } from '../api/moviesApi';

jest.mock('react-router-dom', () => ({ useParams: () => ({ movieId: 12 }) }), { virtual: true });
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key }) }));
jest.mock('../api/movieSimilarApi', () => ({ fetchSimilarMovieFilters: jest.fn() }));
jest.mock('../api/moviesApi', () => ({ fetchHomeMovieCards: jest.fn() }));
jest.mock('../paged-list/useVisibleCount', () => ({ useVisibleScreen: () => 2 }));
jest.mock('../paged-list/visibleCount', () => ({ measureVisibleGridEnd: (_, __, loaded) => loaded + 2 }));
let mockLoadMore;
jest.mock('../paged-list/useLoadMoreTrigger', () => ({
  useLoadMoreTrigger: ({ enabled, onLoadMore }) => {
    mockLoadMore = enabled ? onLoadMore : null;
    return { sentinelRef: () => {} };
  },
}));
jest.mock('../components/Filters', () => ({ onCountrySelect }) => (
  <button onClick={() => onCountrySelect('Korea')}>Korea</button>
));
jest.mock('../components/Movies/Movies', () => ({ filteredMovies }) => (
  <div>
    {filteredMovies.map(({ id }) => <span key={id}>Film {id}</span>)}
    <button onClick={() => mockLoadMore?.()}>Scroll down</button>
  </div>
));

test('more page requests only visible cards in ranked order, including after filtering', async () => {
  fetchSimilarMovieFilters.mockResolvedValue([
    { id: 9, filterCountry: 'Korea' }, { id: 3, filterCountry: 'Japan' },
    { id: 8, filterCountry: 'Korea' }, { id: 6, filterCountry: 'Japan' },
  ]);
  fetchHomeMovieCards.mockImplementation(async ({ ids }) => [...ids].reverse().map((id) => ({ id })));
  const client = new QueryClient();
  const page = (show = true) => (
    <QueryClientProvider client={client}>{show && <SimilarMoviesPage />}</QueryClientProvider>
  );
  const view = render(page());
  try {
    await screen.findByText('Film 3');
    expect(screen.queryByText('Film 8')).toBeNull();
    expect(fetchHomeMovieCards.mock.calls[0][0].ids).toEqual([9, 3]);
    fireEvent.click(screen.getByRole('button', { name: 'Scroll down' }));
    await screen.findByText('Film 6');
    expect(fetchHomeMovieCards.mock.calls[1][0].ids).toEqual([8, 6]);
    expect(screen.getAllByText(/^Film /).map((node) => node.textContent))
      .toEqual(['Film 9', 'Film 3', 'Film 8', 'Film 6']);
    fireEvent.click(screen.getByRole('button', { name: 'Korea' }));
    await screen.findByText('Film 8');
    expect(fetchHomeMovieCards.mock.calls[2][0].ids).toEqual([9, 8]);
    expect(screen.queryByText('Film 3')).toBeNull();
    view.rerender(page(false));
    view.rerender(page());
    await screen.findByText('Film 3');
    expect(fetchSimilarMovieFilters).toHaveBeenCalledTimes(2);
    expect(fetchHomeMovieCards.mock.calls[3][0].ids).toEqual([9, 3]);
    expect(screen.queryByText('Film 8')).toBeNull();
  } finally {
    view.unmount();
    client.clear();
  }
});
