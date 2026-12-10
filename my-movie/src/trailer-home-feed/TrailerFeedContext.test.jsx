import React, { useEffect } from 'react';
import { act, render, screen, waitFor, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TrailerFeedProvider, useTrailerFeed } from './TrailerFeedContext';
import { fetchTrailerFeedPage } from './feedApi';
import { fetchTrailerSlice, resetTrailerFeedGate } from './trailerFeedGate';
import TrailerRecommendedPage from './TrailerRecommendedPage';
let mockPath = '/';
let mockAuth = { ready: true, logged: false, id: null };
jest.mock('react-router-dom', () => ({ useLocation: () => ({ pathname: mockPath }) }), { virtual: true });
jest.mock('../store/hooks', () => ({ useAppSelector: (selector) => selector(mockAuth) }));
jest.mock('../store/slices/userSlice', () => ({ selectAuthReady: (state) => state.ready,
  selectIsLoggedIn: (state) => state.logged, selectProfile: (state) => ({ id: state.id }) }));
jest.mock('./feedApi', () => ({ fetchTrailerFeedPage: jest.fn() }));
jest.mock('../paged-list/useVisibleCount', () => ({ useVisibleScreen: () => 4 }));
jest.mock('../paged-list/visibleCount', () => ({ measureVisibleGridEnd: (_, __, loaded) => loaded + 4 }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key, options) => options.defaultValue }) }));
jest.mock('./TrailerHomeCard', () => ({ __esModule: true, default: ({ item }) => <article>{item.key}</article>,
  TrailerHomeCardSkeleton: () => <div aria-hidden="true" /> }));
let queryClient;
const Probe = () => {
  const feed = useTrailerFeed();
  const { setInitialLimit } = feed;
  useEffect(() => { setInitialLimit(4); }, [setInitialLimit]);
  return <><output>{feed.items.map((item) => item.key).join(',')}</output>
    <button onClick={() => feed.loadMore(4)}>next</button><button onClick={feed.refresh}>refresh</button></>;
};
const App = ({ page = false }) => <QueryClientProvider client={queryClient}><TrailerFeedProvider>{page ? <TrailerRecommendedPage /> : <Probe />}</TrailerFeedProvider></QueryClientProvider>;
let observers = [];
beforeEach(() => {
  jest.clearAllMocks();
  resetTrailerFeedGate();
  mockPath = '/';
  mockAuth = { ready: true, logged: false, id: null };
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  observers = [];
  global.IntersectionObserver = class {
    constructor(callback) {
      this.callback = callback;
      observers.push(this);
    }
    observe() {}
    disconnect() {}
  };
});
const reachEnd = () => {
  const observer = observers[observers.length - 1];
  act(() => observer.callback([{ isIntersecting: true }]));
};

test('an aborted trailer opener lets waiting rows share one replacement ordering', async () => {
  const cursor = `${'e'.repeat(48)}:0`;
  let failOpening;
  fetchTrailerFeedPage
    .mockImplementationOnce(() => new Promise((_, reject) => { failOpening = reject; }))
    .mockResolvedValue({ items: [], pageCursor: cursor });

  const opening = fetchTrailerSlice({ isLoggedIn: false, viewer: 'guest', offset: 0, limit: 2 });
  const rejected = expect(opening).rejects.toThrow('Aborted');
  const second = fetchTrailerSlice({ isLoggedIn: false, viewer: 'guest', offset: 10, limit: 2 });
  const third = fetchTrailerSlice({ isLoggedIn: false, viewer: 'guest', offset: 20, limit: 2 });
  failOpening(new DOMException('Aborted', 'AbortError'));

  await rejected;
  await Promise.all([second, third]);
  expect(fetchTrailerFeedPage.mock.calls.map(([args]) => [args.offset, args.cursor])).toEqual([
    [0, undefined], [10, undefined], [20, cursor],
  ]);
});

test('Home to recommended preserves the first page; continuation appends without duplicates or reordering', async () => {
  const pageCursor = `${'c'.repeat(48)}:0`;
  const first = { items: [{ key: '1-1' }, { key: '2-1' }], nextCursor: 'page-2', pageCursor };
  fetchTrailerFeedPage.mockResolvedValueOnce(first);
  await fetchTrailerSlice({ isLoggedIn: false, viewer: 'guest', offset: 0, limit: 3 });
  expect(fetchTrailerFeedPage.mock.calls[0][0]).toMatchObject({ offset: 0, limit: 3 });
  expect(fetchTrailerFeedPage.mock.calls[0][0].cursor).toBeUndefined();
  fetchTrailerFeedPage.mockResolvedValueOnce(first);
  mockPath = '/recommended/trailers';
  render(<App page />);
  await waitFor(() => expect(fetchTrailerFeedPage).toHaveBeenCalledTimes(2));
  expect(fetchTrailerFeedPage.mock.calls[1][0]).toMatchObject({ cursor: pageCursor, offset: 0, limit: 4 });
  await waitFor(() => expect([...document.querySelectorAll('article')].map((node) => node.textContent)).toEqual(['1-1', '2-1']));
  fetchTrailerFeedPage.mockResolvedValueOnce({ items: [{ key: '2-1' }, { key: '3-1' }], nextCursor: null });
  reachEnd();
  await screen.findByText('3-1');
  expect(fetchTrailerFeedPage.mock.calls[2][0].cursor).toBe('page-2');
  expect([...document.querySelectorAll('article')].map((node) => node.textContent)).toEqual(['1-1', '2-1', '3-1']);
  expect(screen.queryByRole('button', { name: 'Ko‘proq' })).toBeNull();
});

