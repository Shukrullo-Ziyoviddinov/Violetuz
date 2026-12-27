import { useQuery } from '@tanstack/react-query';
import { fetchWeeklyTopActors } from '../api/recommendedActorsApi';

const WEEKLY_TOP_LIMIT = 10;

/**
 * Haftaning Top-N actors (public, rolling 7 days).
 */
export function useWeeklyTopActors(limit = WEEKLY_TOP_LIMIT) {
  const query = useQuery({
    queryKey: ['movie-weekly-top-actors', limit],
    queryFn: ({ signal }) => fetchWeeklyTopActors({ limit, signal }),
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const items = Array.isArray(query.data?.actors) ? query.data.actors : [];
  return { items, loading: query.isPending };
}
