import { useEffect, useState } from 'react';
import { fetchMonthlyTopMovies } from '../api/recommendationsApi';
import { useHomeRequestQueue } from '../paged-list/useHomeRequestQueue';

/**
 * Oyning top filmlari.
 * Tartib va limit serverda. Hook faqat ro‘yxatni oladi.
 *
 * @returns {{ movies: Array<{ movieId: string, viewCount: number, watchedSeconds: number, rank: number }>, loading: boolean }}
 */
export function useMonthlyTopMovies() {
  const request = useHomeRequestQueue();
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    (async () => {
      try {
        const data = await request(fetchMonthlyTopMovies, controller.signal);
        const list = Array.isArray(data?.movies) ? data.movies : [];
        if (!cancelled) setMovies(list);
      } catch {
        if (!cancelled) setMovies([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [request]);

  return { movies, loading };
}
