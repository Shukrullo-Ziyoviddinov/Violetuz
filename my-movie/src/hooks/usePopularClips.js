import { useQuery } from '@tanstack/react-query';
import { fetchPopularClips } from '../api/musicRecommendationsApi';

/**
 * Mashhur kliplar (oylik rolling, limit 20).
 * Tartib va limit serverda. Hook faqat ro‘yxatni oladi.
 *
 * @returns {{ items: Array<{ contentKey: string, contentId: string, viewCount: number, listenedSeconds: number, rank: number }>, loading: boolean }}
 */
export function usePopularClips(enabled = true) {
  const query = useQuery({
    queryKey: ['music-popular-clips'],
    enabled: Boolean(enabled),
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: async () => {
      try {
        const data = await fetchPopularClips();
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
