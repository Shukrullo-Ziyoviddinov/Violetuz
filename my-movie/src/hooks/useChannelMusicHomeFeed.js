import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppSelector } from '../store/hooks';
import { selectAuthReady, selectIsLoggedIn, selectProfile } from '../store/slices/userSlice';
import {
  fetchChannelViewerMusicHomeFeed,
  fetchPagedChannelSearchMusicForYou,
} from '../api/musicHomeFeedApi';
import { getListenHistory, musicHistoryKeyOf } from '../utils/localStorage/guestHistory/musicGuestHistory';
import { GUEST_MUSIC_HISTORY_CHANGED } from '../utils/localStorage/guestHistory/events';
import { useOptionalMusicApi } from '../context/MusicApiContext';
import { usePagedList } from '../paged-list/usePagedList';

/**
 * Kanal qidiruvi "Siz uchun tavsiyalar".
 * Umumiy useMusicHomeFeed chaqirilmaydi va uning keshiga yozilmaydi.
 *
 * @param {{ channelId?: string, enabled?: boolean }} [opts]
 */
export function useChannelMusicHomeFeed({ channelId = '', enabled = true, hydrate = false } = {}) {
  const authReady = useAppSelector(selectAuthReady);
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const [items, setItems] = useState([]);
  const [hydratedItems, setHydratedItems] = useState([]);
  const [artists, setArtists] = useState([]);
  const [isLoading, setIsLoading] = useState(enabled);
  const [guestHistoryEpoch, setGuestHistoryEpoch] = useState(0);
  const channel = String(channelId || '').trim();

  useEffect(() => {
    const onHistory = () => setGuestHistoryEpoch((n) => n + 1);
    window.addEventListener(GUEST_MUSIC_HISTORY_CHANGED, onHistory);
    return () => window.removeEventListener(GUEST_MUSIC_HISTORY_CHANGED, onHistory);
  }, []);

  useEffect(() => {
    let cancelled = false;

    if (!enabled || !channel) {
      setItems([]);
      setHydratedItems([]);
      setArtists([]);
      setIsLoading(false);
      return undefined;
    }

    if (!authReady) {
      setItems([]);
      setHydratedItems([]);
      setArtists([]);
      setIsLoading(true);
      return undefined;
    }

    setIsLoading(true);
    const localHistory = isLoggedIn ? undefined : getListenHistory();

    fetchChannelViewerMusicHomeFeed({ channelId: channel, isLoggedIn, localHistory, hydrate })
      .then((result) => {
        if (cancelled) return;
        setItems(Array.isArray(result.tracks) ? result.tracks : []);
        setHydratedItems(Array.isArray(result.items) ? result.items : []);
        setArtists(Array.isArray(result.artists) ? result.artists : []);
      })
      .catch(() => {
        if (!cancelled) {
          setItems([]);
          setHydratedItems([]);
          setArtists([]);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, channel, enabled, hydrate, isLoggedIn, guestHistoryEpoch]);

  return { items, hydratedItems, artists, isLoading };
}

const sameChannel = (track, channelId) =>
  !track?.channelId || String(track.channelId) === String(channelId || '');

/**
 * Kanal qidiruvi (yon scroll: scope='modal') va kanal .chanel-music-grid (vertikal scroll: scope='grid')
 * "Siz uchun tavsiyalar" uchun alohida server-hydrated paged hook.
 */
export function usePagedChannelSearchMusicForYou({
  channelId = '',
  scope = 'modal',
  enabled = true,
  getLimit,
} = {}) {
  const authReady = useAppSelector(selectAuthReady);
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const profileId = useAppSelector(selectProfile)?.id;
  const [guestHistory, setGuestHistory] = useState(() => getListenHistory());
  const [artistById, setArtistById] = useState(() => new Map());
  const channel = String(channelId || '').trim();

  useEffect(() => {
    if (isLoggedIn) return undefined;
    const syncHistory = () => setGuestHistory(getListenHistory());
    syncHistory();
    window.addEventListener(GUEST_MUSIC_HISTORY_CHANGED, syncHistory);
    return () => window.removeEventListener(GUEST_MUSIC_HISTORY_CHANGED, syncHistory);
  }, [isLoggedIn]);

  const localHistory = isLoggedIn ? undefined : guestHistory;
  const viewerKey = isLoggedIn
    ? `user:${profileId || ''}`
    : `guest:${musicHistoryKeyOf(localHistory)}`;
  const ready = Boolean(authReady && (!isLoggedIn || Boolean(profileId)));

  const readLimit = useCallback(() => {
    const requested = Number(getLimit?.() ?? 0);
    return requested > 0 ? Math.floor(requested) : 0;
  }, [getLimit]);

  const queryKey = useMemo(
    () => ['channel-search-music-for-you', scope, channel, viewerKey],
    [scope, channel, viewerKey]
  );

  const musicApi = useOptionalMusicApi();
  const registerArtists = musicApi?.registerArtists;

  const canFetch = Boolean(enabled && channel && ready && readLimit() > 0);

  const paged = usePagedList({
    queryKey,
    enabled: canFetch,
    staleTime: 2 * 60_000,
    getLimit: readLimit,
    autoResetOn409: true,
    fetchPage: async ({ offset, limit, version, signal }) => {
      const res = await fetchPagedChannelSearchMusicForYou({
        channelId: channel,
        isLoggedIn,
        localHistory,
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
      if (!sameChannel(track, channel)) continue;
      const key = String(track.id);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(track);
    }
    return out;
  }, [channel, paged.items]);

  return {
    items,
    artistById,
    hasMore: paged.hasMore,
    isLoading: Boolean(enabled && channel && (!ready || paged.isLoading)),
    hasLoaded: Boolean(paged.hasLoaded && ready),
    isFetchingNextPage: paged.isFetchingNextPage,
    fetchNextPage: paged.fetchNextPage,
    error: paged.error,
    refresh: paged.refresh,
  };
}
