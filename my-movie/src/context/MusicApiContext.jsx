import { useHomeResources } from './HomeResourcesContext';
import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchAllMusic,
  fetchMusicById,
  fetchMusicSections,
  fetchMusicPageContent,
} from '../api/musicApi';
import { fetchAllAlbums, fetchAlbumById } from '../api/albumsApi';
import {
  fetchAllClips,
  fetchClipById,
  fetchClipSections,
} from '../api/clipsApi';
import {
  fetchAllConcerts,
  fetchConcertById,
  fetchConcertSections,
} from '../api/concertsApi';
import { fetchAllArtistMusicStories } from '../api/artistMusicStoriesApi';
import { fetchAllArtists, fetchArtistsByIds } from '../api/artistsApi';
import { fetchAllMusicShorts } from '../api/musicShortsApi';
import { fetchAllMusicBanners } from '../api/musicBannersApi';
import { resolveMusicShortsCatalog } from '../utils/resolveMusicShortsCatalog';
import { hasArtistId } from '../pageMusic/useArtistCycle';

const MusicApiContext = createContext(null);

export const MusicApiProvider = ({ children }) => {
  const queryClient = useQueryClient();
  const resources = useHomeResources();
  const enabled = !(resources?.onDemand ?? resources?.home) || resources.keys.includes('musicCatalog');
  const artistRegistryRef = useRef(new Map());
  const artistPendingRef = useRef(new Set());
  const [artistRegistryVersion, setArtistRegistryTick] = useState(0);

  const registerArtists = useCallback((list = []) => {
    if (!Array.isArray(list) || !list.length) return;
    let added = false;
    for (const artist of list) {
      const id = artist?.id != null ? String(artist.id).trim() : '';
      if (!id || !artist?.name) continue;
      if (!artistRegistryRef.current.has(id)) {
        artistRegistryRef.current.set(id, artist);
        added = true;
      }
    }
    if (added) setArtistRegistryTick((t) => t + 1);
  }, []);

  const ensureArtists = useCallback(async (ids = []) => {
    const missing = [...new Set(
      (ids || [])
        .map((id) => String(id ?? '').trim())
        .filter((id) => id && !artistRegistryRef.current.has(id) && !artistPendingRef.current.has(id))
    )];
    if (!missing.length) return;
    missing.forEach((id) => artistPendingRef.current.add(id));
    try {
      const fetched = await fetchArtistsByIds(missing);
      registerArtists(fetched);
    } catch {
      /* ignore */
    } finally {
      missing.forEach((id) => artistPendingRef.current.delete(id));
    }
  }, [registerArtists]);

  const homeMetaEnabled = enabled || Boolean(resources?.keys.includes('musicHomeMeta'));

  const musicQuery = useQuery({
    enabled: enabled || Boolean(resources?.keys.includes('music')),
    queryKey: ['music'],
    queryFn: fetchAllMusic,
    staleTime: 60_000,
    retry: 1,
  });

  const albumsQuery = useQuery({
    enabled: enabled || Boolean(resources?.keys.includes('albums')),
    queryKey: ['albums'],
    queryFn: fetchAllAlbums,
    staleTime: 60_000,
    retry: 1,
  });

  const clipsQuery = useQuery({
    enabled: enabled || Boolean(resources?.keys.includes('clips')),
    queryKey: ['clips'],
    queryFn: fetchAllClips,
    staleTime: 60_000,
    retry: 1,
  });

  const concertsQuery = useQuery({
    enabled: enabled || Boolean(resources?.keys.includes('concerts')),
    queryKey: ['concerts'],
    queryFn: fetchAllConcerts,
    staleTime: 60_000,
    retry: 1,
  });

  const artistMusicStoriesQuery = useQuery({
    enabled: enabled && (resources?.musicArtistDetail === true || !resources?.isolatedRoute),
    queryKey: ['artist-music-stories'],
    queryFn: fetchAllArtistMusicStories,
    staleTime: 60_000,
    retry: 1,
  });

  const artistsQuery = useQuery({
    enabled: enabled || Boolean(resources?.keys.includes('artists')),
    queryKey: ['artists'],
    queryFn: fetchAllArtists,
    staleTime: 60_000,
    retry: 1,
  });
  const musicShortsQuery = useQuery({
    enabled: enabled || Boolean(resources?.keys.includes('musicShorts')),
    queryKey: ['music-shorts'],
    queryFn: fetchAllMusicShorts,
    staleTime: 60_000,
    retry: 1,
  });
  const musicBannersQuery = useQuery({
    enabled: homeMetaEnabled,
    queryKey: ['music-banners'],
    queryFn: fetchAllMusicBanners,
    staleTime: 60_000,
    retry: 1,
  });

  const sectionsQuery = useQuery({
    enabled: homeMetaEnabled,
    queryKey: ['music-sections'],
    queryFn: fetchMusicSections,
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const clipSectionsQuery = useQuery({
    enabled: homeMetaEnabled,
    queryKey: ['clip-sections'],
    queryFn: fetchClipSections,
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const concertSectionsQuery = useQuery({
    enabled: homeMetaEnabled,
    queryKey: ['concert-sections'],
    queryFn: fetchConcertSections,
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const pageContentQuery = useQuery({
    enabled: homeMetaEnabled,
    queryKey: ['music-page-content'],
    queryFn: fetchMusicPageContent,
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const allMusic = useMemo(
    () => (Array.isArray(musicQuery.data) ? musicQuery.data : []),
    [musicQuery.data]
  );
  const allAlbums = useMemo(
    () => (Array.isArray(albumsQuery.data) ? albumsQuery.data : []),
    [albumsQuery.data]
  );
  const allClips = useMemo(
    () => (Array.isArray(clipsQuery.data) ? clipsQuery.data : []),
    [clipsQuery.data]
  );
  const allConcerts = useMemo(
    () => (Array.isArray(concertsQuery.data) ? concertsQuery.data : []),
    [concertsQuery.data]
  );
  const allArtistMusicStories = useMemo(
    () => (Array.isArray(artistMusicStoriesQuery.data) ? artistMusicStoriesQuery.data : []),
    [artistMusicStoriesQuery.data]
  );
  const allArtists = useMemo(
    () => (Array.isArray(artistsQuery.data) ? artistsQuery.data : []),
    [artistsQuery.data]
  );
  const allMusicShorts = useMemo(
    () => (Array.isArray(musicShortsQuery.data) ? musicShortsQuery.data : []),
    [musicShortsQuery.data]
  );
  const musicShortsCatalog = useMemo(
    () =>
      resolveMusicShortsCatalog(allMusicShorts, allMusic, allClips, allConcerts, allArtists),
    [allMusicShorts, allMusic, allClips, allConcerts, allArtists]
  );
  const allMusicBanners = useMemo(
    () => (Array.isArray(musicBannersQuery.data) ? musicBannersQuery.data : []),
    [musicBannersQuery.data]
  );
  const sections = useMemo(
    () => (Array.isArray(sectionsQuery.data) ? sectionsQuery.data : []),
    [sectionsQuery.data]
  );
  const clipSections = useMemo(
    () => (Array.isArray(clipSectionsQuery.data) ? clipSectionsQuery.data : []),
    [clipSectionsQuery.data]
  );
  const concertSections = useMemo(
    () => (Array.isArray(concertSectionsQuery.data) ? concertSectionsQuery.data : []),
    [concertSectionsQuery.data]
  );
  const pageContent = useMemo(
    () => (Array.isArray(pageContentQuery.data) ? pageContentQuery.data : []),
    [pageContentQuery.data]
  );

  /** Birinchi muvaffaqiyatli/error javobgacha — refreshda skeleton ushlab turadi */
  const isAwaiting = (q) => !q.isSuccess && !q.isError && q.fetchStatus !== 'idle';

  const loading =
    isAwaiting(musicQuery) ||
    isAwaiting(albumsQuery) ||
    isAwaiting(clipsQuery) ||
    isAwaiting(concertsQuery) ||
    isAwaiting(artistMusicStoriesQuery) ||
    isAwaiting(artistsQuery) ||
    isAwaiting(musicShortsQuery) ||
    isAwaiting(musicBannersQuery) ||
    isAwaiting(sectionsQuery) ||
    isAwaiting(clipSectionsQuery) ||
    isAwaiting(concertSectionsQuery) ||
    isAwaiting(pageContentQuery);
  const musicShortsLoading = isAwaiting(musicShortsQuery);
  const musicShortsResolved = musicShortsQuery.isSuccess || musicShortsQuery.isError;
  const musicBannersLoading = isAwaiting(musicBannersQuery);
  const musicLoading = isAwaiting(musicQuery);
  const albumsLoading = isAwaiting(albumsQuery);
  const clipsLoading = isAwaiting(clipsQuery);
  const concertsLoading = isAwaiting(concertsQuery);
  const artistsLoading = isAwaiting(artistsQuery);
  const artistMusicStoriesLoading = isAwaiting(artistMusicStoriesQuery);
  const sectionsLoading = isAwaiting(sectionsQuery);
  const clipSectionsLoading = isAwaiting(clipSectionsQuery);
  const concertSectionsLoading = isAwaiting(concertSectionsQuery);
  const pageContentLoading = isAwaiting(pageContentQuery);
  const error =
    musicQuery.error?.message ||
    albumsQuery.error?.message ||
    clipsQuery.error?.message ||
    concertsQuery.error?.message ||
    artistMusicStoriesQuery.error?.message ||
    artistsQuery.error?.message ||
    musicShortsQuery.error?.message ||
    musicBannersQuery.error?.message ||
    sectionsQuery.error?.message ||
    clipSectionsQuery.error?.message ||
    concertSectionsQuery.error?.message ||
    pageContentQuery.error?.message ||
    null;

  const value = useMemo(() => ({
    allMusic,
    allAlbums,
    allClips,
    allConcerts,
    allArtistMusicStories,
    allArtists,
    allMusicShorts,
    musicShortsCatalog,
    allMusicBanners,
    sections,
    clipSections,
    concertSections,
    pageContent,
    loading,
    musicShortsLoading,
    musicShortsResolved,
    musicBannersLoading,
    musicLoading,
    albumsLoading,
    clipsLoading,
    concertsLoading,
    artistsLoading,
    musicShortsResolved,
    artistMusicStoriesLoading,
    sectionsLoading,
    clipSectionsLoading,
    concertSectionsLoading,
    pageContentLoading,
    error,
    getMusicByCategory: (categoryNameMusic) =>
      allMusic.filter((item) => item.categoryNameMusic === categoryNameMusic),
    getAlbumsByCategory: (categoryNameMusic) =>
      allAlbums.filter((item) => item.categoryNameMusic === categoryNameMusic),
    getClipsByCategory: (categoryNameMusic) =>
      allClips.filter((item) => item.categoryNameMusic === categoryNameMusic),
    getConcertsByCategory: (categoryNameMusic) =>
      allConcerts.filter((item) => item.categoryNameMusic === categoryNameMusic),
    getSectionItems: (section) => {
      if (!section?.categoryNameMusic) return [];
      if (section.wishlistType === 'album') {
        return allAlbums.filter((item) => item.categoryNameMusic === section.categoryNameMusic);
      }
      if (section.wishlistType === 'klip') {
        return allClips.filter((item) => item.categoryNameMusic === section.categoryNameMusic);
      }
      if (section.wishlistType === 'konsert') {
        return allConcerts.filter((item) => item.categoryNameMusic === section.categoryNameMusic);
      }
      return allMusic.filter((item) => item.categoryNameMusic === section.categoryNameMusic);
    },
    getMusicByArtist: (artistId) =>
      allMusic.filter((item) => hasArtistId(item.artistId, artistId)),
    getAlbumsByArtist: (artistId) =>
      allAlbums.filter((item) => hasArtistId(item.artistId, artistId)),
    getClipsByArtist: (artistId) =>
      allClips.filter((item) => hasArtistId(item.artistId, artistId)),
    getConcertsByArtist: (artistId) =>
      allConcerts.filter((item) => hasArtistId(item.artistId, artistId)),
    getArtistMusicStoriesByArtist: (artistId) =>
      allArtistMusicStories.filter((item) => item.artistId === artistId),
    getMusicShortsByArtist: (artistId) =>
      musicShortsCatalog.filter((item) => hasArtistId(item.artistId, artistId)),
    getArtistById: (id) => {
      const key = String(id ?? '');
      return allArtists.find((item) => String(item.id) === key) || artistRegistryRef.current.get(key) || null;
    },
    getRegisteredArtists: () => [...artistRegistryRef.current.values()],
    artistRegistryVersion,
    registerArtists,
    ensureArtists,
    getMusicShortByIdLocal: (id) =>
      musicShortsCatalog.find((item) => String(item.id) === String(id)) || null,
    getSectionById: (id) => sections.find((s) => s.id === id) || null,
    getClipSectionById: (id) => clipSections.find((s) => s.id === id) || null,
    getConcertSectionById: (id) => concertSections.find((s) => s.id === id) || null,
    getMusicByIdLocal: (id) =>
      allMusic.find((item) => String(item.id) === String(id)) || null,
    getAlbumByIdLocal: (id) =>
      allAlbums.find((item) => String(item.id) === String(id)) || null,
    getClipByIdLocal: (id) =>
      allClips.find((item) => String(item.id) === String(id)) || null,
    getConcertByIdLocal: (id) =>
      allConcerts.find((item) => String(item.id) === String(id)) || null,
    refreshMusic: async () => {
      const music = await queryClient.fetchQuery({
        queryKey: ['music'],
        queryFn: fetchAllMusic,
      });
      return music;
    },
    refreshAlbums: async () => {
      const albums = await queryClient.fetchQuery({
        queryKey: ['albums'],
        queryFn: fetchAllAlbums,
      });
      return albums;
    },
    refreshClips: async () => {
      const clips = await queryClient.fetchQuery({
        queryKey: ['clips'],
        queryFn: fetchAllClips,
      });
      return clips;
    },
    refreshConcerts: async () => {
      const concerts = await queryClient.fetchQuery({
        queryKey: ['concerts'],
        queryFn: fetchAllConcerts,
      });
      return concerts;
    },
    refreshArtistMusicStories: async () => {
      const stories = await queryClient.fetchQuery({
        queryKey: ['artist-music-stories'],
        queryFn: fetchAllArtistMusicStories,
      });
      return stories;
    },
    refreshArtists: async () => {
      const artists = await queryClient.fetchQuery({
        queryKey: ['artists'],
        queryFn: fetchAllArtists,
      });
      return artists;
    },
    refreshMusicShorts: async () => {
      const shorts = await queryClient.fetchQuery({
        queryKey: ['music-shorts'],
        queryFn: fetchAllMusicShorts,
      });
      return shorts;
    },
    refreshMusicBanners: async () => {
      const banners = await queryClient.fetchQuery({
        queryKey: ['music-banners'],
        queryFn: fetchAllMusicBanners,
      });
      return banners;
    },
    fetchMusicByIdRemote: fetchMusicById,
    fetchAlbumByIdRemote: fetchAlbumById,
    fetchClipByIdRemote: fetchClipById,
    fetchConcertByIdRemote: fetchConcertById,
  }), [
    allMusic,
    allAlbums,
    allClips,
    allConcerts,
    allArtistMusicStories,
    allArtists,
    allMusicShorts,
    musicShortsCatalog,
    allMusicBanners,
    sections,
    clipSections,
    concertSections,
    pageContent,
    loading,
    musicShortsLoading,
    musicShortsResolved,
    musicBannersLoading,
    musicLoading,
    albumsLoading,
    clipsLoading,
    concertsLoading,
    artistsLoading,
    musicShortsResolved,
    artistMusicStoriesLoading,
    sectionsLoading,
    clipSectionsLoading,
    concertSectionsLoading,
    pageContentLoading,
    error,
    queryClient,
    registerArtists,
    ensureArtists,
    artistRegistryVersion,
  ]);

  return (
    <MusicApiContext.Provider value={value}>
      {children}
    </MusicApiContext.Provider>
  );
};

export const useOptionalMusicApi = () => useContext(MusicApiContext);

export const useMusicApi = () => {
  const ctx = useContext(MusicApiContext);
  if (!ctx) {
    throw new Error('useMusicApi must be used within MusicApiProvider');
  }
  return ctx;
};

export default MusicApiContext;
