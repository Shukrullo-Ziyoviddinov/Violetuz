import React from 'react';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import RecommendedPage from './RecommendedPage';
import { useForYouFeed } from '../hooks/useForYouFeed';
import { fetchViewerHomeFeedPage } from '../api/homeFeedApi';
import { fetchTopRatedMovieWindow, fetchCatalogMoviesWindow } from '../api/moviesApi';
import { fetchCategoryRecommendationWindow, fetchViewerCategoryRecommendations } from '../api/recommendationsApi';

let mockAuth;
let mockScreen = 8;
let mockVisibleMissing;
const mockRoute = { pathname: '/recommended', search: '' };
let mockCategoryId;
const mockCatalog = {
  allMovies: [],
  allGenres: [],
  getCategoryById: () => null,
  moviesLoading: false,
  sections: [],
};
let mockMostWatched = { movies: [], loading: false };
const mockTrigger = { enabled: false, onLoadMore: () => {} };

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, fallback) => fallback || key }),
}));
jest.mock('react-router-dom', () => ({
  useParams: () => ({ categoryId: mockCategoryId }),
  useLocation: () => mockRoute,
  useSearchParams: () => [new URLSearchParams(mockRoute.search)],
}), { virtual: true });
jest.mock('../store/hooks', () => ({
  useAppSelector: (selector) => selector(mockAuth),
}));
jest.mock('../store/slices/userSlice', () => ({
  selectAuthReady: (state) => state.ready,
  selectIsLoggedIn: (state) => state.logged,
  selectProfile: (state) => ({ id: state.id }),
}));
jest.mock('../api/homeFeedApi', () => ({
  fetchViewerHomeFeedPage: jest.fn(),
}));
jest.mock('../api/moviesApi', () => ({
  fetchTopRatedMovieWindow: jest.fn(),
  fetchCatalogMoviesWindow: jest.fn(),
}));
jest.mock('../utils/localStorage/guestHistory/movieGuestHistory', () => ({
  getWatchHistory: () => [],
}));
jest.mock('../context/MoviesApiContext', () => ({
  useMoviesApi: () => mockCatalog,
}));
jest.mock('../components/TopRatedContent/TopRatedContent', () => ({
  getTopRatedMovies: () => [],
}));
jest.mock('../hooks/useSimilarMovies', () => ({
  useSimilarMovies: () => ({ movies: [], isLoading: false }),
}));
jest.mock('../hooks/useMostWatchedMovies', () => ({
  useMostWatchedMovies: () => mockMostWatched,
}));
jest.mock('../paged-list/useVisibleCount', () => ({
  useVisibleScreen: () => mockScreen,
}));
jest.mock('../api/recommendationsApi', () => ({
  ...jest.requireActual('../api/recommendationsApi'),
  fetchCategoryRecommendationWindow: jest.fn(),
  fetchViewerCategoryRecommendations: jest.fn(),
}));
jest.mock('../paged-list/visibleCount', () => ({
  measureVisibleGridEnd: (_, __, loaded) => loaded + mockVisibleMissing,
}));
jest.mock('../paged-list/useLoadMoreTrigger', () => ({
  useLoadMoreTrigger: ({ enabled, onLoadMore }) => {
    mockTrigger.enabled = enabled;
    mockTrigger.onLoadMore = onLoadMore;
    return { sentinelRef: () => {} };
  },
}));
jest.mock('../components/Filters', () => (props) => (
  <button type="button" onClick={() => props.onRatingSelect(8)}>rating</button>
));
jest.mock('../components/Movies/Movies', () => (props) => (
  <div>
    <span data-testid="loading">{String(Boolean(props.isLoading))}</span>
    <span data-testid="tail">{props.tailCount || 0}</span>
    {(props.filteredMovies || []).map((movie) => (
      <span key={movie.id || movie.movieId} data-testid="card">{movie.id}</span>
    ))}
  </div>
));

const clients = [];

const wrapperFor = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  const wrapper = ({ children }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { wrapper };
};

const page = (ids, { offset, hasMore = true } = {}) => ({
  movies: ids.map((id) => ({
    movieId: String(id),
    id,
    title: { uz: `K${id}` },
    homeImg: { uz: `/${id}.jpg` },
    rating: 6,
  })),
  hasMore,
  nextOffset: offset + ids.length,
  genres: [],
  source: 'cache',
});

