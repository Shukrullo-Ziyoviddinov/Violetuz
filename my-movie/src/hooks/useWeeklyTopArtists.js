import { useQuery } from '@tanstack/react-query';
import { fetchWeeklyTopArtists } from '../api/recommendedArtistsApi';

const WEEKLY_TOP_LIMIT = 10;

/**
 * Haftaning Top-N artists (public, rolling 7 days).
 */
export function useWeeklyTopArtists(limit = WEEKLY_TOP_LIMIT, enabled = true) {
  const query = useQuery({
    queryKey: ['music-weekly-top-artists', limit],
    enabled: Boolean(enabled),
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: async () => {
      try {
        const data = await fetchWeeklyTopArtists({ limit });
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
