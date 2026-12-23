import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import { useMoviesApi } from '../../context/MoviesApiContext';
import { useMusicApi } from '../../context/MusicApiContext';
import { fetchAllMovies } from '../../api/moviesApi';
import { fetchAllMusic } from '../../api/musicApi';
import { fetchAllClips } from '../../api/clipsApi';
import { fetchAllAlbums } from '../../api/albumsApi';
import { fetchAllConcerts } from '../../api/concertsApi';
import { channelOnly } from './channelFilterLogic';

export default function useChannelFilterCatalogs(channelId) {
  const { allMovies } = useMoviesApi();
  const { allMusic, allClips, allAlbums, allConcerts } = useMusicApi();

  const queries = useQueries({
    queries: [
      { queryKey: ['movies'], queryFn: fetchAllMovies, enabled: !allMovies.length, staleTime: 60_000, retry: 1 },
      { queryKey: ['music'], queryFn: fetchAllMusic, enabled: !allMusic.length, staleTime: 60_000, retry: 1 },
      { queryKey: ['clips'], queryFn: fetchAllClips, enabled: !allClips.length, staleTime: 60_000, retry: 1 },
      { queryKey: ['albums'], queryFn: fetchAllAlbums, enabled: !allAlbums.length, staleTime: 60_000, retry: 1 },
      { queryKey: ['concerts'], queryFn: fetchAllConcerts, enabled: !allConcerts.length, staleTime: 60_000, retry: 1 },
    ],
  });

  const movies = allMovies.length ? allMovies : (Array.isArray(queries[0].data) ? queries[0].data : []);
  const music = allMusic.length ? allMusic : (Array.isArray(queries[1].data) ? queries[1].data : []);
  const clips = allClips.length ? allClips : (Array.isArray(queries[2].data) ? queries[2].data : []);
  const albums = allAlbums.length ? allAlbums : (Array.isArray(queries[3].data) ? queries[3].data : []);
  const concerts = allConcerts.length ? allConcerts : (Array.isArray(queries[4].data) ? queries[4].data : []);
  const loading = queries.some((q) => q.isPending && q.fetchStatus === 'fetching');

  return useMemo(() => ({
    movie: channelOnly(movies, channelId),
    music: channelOnly(music, channelId),
    klip: channelOnly(clips, channelId),
    album: channelOnly(albums, channelId),
    konsert: channelOnly(concerts, channelId),
    loading,
  }), [channelId, movies, music, clips, albums, concerts, loading]);
}
