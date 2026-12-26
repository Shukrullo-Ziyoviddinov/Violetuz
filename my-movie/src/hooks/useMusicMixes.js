import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAppSelector } from '../store/hooks';
import { selectAuthReady, selectIsLoggedIn, selectProfile } from '../store/slices/userSlice';
import { fetchMusicMixes } from '../api/musicMixApi';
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
