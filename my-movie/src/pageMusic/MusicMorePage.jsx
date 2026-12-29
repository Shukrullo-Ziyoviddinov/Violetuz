import React, { useCallback, useState, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useContentLanguage } from '../context/ContentLanguageContext';
import { useWishlist } from '../context/WishlistContext';
import { useMusicApi } from '../context/MusicApiContext';
import { useVisibleScreen } from '../paged-list/useVisibleCount';
import { useLoadMoreTrigger } from '../paged-list/useLoadMoreTrigger';
import { wishlistTypeToContentType } from '../api/musicRecommendationsApi';
import { usePagedMusicHomeFeed } from '../hooks/useMusicHomeFeed';
import { usePagedList } from '../paged-list/usePagedList';
import { fetchPagedMusic } from '../api/musicApi';
import { fetchPagedAlbums } from '../api/albumsApi';
import { fetchPagedClips } from '../api/clipsApi';
import { fetchPagedConcerts } from '../api/concertsApi';
import { fetchPagedArtists, fetchArtistsByIds } from '../api/artistsApi';
import {
  usePagedMusicCategory,
  usePagedMusicEndpoint,
} from '../hooks/usePagedMusicSections';
import { useRecentlyUploadedMusic } from '../hooks/useRecentlyUploadedMusic';
import MusicFilter from '../Music/MusicFilter/MusicFilter';
import SkeletonLoader from '../components/SkeletonLoader/SkeletonLoader';
import { useImageReady } from '../utils/useImageReady';
import { artistIdsOf } from './useArtistCycle';
import '../Music/MusicFilter/MusicFilter.css';
import './MusicMorePage.css';

const formatArtistNames = (artistId, getArtistById) => {
  const ids = artistIdsOf(artistId);
  if (!ids.length) return '';
  return ids
    .map((id) => {
      const artist = typeof getArtistById === 'function' ? getArtistById(id) : null;
      const name = typeof artist?.name === 'string' ? artist.name.trim() : '';
      return name || id;
    })
    .join(' & ');
};

const ensureArray = (arr) => (Array.isArray(arr) ? arr : []);
const SKELETON_COUNT = 12;

const getItemDetailPath = (item) => {
  const type = item?.type || 'music';
  if (type === 'musicAlbom' || type === 'album') return `/music/album/${item.id}`;
  if (type === 'klip' || type === 'konsert') return `/music/video/${item.id}`;
  return `/music/${item.id}`;
};

const getItemWishlistType = (item) => {
  const type = item?.type || 'music';
  if (type === 'musicAlbom' || type === 'album') return 'album';
  if (type === 'klip') return 'klip';
  if (type === 'konsert') return 'konsert';
  return 'music';
};

/**
 * Universal bo'lim konfiguratsiyasi.
 * Musiqa/albom/klip/konsert: categoryNameMusic orqali API dan.
 */
