import { useEffect, useState } from 'react';
import { fetchTrendingActors } from '../api/recommendedActorsApi';
import { useHomeRequestQueue } from '../paged-list/useHomeRequestQueue';

/**
 * Public trending actors for cold-start / guest.
 * Returns [] when no data yet.
 */
export function useTrendingActorsRanking() {
  const request = useHomeRequestQueue();
  const [trending, setTrending] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setLoading(true);

    (async () => {
      try {
        const data = await request(() => fetchTrendingActors({ limit: 40 }), controller.signal);
        const list = Array.isArray(data?.actors) ? data.actors : [];
        if (!cancelled) setTrending(list);
      } catch {
        if (!cancelled) setTrending([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [request]);

  return { trending, loading };
}

