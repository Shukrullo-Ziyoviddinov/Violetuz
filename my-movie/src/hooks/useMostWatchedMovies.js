import { useQuery } from '@tanstack/react-query';
import { fetchMostWatchedMovies } from '../api/recommendationsApi';

/**
 * Hozir trendda — oxirgi 7 kun, eng ko‘p ko‘rilgan 20 ta.
 * Tartib va oyna serverda. Hook faqat ro‘yxatni oladi (React Query keshida).
 *
 * @param {{ enabled?: boolean, channelId?: string, limit?: number, hydrate?: boolean }} [opts]
 * @returns {{ movies: Array<Object>, loading: boolean }}
 */
export function useMostWatchedMovies({ enabled = true, channelId = '', limit, hydrate = false } = {}) {
  const channel = String(channelId || '').trim();
  const query = useQuery({
    queryKey: ['most-watched-movies', channel, limit || 'default', hydrate ? 'hydrated' : 'compact'],
    enabled: Boolean(enabled),
    staleTime: 2 * 60_000,
    retry: 1,
    queryFn: async ({ signal }) => {
      const request = { signal };
      if (limit) request.limit = limit;
      if (channel) request.channelId = channel;
      if (hydrate) request.hydrate = true;
      const data = await fetchMostWatchedMovies(request);
      return Array.isArray(data?.movies) ? data.movies : [];
    },
  });

  return {
    movies: Array.isArray(query.data) ? query.data : [],
    loading: Boolean(enabled) && query.isPending,
  };
}
