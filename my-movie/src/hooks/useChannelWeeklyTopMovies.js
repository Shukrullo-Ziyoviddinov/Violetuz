import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchChannelWeeklyTopMovies,
  fetchPagedChannelWeeklyTopMovies,
} from '../api/recommendationsApi';
import { usePagedList } from '../paged-list/usePagedList';

const STALE_MS = 5 * 60_000;

/**
 * Kanal sahifasidagi haftaning top filmlari (legacy full-list hook).
 * Tartib va limit serverda. Hook faqat shu kanal ro‘yxatini oladi.
 */
export function useChannelWeeklyTopMovies(channelId) {
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(Boolean(String(channelId || '').trim()));

  useEffect(() => {
    const id = String(channelId || '').trim();
    if (!id) {
      setMovies([]);
      setLoading(false);
      return undefined;
    }

    let cancelled = false;
    setLoading(true);

    (async () => {
      try {
        const data = await fetchChannelWeeklyTopMovies(id);
        const list = Array.isArray(data?.movies) ? data.movies : [];
        if (!cancelled) setMovies(list);
      } catch {
        if (!cancelled) setMovies([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [channelId]);

  return { movies, loading };
}

/**
 * Kanal sahifasidagi haftaning top filmlari — server-hydrated offset/limit yon scroll hooki.
 * Alohida kesh kaliti (['channel-weekly-top-movies', channel, 'paged']) va 409 da auto-reset bilan.
 */
export function usePagedChannelWeeklyTopMovies({
  channelId,
  enabled = true,
  getLimit,
} = {}) {
  const channel = String(channelId || '').trim();
  const lastLimitRef = useRef(0);
  const readLimit = useCallback(() => {
    const requested = Number(getLimit?.() ?? 0);
    if (requested > 0) {
      const floored = Math.floor(requested);
      lastLimitRef.current = floored;
      return floored;
    }
    return lastLimitRef.current;
  }, [getLimit]);

  const limitReady = readLimit() > 0;
  const active = Boolean(enabled && channel);
  const canFetch = Boolean(active && limitReady);

  const queryKey = useMemo(
    () => ['channel-weekly-top-movies', channel, 'paged'],
    [channel]
  );

  const paged = usePagedList({
    queryKey,
    enabled: canFetch,
    staleTime: STALE_MS,
    getLimit: readLimit,
    autoResetOn409: true,
    fetchPage: ({ offset, limit, version, signal }) =>
      fetchPagedChannelWeeklyTopMovies({
        channelId: channel,
        offset,
        limit,
        version,
        signal,
      }),
  });

  const serverTotal =
    paged.lastPage?.total != null && Number.isFinite(Number(paged.lastPage.total))
      ? Number(paged.lastPage.total)
      : null;
  const loadedRaw = Number(paged.lastPage?.nextOffset ?? paged.items.length) || paged.items.length;
  const remainingSlots = !paged.hasMore
    ? 0
    : serverTotal != null
      ? Math.max(0, serverTotal - loadedRaw)
      : 1;

  const fetchNextPage = useCallback(
    (limit) => {
      const requested = Math.max(Number(limit) || 0, readLimit());
      if (!(requested > 0)) return Promise.resolve(undefined);
      return paged.fetchNextPage(Math.floor(requested));
    },
    [paged, readLimit]
  );

  if (!active) {
    return {
      ...paged,
      items: [],
      hasMore: false,
      remainingSlots: 0,
      isLoading: false,
      hasLoaded: false,
      fetchNextPage,
    };
  }

  if (!limitReady) {
    return {
      ...paged,
      remainingSlots,
      isLoading: !paged.hasLoaded,
      hasLoaded: Boolean(paged.hasLoaded),
      fetchNextPage,
    };
  }

  return {
    ...paged,
    remainingSlots,
    fetchNextPage,
  };
}