const SECTIONS = {
  songs: {
    categoryNameMusic: '__all__',
    titleKey: 'music.searchTypeMusic',
    titleDefault: 'Musiqa',
    wishlistType: 'music',
    getDetailPath: (id) => `/music/${id}`,
    isAggregate: true,
  },
  albums: {
    categoryNameMusic: '__all_albums__',
    titleKey: 'music.searchTypeAlbum',
    titleDefault: 'Albom',
    wishlistType: 'album',
    getDetailPath: (id) => `/music/album/${id}`,
    isAggregate: true,
  },
  clips: {
    categoryNameMusic: '__all_clips__',
    titleKey: 'music.searchTypeClip',
    titleDefault: 'Klip',
    wishlistType: 'klip',
    getDetailPath: (id) => `/music/video/${id}`,
    isClips: true,
    isAggregate: true,
  },
  concerts: {
    categoryNameMusic: '__all_concerts__',
    titleKey: 'music.searchTypeConcert',
    titleDefault: 'Konsert',
    wishlistType: 'konsert',
    getDetailPath: (id) => `/music/video/${id}`,
    isClips: true,
    isAggregate: true,
  },
  trend: {
    categoryNameMusic: 'trendMusicData',
    titleKey: 'music.trendMusic',
    titleDefault: 'Trend Musiqa',
    wishlistType: 'music',
    getDetailPath: (id) => `/music/${id}`,
  },
  'hozir-trendda': {
    titleKey: 'music.hozirTrendda',
    titleDefault: 'Hozir trendda',
    wishlistType: 'music',
    getDetailPath: (id) => `/music/${id}`,
    isMostListened: true,
  },
  'yangi-yuklanganlar': {
    titleKey: 'music.yangiYuklanganlar',
    titleDefault: 'Yangi yuklanganlar',
    wishlistType: 'music',
    getDetailPath: (id) => `/music/${id}`,
    isRecentlyUploaded: true,
  },
  'top-albums': {
    categoryNameMusic: 'TopAlbums',
    titleKey: 'music.topAlbums',
    titleDefault: "Top Albomlar",
    wishlistType: 'album',
    getDetailPath: (id) => `/music/album/${id}`,
  },
  'music-drops': {
    categoryNameMusic: 'musicDropsData',
    titleKey: 'music.musicDrops',
    titleDefault: 'Music Drops',
    wishlistType: 'album',
    getDetailPath: (id) => `/music/album/${id}`,
  },
  'discover-music': {
    categoryNameMusic: 'discoverMusicData',
    titleKey: 'music.discoverMusic',
    titleDefault: 'Discover Music',
    wishlistType: 'music',
    getDetailPath: (id) => `/music/${id}`,
  },
  'music-library': {
    categoryNameMusic: 'musicLibraryData',
    titleKey: 'music.musicLibrary',
    titleDefault: 'Music Library',
    wishlistType: 'music',
    getDetailPath: (id) => `/music/${id}`,
  },
  'music-hub': {
    categoryNameMusic: 'musicHubData',
    titleKey: 'music.musicHub',
    titleDefault: 'Music Hub',
    wishlistType: 'music',
    getDetailPath: (id) => `/music/${id}`,
  },
  'bass-music': {
    categoryNameMusic: 'bassMusicData',
    titleKey: 'music.bassMusic',
    titleDefault: 'Bass music',
    wishlistType: 'music',
    getDetailPath: (id) => `/music/${id}`,
  },
  'top-nasheeds': {
    categoryNameMusic: 'topNasheedsData',
    titleKey: 'music.topNasheeds',
    titleDefault: 'Top Nashidalar',
    wishlistType: 'music',
    getDetailPath: (id) => `/music/${id}`,
  },
  artists: {
    titleKey: 'music.searchTypeArtist',
    titleDefault: 'Artistlar',
    wishlistType: 'artist',
    getDetailPath: (id) => `/music/artist/${id}`,
    isArtist: true,
    isAllArtists: true,
  },
  'sevgi-va-musiqa': {
    categoryNameMusic: 'sevgiVaMusiqaData',
    titleKey: 'music.sevgiVaMusiqa',
    titleDefault: 'Sevgi va musiqa',
    moreTo: '/music/more/sevgi-va-musiqa',
    wishlistType: 'album',
    getDetailPath: (id) => `/music/album/${id}`,
  },
  'hit-collections': {
    categoryNameMusic: 'hitCollectionsData',
    titleKey: 'music.hitCollections',
    titleDefault: "Mashhur to'plamlar",
    wishlistType: 'album',
    getDetailPath: (id) => `/music/album/${id}`,
  },
  'popular-albums': {
    titleKey: 'music.mashhurAlbomlar',
    titleDefault: 'Mashhur Albomlar',
    wishlistType: 'album',
    getDetailPath: (id) => `/music/album/${id}`,
    isPopularAlbums: true,
  },
  'popular-clips': {
    titleKey: 'music.mashhurKliplar',
    titleDefault: 'Mashhur kliplar',
    wishlistType: 'klip',
    getDetailPath: (id) => `/music/video/${id}`,
    isPopularClips: true,
    isClips: true,
  },
  'sizga-mos-musiqalar': {
    titleKey: 'music.forYouMusic',
    titleDefault: 'Siz uchun mos musiqalar',
    wishlistType: 'music',
    getDetailPath: (id) => `/music/${id}`,
    isMusicHomeFeed: true,
  },
  'trend-clips': {
    categoryNameMusic: 'trendClipsData',
    titleKey: 'music.trendClips',
    titleDefault: 'Trend Kliplar',
    wishlistType: 'klip',
    getDetailPath: (id) => `/music/video/${id}`,
    isClips: true,
  },
  'visual-beats': {
    categoryNameMusic: 'visualBeatsData',
    titleKey: 'music.visualBeats',
    titleDefault: 'Visual Beats',
    wishlistType: 'klip',
    getDetailPath: (id) => `/music/video/${id}`,
    isClips: true,
  },
  'sevgi-va-ichq': {
    categoryNameMusic: 'loveAndDesireData',
    titleKey: 'music.sevgiVaIchq',
    titleDefault: 'Sevgi va ichq',
    wishlistType: 'klip',
    getDetailPath: (id) => `/music/video/${id}`,
    isClips: true,
  },
  'trend-videos': {
    categoryNameMusic: 'trendVideosData',
    titleKey: 'music.trendVideos',
    titleDefault: 'Trenddagi kliplar',
    wishlistType: 'klip',
    getDetailPath: (id) => `/music/video/${id}`,
    isClips: true,
  },
  'sahnadagi-ijod': {
    categoryNameMusic: 'stageCreationData',
    titleKey: 'music.sahnadagiIjod',
    titleDefault: 'Sahnadagi ijod',
    wishlistType: 'klip',
    getDetailPath: (id) => `/music/video/${id}`,
    isClips: true,
  },
  'live-stages': {
    categoryNameMusic: 'liveStagesData',
    titleKey: 'music.liveStages',
    titleDefault: 'Jonli sahnalar',
    wishlistType: 'konsert',
    getDetailPath: (id) => `/music/video/${id}`,
    isClips: true,
  },
  'jaxon-concerts': {
    categoryNameMusic: 'jaxonConcertsData',
    titleKey: 'music.jacksonConcerts',
    titleDefault: 'Jaxon konsertlari',
    wishlistType: 'konsert',
    getDetailPath: (id) => `/music/video/${id}`,
    isClips: true,
  },
  'stars-stage': {
    categoryNameMusic: 'starsStageData',
    titleKey: 'music.starsStage',
    titleDefault: 'Yulduzlar sahasi',
    wishlistType: 'konsert',
    getDetailPath: (id) => `/music/video/${id}`,
    isClips: true,
  },
};

