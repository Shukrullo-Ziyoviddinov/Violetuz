import { useQuery } from '@tanstack/react-query';
import { fetchWeeklyTopMovies } from '../api/recommendationsApi';

/**
 * Haftaning top filmlari.
 * Tartib va limit serverda. React Query keshi (Kino Home uchun alohida kalit).
 *
 * @returns {{ movies: Array<{ movieId: string, viewCount: number, watchedSeconds: number, rank: number }>, loading: boolean }}
 */
export function useWeeklyTopMovies() {
  const query = useQuery({
    queryKey: ['movie-weekly-top'],
    queryFn: ({ signal }) => fetchWeeklyTopMovies({ signal }),
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const movies = Array.isArray(query.data?.movies) ? query.data.movies : [];
  return { movies, loading: query.isPending };
}