test('account-to-account change aborts old pagination and clears the previous viewer immediately', async () => {
  mockPath = '/recommended/trailers';
  mockAuth = { ready: true, logged: true, id: 'a' };
  fetchTrailerFeedPage.mockResolvedValueOnce({ items: [{ key: 'alice' }], nextCursor: 'alice-next' });
  const { rerender } = render(<App />);
  await screen.findByText('alice');
  let resolve;
  fetchTrailerFeedPage.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
  fireEvent.click(screen.getByText('next'));
  fetchTrailerFeedPage.mockResolvedValueOnce({ items: [{ key: 'bob' }], nextCursor: null });
  mockAuth = { ready: true, logged: true, id: 'b' };
  rerender(<App />);
  expect(screen.queryByText('alice')).toBeNull();
  expect(fetchTrailerFeedPage.mock.calls[1][0].signal.aborted).toBe(true);
  await screen.findByText('bob');
  resolve({ items: [{ key: 'stale-alice' }], nextCursor: null });
  await waitFor(() => expect(screen.queryByText('stale-alice')).toBeNull());
});

test('recommended reuses the Home prefix and requests only the missing cards in the same page', async () => {
  const pageCursor = `${'d'.repeat(48)}:0`;
  const cached = [{ key: 'one' }, { key: 'two' }];
  fetchTrailerFeedPage.mockResolvedValueOnce({ items: cached, pageCursor, hasMore: true });
  await fetchTrailerSlice({ isLoggedIn: false, viewer: 'guest', offset: 0, limit: 2 });
  queryClient.setQueryData(['trailer-home-block', 0, 'guest'], {
    pages: [{ cursor: pageCursor, items: cached, feedHasMore: true }],
    pageParams: [0],
  });

  fetchTrailerFeedPage.mockResolvedValueOnce({
    items: [{ key: 'three' }, { key: 'four' }], pageCursor, hasMore: true, nextOffset: 4,
  });
  mockPath = '/recommended/trailers';
  render(<App page />);
  await screen.findByText('four');
  expect(screen.getByText('one')).toBeTruthy();
  expect(fetchTrailerFeedPage.mock.calls[1][0]).toMatchObject({ cursor: pageCursor, offset: 2, limit: 2 });

  fetchTrailerFeedPage.mockResolvedValueOnce({ items: [{ key: 'five' }], pageCursor, hasMore: false, nextOffset: 5 });
  reachEnd();
  await screen.findByText('five');
  expect(fetchTrailerFeedPage.mock.calls[2][0]).toMatchObject({ cursor: pageCursor, offset: 4, limit: 4 });
});

test('an expired continuation offers refresh and starts a new ordering without an old cursor', async () => {
  mockPath = '/recommended/trailers';
  fetchTrailerFeedPage.mockResolvedValueOnce({ items: [{ key: 'old' }], nextCursor: 'expired' });
  render(<App page />);
  await screen.findByText('old');
  fetchTrailerFeedPage.mockRejectedValueOnce(Object.assign(new Error('expired'), { status: 410 }));
  reachEnd();
  await screen.findByRole('alert');
  fetchTrailerFeedPage.mockResolvedValueOnce({ items: [{ key: 'fresh' }], nextCursor: null });
  fireEvent.click(screen.getByRole('button', { name: 'Yangilash' }));
  await screen.findByText('fresh');
  expect(screen.queryByText('old')).toBeNull();
  expect(fetchTrailerFeedPage.mock.calls[2][0].cursor).toBeUndefined();
});

test('vertical scrolling reuses later cached Home cards before requesting the rest', async () => {
  const pageCursor = `${'f'.repeat(48)}:0`;
  const cards = Array.from({ length: 6 }, (_, index) => ({ key: `card-${index + 1}` }));
  fetchTrailerFeedPage.mockResolvedValueOnce({ items: cards, pageCursor, hasMore: true });
  await fetchTrailerSlice({ isLoggedIn: false, viewer: 'guest', offset: 0, limit: 6 });
  queryClient.setQueryData(['trailer-home-block', 0, 'guest'], {
    pages: [{ cursor: pageCursor, items: cards, feedHasMore: true }],
    pageParams: [0],
  });
  mockPath = '/recommended/trailers';
  render(<App page />);
  await screen.findByText('card-4');
  expect(fetchTrailerFeedPage).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('card-5')).toBeNull();

  fetchTrailerFeedPage.mockResolvedValueOnce({
    items: [{ key: 'card-7' }, { key: 'card-8' }], pageCursor, hasMore: false, nextOffset: 8,
  });
  reachEnd();
  await screen.findByText('card-8');
  expect(screen.getByText('card-5')).toBeTruthy();
  expect(fetchTrailerFeedPage.mock.calls[1][0]).toMatchObject({ cursor: pageCursor, offset: 6, limit: 2 });
});

test('retrying a failed scroll request keeps the current cards and cursor', async () => {
  mockPath = '/recommended/trailers';
  const pageCursor = `${'a'.repeat(48)}:0`;
  fetchTrailerFeedPage.mockResolvedValueOnce({
    items: [{ key: 'first-card' }], pageCursor, hasMore: true, nextOffset: 1,
  });
  render(<App page />);
  await screen.findByText('first-card');
  fetchTrailerFeedPage.mockRejectedValueOnce(Object.assign(new Error('Rate limited'), { status: 429 }));
  reachEnd();
  await screen.findByRole('alert');
  fetchTrailerFeedPage.mockResolvedValueOnce({
    items: [{ key: 'second-card' }], pageCursor, hasMore: false, nextOffset: 2,
  });
  fireEvent.click(screen.getByRole('button', { name: 'Yangilash' }));
  await screen.findByText('second-card');
  expect(screen.getByText('first-card')).toBeTruthy();
  expect(fetchTrailerFeedPage.mock.calls[2][0]).toMatchObject({ cursor: pageCursor, offset: 1, limit: 4 });
});