const MusicMoreItemSkeleton = ({ isArtist, itemRef }) => (
  <div ref={itemRef} className="music-more-page-item music-more-page-item--skeleton" aria-hidden="true">
    <div className="music-more-page-item-image-wrapper">
      <SkeletonLoader
        variant="music-more-page-image"
        className="music-more-page-item-image-skeleton"
      />
      {!isArtist && (
        <>
          <span
            className="music-more-page-item-wishlist-btn music-more-page-item-wishlist-btn--skeleton"
            aria-hidden="true"
          />
          <span
            className="music-more-page-item-play music-more-page-item-play--skeleton"
            aria-hidden="true"
          />
          <div className="music-more-page-item-info">
            <SkeletonLoader variant="music-more-page-item-title" />
            <SkeletonLoader variant="music-more-page-item-artist" />
          </div>
        </>
      )}
    </div>
    {isArtist && (
      <div className="music-more-page-item-info">
        <SkeletonLoader variant="music-more-page-item-title" />
      </div>
    )}
  </div>
);

const MusicMoreItem = ({
  item,
  isArtist,
  getTitle,
  getArtistDisplay,
  isInWishlist,
  resolveWishlistType,
  onCardClick,
  onWishlistClick,
  blockClick,
  itemRef,
}) => {
  const imgSrc = item.img || item.imgArtist || '/img/movie1.jpg';
  const { showSkeleton: showImgSkeleton, imgRef, onLoad, onError } = useImageReady(imgSrc);
  const wType = resolveWishlistType(item);
  const inWishlist = isInWishlist(item.id, wType);

  return (
    <div
      ref={itemRef}
      className={`music-more-page-item${showImgSkeleton ? ' music-more-page-item--loading' : ''}`}
      onClick={() => !blockClick && !showImgSkeleton && onCardClick(item)}
      aria-busy={showImgSkeleton || undefined}
    >
      <div className="music-more-page-item-image-wrapper">
        {showImgSkeleton && (
          <SkeletonLoader
            variant="music-more-page-image"
            className="music-more-page-item-image-skeleton"
          />
        )}
        {imgSrc && (
          <img
            ref={imgRef}
            src={imgSrc}
            alt={getTitle(item)}
            className={`music-more-page-item-image${
              showImgSkeleton ? ' music-more-page-item-image--loading' : ''
            }`}
            onLoad={onLoad}
            onError={onError}
          />
        )}
        {!isArtist && (
          <>
            {showImgSkeleton ? (
              <>
                <span
                  className="music-more-page-item-wishlist-btn music-more-page-item-wishlist-btn--skeleton"
                  aria-hidden="true"
                />
                <span
                  className="music-more-page-item-play music-more-page-item-play--skeleton"
                  aria-hidden="true"
                />
              </>
            ) : (
              <>
                <button
                  type="button"
                  className={`music-more-page-item-wishlist-btn ${inWishlist ? 'active' : ''}`}
                  onClick={(e) => onWishlistClick(e, item)}
                  aria-label="Sevimlilarga qo'shish"
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill={inWishlist ? 'currentColor' : 'none'}
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                  </svg>
                </button>
                <div className="music-more-page-item-play">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                    <polygon points="5 3 19 12 5 21" />
                  </svg>
                </div>
              </>
            )}
            <div className="music-more-page-item-info">
              {showImgSkeleton ? (
                <>
                  <SkeletonLoader variant="music-more-page-item-title" />
                  <SkeletonLoader variant="music-more-page-item-artist" />
                </>
              ) : (
                <>
                  <h3 className="music-more-page-item-title">{getTitle(item)}</h3>
                  <p className="music-more-page-item-artist">{getArtistDisplay(item)}</p>
                </>
              )}
            </div>
          </>
        )}
      </div>
      {isArtist && (
        <div className="music-more-page-item-info">
          {showImgSkeleton ? (
            <SkeletonLoader variant="music-more-page-item-title" />
          ) : (
            <h3 className="music-more-page-item-title">{getTitle(item)}</h3>
          )}
        </div>
      )}
    </div>
  );
};

