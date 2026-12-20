import { useQuery } from '@tanstack/react-query';
import { fetchActorsByIds } from '../api/actorsApi';
import { useHomeResources } from '../context/HomeResourcesContext';
import { queueHomeRequest } from '../paged-list/homeRequestQueue';

export function useHomeActorCards(rows, enabled = true) {
  const home = useHomeResources()?.home === true;
  const ids = [...new Set(rows.map(({ actorId }) => Number(actorId)).filter((id) => Number.isSafeInteger(id) && id > 0))];
  const query = useQuery({
    queryKey: ['home-actor-cards', ids],
    enabled: home && enabled && ids.length > 0,
    queryFn: ({ signal }) => queueHomeRequest(() => fetchActorsByIds(ids, { signal }), { signal, priority: 1 }),
    staleTime: 60_000,
  });
  return {
    actors: home ? query.data ?? [] : undefined,
    loading: home && enabled && ids.length > 0 && query.isPending,
  };
}
