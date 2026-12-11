import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import Movies from '../Movies/Movies';
import { useMoviesApi } from '../../context/MoviesApiContext';
import { useWeeklyTopMovies } from '../../hooks/useWeeklyTopMovies';
import { topRankSrc } from '../../utils/topRankPreview';
import { useHomeMovieCards } from '../../hooks/useHomeMovieCards';

/**
 * Haftaning top filmlari.
 * Tartib hook/serverdan. Bo‘sh bo‘lsa blok chiqmaydi.
 */
const WeeklyTopMovies = () => {
  const { t } = useTranslation();
  const { movies, loading } = useWeeklyTopMovies();
  const { allMovies: catalog, moviesLoading } = useMoviesApi();
  const homeCards = useHomeMovieCards(movies.map(({ movieId }) => movieId));
  const allMovies = homeCards.movies ?? catalog;

  const displayMovies = useMemo(() => {
    const byId = new Map((allMovies || []).map((movie) => [String(movie.id), movie]));
    const out = [];
    for (const row of movies) {
      const movie = byId.get(String(row.movieId));
      if (!movie) continue;
      const rank = Number(row.rank) || out.length + 1;
      out.push({
        ...movie,
        weeklyRankSrc: topRankSrc(rank),
      });
    }
    return out;
  }, [allMovies, movies]);

  const waiting =
    loading || (movies.length > 0 && (homeCards.movies ? homeCards.loading : moviesLoading) && displayMovies.length === 0);

  if (!waiting && displayMovies.length === 0) return null;

  return (
    <Movies
      sectionType="recommended"
      filteredMovies={waiting ? [] : displayMovies}
      limit={displayMovies.length > 0 ? displayMovies.length : undefined}
      showHorizontalScroll
      showRankBadge
      headerTitle={t('movies.haftaningTopFilmlari', 'Haftaning top 10 filmlari')}
      isLoading={waiting}
    />
  );
};

export default WeeklyTopMovies;
