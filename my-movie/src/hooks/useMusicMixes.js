import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAppSelector } from '../store/hooks';
import { selectAuthReady, selectIsLoggedIn, selectProfile } from '../store/slices/userSlice';
import { fetchMusicMixes, fetchPagedMusicMixes } from '../api/musicMixApi';
import { usePagedList } from '../paged-list/usePagedList';
import { getGuestMixes } from '../utils/musicMix/assembleGuestMixes';
import { GUEST_MUSIC_MIX_PLAYS_CHANGED } from '../utils/localStorage/guestHistory/events';

/**
 * Login: GET /music/mixes (server, React Query).
 * Mehmon: local assemble (violet_guest_music_mix_plays_v1) — server so‘rovi yo‘q.
 * @param {{ enabled?: boolean }} [opts]
 */
export function useMusicMixes({ enabled = true } = {}) {
  const authReady = useAppSelector(selectAuthReady);
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const profileId = useAppSelector(selectProfile)?.id;
  const [guestMixEpoch, setGuestMixEpoch] = useState(0);

  useEffect(() => {
    const onGuestMix = () => setGuestMixEpoch((n) => n + 1);
    window.addEventListener(GUEST_MUSIC_MIX_PLAYS_CHANGED, onGuestMix);
    return () => window.removeEventListener(GUEST_MUSIC_MIX_PLAYS_CHANGED, onGuestMix);
  }, []);

  const canFetchLogin = Boolean(enabled && authReady && isLoggedIn && profileId);
  const query = useQuery({
    queryKey: ['music-mixes', `user:${profileId || ''}`],
    enabled: canFetchLogin,
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: async () => {
      try {
        const rows = await fetchMusicMixes();
        return Array.isArray(rows) ? rows : [];
      } catch {
        return [];
      }
    },
  });

  const guestMixes = useMemo(() => {
    if (!enabled || !authReady || isLoggedIn) return [];
    return getGuestMixes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, authReady, isLoggedIn, guestMixEpoch]);

  if (!enabled) return { mixes: [], isLoading: false };
  if (!authReady) return { mixes: [], isLoading: true };
  if (!isLoggedIn) return { mixes: guestMixes, isLoading: false };
  if (!profileId) return { mixes: [], isLoading: true };

  return {
    mixes: Array.isArray(query.data) ? query.data : [],
    isLoading: query.isPending,
  };
}

/**
 * Sahifalangan Mixlar (login: server pagination; mehmon: local getGuestMixes).
 */
export function usePagedMusicMixes({
  enabled = true,
  getLimit,
} = {}) {
  const authReady = useAppSelector(selectAuthReady);
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const profileId = useAppSelector(selectProfile)?.id;
  const [guestMixEpoch, setGuestMixEpoch] = useState(0);

  useEffect(() => {
    const onGuestMix = () => setGuestMixEpoch((n) => n + 1);
    window.addEventListener(GUEST_MUSIC_MIX_PLAYS_CHANGED, onGuestMix);
    return () => window.removeEventListener(GUEST_MUSIC_MIX_PLAYS_CHANGED, onGuestMix);
  }, []);

  const readLimit = useCallback(() => {
    const requested = Number(getLimit?.() ?? 0);
    return requested > 0 ? Math.floor(requested) : 0;
  }, [getLimit]);
  const limitReady = readLimit() > 0;
  const canFetchLogin = Boolean(enabled && authReady && isLoggedIn && profileId && limitReady);
  const queryKey = useMemo(
    () => ['music-mixes', 'paged', `user:${profileId || ''}`],
    [profileId]
  );

  const paged = usePagedList({
    queryKey,
    enabled: canFetchLogin,
    staleTime: 5 * 60_000,
    getLimit: readLimit,
    fetchPage: ({ offset, limit, version, signal }) =>
      fetchPagedMusicMixes({ offset, limit, version, signal }),
  });

  const guestMixes = useMemo(() => {
    if (!enabled || !authReady || isLoggedIn) return [];
    return getGuestMixes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, authReady, isLoggedIn, guestMixEpoch]);

  if (!enabled) {
    return {
      mixes: [],
      hasMore: false,
      isLoading: false,
      hasLoaded: false,
      isFetchingNextPage: false,
      fetchNextPage: () => Promise.resolve(undefined),
      isGuest: false,
    };
  }
  if (!authReady) {
    return {
      mixes: [],
      hasMore: false,
      isLoading: true,
      hasLoaded: false,
      isFetchingNextPage: false,
      fetchNextPage: () => Promise.resolve(undefined),
      isGuest: false,
    };
  }
  if (!isLoggedIn) {
    return {
      mixes: guestMixes,
      hasMore: false,
      isLoading: false,
      hasLoaded: true,
      isFetchingNextPage: false,
      fetchNextPage: () => Promise.resolve(undefined),
      isGuest: true,
    };
  }
  if (!profileId || !limitReady) {
    return {
      mixes: paged.items,
      hasMore: paged.hasMore,
      isLoading: !paged.hasLoaded,
      hasLoaded: Boolean(paged.hasLoaded && profileId),
      isFetchingNextPage: paged.isFetchingNextPage,
      fetchNextPage: paged.fetchNextPage,
      isGuest: false,
    };
  }

  return {
    mixes: paged.items,
    hasMore: paged.hasMore,
    isLoading: paged.isLoading,
    hasLoaded: paged.hasLoaded,
    isFetchingNextPage: paged.isFetchingNextPage,
    fetchNextPage: paged.fetchNextPage,
    isGuest: false,
  };
}
