import { useQuery } from '@tanstack/react-query';
import { fetchHomeMovieCards } from '../api/moviesApi';
import { useHomeResources } from '../context/HomeResourcesContext';

const EMPTY_CARDS = [];

export function useHomeMovieCards(movieIds) {
  const home = useHomeResources()?.home === true;
  const ids = [...new Set(movieIds.map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))];
  const query = useQuery({
    queryKey: ['home-movie-cards', ids],
    enabled: home && ids.length > 0,
    queryFn: async ({ signal }) => {
      const pages = [];
      for (let offset = 0; offset < ids.length; offset += 50) {
        pages.push(fetchHomeMovieCards({ ids: ids.slice(offset, offset + 50), signal }));
      }
      return (await Promise.all(pages)).flat();
    },
    staleTime: 5 * 60_000,
  });
  return {
    movies: home ? query.data ?? EMPTY_CARDS : undefined,
    loading: home && ids.length > 0 && query.isPending,
  };
}
