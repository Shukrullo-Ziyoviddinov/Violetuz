import { useEffect, useId, useState } from 'react';
import { fetchSimilarMovies, fetchSimilarMovieWindow } from '../api/movieSimilarApi';
import { usePagedList } from '../paged-list/usePagedList';

export function usePagedSimilarMovies({ movieId, enabled, getLimit, excludeIds = [], scope = 'detail' }) {
  const visitId = useId();
  return usePagedList({
    queryKey: ['similar-movies-window', scope, String(movieId ?? ''), visitId],
    enabled: Boolean(movieId && enabled),
    getLimit,
    staleTime: Infinity,
    fetchPage: (options) => fetchSimilarMovieWindow(movieId, { ...options, excludeIds }),
  });
}

/**
 * Server cache: GET /movies/:movieId/similar.
 * Front filter / recommendation API yo'q.
 *
 * @param {{ movieId?: string|number|null, enabled?: boolean, limit?: number }} [opts]
 */
export function useSimilarMovies({
  movieId = null,
  enabled = true,
  limit,
} = {}) {
  const [movies, setMovies] = useState([]);
  const [isLoading, setIsLoading] = useState(Boolean(enabled && movieId != null && movieId !== ''));

  useEffect(() => {
    let cancelled = false;
    const id = movieId == null ? '' : String(movieId).trim();

    if (!enabled || !id) {
      setMovies([]);
      setIsLoading(false);
      return undefined;
    }

    setIsLoading(true);
    fetchSimilarMovies(id, { limit })
      .then((rows) => {
        if (!cancelled) setMovies(rows);
      })
      .catch(() => {
        if (!cancelled) setMovies([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, movieId, limit]);

  return { movies, isLoading };
}
