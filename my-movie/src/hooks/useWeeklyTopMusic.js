import { useEffect, useState } from 'react';
import { loadMusicTopChartsOnce } from './musicTopChartsShared';

/**
 * Haftaning top musiqalari.
 * Ma’lumot: shared top-charts (oy bilan bitta so‘rov).
 *
 * @returns {{ items: Array<{ contentKey: string, contentId: string, viewCount: number, listenedSeconds: number, rank: number }>, loading: boolean }}
 */
export function useWeeklyTopMusic(enabled = true) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;

    (async () => {
      try {
        const data = await loadMusicTopChartsOnce();
        const list = Array.isArray(data?.weekly?.items) ? data.weekly.items : [];
        if (!cancelled) setItems(list);
      } catch {
        if (!cancelled) setItems([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return { items, loading };
}