beforeEach(() => {
  jest.clearAllMocks();
  clients.splice(0).forEach((client) => client.clear());
  mockAuth = { ready: true, logged: true, id: 'u1' };
  mockScreen = 8;
  mockVisibleMissing = 8;
  mockRoute.pathname = '/recommended';
  mockCategoryId = undefined;
  mockRoute.search = '';
  mockCatalog.allMovies = [];
  mockCatalog.allGenres = [];
  mockCatalog.sections = [];
  mockCatalog.moviesLoading = false;
  mockMostWatched = { movies: [], loading: false };
  mockTrigger.enabled = false;
  mockTrigger.onLoadMore = () => {};
});

test.each([[2, 2], [0, 1]])('a visible grid end with %i measured missing slots requests %i cards', async (missing, expected) => {
  mockVisibleMissing = missing;
  let releaseNext;
  fetchViewerHomeFeedPage.mockImplementation(({ offset, limit }) => {
    if (offset === 0) {
      return Promise.resolve(page([1, 2, 3, 4, 5], { offset, hasMore: true }));
    }
    return new Promise((resolve) => {
      releaseNext = () => resolve(page(
        Array.from({ length: limit }, (_, index) => offset + index + 1),
        { offset, hasMore: true }
      ));
    });
  });

  const { wrapper } = wrapperFor();
  const home = renderHook(
    () => useForYouFeed({ maxItems: 10, getLimit: () => 5 }),
    { wrapper }
  );
  await waitFor(() => expect(home.result.current.items).toHaveLength(5));
  home.unmount();

  render(<RecommendedPage />, { wrapper });
  await waitFor(() => expect(screen.getAllByTestId('card')).toHaveLength(5));
  expect(fetchViewerHomeFeedPage).toHaveBeenCalledTimes(1);
  expect(screen.getByTestId('tail').textContent).toBe('0');

  await act(async () => {
    mockTrigger.onLoadMore();
  });
  await waitFor(() => expect(screen.getByTestId('tail').textContent).toBe(String(expected)));
  expect(fetchViewerHomeFeedPage).toHaveBeenCalledTimes(2);
  expect(fetchViewerHomeFeedPage.mock.calls[1][0]).toMatchObject({ offset: 5, limit: expected });
  expect(fetchViewerHomeFeedPage.mock.calls[1][0].genre).toBeUndefined();

  await act(async () => {
    releaseNext();
  });
  await waitFor(() => expect(screen.getAllByTestId('card')).toHaveLength(5 + expected));
  expect(screen.getByTestId('tail').textContent).toBe('0');
});

test('a rating choice does not change this feed', async () => {
  fetchViewerHomeFeedPage.mockResolvedValue(page([1, 2, 3, 4, 5], { offset: 0, hasMore: true }));
  const { wrapper } = wrapperFor();
  render(<RecommendedPage />, { wrapper });
  await waitFor(() => expect(screen.getAllByTestId('card')).toHaveLength(5));

  act(() => {
    screen.getByText('rating').click();
  });
  expect(screen.getAllByTestId('card')).toHaveLength(5);
  expect(fetchViewerHomeFeedPage).toHaveBeenCalledTimes(1);
  expect(fetchViewerHomeFeedPage.mock.calls[0][0]).toMatchObject({ offset: 0, limit: 8 });
});

