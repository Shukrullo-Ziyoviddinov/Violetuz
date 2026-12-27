import { useQuery } from '@tanstack/react-query';
import { fetchTrendingActors } from '../api/recommendedActorsApi';

/**
 * Public trending actors for cold-start / guest.
 * Returns [] when no data yet.
 */
export function useTrendingActorsRanking() {
  const query = useQuery({
    queryKey: ['movie-trending-actors'],
    queryFn: ({ signal }) => fetchTrendingActors({ limit: 40, signal }),
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const trending = Array.isArray(query.data?.actors) ? query.data.actors : [];
  return { trending, loading: query.isPending };
}

