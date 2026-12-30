import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  fetchMostListenedMusic,
  fetchPagedMusicRecommendationList,
} from '../api/musicRecommendationsApi';
import { useOptionalMusicApi } from '../context/MusicApiContext';

/**
 * Oxirgi 7 kunda eng ko‘p tinglangan qo‘shiqlar (limit 20).
 * Tartib va oyna serverda. hydrate: true da kartochka va artistlar
 * to‘g‘ridan-to‘g‘ri serverdan (offset/limit) keladi — allMusic kerak emas.
 */
export function useMostListenedMusic({ enabled = true, hydrate = false, limit } = {}) {
  const musicApi = useOptionalMusicApi();
  const registerArtists = musicApi?.registerArtists;

  const query = useQuery({
    queryKey: ['search-modal-music-trending', hydrate ? 'hydrated' : 'ids', limit ?? 'default'],
    enabled: Boolean(enabled),
    staleTime: 2 * 60_000,
    retry: 1,
    queryFn: async ({ signal }) => {
      if (hydrate) {
        const data = await fetchPagedMusicRecommendationList('most-listened', {
          offset: 0,
          limit: limit || 6,
          totalLimit: 20,
          signal,
        });
        return {
          items: Array.isArray(data?.items) ? data.items : [],
          artists: Array.isArray(data?.artists) ? data.artists : [],
        };
      }
      const data = await fetchMostListenedMusic({ limit });
      return {
        items: Array.isArray(data?.items) ? data.items : [],
        artists: [],
      };
    },
  });

  const artists = query.data?.artists;
  useEffect(() => {
    if (Array.isArray(artists) && artists.length && registerArtists) {
      registerArtists(artists);
    }
  }, [artists, registerArtists]);

  return {
    items: Array.isArray(query.data?.items) ? query.data.items : [],
    artists: Array.isArray(artists) ? artists : [],
    loading: Boolean(enabled && query.isPending),
  };
}