test.each(['koreaDrama', 'kinolar', 'worldMovies', 'animations', 'turkishSeries', 'russianMovies', 'tvSeries', 'actionMovies', 'horrorMovies', 'anime', 'adventureMovies', 'romanceMovies', 'retroMovies', 'uzbekMovies'])('%s shares its Home prefix and continues with the category ranking version', async (category) => {
  mockCategoryId = category;
  mockRoute.pathname = `/category/${category}`;
  mockVisibleMissing = 1;
  const version = `${category}-v1`;
  fetchCategoryRecommendationWindow.mockResolvedValueOnce({
    ...page([7, 3], { offset: 0, hasMore: true }),
    version,
  }).mockResolvedValueOnce({
    ...page([11], { offset: 2, hasMore: false }),
    version,
  });
  const { wrapper } = wrapperFor();
  const home = renderHook(() => useForYouFeed({ category, getLimit: () => 2 }), { wrapper });
  await waitFor(() => expect(home.result.current.items).toHaveLength(2));
  home.unmount();
  render(<RecommendedPage />, { wrapper });
  await waitFor(() => expect(screen.getAllByTestId('card').map((card) => card.textContent)).toEqual(['7', '3']));
  expect(fetchCategoryRecommendationWindow).toHaveBeenCalledTimes(1);

  act(() => mockTrigger.onLoadMore());
  await waitFor(() => expect(screen.getAllByTestId('card').map((card) => card.textContent)).toEqual(['7', '3', '11']));
  expect(fetchCategoryRecommendationWindow.mock.calls[1][0]).toMatchObject({
    category, offset: 2, limit: 1, version,
  });
  expect(fetchViewerHomeFeedPage).not.toHaveBeenCalled();
});

test('a genre address loads server-paged catalog windows without reading allMovies', async () => {
  mockRoute.search = '?genre=action';
  mockCatalog.allGenres = [{ filterGenre: 'action' }];
  mockCatalog.allMovies = [];
  mockVisibleMissing = 2;
  fetchCatalogMoviesWindow
    .mockResolvedValueOnce({
      items: [{ id: 9, filterGenre: ['action'], title: { uz: 'A' }, homeImg: { uz: '/9.jpg' }, rating: 7 }],
      nextOffset: 1,
      hasMore: true,
      total: 2,
    })
    .mockResolvedValueOnce({
      items: [{ id: 14, filterGenre: ['action'], title: { uz: 'B' }, homeImg: { uz: '/14.jpg' }, rating: 8 }],
      nextOffset: 2,
      hasMore: false,
      total: 2,
    });
  const { wrapper } = wrapperFor();
  render(<RecommendedPage />, { wrapper });
  await waitFor(() => expect(screen.getAllByTestId('card').map((node) => node.textContent)).toEqual(['9']));
  expect(fetchCatalogMoviesWindow).toHaveBeenCalledWith(expect.objectContaining({
    offset: 0,
    limit: 8,
    filters: expect.objectContaining({ genres: ['action'] }),
  }));
  expect(fetchViewerHomeFeedPage).not.toHaveBeenCalled();

  act(() => mockTrigger.onLoadMore());
  await waitFor(() => expect(screen.getAllByTestId('card').map((node) => node.textContent)).toEqual(['9', '14']));
  expect(fetchCatalogMoviesWindow).toHaveBeenCalledTimes(2);
});

test('hozir-trendda renders server-hydrated trending cards without allMovies', async () => {
  mockRoute.pathname = '/recommended/hozir-trendda';
  mockCatalog.allMovies = [];
  mockMostWatched = {
    loading: false,
    movies: [
      { id: 31, movieId: '31', title: { uz: 'Trend 1' }, homeImg: { uz: '/31.jpg' }, rating: 8 },
      { id: 18, movieId: '18', title: { uz: 'Trend 2' }, homeImg: { uz: '/18.jpg' }, rating: 7 },
    ],
  };
  const { wrapper } = wrapperFor();
  render(<RecommendedPage />, { wrapper });
  await waitFor(() => expect(screen.getAllByTestId('card').map((node) => node.textContent)).toEqual(['31', '18']));
  expect(fetchViewerHomeFeedPage).not.toHaveBeenCalled();
});

test('leaving ?genre= for /recommended/hozir-trendda clears the genre filter', async () => {
  mockRoute.pathname = '/recommended';
  mockRoute.search = '?genre=action';
  mockCatalog.allGenres = [{ filterGenre: 'action' }];
  fetchCatalogMoviesWindow.mockResolvedValueOnce({
    items: [{ id: 9, filterGenre: ['action'], title: { uz: 'A' }, homeImg: { uz: '/9.jpg' }, rating: 7 }],
    nextOffset: 1,
    hasMore: false,
    total: 1,
  });
  mockMostWatched = {
    loading: false,
    movies: [
      { id: 55, movieId: '55', filterGenre: ['drama'], title: { uz: 'Drama Trend' }, homeImg: { uz: '/55.jpg' }, rating: 9 },
    ],
  };
  const { wrapper } = wrapperFor();
  const { rerender } = render(<RecommendedPage />, { wrapper });
  await waitFor(() => expect(screen.getAllByTestId('card').map((node) => node.textContent)).toEqual(['9']));

  mockRoute.pathname = '/recommended/hozir-trendda';
  mockRoute.search = '';
  rerender(<RecommendedPage />);
  await waitFor(() => expect(screen.getAllByTestId('card').map((node) => node.textContent)).toEqual(['55']));
});

