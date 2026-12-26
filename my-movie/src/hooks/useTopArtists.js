import { useQuery } from '@tanstack/react-query';
import { fetchTopArtists } from '../api/recommendedArtistsApi';

const TOP_ARTISTS_LIMIT = 10;

/**
 * Global Top-N artists leaderboard (public).
 * @returns {{ items: Array<{ artistId: string, score: number, rank: number }>, loading: boolean }}
 */
export function useTopArtists(limit = TOP_ARTISTS_LIMIT, enabled = true) {
  const query = useQuery({
    queryKey: ['music-top-artists', limit],
    enabled: Boolean(enabled),
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: async () => {
      try {
        const data = await fetchTopArtists({ limit });
        return Array.isArray(data?.artists) ? data.artists : [];
      } catch {
        return [];
      }
    },
  });

  return {
    items: Array.isArray(query.data) ? query.data : [],
    loading: query.isPending,
  };
}
