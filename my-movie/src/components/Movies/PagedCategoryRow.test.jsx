import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import PagedCategoryRow from './PagedCategoryRow';
import { fetchCategoryRecommendationWindow } from '../../api/recommendationsApi';
import { fetchTopRatedMovieWindow } from '../../api/moviesApi';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key }) }));
jest.mock('../ShowMoreButton/ShowMoreButton', () => ({ DEFAULT_LIMIT: 10 }));
jest.mock('../../store/hooks', () => ({ useAppSelector: (select) => select({}) }));
jest.mock('../../store/slices/userSlice', () => ({
  selectAuthReady: () => true, selectIsLoggedIn: () => true, selectProfile: () => ({ id: 'test-user' }),
}));
jest.mock('../../api/recommendationsApi', () => ({ fetchCategoryRecommendationWindow: jest.fn() }));
jest.mock('../../api/moviesApi', () => ({ fetchTopRatedMovieWindow: jest.fn() }));
jest.mock('../../paged-list/useVisibleCount', () => ({ useVisibleCount: () => 2 }));
jest.mock('./Movies', () => ({ filteredMovies, onVisibleSlots }) => (
  <div>
    <button type="button" onClick={() => onVisibleSlots(1)}>Scroll right</button>
    {filteredMovies.map((movie) => <span key={movie.id}>{movie.id}</span>)}
  </div>
));

test.each(['koreaDrama', 'kinolar', 'worldMovies', 'animations', 'turkishSeries', 'russianMovies', 'tvSeries', 'actionMovies', 'horrorMovies', 'anime', 'adventureMovies', 'romanceMovies', 'retroMovies', 'uzbekMovies'])('opens the %s Home row at intersection and requests the next visible card', async (category) => {
  fetchCategoryRecommendationWindow.mockReset();
  const original = global.IntersectionObserver;
  let notify;
  global.IntersectionObserver = class {
    constructor(callback) { notify = callback; }
    observe() {}
    disconnect() {}
  };
  const client = new QueryClient();
  try {
    fetchCategoryRecommendationWindow.mockResolvedValueOnce({
      movies: [{ id: 9 }, { id: 3 }], hasMore: true, nextOffset: 2, version: 'korea',
    }).mockResolvedValueOnce({
      movies: [{ id: 5 }], hasMore: false, nextOffset: 3, version: 'korea',
    });
    render(<QueryClientProvider client={client}>
      <PagedCategoryRow category={category} sectionType={category} moreTo={`/category/${category}`} />
    </QueryClientProvider>);
    act(() => notify([{ isIntersecting: false }]));
    expect(fetchCategoryRecommendationWindow).not.toHaveBeenCalled();
    act(() => notify([{ isIntersecting: true }]));
    await screen.findByText('9');
    expect(fetchCategoryRecommendationWindow.mock.calls[0][0]).toMatchObject({ category, offset: 0, limit: 2 });
    fireEvent.click(screen.getByRole('button', { name: 'Scroll right' }));
    await screen.findByText('5');
    await waitFor(() => expect(fetchCategoryRecommendationWindow).toHaveBeenCalledTimes(2));
    expect(fetchCategoryRecommendationWindow.mock.calls[1][0]).toMatchObject({ offset: 2, limit: 1, version: 'korea' });
  } finally {
    client.clear();
    global.IntersectionObserver = original;
  }
});

test('top-rated Home row offers a retry after an initial server error', async () => {
  fetchTopRatedMovieWindow.mockReset();
  const original = global.IntersectionObserver;
  let notify;
  global.IntersectionObserver = class {
    constructor(callback) { notify = callback; }
    observe() {}
    disconnect() {}
  };
  const client = new QueryClient();
  const unavailable = Object.assign(new Error('Server unavailable'), { status: 500 });
  fetchTopRatedMovieWindow.mockRejectedValueOnce(unavailable).mockRejectedValueOnce(unavailable)
    .mockResolvedValueOnce({ movies: [{ id: 9 }, { id: 3 }], hasMore: true, nextOffset: 2, version: 'ranking' });
  try {
    render(<QueryClientProvider client={client}>
      <PagedCategoryRow category="topRated" sectionType="topRated" moreTo="/category/topRated" />
    </QueryClientProvider>);
    expect(fetchTopRatedMovieWindow).not.toHaveBeenCalled();
    act(() => notify([{ isIntersecting: true }]));
    await screen.findByRole('alert', {}, { timeout: 3000 });
    expect(fetchTopRatedMovieWindow).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('button', { name: 'trailerFeed.refresh' }));
    await screen.findByText('9');
    expect(fetchTopRatedMovieWindow).toHaveBeenCalledTimes(3);
    for (const [request] of fetchTopRatedMovieWindow.mock.calls) {
      expect(request).toMatchObject({ offset: 0, limit: 2 });
      expect(request.readCatalog).toBeUndefined();
    }
  } finally {
    client.clear();
    global.IntersectionObserver = original;
  }
});

test('scrolling past an intersected Home row keeps its in-flight request alive (once:true)', async () => {
  fetchCategoryRecommendationWindow.mockReset();
  const original = global.IntersectionObserver;
  let notify;
  const disconnect = jest.fn();
  global.IntersectionObserver = class {
    constructor(callback) { notify = callback; }
    observe() {}
    disconnect() { disconnect(); }
  };
  const client = new QueryClient();
  let resolvePage;
  fetchCategoryRecommendationWindow.mockImplementationOnce(() => new Promise((resolve) => {
    resolvePage = () => resolve({ movies: [{ id: 11 }, { id: 12 }], hasMore: false, nextOffset: 2, version: 'v1' });
  }));
  try {
    render(<QueryClientProvider client={client}>
      <PagedCategoryRow category="koreaDrama" sectionType="koreaDrama" moreTo="/category/koreaDrama" />
    </QueryClientProvider>);
    act(() => notify([{ isIntersecting: true }]));
    expect(fetchCategoryRecommendationWindow).toHaveBeenCalledTimes(1);
    expect(disconnect).toHaveBeenCalled();
    act(() => notify([{ isIntersecting: false }]));
    await act(async () => { resolvePage(); });
    await screen.findByText('11');
    expect(fetchCategoryRecommendationWindow).toHaveBeenCalledTimes(1);
  } finally {
    client.clear();
    global.IntersectionObserver = original;
  }
});
