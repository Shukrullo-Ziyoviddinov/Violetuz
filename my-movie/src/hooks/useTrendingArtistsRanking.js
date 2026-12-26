import { useQuery } from '@tanstack/react-query';
import { fetchTrendingArtists } from '../api/recommendedArtistsApi';

/**
 * Public trending artists for cold-start / guest.
 * Returns [] when no data yet.
 */
export function useTrendingArtistsRanking(enabled = true) {
  const query = useQuery({
    queryKey: ['music-trending-artists', 40],
    enabled: Boolean(enabled),
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: async () => {
      try {
        const data = await fetchTrendingArtists({ limit: 40 });
        return Array.isArray(data?.artists) ? data.artists : [];
      } catch {
        return [];
      }
    },
  });

  return {
    trending: Array.isArray(query.data) ? query.data : [],
    loading: Boolean(enabled && query.isPending),
  };
}

