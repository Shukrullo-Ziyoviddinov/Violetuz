import { useQuery } from '@tanstack/react-query';
import { fetchTopActors } from '../api/recommendedActorsApi';

const TOP_ACTORS_LIMIT = 10;

/**
 * Global Top-N actors leaderboard (public).
 * @returns {{ items: Array<{ actorId: string, score: number, rank: number }>, loading: boolean }}
 */
export function useTopActors(limit = TOP_ACTORS_LIMIT) {
  const query = useQuery({
    queryKey: ['movie-top-actors', limit],
    queryFn: ({ signal }) => fetchTopActors({ limit, signal }),
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const items = Array.isArray(query.data?.actors) ? query.data.actors : [];
  return { items, loading: query.isPending };
}
