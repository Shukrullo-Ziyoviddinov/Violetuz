import { useQuery } from '@tanstack/react-query';
import { fetchMusicTopCharts } from '../api/musicRecommendationsApi';

/**
 * Oyning top musiqalari.
 * Ma’lumot: shared React Query ['music-top-charts'] (hafta bilan bitta kesh).
 *
 * @returns {{ items: Array<{ contentKey: string, contentId: string, viewCount: number, listenedSeconds: number, rank: number }>, loading: boolean }}
 */
export function useMonthlyTopMusic(enabled = true) {
  const query = useQuery({
    queryKey: ['music-top-charts'],
    enabled: Boolean(enabled),
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: async () => {
      try {
        const data = await fetchMusicTopCharts();
        return {
          weekly: { items: Array.isArray(data?.weekly?.items) ? data.weekly.items : [] },
          monthly: { items: Array.isArray(data?.monthly?.items) ? data.monthly.items : [] },
        };
      } catch {
        return { weekly: { items: [] }, monthly: { items: [] } };
      }
    },
  });

  return {
    items: Array.isArray(query.data?.monthly?.items) ? query.data.monthly.items : [],
    loading: query.isPending,
  };
}
