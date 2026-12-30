import React, { createContext, useContext, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchAllMovies, fetchMovieFilterMetadata, fetchMovieById, fetchMovieSections, fetchHomeContent } from '../api/moviesApi';
import { fetchAllBanners } from '../api/bannersApi';
import { fetchAllGenres } from '../api/genresApi';
import { fetchAllCategories } from '../api/categoriesApi';
import { fetchAllAds } from '../api/adsApi';
import { fetchAllShorts } from '../api/shortsApi';
import { fetchSiteLinks } from '../api/siteLinksApi';
import { fetchAllVideoBanners, fetchVideoBannersByType } from '../api/videoBannersApi';
import { resolveShortsWithMovies } from '../utils/resolveShortsWithMovies';
import { useHomeResources } from './HomeResourcesContext';

const MoviesApiContext = createContext(null);
const MOVIE_SECTIONS_LAYOUT_KEY = 'violet_movie_sections_layout_v1';
const HOME_CONTENT_LAYOUT_KEY = 'violet_home_content_layout_v1';

const readLayoutSnapshot = (storageKey) => {
  if (typeof window === 'undefined') return undefined;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : undefined;
  } catch {
    return undefined;
  }
};

const writeLayoutSnapshot = (storageKey, list) => {
  if (typeof window === 'undefined' || !Array.isArray(list)) return;
  try {
    if (list.length === 0) {
      window.localStorage.removeItem(storageKey);
    } else {
      window.localStorage.setItem(storageKey, JSON.stringify(list));
    }
  } catch {
    /* ignore quota errors */
  }
};