test('a nav category uses server-paged catalog window without reading allMovies', async () => {
  mockCategoryId = 'romantika';
  mockRoute.pathname = '/category/romantika';
  mockCatalog.allMovies = [];
  mockCatalog.getCategoryById = (id) => (id === 'romantika' ? { id: 'romantika', filterCategory: 'romantika' } : null);
  fetchCatalogMoviesWindow.mockResolvedValueOnce({
    items: [{ id: 88, category: 'romantika', title: { uz: 'Rom' }, homeImg: { uz: '/88.jpg' }, rating: 8 }],
    nextOffset: 1,
    hasMore: false,
    total: 1,
  });
  const { wrapper } = wrapperFor();
  render(<RecommendedPage />, { wrapper });
  await waitFor(() => expect(screen.getAllByTestId('card').map((node) => node.textContent)).toEqual(['88']));
  expect(fetchCatalogMoviesWindow).toHaveBeenCalledWith(expect.objectContaining({
    offset: 0,
    limit: 8,
    filters: expect.objectContaining({ category: 'romantika' }),
  }));
  mockCatalog.getCategoryById = () => null;
});

test('anonslar category loads server-paged full cards via categoryKey without using filter metadata', async () => {
  mockCategoryId = 'anonslar';
  mockRoute.pathname = '/category/anonslar';
  mockVisibleMissing = 1;
  mockCatalog.allMovies = [];
  fetchCatalogMoviesWindow
    .mockResolvedValueOnce({
      items: [{ id: 101, category: 'anonslar', title: { uz: 'Anons 1' }, homeImg: { uz: '/101.jpg' }, ageRestriction: 12 }],
      nextOffset: 1,
      hasMore: true,
      total: 2,
    })
    .mockResolvedValueOnce({
      items: [{ id: 102, category: 'anonslar', title: { uz: 'Anons 2' }, homeImg: { uz: '/102.jpg' }, ageRestriction: 16 }],
      nextOffset: 2,
      hasMore: false,
      total: 2,
    });
  const { wrapper } = wrapperFor();
  render(<RecommendedPage />, { wrapper });
  await waitFor(() => expect(screen.getAllByTestId('card').map((node) => node.textContent)).toEqual(['101']));
  expect(fetchCatalogMoviesWindow).toHaveBeenCalledWith(expect.objectContaining({
    offset: 0,
    limit: 8,
    filters: expect.objectContaining({ categoryKey: 'anonslar' }),
  }));

  act(() => mockTrigger.onLoadMore());
  await waitFor(() => expect(screen.getAllByTestId('card').map((node) => node.textContent)).toEqual(['101', '102']));
});

test('family recommendations do not reuse the Korean ranking for the same viewer', async () => {
  fetchCategoryRecommendationWindow.mockImplementation(async ({ category, offset }) =>
    category === 'koreaDrama'
      ? { ...page([7], { offset, hasMore: false }), version: 'korea' }
      : { ...page([23], { offset, hasMore: false }), version: 'family' }
  );
  const { wrapper } = wrapperFor();
  const { result, rerender } = renderHook(
    ({ category }) => useForYouFeed({ category, getLimit: () => 2 }),
    { wrapper, initialProps: { category: 'koreaDrama' } }
  );
  await waitFor(() => expect(result.current.items.map(({ id }) => id)).toEqual([7]));
  rerender({ category: 'kinolar' });
  expect(result.current.items).toEqual([]);
  await waitFor(() => expect(result.current.items.map(({ id }) => id)).toEqual([23]));
  expect(fetchCategoryRecommendationWindow.mock.calls[1][0]).toMatchObject({
    category: 'kinolar', offset: 0,
  });
});

