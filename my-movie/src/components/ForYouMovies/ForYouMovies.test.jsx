import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ForYouMovies from './ForYouMovies';
import { fetchViewerHomeFeedPage } from '../../api/homeFeedApi';

let mockAuth;
let mockVisibleSlots = 4;
let mockRealCarousel = false;

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, fallback) => fallback || key }),
}));
jest.mock('../../store/hooks', () => ({
  useAppSelector: (selector) => selector(mockAuth),
}));
jest.mock('../../store/slices/userSlice', () => ({
  selectAuthReady: (state) => state.ready,
  selectIsLoggedIn: (state) => state.logged,
  selectProfile: (state) => ({ id: state.id }),
}));
jest.mock('../../api/homeFeedApi', () => ({
  fetchViewerHomeFeedPage: jest.fn(),
}));
jest.mock('../../utils/localStorage/guestHistory/movieGuestHistory', () => ({
  getWatchHistory: () => [],
}));
jest.mock('../../paged-list/useVisibleCount', () => ({
  useVisibleCount: () => mockVisibleSlots,
}));
jest.mock('../HorizontalScroll/HorizontalScroll', () => (props) => {
  if (mockRealCarousel) {
    const Carousel = jest.requireActual('../HorizontalScroll/HorizontalScroll').default;
    return <Carousel {...props} />;
  }
  return <div>
    <button type="button" onClick={() => props.onVisibleSlots(6)}>near</button>
    {props.children}
  </div>;
});
jest.mock('../ShowMoreButton/ShowMoreButton', () => ({
  __esModule: true,
  default: ({ to }) => <a href={to}>Ko‘proq</a>,
}));
jest.mock('./ForYouMovieCard', () => ({
  __esModule: true,
  default: ({ movie }) => <article data-testid="for-you-card">{movie.id}</article>,
  ForYouMovieCardSkeleton: () => <div data-testid="for-you-skeleton" />,
}));

const card = (id) => ({
  movieId: String(id),
  id,
  title: { uz: `K${id}` },
  homeImg: { uz: `/${id}.jpg` },
});

const renderRow = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ForYouMovies />
    </QueryClientProvider>
  );
};

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth = { ready: true, logged: true, id: 'u1' };
  mockVisibleSlots = 4;
  mockRealCarousel = false;
});

test('first paint requests only the visible cards, then the next chunk on scroll, and stops at 10', async () => {
  const calls = [];
  let resolveFirst;
  let resolveNext;
  fetchViewerHomeFeedPage.mockImplementation(({ offset, limit }) => {
    calls.push({ offset, limit, genre: undefined });
    if (offset === 0) {
      return new Promise((resolve) => {
        resolveFirst = () => resolve({
          movies: [1, 2, 3, 4].map(card),
          hasMore: true,
          nextOffset: 4,
        });
      });
    }
    return new Promise((resolve) => {
      resolveNext = () => resolve({
        movies: [5, 6, 7, 8, 9, 10].map(card),
        hasMore: true,
        nextOffset: 10,
      });
    });
  });

  renderRow();
  await waitFor(() => expect(calls).toEqual([{ offset: 0, limit: 4, genre: undefined }]));
  expect(screen.getAllByTestId('for-you-skeleton')).toHaveLength(10);

  await act(async () => {
    resolveFirst();
  });
  await waitFor(() => {
    expect(screen.getAllByTestId('for-you-card').map((node) => node.textContent)).toEqual(['1', '2', '3', '4']);
  });
  expect(screen.getAllByTestId('for-you-skeleton')).toHaveLength(6);

  fireEvent.click(screen.getByRole('button', { name: 'near' }));
  await waitFor(() => expect(calls[1]).toEqual({ offset: 4, limit: 6, genre: undefined }));
  expect(screen.getAllByTestId('for-you-skeleton')).toHaveLength(6);

  await act(async () => {
    resolveNext();
  });
  await waitFor(() => expect(screen.getAllByTestId('for-you-card')).toHaveLength(10));
  expect(screen.queryByTestId('for-you-skeleton')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'near' }));
  expect(calls).toHaveLength(2);
  expect(screen.getByRole('link', { name: 'Ko‘proq' }).getAttribute('href')).toBe('/recommended');
});

test('before the width is measured only a measuring skeleton is shown', () => {
  mockVisibleSlots = 0;
  renderRow();
  expect(screen.getAllByTestId('for-you-skeleton')).toHaveLength(1);
  expect(fetchViewerHomeFeedPage).not.toHaveBeenCalled();
});

test('moving to the end during a pending page automatically requests the rest with the same ranking', async () => {
  mockRealCarousel = true;
  const previousObserver = global.ResizeObserver;
  let onResize;
  global.ResizeObserver = class {
    constructor(callback) { onResize = callback; }
    observe() {}
    disconnect() {}
  };
  const cardWidth = jest.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100);
  let releaseFirstContinuation;
  const response = (ids, nextOffset) => ({
    movies: ids.map(card), hasMore: nextOffset < 10, nextOffset, version: 'account-ranking',
  });
  fetchViewerHomeFeedPage
    .mockResolvedValueOnce(response([72, 15, 90, 23], 4))
    .mockImplementationOnce(() => new Promise((resolve) => {
      releaseFirstContinuation = () => resolve(response([44], 5));
    }))
    .mockResolvedValueOnce(response([82, 31, 67, 52, 11], 10));
  try {
    const view = renderRow();
    await screen.findByText('72');
    const viewport = view.container.querySelector('.horizontal-scroll-viewport');
    const track = view.container.querySelector('.horizontal-scroll-track');
    Object.defineProperty(viewport, 'clientWidth', { configurable: true, value: 400 });
    Object.defineProperty(track, 'scrollWidth', { configurable: true, value: 1108 });
    act(() => onResize());

    fireEvent.click(screen.getByRole('button', { name: 'Scroll right' }));
    await waitFor(() => expect(fetchViewerHomeFeedPage).toHaveBeenCalledTimes(2));
    expect(fetchViewerHomeFeedPage.mock.calls[1][0]).toMatchObject({ offset: 4, limit: 1, version: 'account-ranking' });
    for (let i = 0; i < 6; i += 1) {
      const right = screen.queryByRole('button', { name: 'Scroll right' });
      if (right) fireEvent.click(right);
    }
    expect(track.style.transform).toContain('-708px');
    expect(fetchViewerHomeFeedPage).toHaveBeenCalledTimes(2);

    await act(async () => { releaseFirstContinuation(); });
    await waitFor(() => expect(screen.getAllByTestId('for-you-card').map((node) => node.textContent)).toEqual(
      ['72', '15', '90', '23', '44', '82', '31', '67', '52', '11']
    ));
    expect(fetchViewerHomeFeedPage.mock.calls[2][0]).toMatchObject({ offset: 5, limit: 5, version: 'account-ranking' });
  } finally {
    cardWidth.mockRestore();
    global.ResizeObserver = previousObserver;
  }
});
