import { useQuery } from '@tanstack/react-query';
import { fetchMonthlyTopMovies } from '../api/recommendationsApi';

/**
 * Oyning top filmlari.
 * Tartib va limit serverda. React Query keshi (Kino Home uchun alohida kalit).
 *
 * @returns {{ movies: Array<{ movieId: string, viewCount: number, watchedSeconds: number, rank: number }>, loading: boolean }}
 */
export function useMonthlyTopMovies() {
  const query = useQuery({
    queryKey: ['movie-monthly-top'],
    queryFn: ({ signal }) => fetchMonthlyTopMovies({ signal }),
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const movies = Array.isArray(query.data?.movies) ? query.data.movies : [];
  return { movies, loading: query.isPending };
}