test('other movie categories keep the legacy recommendation loader', async () => {
  mockCategoryId = 'legacyMovies';
  mockRoute.pathname = '/category/legacyMovies';
  mockCatalog.sections = [{ categoryName: 'legacyMovies' }];
  fetchViewerCategoryRecommendations.mockResolvedValueOnce(page([5, 4], { offset: 0 }));
  const { wrapper } = wrapperFor();
  render(<RecommendedPage />, { wrapper });
  await waitFor(() => expect(screen.getAllByTestId('card').map((card) => card.textContent)).toEqual(['5', '4']));
  expect(fetchViewerCategoryRecommendations).toHaveBeenCalledWith(
    expect.objectContaining({ category: 'legacyMovies', limit: 120 })
  );
  expect(fetchCategoryRecommendationWindow).not.toHaveBeenCalled();
});

test('top-rated content continues its public ranking from Home without a personalized request', async () => {
  mockAuth = { ready: false, logged: false };
  mockCategoryId = 'topRated';
  mockRoute.pathname = '/category/topRated';
  mockVisibleMissing = 1;
  fetchTopRatedMovieWindow.mockResolvedValueOnce({
    ...page([92, 37], { offset: 0, hasMore: true }),
    version: 'catalog-v1',
  }).mockResolvedValueOnce({
    ...page([51], { offset: 2, hasMore: false }),
    version: 'catalog-v1',
  });
  const { wrapper } = wrapperFor();
  const home = renderHook(() => useForYouFeed({ category: 'topRated', getLimit: () => 2 }), { wrapper });
  await waitFor(() => expect(home.result.current.items).toHaveLength(2));
  home.unmount();
  render(<RecommendedPage />, { wrapper });
  await waitFor(() => expect(screen.getAllByTestId('card').map((card) => card.textContent)).toEqual(['92', '37']));
  expect(fetchTopRatedMovieWindow).toHaveBeenCalledTimes(1);
  act(() => mockTrigger.onLoadMore());
  await waitFor(() => expect(screen.getAllByTestId('card').map((card) => card.textContent)).toEqual(['92', '37', '51']));
  expect(fetchTopRatedMovieWindow.mock.calls[1][0]).toMatchObject({ offset: 2, limit: 1, version: 'catalog-v1' });
  expect(fetchCategoryRecommendationWindow).not.toHaveBeenCalled();
  expect(fetchViewerHomeFeedPage).not.toHaveBeenCalled();
});

test('top-rated continuation retries the same server window without discarding loaded cards', async () => {
  mockCategoryId = 'topRated';
  mockRoute.pathname = '/category/topRated';
  mockScreen = 2;
  mockVisibleMissing = 1;
  const unavailable = Object.assign(new Error('Server unavailable'), { status: 500 });
  fetchTopRatedMovieWindow.mockResolvedValueOnce({ ...page([92, 37], { offset: 0 }), version: 'ranking' })
    .mockRejectedValueOnce(unavailable)
    .mockRejectedValueOnce(unavailable)
    .mockResolvedValueOnce({ ...page([51], { offset: 2, hasMore: false }), version: 'ranking' });
  const { wrapper } = wrapperFor();
  render(<RecommendedPage />, { wrapper });
  await waitFor(() => expect(screen.getAllByTestId('card').map((card) => card.textContent)).toEqual(['92', '37']));
  act(() => mockTrigger.onLoadMore());
  await screen.findByRole('alert', {}, { timeout: 3000 });
  expect(screen.getAllByTestId('card').map((card) => card.textContent)).toEqual(['92', '37']);
  expect(fetchTopRatedMovieWindow).toHaveBeenCalledTimes(3);
  fireEvent.click(screen.getByRole('button', { name: 'Yangilash' }));
  await waitFor(() => expect(screen.getAllByTestId('card').map((card) => card.textContent)).toEqual(['92', '37', '51']));
  for (const [request] of fetchTopRatedMovieWindow.mock.calls.slice(1)) {
    expect(request).toMatchObject({ offset: 2, limit: 1, version: 'ranking' });
    expect(request.readCatalog).toBeUndefined();
  }
  expect(fetchTopRatedMovieWindow).toHaveBeenCalledTimes(4);
});
