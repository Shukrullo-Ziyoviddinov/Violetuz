import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import TrillerSection from './TrillerSection';
import TrillerRecommendedPage from './TrillerRecommendedPage';
let mockList;
let mockGridLoad;
jest.mock('../../hooks/usePagedTrillers', () => ({ usePagedTrillers: () => mockList }));
jest.mock('react-router-dom', () => ({ useLocation: () => ({ state: null }) }), { virtual: true });
jest.mock('../../paged-list/useVisibleCount', () => ({ useVisibleCount: () => 4, useVisibleScreen: () => 4 }));
jest.mock('../../paged-list/visibleCount', () => ({
  measureVisibleGridEnd: (_, __, loaded) => loaded + 2,
}));
jest.mock('../../paged-list/useLoadMoreTrigger', () => ({
  useLoadMoreTrigger: ({ enabled, onLoadMore }) => {
    mockGridLoad = () => { if (enabled) onLoadMore(6); };
    return { notifyNearEnd: mockGridLoad, sentinelRef: () => {} };
  },
}));
jest.mock('./TrillerCard', () => ({ __esModule: true,
  default: ({ triller }) => <article data-id={triller.id}>{triller.title}</article>,
  TrillerCardSkeleton: () => <div data-testid="triller-skeleton" /> }));
jest.mock('../HorizontalScroll/HorizontalScroll', () => ({ children, onVisibleSlots }) => (
  <div><button type="button" onClick={onVisibleSlots}>Scroll right</button>{children}</div>
));
jest.mock('../ShowMoreButton/ShowMoreButton', () => ({ __esModule: true, DEFAULT_LIMIT: 10,
  default: ({ to }) => <a href={to}>Ko‘proq</a> }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key, options) => options.defaultValue }) }));
const list = [42, 3, 18, 9, 6, 17, 8, 2, 90, 5, 1, 12].map((id) => ({ id, title: `Video ${id}` }));
beforeEach(() => {
  mockList = { items: list, hasLoaded: true, hasMore: false, refresh: jest.fn(), fetchNextPage: jest.fn() };
});

test('Home shows only the first ten in server rank order and links to the dedicated page', () => {
  render(<TrillerSection />);
  expect([...document.querySelectorAll('article')].map((node) => Number(node.dataset.id))).toEqual(list.slice(0, 10).map((item) => item.id));
  expect(screen.getByRole('link', { name: 'Ko‘proq' }).getAttribute('href')).toBe('/recommended/parda-ortida');
});

test.each([0, 5, 10])('Home does not show More for %s entries', (count) => {
  mockList.items = list.slice(0, count);
  render(<TrillerSection />);
  expect(screen.queryByRole('link')).toBeNull();
  expect(document.querySelectorAll('article')).toHaveLength(count);
});

test('recommendations continue from the loaded prefix in server order', () => {
  mockList.items = list.slice(0, 3);
  mockList.hasMore = true;
  render(<TrillerRecommendedPage />);
  expect([...document.querySelectorAll('article')].map((node) => Number(node.dataset.id))).toEqual([42, 3, 18]);
  mockGridLoad();
  expect(mockList.fetchNextPage).toHaveBeenCalledWith(2);
});

test('Home reserves the rest of its ten slots and requests the revealed suffix', () => {
  mockList.items = list.slice(0, 4);
  mockList.hasMore = true;
  render(<TrillerSection />);
  expect(screen.getAllByTestId('triller-skeleton')).toHaveLength(6);
  fireEvent.click(screen.getByRole('button', { name: 'Scroll right' }));
  expect(mockList.fetchNextPage).toHaveBeenCalledWith(6);
});

test('the recommendations page shows skeletons while pending and retry on error', () => {
  mockList = { ...mockList, items: [], hasLoaded: false, isLoading: true };
  const { rerender } = render(<TrillerRecommendedPage />);
  expect(screen.getAllByTestId('triller-skeleton')).toHaveLength(4);
  mockList = { ...mockList, isLoading: false, error: new Error('offline') };
  rerender(<TrillerRecommendedPage />);
  expect(screen.queryByTestId('triller-skeleton')).toBeNull();
  expect(screen.getByRole('alert')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Qayta urinish' }));
  expect(mockList.refresh).toHaveBeenCalledTimes(1);
});
