import { useQuery } from '@tanstack/react-query';
import { fetchPopularArtists } from '../api/recommendedArtistsApi';

const POPULAR_ARTISTS_LIMIT = 20;

/**
 * Mashhur artistlar (public, rolling 30 days, limit 20).
 * Oyna va tartib serverda — hook faqat ro‘yxatni oladi.
 *
 * @returns {{ items: Array<{ artistId: string, score: number, rank: number }>, loading: boolean }}
 */
export function usePopularArtists(limit = POPULAR_ARTISTS_LIMIT, enabled = true) {
  const query = useQuery({
    queryKey: ['music-popular-artists', limit],
    enabled: Boolean(enabled),
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: async () => {
      try {
        const data = await fetchPopularArtists({ limit });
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
