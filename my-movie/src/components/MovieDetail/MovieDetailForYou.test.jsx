import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { fetchViewerHomeFeedPage } from '../../api/homeFeedApi';
import MovieDetailForYou from './MovieDetailForYou';
import { MovieDetailRows, useMovieDetailRow } from './MovieDetailRows';

let mockViewer;
jest.mock('../../store/hooks', () => ({ useAppSelector: (select) => select({ user: mockViewer }) }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key }) }));
jest.mock('../../context/ContentLanguageContext', () => ({ useContentLanguage: () => ({ contentLang: 'uz' }) }));
jest.mock('../../api/homeFeedApi', () => ({
  fetchViewerHomeFeedPage: jest.fn(),
  isHomeFeedCard: (movie) => Boolean(movie.title),
}));
jest.mock('./MovieDetailForYouCard', () => ({
  __esModule: true,
  default: ({ movie }) => <span>{movie.title.uz}</span>,
  MovieDetailForYouCardSkeleton: () => null,
}));

function SimilarRow({ movies }) {
  const visibleMovies = useMovieDetailRow('similar', movies, 1);
  return <div>{visibleMovies.map(({ id, title }) => <span key={id}>{title}</span>)}</div>;
}

test('keeps a similar movie visible when the same ID arrives in personal recommendations later', () => {
  function ForYouRow() {
    const movies = useMovieDetailRow('for-you', [
      { id: '8', title: 'Duplicate in recommendations' },
      { id: 9, title: 'Next recommendation' },
    ]);
    return <div>{movies.map(({ id, title }) => <span key={id}>{title}</span>)}</div>;
  }
  const detail = (showRecommendations) => (
    <MovieDetailRows>
      <SimilarRow movies={[{ id: 8, title: 'First visible similar movie' }]} />
      {showRecommendations && <ForYouRow />}
    </MovieDetailRows>
  );
  const { rerender } = render(detail(false));
  expect(screen.getByText('First visible similar movie')).toBeTruthy();
  rerender(detail(true));
  expect(screen.getByText('First visible similar movie')).toBeTruthy();
  expect(screen.queryByText('Duplicate in recommendations')).toBeNull();
  expect(screen.getByText('Next recommendation')).toBeTruthy();
});

test('keeps the first visible card and restarts a changed feed with its server cursor', async () => {
  const originalMatchMedia = window.matchMedia;
  window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  mockViewer = { authReady: false, isLoggedIn: false };
  fetchViewerHomeFeedPage
    .mockResolvedValueOnce({
      movies: [
        { id: 21, title: { uz: 'Old recommendation' } },
        { id: 8, title: { uz: 'First visible recommendation' } },
      ],
      genres: [], nextOffset: 2, hasMore: true, version: 'old',
    })
    .mockRejectedValueOnce(Object.assign(new Error('Feed changed'), { status: 409 }))
    .mockResolvedValueOnce({
      movies: [{ id: 31, title: { uz: 'New recommendation' } }],
      genres: [], nextOffset: 1, hasMore: false, version: 'new',
    });
  try {
    const detail = (movies = []) => (
      <MovieDetailRows>
        <MovieDetailForYou movieId={12} />
        <SimilarRow movies={movies} />
      </MovieDetailRows>
    );
    const { rerender } = render(detail());
    expect(fetchViewerHomeFeedPage).not.toHaveBeenCalled();
    mockViewer = { authReady: true, isLoggedIn: true, profile: { id: 5 } };
    rerender(detail());
    await screen.findByText('Old recommendation');
    rerender(detail([{ id: 8, title: 'Duplicate in similar' }, { id: 9, title: 'Next similar movie' }]));
    expect(screen.getByText('First visible recommendation')).toBeTruthy();
    expect(screen.queryByText('Duplicate in similar')).toBeNull();
    expect(screen.getByText('Next similar movie')).toBeTruthy();
    expect(fetchViewerHomeFeedPage).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'movies.more' }));
    await screen.findByText('New recommendation');
    await waitFor(() => expect(screen.queryByText('Old recommendation')).toBeNull());
    expect(fetchViewerHomeFeedPage.mock.calls.map(([request]) => [
      request.isLoggedIn, request.offset, request.version, request.excludeIds,
    ])).toEqual([
      [true, 0, undefined, ['12']],
      [true, 2, 'old', ['12']],
      [true, 0, undefined, ['12']],
    ]);
  } finally {
    window.matchMedia = originalMatchMedia;
  }
});