export const MoviesApiProvider = ({ children }) => {
  const queryClient = useQueryClient();
  const resources = useHomeResources();
  const home = resources?.home === true;
  const wants = (key) => resources?.keys.includes(key);
  const onDemand = resources?.onDemand ?? home;
  const movieDetail = resources?.movieDetail === true || resources?.similarPage === true;
  const pagedMoviePage = resources?.pagedMoviePage === true;
  const trendingPage = resources?.trendingPage === true;
  const isolatedRoute = resources?.isolatedRoute === true;
  const musicHome = resources?.musicHome === true;
  const fullCatalog = !onDemand || wants('movieCatalog');
  const useFilterMetadata = pagedMoviePage && !trendingPage && !fullCatalog;
  const homeRequest = (run) => run();
  const moviesQuery = useQuery({
    queryKey: useFilterMetadata ? ['movie-filter-metadata'] : ['movies'],
    queryFn: ({ signal }) => homeRequest(
      () => useFilterMetadata ? fetchMovieFilterMetadata() : fetchAllMovies(),
      signal, 2
    ),
    enabled: useFilterMetadata || fullCatalog,
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const sectionsQuery = useQuery({
    queryKey: ['movie-sections'],
    enabled: !movieDetail && !isolatedRoute,
    placeholderData: () => readLayoutSnapshot(MOVIE_SECTIONS_LAYOUT_KEY),
    queryFn: async ({ signal }) => {
      const list = await homeRequest(() => fetchMovieSections({ signal }), signal, -3);
      writeLayoutSnapshot(MOVIE_SECTIONS_LAYOUT_KEY, list);
      return list;
    },
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const homeContentQuery = useQuery({
    queryKey: ['home-content'],
    enabled: !movieDetail && !pagedMoviePage && !isolatedRoute,
    placeholderData: () => readLayoutSnapshot(HOME_CONTENT_LAYOUT_KEY),
    queryFn: async ({ signal }) => {
      const list = await homeRequest(() => fetchHomeContent({ signal }), signal, -3);
      writeLayoutSnapshot(HOME_CONTENT_LAYOUT_KEY, list);
      return list;
    },
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const bannersQuery = useQuery({
    queryKey: ['banners'],
    enabled: !movieDetail && !pagedMoviePage && !isolatedRoute,
    queryFn: ({ signal }) => homeRequest(() => fetchAllBanners({ signal }), signal, -5),
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const genresQuery = useQuery({
    queryKey: ['genres'],
    enabled: !onDemand || pagedMoviePage || wants('movieCatalog') || wants('genres'),
    queryFn: fetchAllGenres,
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    enabled: !movieDetail && !isolatedRoute,
    queryFn: ({ signal }) => homeRequest(() => fetchAllCategories({ signal }), signal, -4),
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const adsQuery = useQuery({
    queryKey: ['ads'],
    enabled: !onDemand || wants('ads'),
    queryFn: ({ signal }) => homeRequest(() => fetchAllAds({ signal }), signal, 2),
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const shortsQuery = useQuery({
    queryKey: ['shorts'],
    enabled: !onDemand || wants('shorts'),
    queryFn: ({ signal }) => homeRequest(() => fetchAllShorts({ signal }), signal, 2),
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const siteLinksQuery = useQuery({
    queryKey: ['site-links'],
    enabled: !onDemand || wants('siteLinks'),
    queryFn: ({ signal }) => homeRequest(() => fetchSiteLinks({ signal }), signal, 2),
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const videoBannersQuery = useQuery({
    queryKey: home ? ['video-banners', 'movie'] : musicHome ? ['video-banners', 'music'] : ['video-banners'],
    enabled: !onDemand || wants('videoBanners'),
    queryFn: ({ signal }) => homeRequest(
      home ? () => fetchVideoBannersByType('movie', { signal })
        : musicHome ? () => fetchVideoBannersByType('music', { signal }) : fetchAllVideoBanners, signal, 1
    ),
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const allMovies = useMemo(
    () => (Array.isArray(moviesQuery.data) ? moviesQuery.data : []),
    [moviesQuery.data]
  );
  const sections = useMemo(
    () => (Array.isArray(sectionsQuery.data) ? sectionsQuery.data : []),
    [sectionsQuery.data]
  );
  const homeContent = useMemo(
    () => (Array.isArray(homeContentQuery.data) ? homeContentQuery.data : []),
    [homeContentQuery.data]
  );
  const allBanners = useMemo(
    () => (Array.isArray(bannersQuery.data) ? bannersQuery.data : []),
    [bannersQuery.data]
  );
  const allGenres = useMemo(
    () => (Array.isArray(genresQuery.data) ? genresQuery.data : []),
    [genresQuery.data]
  );
  const allCategories = useMemo(
    () => (Array.isArray(categoriesQuery.data) ? categoriesQuery.data : []),
    [categoriesQuery.data]
  );
  const allAds = useMemo(
    () => (Array.isArray(adsQuery.data) ? adsQuery.data : []),
    [adsQuery.data]
  );
  const allShortsVideos = useMemo(
    () => (Array.isArray(shortsQuery.data) ? shortsQuery.data : []),
    [shortsQuery.data]
  );
  const movieShortsCatalog = useMemo(
    () => resolveShortsWithMovies(allShortsVideos, allMovies),
    [allShortsVideos, allMovies]
  );
  const siteLinks = useMemo(
    () =>
      siteLinksQuery.data && typeof siteLinksQuery.data === 'object'
        ? siteLinksQuery.data
        : { id: 'site', contact: {}, socialLinks: {}, appStoreLinks: {} },
    [siteLinksQuery.data]
  );
  const contactData = useMemo(() => siteLinks.contact || {}, [siteLinks]);
  const socialLinks = useMemo(() => siteLinks.socialLinks || {}, [siteLinks]);
  const appStoreLinks = useMemo(() => siteLinks.appStoreLinks || {}, [siteLinks]);
  const allVideoBanners = useMemo(
    () => (Array.isArray(videoBannersQuery.data) ? videoBannersQuery.data : []),
    [videoBannersQuery.data]
  );
  const isAwaiting = (query) => query.isPending && query.fetchStatus !== 'idle';
  const loading =
    [moviesQuery, sectionsQuery, homeContentQuery, bannersQuery, genresQuery,
      categoriesQuery, adsQuery, shortsQuery, siteLinksQuery, videoBannersQuery].some(isAwaiting);
  const bannersLoading = isAwaiting(bannersQuery);
  const moviesLoading =
    ((useFilterMetadata || fullCatalog) && isAwaiting(moviesQuery)) ||
    (!movieDetail && !isolatedRoute && (isAwaiting(sectionsQuery) || (!pagedMoviePage && isAwaiting(homeContentQuery))));
  const categoriesLoading = isAwaiting(categoriesQuery);
  const categoriesPending = categoriesQuery.isPending;
  const categoriesError = categoriesQuery.error;
  const shortsLoading = isAwaiting(shortsQuery);
  const videoBannersLoading = isAwaiting(videoBannersQuery);
  const genresLoading = isAwaiting(genresQuery);
  const adsLoading = isAwaiting(adsQuery);
  const error =
    moviesQuery.error?.message ||
    sectionsQuery.error?.message ||
    homeContentQuery.error?.message ||
    bannersQuery.error?.message ||
    genresQuery.error?.message ||
    categoriesQuery.error?.message ||
    adsQuery.error?.message ||
    shortsQuery.error?.message ||
    siteLinksQuery.error?.message ||
    videoBannersQuery.error?.message ||
    null;

  const value = useMemo(() => ({
    allMovies,
    sections,
    homeContent,
    allBanners,
    allGenres,
    allCategories,
    allAds,
    allShortsVideos,
    movieShortsCatalog,
    siteLinks,
    contactData,
    socialLinks,
    appStoreLinks,
    allVideoBanners,
    loading,
    bannersLoading,
    moviesLoading,
    categoriesLoading,
    categoriesPending,
    categoriesError,
    shortsLoading,
    videoBannersLoading,
    genresLoading,
    error,
    getMoviesByCategory: (categoryName) => allMovies.filter((m) => m.categoryName === categoryName),
    getBannersByLang: (lang) => allBanners.filter((b) => b.lang === lang),
    getVideoBannersByType: (type) =>
      type ? allVideoBanners.filter((b) => b.type === type) : allVideoBanners,
    getGenreById: (id) => allGenres.find((g) => g.id === id) || null,
    getCategoryById: (id) => allCategories.find((c) => String(c.id) === String(id)) || null,
    adsLoading,
    getActiveAd: () => allAds.find((ad) => ad.isActive) || allAds[0] || null,
    getShortByIdLocal: (id) =>
      movieShortsCatalog.find((s) => String(s.id) === String(id)) || null,
    getSectionById: (id) => sections.find((s) => s.id === id) || null,
    getMovieByIdLocal: (id) => allMovies.find((m) => String(m.id) === String(id)) || null,
    refreshMovies: async () => {
      const movies = await queryClient.fetchQuery({
        queryKey: ['movies'],
        queryFn: fetchAllMovies,
      });
      return movies;
    },
    refreshBanners: async () => {
      const banners = await queryClient.fetchQuery({
        queryKey: ['banners'],
        queryFn: fetchAllBanners,
      });
      return banners;
    },
    refreshGenres: async () => {
      const genres = await queryClient.fetchQuery({
        queryKey: ['genres'],
        queryFn: fetchAllGenres,
      });
      return genres;
    },
    refreshCategories: async () => {
      const categories = await queryClient.fetchQuery({
        queryKey: ['categories'],
        queryFn: fetchAllCategories,
      });
      return categories;
    },
    refreshAds: async () => {
      const ads = await queryClient.fetchQuery({
        queryKey: ['ads'],
        queryFn: fetchAllAds,
      });
      return ads;
    },
    refreshShorts: async () => {
      const shorts = await queryClient.fetchQuery({
        queryKey: ['shorts'],
        queryFn: fetchAllShorts,
      });
      return shorts;
    },
    refreshSiteLinks: async () => {
      const links = await queryClient.fetchQuery({
        queryKey: ['site-links'],
        queryFn: fetchSiteLinks,
      });
      return links;
    },
    refreshVideoBanners: async () => {
      const videoBanners = await queryClient.fetchQuery({
        queryKey: ['video-banners'],
        queryFn: fetchAllVideoBanners,
      });
      return videoBanners;
    },
    fetchMovieByIdRemote: fetchMovieById,
  }), [
    allMovies,
    sections,
    homeContent,
    allBanners,
    allGenres,
    allCategories,
    allAds,
    allShortsVideos,
    movieShortsCatalog,
    siteLinks,
    contactData,
    socialLinks,
    appStoreLinks,
    allVideoBanners,
    loading,
    bannersLoading,
    moviesLoading,
    categoriesLoading,
    categoriesPending,
    categoriesError,
    shortsLoading,
    videoBannersLoading,
    genresLoading,
    adsLoading,
    error,
    queryClient,
  ]);

  return (
    <MoviesApiContext.Provider value={value}>
      {children}
    </MoviesApiContext.Provider>
  );
};

export const useMoviesApi = () => {
  const ctx = useContext(MoviesApiContext);
  if (!ctx) {
    throw new Error('useMoviesApi must be used within MoviesApiProvider');
  }
  return ctx;
};

export default MoviesApiContext;
