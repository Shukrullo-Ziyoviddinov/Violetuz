import { useEffect, useState } from 'react';
import { fetchRecentlyUploadedMusic } from '../api/musicApi';
import { useOptionalMusicApi } from '../context/MusicApiContext';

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
