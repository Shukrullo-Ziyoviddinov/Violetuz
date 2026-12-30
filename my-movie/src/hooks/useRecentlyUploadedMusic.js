import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  fetchRecentlyUploadedMusic,
  fetchPagedRecentlyUploadedMusic,
} from '../api/musicApi';
import { useOptionalMusicApi } from '../context/MusicApiContext';
import { usePagedList } from '../paged-list/usePagedList';

/**
 * Saytga eng oxirgi yuklangan qo‘shiqlar (limit 20).
 * Tartib serverda: uploadedAt yangisi yuqorida.
 *
 * @param {{ enabled?: boolean, hydrate?: boolean }} [options]
 * @returns {{ items: Array<{ id: number, uploadedAt: string, card?: object }>, loading: boolean }}
 */
export function useRecentlyUploadedMusic({ enabled = true, hydrate = false } = {}) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(Boolean(enabled));
  const musicApi = useOptionalMusicApi();
  const registerArtists = musicApi?.registerArtists;

  useEffect(() => {
    if (!enabled) {
      setItems([]);
      setLoading(false);
      return undefined;
    }

    let cancelled = false;
    setLoading(true);

    (async () => {
      try {
        const data = await fetchRecentlyUploadedMusic({ hydrate });
        if (!cancelled) {
          if (Array.isArray(data?.artists) && data.artists.length && registerArtists) {
            registerArtists(data.artists);
          }
          setItems(Array.isArray(data?.items) ? data.items : []);
        }
      } catch {
        if (!cancelled) setItems([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled, hydrate, registerArtists]);

  return { items, loading };
}

const DEFAULT_RECENT_PAGED_KEY = ['music-recently-uploaded', 'paged'];

/**
 * "Yangi yuklanganlar" uchun server offset/limit + hydrated paged hook.
 * SearchModal (yon scroll) va MusicMorePage (vertikal scroll) alohida queryKey bilan ishlatadi.
 */
export function usePagedRecentlyUploadedMusic({
  queryKey = DEFAULT_RECENT_PAGED_KEY,
  enabled = true,
  getLimit,
} = {}) {
  const musicApi = useOptionalMusicApi();
  const registerArtists = musicApi?.registerArtists;
  const [artistById, setArtistById] = useState(() => new Map());

  const readLimit = useCallback(() => {
    const requested = Number(getLimit?.() ?? 0);
    return requested > 0 ? Math.floor(requested) : 0;
  }, [getLimit]);

  const canFetch = Boolean(enabled && readLimit() > 0);

  const paged = usePagedList({
    queryKey,
    enabled: canFetch,
    staleTime: 2 * 60_000,
    getLimit: readLimit,
    autoResetOn409: true,
    fetchPage: async ({ offset, limit, version, signal }) => {
      const res = await fetchPagedRecentlyUploadedMusic({
        offset,
        limit,
        version,
        signal,
      });
      if (Array.isArray(res?.artists) && res.artists.length) {
        if (registerArtists) registerArtists(res.artists);
        setArtistById((prev) => {
          let changed = false;
          for (const artist of res.artists) {
            const id = artist?.id != null ? String(artist.id) : '';
            if (id && !prev.has(id)) {
              changed = true;
              break;
            }
          }
          if (!changed) return prev;
          const next = new Map(prev);
          for (const artist of res.artists) {
            const id = artist?.id != null ? String(artist.id) : '';
            if (id) next.set(id, artist);
          }
          return next;
        });
      }
      return res;
    },
  });

  const items = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const row of paged.items || []) {
      const track = row?.card;
      if (!track || track.id == null) continue;
      const key = String(track.id);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(track);
    }
    return out;
  }, [paged.items]);

  return {
    items,
    artistById,
    hasMore: paged.hasMore,
    isLoading: Boolean(enabled && paged.isLoading),
    hasLoaded: paged.hasLoaded,
    isFetchingNextPage: paged.isFetchingNextPage,
    fetchNextPage: paged.fetchNextPage,
    error: paged.error,
    refresh: paged.refresh,
  };
}
