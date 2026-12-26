import { useQuery } from '@tanstack/react-query';
import { fetchPopularAlbums } from '../api/musicRecommendationsApi';

/**
 * Mashhur albomlar (oylik rolling, limit 20).
 * Tartib va limit serverda. Hook faqat ro‘yxatni oladi.
 *
 * @returns {{ items: Array<{ contentKey: string, contentId: string, viewCount: number, listenedSeconds: number, rank: number }>, loading: boolean }}
 */
export function usePopularAlbums(enabled = true) {
  const query = useQuery({
    queryKey: ['music-popular-albums'],
    enabled: Boolean(enabled),
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: async () => {
      try {
        const data = await fetchPopularAlbums();
        return Array.isArray(data?.items) ? data.items : [];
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
