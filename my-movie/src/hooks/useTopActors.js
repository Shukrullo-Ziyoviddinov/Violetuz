import { useEffect, useState } from 'react';
import { fetchTopActors } from '../api/recommendedActorsApi';
import { useHomeRequestQueue } from '../paged-list/useHomeRequestQueue';

const TOP_ACTORS_LIMIT = 10;

/**
 * Global Top-N actors leaderboard (public).
 * @returns {{ items: Array<{ actorId: string, score: number, rank: number }>, loading: boolean }}
 */
export function useTopActors(limit = TOP_ACTORS_LIMIT) {
  const request = useHomeRequestQueue();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setLoading(true);

    (async () => {
      try {
        const data = await request(() => fetchTopActors({ limit }), controller.signal);
        const list = Array.isArray(data?.actors) ? data.actors : [];
        if (!cancelled) setItems(list);
      } catch {
        if (!cancelled) setItems([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [limit, request]);

  return { items, loading };
}
