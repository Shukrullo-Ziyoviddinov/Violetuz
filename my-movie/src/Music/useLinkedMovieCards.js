import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchHomeMovieCards } from '../api/moviesApi';

export function useLinkedMovieCards(ids, catalog = []) {
  const byId = useMemo(
    () => new Map((catalog || []).map((movie) => [String(movie.id), movie])),
    [catalog]
  );
  const missing = ids.filter((id) => !byId.has(String(id)));
  const query = useQuery({
    queryKey: ['linked-movie-cards', missing],
    queryFn: async ({ signal }) => {
      const pages = await Promise.all(Array.from(
        { length: Math.ceil(missing.length / 50) },
        (_, index) => fetchHomeMovieCards({ ids: missing.slice(index * 50, (index + 1) * 50), signal })
      ));
      return pages.flat();
    },
    enabled: missing.length > 0,
    placeholderData: (previous) => previous,
    staleTime: 60_000,
    retry: 1,
  });
  const remote = new Map((query.data || []).map((movie) => [String(movie.id), movie]));
  return ids.map((id) => byId.get(String(id)) || remote.get(String(id))).filter(Boolean);
}