const MusicMorePage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { section = 'trend' } = useParams();
  const [searchParams] = useSearchParams();
  const isForYouMusicPage = section === 'sizga-mos-musiqalar';
  const fromSearchForYou = isForYouMusicPage && searchParams.get('from') === 'search';
  const gridRef = useRef(null);
  const itemRef = useRef(null);
  const screenCountRef = useRef(SKELETON_COUNT);
  const getLimit = useCallback(
    () => Math.max(1, screenCountRef.current || SKELETON_COUNT),
    []
  );

  const pagedForYou = usePagedMusicHomeFeed({
    enabled: isForYouMusicPage,
    getLimit,
  });
  const { contentLang } = useContentLanguage();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const {
    allMusic,
    allAlbums,
    allClips,
    allConcerts,
    allArtists,
    getArtistById,
    registerArtists,
    musicLoading,
    albumsLoading,
    clipsLoading,
    concertsLoading,
    artistsLoading,
  } = useMusicApi();

  const config = SECTIONS[section] || SECTIONS.trend;
  const { items: recentUploaded, loading: recentLoading } = useRecentlyUploadedMusic({
    enabled: Boolean(config.isRecentlyUploaded),
    hydrate: true,
  });
  const {
    data: sectionData,
    categoryNameMusic,
    titleKey,
    titleDefault,
    wishlistType,
    getDetailPath,
    isAggregate,
  } = config;

  const isPopularRanked = Boolean(
    config.isPopularAlbums || config.isPopularClips || config.isMostListened
  );
  const popularEndpoint = config.isPopularClips
    ? 'popular-clips'
    : config.isMostListened
      ? 'most-listened'
      : 'popular-albums';
  const popularQueryKey = useMemo(
    () => [`music-${popularEndpoint}`],
    [popularEndpoint]
  );
  const pagedPopular = usePagedMusicEndpoint({
    queryKey: popularQueryKey,
    endpoint: popularEndpoint,
    enabled: isPopularRanked,
    totalLimit: 20,
    getLimit,
  });

  const recContentType = wishlistTypeToContentType(wishlistType);
  const isCategoryRecSection = Boolean(
    categoryNameMusic && !isAggregate && !isForYouMusicPage && !isPopularRanked && recContentType
  );
  const pagedCategory = usePagedMusicCategory({
    category: categoryNameMusic,
    contentType: recContentType,
    enabled: isCategoryRecSection,
    totalLimit: 120,
    getLimit,
  });

  const useCategoryFallback =
    isCategoryRecSection &&
    pagedCategory.hasLoaded &&
    !pagedCategory.hasMore &&
    pagedCategory.items.length === 0;

  const rawCatalogKind = useMemo(() => {
    if (config.isAllArtists) return 'artists';
    if (categoryNameMusic === '__all__') return 'all-music';
    if (categoryNameMusic === '__all_albums__') return 'all-albums';
    if (categoryNameMusic === '__all_clips__') return 'all-clips';
    if (categoryNameMusic === '__all_concerts__') return 'all-concerts';
    if (useCategoryFallback && categoryNameMusic) return `cat:${wishlistType || 'music'}:${categoryNameMusic}`;
    return null;
  }, [config.isAllArtists, categoryNameMusic, useCategoryFallback, wishlistType]);

  const pagedRawCatalog = usePagedList({
    queryKey: ['music-more-raw-catalog', rawCatalogKind],
    enabled: Boolean(rawCatalogKind && !isAggregate),
    staleTime: 5 * 60_000,
    getLimit,
    fetchPage: async ({ offset, limit, signal }) => {
      let page;
      if (rawCatalogKind === 'artists') {
        page = await fetchPagedArtists({ offset, limit, signal });
      } else if (rawCatalogKind === 'all-albums' || (useCategoryFallback && wishlistType === 'album')) {
        page = await fetchPagedAlbums({
          offset,
          limit,
          categoryNameMusic: useCategoryFallback ? categoryNameMusic : undefined,
          signal,
        });
      } else if (rawCatalogKind === 'all-clips' || (useCategoryFallback && wishlistType === 'klip')) {
        page = await fetchPagedClips({
          offset,
          limit,
          categoryNameMusic: useCategoryFallback ? categoryNameMusic : undefined,
          signal,
        });
      } else if (rawCatalogKind === 'all-concerts' || (useCategoryFallback && wishlistType === 'konsert')) {
        page = await fetchPagedConcerts({
          offset,
          limit,
          categoryNameMusic: useCategoryFallback ? categoryNameMusic : undefined,
          signal,
        });
      } else {
        page = await fetchPagedMusic({
          offset,
          limit,
          categoryNameMusic: useCategoryFallback ? categoryNameMusic : undefined,
          signal,
        });
      }
      if (registerArtists && rawCatalogKind !== 'artists' && Array.isArray(page?.items) && page.items.length) {
        const artistIds = [...new Set(
          page.items.flatMap((it) => (Array.isArray(it?.artistId) ? it.artistId : [it?.artistId]))
            .map((v) => String(v ?? '').trim())
            .filter(Boolean)
        )];
        if (artistIds.length) {
          fetchArtistsByIds(artistIds.slice(0, 100), signal).then(registerArtists).catch(() => {});
        }
      }
      return page;
    },
  });

  const isServerPagedActive = Boolean(
    isForYouMusicPage ||
    isPopularRanked ||
    (isCategoryRecSection && !useCategoryFallback) ||
    (Boolean(rawCatalogKind) && !isAggregate)
  );
  const activePaged = isForYouMusicPage
    ? pagedForYou
    : isPopularRanked
      ? pagedPopular
      : isCategoryRecSection && !useCategoryFallback
        ? pagedCategory
        : pagedRawCatalog;

  const catalogLoading = useMemo(() => {
    if (config.isMusicHomeFeed) {
      return !pagedForYou.hasLoaded && (pagedForYou.isLoading || (pagedForYou.items.length > 0 && !pagedForYou.items[0]?.card && Boolean(musicLoading)));
    }
    if (config.isMostListened) {
      return !pagedPopular.hasLoaded && (pagedPopular.isLoading || (pagedPopular.items.length > 0 && !pagedPopular.items[0]?.card && Boolean(musicLoading)));
    }
    if (config.isRecentlyUploaded) {
      return Boolean(recentLoading) || (recentUploaded.length > 0 && !recentUploaded[0]?.card && Boolean(musicLoading));
    }
    if (config.isPopularAlbums) {
      return !pagedPopular.hasLoaded && (pagedPopular.isLoading || (pagedPopular.items.length > 0 && !pagedPopular.items[0]?.card && Boolean(albumsLoading)));
    }
    if (config.isPopularClips) {
      return !pagedPopular.hasLoaded && (pagedPopular.isLoading || (pagedPopular.items.length > 0 && !pagedPopular.items[0]?.card && Boolean(clipsLoading)));
    }
    if (rawCatalogKind && !isAggregate) {
      return !pagedRawCatalog.hasLoaded && pagedRawCatalog.isLoading;
    }
    if (config.isAllArtists) return Boolean(artistsLoading);
    if (categoryNameMusic === '__all__') return Boolean(musicLoading);
    if (categoryNameMusic === '__all_albums__') return Boolean(albumsLoading);
    if (categoryNameMusic === '__all_clips__') return Boolean(clipsLoading);
    if (categoryNameMusic === '__all_concerts__') return Boolean(concertsLoading);
    const recWaiting = isCategoryRecSection && !pagedCategory.hasLoaded && pagedCategory.isLoading;
    if (wishlistType === 'album') return recWaiting || (pagedCategory.items.length > 0 && !pagedCategory.items[0]?.card && Boolean(albumsLoading));
    if (wishlistType === 'klip') return recWaiting || (pagedCategory.items.length > 0 && !pagedCategory.items[0]?.card && Boolean(clipsLoading));
    if (wishlistType === 'konsert') return recWaiting || (pagedCategory.items.length > 0 && !pagedCategory.items[0]?.card && Boolean(concertsLoading));
    if (wishlistType === 'artist') return Boolean(artistsLoading);
    return recWaiting || (pagedCategory.items.length > 0 && !pagedCategory.items[0]?.card && Boolean(musicLoading));
  }, [
    config.isMusicHomeFeed,
    config.isMostListened,
    config.isRecentlyUploaded,
    config.isPopularAlbums,
    config.isPopularClips,
    config.isAllArtists,
    categoryNameMusic,
    wishlistType,
    isAggregate,
    isCategoryRecSection,
    rawCatalogKind,
    pagedForYou.hasLoaded,
    pagedForYou.isLoading,
    pagedForYou.items,
    pagedPopular.hasLoaded,
    pagedPopular.isLoading,
    pagedPopular.items,
    pagedCategory.hasLoaded,
    pagedCategory.isLoading,
    pagedCategory.items,
    pagedRawCatalog.hasLoaded,
    pagedRawCatalog.isLoading,
    recentLoading,
    recentUploaded,
    musicLoading,
    albumsLoading,
    clipsLoading,
    concertsLoading,
    artistsLoading,
  ]);

  /* filter() har renderda yangi massiv — useMemo yo‘q bo‘lsa useEffect loop → navbar ishlamaydi */
  const safeSectionData = useMemo(() => {
    if (config.isMusicHomeFeed) {
      const byId = new Map((allMusic || []).map((track) => [String(track.id), track]));
      const out = [];
      for (const row of pagedForYou.items) {
        const track = row?.card || byId.get(String(row.contentId ?? row.id ?? ''));
        if (!track) continue;
        out.push(track);
      }
      return out;
    }
    if (config.isMostListened) {
      const byId = new Map((allMusic || []).map((track) => [String(track.id), track]));
      const out = [];
      for (const row of pagedPopular.items) {
        const track = row?.card || byId.get(String(row.contentId ?? row.id ?? ''));
        if (!track) continue;
        out.push(track);
      }
      return out;
    }
    if (config.isRecentlyUploaded) {
      const byId = new Map((allMusic || []).map((track) => [String(track.id), track]));
      const out = [];
      for (const row of recentUploaded) {
        const track = row?.card || byId.get(String(row.id));
        if (!track) continue;
        out.push(track);
      }
      return out;
    }
    if (config.isPopularAlbums) {
      const byId = new Map(
        (allAlbums || []).map((album) => [String(album.id), album])
      );
      const out = [];
      for (const row of pagedPopular.items) {
        const album = row?.card || byId.get(String(row.contentId ?? row.id ?? ''));
        if (!album) continue;
        out.push(album);
      }
      return out;
    }
    if (config.isPopularClips) {
      const byId = new Map(
        (allClips || []).map((clip) => [String(clip.id), clip])
      );
      const out = [];
      for (const row of pagedPopular.items) {
        const clip = row?.card || byId.get(String(row.contentId ?? row.id ?? ''));
        if (!clip) continue;
        out.push(clip);
      }
      return out;
    }
    if (rawCatalogKind && !isAggregate) {
      if (rawCatalogKind === 'artists') {
        return (pagedRawCatalog.items || []).map((a) => ({ ...a, title: a.name, artist: a.description }));
      }
      return pagedRawCatalog.items || [];
    }
    if (config.isAllArtists) {
      return allArtists.map((a) => ({ ...a, title: a.name, artist: a.description }));
    }
    if (categoryNameMusic === '__all__') return allMusic;
    if (categoryNameMusic === '__all_albums__') return allAlbums;
    if (categoryNameMusic === '__all_clips__') return allClips;
    if (categoryNameMusic === '__all_concerts__') return allConcerts;
    if (categoryNameMusic) {
      const sourceCatalog =
        wishlistType === 'album'
          ? allAlbums
          : wishlistType === 'klip'
            ? allClips
            : wishlistType === 'konsert'
              ? allConcerts
              : allMusic;
      if (isCategoryRecSection && !useCategoryFallback) {
        const byId = new Map((sourceCatalog || []).map((item) => [String(item.id), item]));
        const out = [];
        for (const row of pagedCategory.items) {
          const found = row?.card || byId.get(String(row.contentId ?? row.id ?? ''));
          if (found) out.push(found);
        }
        return out;
      }
      return (sourceCatalog || []).filter(
        (item) => item.categoryNameMusic === categoryNameMusic
      );
    }
    return ensureArray(sectionData);
  }, [
    config.isMusicHomeFeed,
    config.isMostListened,
    config.isRecentlyUploaded,
    config.isPopularAlbums,
    config.isPopularClips,
    config.isAllArtists,
    categoryNameMusic,
    wishlistType,
    isAggregate,
    isCategoryRecSection,
    useCategoryFallback,
    rawCatalogKind,
    pagedForYou.items,
    pagedPopular.items,
    pagedCategory.items,
    pagedRawCatalog.items,
    recentUploaded,
    allMusic,
    allAlbums,
    allClips,
    allConcerts,
    allArtists,
    sectionData,
  ]);

  const [filteredItems, setFilteredItems] = useState(safeSectionData);
  const allItems = filteredItems;
  const screenCount = useVisibleScreen(gridRef, itemRef, allItems.length || SKELETON_COUNT);
  screenCountRef.current = screenCount || SKELETON_COUNT;
  const [renderedCount, setRenderedCount] = useState(0);

  useEffect(() => {
    setFilteredItems(safeSectionData);
  }, [safeSectionData]);

  useEffect(() => {
    setRenderedCount(0);
  }, [section]);

  useEffect(() => {
    if (!isServerPagedActive && screenCount > 0) {
      setRenderedCount((prev) => (prev < screenCount ? screenCount : prev));
    }
  }, [isServerPagedActive, screenCount]);

  const showPageSkeleton = Boolean(catalogLoading) && safeSectionData.length === 0;
  const effectiveLimit = Math.min(
    allItems.length,
    renderedCount || screenCount || SKELETON_COUNT
  );
  const visibleItems = showPageSkeleton
    ? []
    : isServerPagedActive
      ? allItems
      : allItems.slice(0, effectiveLimit);
  const hasMore = !showPageSkeleton && (
    isServerPagedActive
      ? Boolean(activePaged.hasMore)
      : visibleItems.length < allItems.length
  );
  const isFetchingNext = Boolean(isServerPagedActive && activePaged.isFetchingNextPage);

  const { sentinelRef } = useLoadMoreTrigger({
    rootMargin: '200px',
    watch: isServerPagedActive
      ? `${visibleItems.length}:${activePaged.items.length}:${isFetchingNext}`
      : visibleItems.length,
    enabled: !showPageSkeleton && hasMore && !isFetchingNext,
    onLoadMore: () => {
      const step = Math.max(1, screenCountRef.current || SKELETON_COUNT);
      if (isServerPagedActive) {
        activePaged.fetchNextPage(step);
        return;
      }
      setRenderedCount((prev) => {
        const base = prev || screenCount || SKELETON_COUNT;
        return Math.min(allItems.length, base + step);
      });
    },
  });
  const skeletonItems = useMemo(
    () =>
      Array.from({ length: SKELETON_COUNT }, (_, i) => ({
        id: `music-more-skel-${i}`,
      })),
    []
  );

  const resolveDetailPath = (item) =>
    isAggregate ? getItemDetailPath(item) : getDetailPath(item.id);
  const resolveWishlistType = (item) =>
    isAggregate ? getItemWishlistType(item) : wishlistType;

  const getTitle = (item) => {
    if (!item?.title) return '';
    if (typeof item.title === 'object') {
      return item.title[contentLang] || item.title.uz || item.title.ru || item.title.en || '';
    }
    return String(item.title);
  };

  const getArtistDisplay = (item) =>
    formatArtistNames(item?.artistId, getArtistById) || item?.artist || '';

  const handleCardClick = (item) => {
    const path = resolveDetailPath(item);
    navigate(`${path}?section=${encodeURIComponent(section)}`, { replace: false });
  };

  const handleWishlistClick = (e, item) => {
    e.stopPropagation();
    const wType = resolveWishlistType(item);
    toggleWishlist(item.id, wType);
  };

  const isClips = config.isClips === true;
  const isArtist = config.isArtist === true;

  return (
    <div
      className={`music-more-page ${isClips ? 'music-more-page--clips' : ''} ${isArtist ? 'music-more-page--artists' : ''}`}
      aria-busy={showPageSkeleton || undefined}
    >
      <div className="music-more-page-container">
        <div
          className={`music-more-page-header${showPageSkeleton ? ' music-more-page-header--skeleton' : ''}`}
        >
          <button
            type="button"
            className="music-more-page-back"
            onClick={() => navigate('/music')}
            aria-label="Orqaga"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
              <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" />
            </svg>
          </button>
          {showPageSkeleton ? (
            <SkeletonLoader
              variant="music-more-page-title"
              className="music-more-page-title-skeleton"
            />
          ) : (
            <h1 className="music-more-page-title">
              {fromSearchForYou
                ? t('music.sizUchunTavsiyalar', 'Siz uchun tavsiyalar')
                : t(titleKey, titleDefault)}
            </h1>
          )}
        </div>

        <MusicFilter
          data={safeSectionData}
          onFilteredChange={setFilteredItems}
          forceSkeleton={showPageSkeleton}
          resetKey={section}
        />

        <div ref={gridRef} className="music-more-page-grid">
          {showPageSkeleton
            ? skeletonItems.map((item, index) => (
                <MusicMoreItemSkeleton
                  key={item.id}
                  isArtist={isArtist}
                  itemRef={index === 0 ? itemRef : undefined}
                />
              ))
            : visibleItems.map((item, index) => (
                <MusicMoreItem
                  key={`${resolveWishlistType(item)}-${item.id}`}
                  item={item}
                  isArtist={isArtist}
                  getTitle={getTitle}
                  getArtistDisplay={getArtistDisplay}
                  isInWishlist={isInWishlist}
                  resolveWishlistType={resolveWishlistType}
                  onCardClick={handleCardClick}
                  onWishlistClick={handleWishlistClick}
                  blockClick={catalogLoading}
                  itemRef={index === 0 ? itemRef : undefined}
                />
              ))}
          {!showPageSkeleton && isFetchingNext &&
            Array.from({ length: Math.min(4, Math.max(2, screenCount || 4)) }, (_, idx) => (
              <MusicMoreItemSkeleton
                key={`music-more-next-skel-${idx}`}
                isArtist={isArtist}
              />
            ))}
        </div>
        {hasMore && (
          <div ref={sentinelRef} aria-hidden="true" style={{ height: 1 }} />
        )}
      </div>
    </div>
  );
};

export default MusicMorePage;
