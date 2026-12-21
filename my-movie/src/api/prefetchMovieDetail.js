import { fetchMovieById } from './moviesApi';

export function prefetchMovieDetail(queryClient, id) {
  const movieId = Number(id);
  if (!Number.isSafeInteger(movieId) || movieId <= 0) return;
  void queryClient.prefetchQuery({
    queryKey: ['movie-detail', movieId],
    queryFn: ({ signal }) => fetchMovieById(movieId, signal, { view: 'detail' }),
    staleTime: 30_000,
    retry: (failureCount, error) => error?.status !== 404 && failureCount < 1,
  });
}
