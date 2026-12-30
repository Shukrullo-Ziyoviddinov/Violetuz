import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  fetchMostWatchedMovies,
  fetchPagedMostWatchedMovies,
} from '../api/recommendationsApi';
import { usePagedList } from '../paged-list/usePagedList';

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

/**
 * Kanal "Hozir trendda" ("Barchasini ko'rish") uchun alohida server-hydrated vertikal scroll hook.
 * Modal keshi (['most-watched-movies', ...]) va filter-catalog bilan aralashmaydi.
 */
export function usePagedMostWatchedMovies({
  channelId = '',
  enabled = true,
  totalLimit,
  getLimit,
} = {}) {
  const channel = String(channelId || '').trim();
  const readLimit = useCallback(() => {
    const requested = Number(getLimit?.() ?? 0);
    return requested > 0 ? Math.floor(requested) : 0;
  }, [getLimit]);

  const queryKey = useMemo(
    () => ['channel-most-watched-grid', channel, totalLimit || 'default'],
    [channel, totalLimit]
  );

  const canFetch = Boolean(enabled && readLimit() > 0);

  const paged = usePagedList({
    queryKey,
    enabled: canFetch,
    staleTime: 2 * 60_000,
    getLimit: readLimit,
    autoResetOn409: true,
    fetchPage: ({ offset, limit, version, signal }) =>
      fetchPagedMostWatchedMovies({
        offset,
        limit,
        totalLimit,
        channelId: channel,
        version,
        signal,
      }),
  });

  const items = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const movie of paged.items || []) {
      if (!movie || movie.id == null) continue;
      const key = String(movie.id);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(movie);
    }
    return out;
  }, [paged.items]);

  return {
    items,
    hasMore: paged.hasMore,
    isLoading: Boolean(enabled && paged.isLoading),
    hasLoaded: paged.hasLoaded,
    isFetchingNextPage: paged.isFetchingNextPage,
    fetchNextPage: paged.fetchNextPage,
    error: paged.error,
    refresh: paged.refresh,
  };
}
