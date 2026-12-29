import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useParams, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useWishlist } from '../context/WishlistContext';
import { useMusicPlayer } from '../context/MusicPlayerContext';
import { useMusicApi } from '../context/MusicApiContext';
import { fetchMusicByIds } from '../api/musicApi';
import { useHomeResourceRequest, useHomeResources } from '../context/HomeResourcesContext';
import { useVisibleScreen } from '../paged-list/useVisibleCount';
import { useLoadMoreTrigger } from '../paged-list/useLoadMoreTrigger';
import { ensureArray, matchId } from '../utils/musicDataUtils';
import AudioDuration from '../Music/AudioDuration/AudioDuration';
import ShareButton from '../components/ShareButton/ShareButton';
import Repost from '../components/Repost/Repost';
import FollowingButton from '../Music/FollowingButton/FollowingButton';
import SimilarSongs from '../Music/SimilarSongs/SimilarSongs';
import AlbumsForYou from '../Music/AlbumsForYou/AlbumsForYou';
import RecommendedClips from '../Music/RecommendedClips/RecommendedClips';
import { AudioVisualizerCanvas, CardVisual } from '../Music/Visual';
import { useDominantColor } from '../hooks/useDominantColor';
import { formatCount } from '../utils/utils';
import { fetchChannelById } from '../api/channelsApi';
import { useIsFollowing } from '../context/FollowingContext';
import SkeletonLoader from '../components/SkeletonLoader/SkeletonLoader';
import { useImageReady } from '../utils/useImageReady';
import { usePagedMusicCategory } from '../hooks/usePagedMusicSections';
import { wishlistTypeToContentType } from '../api/musicRecommendationsApi';
import { useMusicMixes } from '../hooks/useMusicMixes';
import { useSharedMix } from '../hooks/useSharedMix';
import ChatMusicMixExpiredModal from '../components/Message/Chat/ContentShare/ChatMusicMixExpiredModal';
import MusicDetailMixList from '../Music/YourMixes/MusicDetailMixList';
import MusicDetailMixSheet, { useNarrowLayout } from '../Music/YourMixes/MusicDetailMixSheet';
import { mixSectionLabel } from '../Music/YourMixes/mixSectionLabel';
import ViewCount from '../components/ViewCount/ViewCount';
import UploadedAtTime from '../components/UploadedAtTime/UploadedAtTime';
import '../Music/YourMixes/YourMixes.css';
import './MusicDetail.css';
import { artistIdsOf, formatArtistNames, useArtistCycle } from './useArtistCycle';
import { useModalHardwareBack } from '../useModalHardwareBack';

const TREND_SKELETON_COUNT = 8;
const MUSIC_DETAIL_RESOURCES = ['musicCatalog'];

const MusicDetailTrendCardSkeleton = ({ mix = false, cardRef }) => (
  <div
    ref={cardRef}
    className={`music-detail-trend-card music-detail-trend-card--skeleton${
      mix ? ' music-detail-trend-card--mix' : ''
    }`}
    aria-hidden="true"
  >
    <div className="music-detail-trend-card-img-wrap">
      <SkeletonLoader
        variant="music-detail-trend-img"
        className="music-detail-trend-card-img-skeleton"
      />
      {!mix && (
        <span
          className="music-detail-trend-card-wishlist music-detail-trend-card-wishlist--skeleton"
          aria-hidden="true"
        />
      )}
      <span
        className="music-detail-trend-card-play music-detail-trend-card-play--skeleton"
        aria-hidden="true"
      />
    </div>
    <div className="music-detail-trend-card-info">
      <SkeletonLoader variant="music-detail-trend-card-title" />
      <SkeletonLoader variant="music-detail-trend-card-artist" />
      <div className="music-detail-trend-card-meta music-detail-trend-card-meta--skeleton">
        <SkeletonLoader variant="music-detail-trend-card-meta" />
      </div>
    </div>
  </div>
);

const MusicDetailTrendCard = ({
  item,
  itemArtist,
  isPlayingTrack,
  cardDominantColor,
  getTitle,
  isInWishlist,
  onWishlistClick,
  onOpen,
  analyserRef,
  isPlaying,
  audioGraphReady,
  blockClick,
  mix = false,
  cardRef,
}) => {
  const imgSrc = item.img || '/img/movie1.jpg';
  const { showSkeleton: showImgSkeleton, imgRef, onLoad, onError } = useImageReady(imgSrc);

  return (
    <div
      ref={cardRef}
      className={`music-detail-trend-card${
        mix ? ' music-detail-trend-card--mix' : ''
      }${isPlayingTrack ? ' music-detail-trend-card-active' : ''}${
        showImgSkeleton ? ' music-detail-trend-card--loading' : ''
      }`}
      style={
        isPlayingTrack &&
        cardDominantColor &&
        typeof cardDominantColor.r === 'number'
          ? {
              '--card-dominant-r': cardDominantColor.r,
              '--card-dominant-g': cardDominantColor.g,
              '--card-dominant-b': cardDominantColor.b,
            }
          : undefined
      }
      onClick={() => !blockClick && !showImgSkeleton && onOpen?.(item.id)}
      aria-busy={showImgSkeleton || undefined}
    >
      <div className="music-detail-trend-card-img-wrap">
        {showImgSkeleton && (
          <SkeletonLoader
            variant="music-detail-trend-img"
            className="music-detail-trend-card-img-skeleton"
          />
        )}
        {imgSrc && (
          <img
            ref={imgRef}
            src={imgSrc}
            alt={getTitle(item)}
            className={`music-detail-trend-card-img${
              showImgSkeleton ? ' music-detail-trend-card-img--loading' : ''
            }`}
            onLoad={onLoad}
            onError={onError}
          />
        )}
        {showImgSkeleton ? (
          <>
            {!mix && (
              <span
                className="music-detail-trend-card-wishlist music-detail-trend-card-wishlist--skeleton"
                aria-hidden="true"
              />
            )}
            <span
              className="music-detail-trend-card-play music-detail-trend-card-play--skeleton"
              aria-hidden="true"
            />
          </>
        ) : (
          <>
            {!mix && (
              <button
                className={`music-detail-trend-card-wishlist ${
                  isInWishlist(item.id, 'music') ? 'active' : ''
                }`}
                onClick={(e) => onWishlistClick(e, item.id)}
                aria-label="Sevimlilarga qo'shish"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill={isInWishlist(item.id, 'music') ? 'currentColor' : 'none'}
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                </svg>
              </button>
            )}
            <div className="music-detail-trend-card-play">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="5 3 19 12 5 21" />
              </svg>
            </div>
          </>
        )}
      </div>
      {isPlayingTrack && !showImgSkeleton && (
        <CardVisual
          analyserRef={analyserRef}
          isPlaying={isPlaying}
          audioGraphReady={audioGraphReady}
        />
      )}
      <div className="music-detail-trend-card-info">
        {showImgSkeleton ? (
          <>
            <SkeletonLoader variant="music-detail-trend-card-title" />
            <SkeletonLoader variant="music-detail-trend-card-artist" />
            <div className="music-detail-trend-card-meta music-detail-trend-card-meta--skeleton">
              <SkeletonLoader variant="music-detail-trend-card-meta" />
            </div>
          </>
        ) : (
          <>
            <span className="music-detail-trend-card-title">{getTitle(item)}</span>
            <div className="music-detail-trend-card-artist-wrap">
              <span className="music-detail-trend-card-artist">
                {itemArtist?.name || ''}
              </span>
              {item?.id != null && (
                <div className="music-detail-trend-card-meta-row">
                  <ViewCount
                    itemId={item.id}
                    type="music"
                    variant="text"
                    record={false}
                    className="view-count-text music-detail-trend-card-view-count"
                  />
                  <UploadedAtTime
                    at={item.uploadedAt || item.createdAt}
                    className="music-detail-trend-card-uploaded-at"
                  />
                </div>
              )}
            </div>
            <span className="music-detail-trend-card-meta">
              {item.year && (
                <span className="music-detail-trend-card-year">{item.year}</span>
              )}
              <AudioDuration
                audioUrl={item.audio}
                prefix={item.year ? ' • ' : ''}
              />
            </span>
          </>
        )}
      </div>
    </div>
  );
};

const MusicDetail = () => {
  const { t, i18n } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const {
    allMusic,
    getMusicByCategory,
    sections,
    getArtistById,
    ensureArtists,
    fetchMusicByIdRemote,
    musicLoading,
    artistsLoading,
  } = useMusicApi();

  const musicTrackSections = useMemo(
    () => (sections || []).filter((s) => s.wishlistType === 'music'),
    [sections]
  );
  const sectionById = useMemo(
    () => Object.fromEntries(musicTrackSections.map((s) => [s.id, s])),
    [musicTrackSections]
  );
  const trendSkeletonItems = useMemo(
    () =>
      Array.from({ length: TREND_SKELETON_COUNT }, (_, index) => ({
        id: `music-detail-trend-skeleton-${index}`,
        _skeleton: true,
      })),
    []
  );

  const [searchParams] = useSearchParams();
  const fromSection = searchParams.get('section') || location.state?.fromSection;
  const mixShareToken = String(searchParams.get('ms') || '').trim();
  const mixGenreParam = searchParams.get('mix') || '';
  const isSharedMix = Boolean(mixShareToken);
  const mixMode = isSharedMix || Boolean(mixGenreParam);
  const catalogMusic = ensureArray(allMusic).find((m) => matchId(m.id, id));
  const validMusicId = /^\d+$/.test(String(id)) && Number.isSafeInteger(Number(id)) && Number(id) > 0;
  const musicQuery = useQuery({
    queryKey: ['music-detail', id],
    queryFn: () => fetchMusicByIdRemote(id),
    enabled: validMusicId && !catalogMusic,
    staleTime: 60_000,
    retry: (count, error) => !/404/.test(String(error?.message)) && count < 1,
  });
  const music = musicQuery.data || catalogMusic;
  const catalogRequested = useHomeResources()?.keys.includes('musicCatalog');
  const fallbackToCatalog = musicQuery.isError && !/404/.test(String(musicQuery.error?.message));
  useHomeResourceRequest(fallbackToCatalog ? MUSIC_DETAIL_RESOURCES : null);
  useHomeResourceRequest(!mixMode && music?.id != null && !sections?.length ? ['musicHomeMeta'] : null);
  useEffect(() => {
    if (music?.artistId && ensureArtists) {
      ensureArtists(artistIdsOf(music.artistId));
    }
  }, [music?.artistId, ensureArtists]);
  const waitingForMusic = Boolean(musicLoading) || musicQuery.isPending || (fallbackToCatalog && !catalogRequested);
  const {
    share: sharedMix,
    isLoading: shareLoading,
    error: shareError,
    expired: shareExpired,
  } = useSharedMix({ token: mixShareToken, enabled: Boolean(mixShareToken) });
  const mixNoticeLang = String(i18n.language || '').startsWith('ru') ? 'ru' : 'uz';
  const [mixExpiredOpen, setMixExpiredOpen] = useState(false);
  const { mixes, isLoading: mixesLoading } = useMusicMixes({
    enabled: Boolean(mixGenreParam) && !mixShareToken,
  });
  const narrowMix = useNarrowLayout();
  const mixGenre = isSharedMix
    ? String(sharedMix?.genre || '').trim()
    : mixGenreParam;

  const pageArtists = useMemo(() => {
    if (!music) return [];
    return artistIdsOf(music.artistId)
      .map((artistId) => getArtistById(artistId))
      .filter(Boolean);
  }, [music, getArtistById]);
  const { artist: cycledArtist, phase: artistPhase } = useArtistCycle(pageArtists);
  const pageArtist = cycledArtist
    || (music?.artist ? { name: music.artist, img: music.img } : null);
  const artistSwapClass = artistPhase === 'out'
    ? ' music-detail-artist-swap is-out'
    : artistPhase === 'in'
      ? ' music-detail-artist-swap is-in'
      : '';

  const findSectionForMusicId = (musicId, categoryNameMusic) => {
    if (categoryNameMusic) {
      const byCategory = musicTrackSections.find((s) => s.categoryNameMusic === categoryNameMusic);
      if (byCategory) return byCategory;
    }
    if (musicId == null) return null;
    return musicTrackSections.find((s) => {
      if (!s.categoryNameMusic) return false;
      return getMusicByCategory(s.categoryNameMusic).some((item) => matchId(item.id, musicId));
    }) || null;
  };

  const sectionConfig = mixMode
    ? (music ? findSectionForMusicId(music.id, music.categoryNameMusic) : null)
    : (fromSection ? sectionById[fromSection] : (music ? findSectionForMusicId(music.id, music.categoryNameMusic) : null));
  const resolvedSection = mixMode ? sectionConfig?.id : (fromSection || sectionConfig?.id);

  const trendGridRef = useRef(null);
  const trendItemRef = useRef(null);
  const trendScreenRef = useRef(TREND_SKELETON_COUNT);
  const getTrendLimit = useCallback(
    () => Math.max(1, trendScreenRef.current || TREND_SKELETON_COUNT),
    []
  );
  const recCategory = sectionConfig?.categoryNameMusic;
  const recContentType = wishlistTypeToContentType(
    sectionConfig?.wishlistType || 'music'
  );
  const hasRecConfig = Boolean(recCategory && recContentType);
  const pagedRecs = usePagedMusicCategory({
    category: recCategory,
    contentType: recContentType,
    enabled: hasRecConfig,
    totalLimit: 120,
    getLimit: getTrendLimit,
  });
  const recsLoading = hasRecConfig && !pagedRecs.hasLoaded && pagedRecs.isLoading;
  const useRecFallback =
    !hasRecConfig ||
    (pagedRecs.hasLoaded && !pagedRecs.hasMore && pagedRecs.items.length === 0);
  const isTrendServerPaged = hasRecConfig && !useRecFallback;

  const catalogTrendList = useMemo(() => {
    if (!music) return [];
    if (sectionConfig?.categoryNameMusic) {
      return getMusicByCategory(sectionConfig.categoryNameMusic);
    }
    if (sectionConfig && Array.isArray(sectionConfig.data)) {
      return ensureArray(sectionConfig.data);
    }
    return ensureArray(allMusic);
  }, [music, sectionConfig, getMusicByCategory, allMusic]);

  const activeMixTracks = useMemo(() => {
    if (isSharedMix) {
      if (!sharedMix?.tracks?.length) return [];
      return sharedMix.tracks;
    }
    if (!mixGenreParam) return [];
    const mix = (mixes || []).find(
      (row) => row.genre === mixGenreParam && (row.contentType || 'music') === 'music'
    );
    return mix?.tracks || [];
  }, [isSharedMix, mixGenreParam, mixes, sharedMix]);

  const mixTrackIds = useMemo(() => {
    if (!activeMixTracks.length) return [];
    return [...new Set(
      activeMixTracks
        .map((row) => Number(row?.contentId))
        .filter((n) => Number.isSafeInteger(n) && n > 0)
    )];
  }, [activeMixTracks]);

  const mixTracksQuery = useQuery({
    queryKey: ['music-detail-mix-tracks', mixTrackIds],
    enabled: Boolean(mixMode && mixTrackIds.length > 0 && !(allMusic && allMusic.length)),
    staleTime: 5 * 60_000,
    queryFn: ({ signal }) => fetchMusicByIds(mixTrackIds.slice(0, 100), { signal }),
  });

  const mixCatalogSource = allMusic && allMusic.length ? allMusic : (mixTracksQuery.data || []);

  const mixTracks = useMemo(() => {
    if (!activeMixTracks.length) return [];
    const byId = new Map((mixCatalogSource || []).map((track) => [String(track.id), track]));
    const out = [];
    for (const row of activeMixTracks) {
      const track = byId.get(String(row.contentId));
      if (!track || matchId(track.id, music?.id)) continue;
      out.push(track);
    }
    return out;
  }, [activeMixTracks, mixCatalogSource, music?.id]);

  const mixLabel = useMemo(
    () =>
      mixSectionLabel({
        genre: mixGenre || mixGenreParam,
        tracks: activeMixTracks,
        allMusic: mixCatalogSource,
        sections,
        t,
      }),
    [activeMixTracks, mixCatalogSource, mixGenre, mixGenreParam, sections, t]
  );

  const mixPlayTracks = useMemo(() => {
    if (!activeMixTracks.length) return [];
    const byId = new Map((mixCatalogSource || []).map((track) => [String(track.id), track]));
    const out = [];
    for (const row of activeMixTracks) {
      const track = byId.get(String(row.contentId));
      if (track) out.push(track);
    }
    return out;
  }, [activeMixTracks, mixCatalogSource]);

  const [mixRepeat, setMixRepeat] = useState(false);
  const [mixShuffle, setMixShuffle] = useState(false);

  const trendList = useMemo(() => {
    if (isTrendServerPaged) {
      const byId = new Map((allMusic || []).map((track) => [String(track.id), track]));
      const out = [];
      for (const row of pagedRecs.items) {
        const track = row?.card || byId.get(String(row.contentId ?? row.id ?? ''));
        if (track) out.push(track);
      }
      return out;
    }
    return catalogTrendList;
  }, [isTrendServerPaged, allMusic, pagedRecs.items, catalogTrendList]);

  const {
    currentMusic,
    artist,
    dominantColor,
    getTitle,
    getLyricsText,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    isRepeat,
    isShuffle,
    bass,
    setBass,
    treble,
    setTreble,
    loadTrack,
    loadAndPlayTrack,
    loadAndPlayTrackByTrack,
    setPlaylistFromPage,
    setMixPlayback,
    togglePlay,
    handleProgressClick,
    handleVolumeChange,
    handleVolumeIconClick,
    handlePrevTrack,
    handleNextTrack,
    toggleRepeat,
    toggleShuffle,
    analyserRef,
    audioGraphReady,
    setPlayerModalOpen,
  } = useMusicPlayer();

  const imgRef = useRef(null);
  const coverSrc = music?.img || (music ? '/img/movie1.jpg' : '');
  const coverImg = useImageReady(coverSrc);
  const artistImgSrc = pageArtist
    ? pageArtist.imgArtist || pageArtist.img || '/img/movie1.jpg'
    : '';
  const artistImg = useImageReady(artistImgSrc);
  const channelId = String(music?.channelId || '').trim();
  const channelQuery = useQuery({
    queryKey: ['channel', channelId],
    queryFn: () => fetchChannelById(channelId),
    enabled: Boolean(channelId),
    staleTime: 60_000,
  });
  const channel = channelQuery.data || null;
  const isChannelSubscribed = useIsFollowing(channel?.id || channelId, 'channel');
  const channelImgSrc = channel?.avatar || '';
  const channelImg = useImageReady(channelImgSrc);
  const channelSubscribers = (channel?.subscribers ?? 0) + (isChannelSubscribed ? 1 : 0);

  const awaitingSections =
    !mixMode && music?.id != null && !sections?.length;
  const showHeroDataSkeleton = !music && waitingForMusic;
  const showTrendSectionSkeleton =
    showHeroDataSkeleton ||
    ((awaitingSections || Boolean(musicLoading) || Boolean(recsLoading)) &&
      trendList.length === 0);
  const trendScreenCount = useVisibleScreen(
    trendGridRef,
    trendItemRef,
    showTrendSectionSkeleton ? trendSkeletonItems.length : trendList.length || TREND_SKELETON_COUNT
  );
  trendScreenRef.current = trendScreenCount || TREND_SKELETON_COUNT;
  const [trendRenderedCount, setTrendRenderedCount] = useState(0);

  useEffect(() => {
    setTrendRenderedCount(0);
  }, [id, resolvedSection]);

  useEffect(() => {
    if (!isTrendServerPaged && trendScreenCount > 0) {
      setTrendRenderedCount((prev) => (prev < trendScreenCount ? trendScreenCount : prev));
    }
  }, [isTrendServerPaged, trendScreenCount]);

  const trendEffectiveLimit = Math.min(
    trendList.length,
    trendRenderedCount || trendScreenCount || TREND_SKELETON_COUNT
  );
  const visibleTrendList = showTrendSectionSkeleton
    ? []
    : isTrendServerPaged
      ? trendList
      : trendList.slice(0, trendEffectiveLimit);
  const hasMoreTrend =
    !showTrendSectionSkeleton &&
    (isTrendServerPaged ? Boolean(pagedRecs.hasMore) : visibleTrendList.length < trendList.length);
  const isFetchingNextTrend = Boolean(isTrendServerPaged && pagedRecs.isFetchingNextPage);

  const { sentinelRef: trendSentinelRef } = useLoadMoreTrigger({
    rootMargin: '200px',
    watch: isTrendServerPaged
      ? `${visibleTrendList.length}:${pagedRecs.items.length}:${isFetchingNextTrend}`
      : visibleTrendList.length,
    enabled: !showTrendSectionSkeleton && hasMoreTrend && !isFetchingNextTrend,
    onLoadMore: () => {
      const step = Math.max(1, trendScreenRef.current || TREND_SKELETON_COUNT);
      if (isTrendServerPaged) {
        pagedRecs.fetchNextPage(step);
        return;
      }
      setTrendRenderedCount((prev) => {
        const base = prev || trendScreenCount || TREND_SKELETON_COUNT;
        return Math.min(trendList.length, base + step);
      });
    },
  });
  const heroAwaitingCover = Boolean(music) && coverImg.showSkeleton;
  const showCoverSkeleton = showHeroDataSkeleton || coverImg.showSkeleton;
  /* API yoki cover — title/lyrics refreshda miltillamasin */
  const showTitleSkeleton = showHeroDataSkeleton || heroAwaitingCover;
  const showArtistDataSkeleton =
    showHeroDataSkeleton ||
    heroAwaitingCover ||
    (Boolean(music?.artistId) && Boolean(artistsLoading) && !pageArtist);
  const showArtistImgSkeleton = Boolean(pageArtist) && artistImg.showSkeleton;
  const showLyricsSkeleton =
    showHeroDataSkeleton ||
    (heroAwaitingCover && Boolean(music?.lyricsText));
  const showChannelCardDataSkeleton =
    showHeroDataSkeleton || (Boolean(channelId) && channelQuery.isLoading && !channel);
  const showChannelImgSkeleton = Boolean(channel?.avatar) && channelImg.showSkeleton;
  const showChannelCard = showChannelCardDataSkeleton || Boolean(channel?.id);

  const setCoverImgRef = (el) => {
    imgRef.current = el;
    coverImg.imgRef(el);
  };

  const [lyricsModalOpen, setLyricsModalOpen] = useState(() => location.state?.openLyrics ?? false);
  const [lyricsSheetOpen, setLyricsSheetOpen] = useState(false);
  const [lyricsClosing, setLyricsClosing] = useState(false);
  const [lyricsDragOffset, setLyricsDragOffset] = useState(0);
  const [lyricsDragging, setLyricsDragging] = useState(false);
  const lyricsDragStartRef = useRef(null);
  const lyricsDragOffsetRef = useRef(0);
  const lyricsModalRef = useRef(null);
  const lyricsClosingRef = useRef(false);
  const lyricsCloseTimerRef = useRef(null);
  const LYRICS_CLOSE_MS = 320;
  lyricsDragOffsetRef.current = lyricsDragOffset;

  /** Sahifada ko'rsatilgan trekning rasmidan rang â€“ prev/next bilan navigatsiya qilganda ham to'g'ri ishlaydi */
  const pageDominantColor = useDominantColor(typeof music?.img === 'string' ? music.img : null);

  // On mount: load track and handle initial state (autoplay, keepModalOpen, syncFromPlayer)
  useEffect(() => {
    if (!music?.id) return;

    const syncFromPlayer = !!location.state?.syncFromPlayer;
    if (syncFromPlayer) {
      /* Prev/next orqali keldik â€“ trek allaqachon yuklangan, faqat modal va state */
    } else {
      const autoplay = !!location.state?.autoplay;
      if (autoplay) {
        if (catalogMusic) loadAndPlayTrack(music.id, { autoplay: true });
        else loadAndPlayTrackByTrack(music, { autoplay: true });
      } else {
        if (catalogMusic) loadTrack(music.id);
        else loadAndPlayTrackByTrack(music);
      }
    }

    if (location.state?.keepModalOpen) {
      setPlayerModalOpen(true);
    }

    /* autoplay/keepModalOpen: replace bilan tozalash. syncFromPlayer: replace QILMAYMIZ â€“ extra navigate oldinga bosganda player yo'qolishiga olib keladi */
    if (location.state?.autoplay || location.state?.keepModalOpen) {
      const preserved = {
        ...(location.state?.fromSection ? { fromSection: location.state.fromSection } : {}),
        ...(location.state?.syncFromPlayer ? { syncFromPlayer: true } : {}),
      };
      const fullPath = `${location.pathname}${location.search || ''}`;
      navigate(fullPath, { replace: true, state: preserved });
    }
  }, [id, music?.id]);

  // Bo'lim playlistini player contextga o'tkazish — prev/next Home algoritm tartibida
  useEffect(() => {
    if (trendList.length) {
      setPlaylistFromPage(trendList);
    } else if (sectionConfig && Array.isArray(sectionConfig.data) && sectionConfig.data.length) {
      setPlaylistFromPage(ensureArray(sectionConfig.data));
    } else {
      setPlaylistFromPage(null);
    }
    return () => setPlaylistFromPage(null);
  }, [trendList, sectionConfig, setPlaylistFromPage]);

  useEffect(() => {
    if (!isSharedMix || shareLoading || !sharedMix) return;
    const type = String(sharedMix.contentType || 'music').trim().toLowerCase();
    if (type !== 'klip' && type !== 'clip') return;
    const lead = sharedMix.leadId || id;
    if (lead == null || lead === '') return;
    navigate(`/music/video/${lead}?ms=${encodeURIComponent(mixShareToken)}`, { replace: true });
  }, [id, isSharedMix, mixShareToken, navigate, shareLoading, sharedMix]);

  useEffect(() => {
    setMixRepeat(false);
    setMixShuffle(false);
  }, [mixGenreParam, mixShareToken]);

  useEffect(() => {
    if (!mixShareToken || shareLoading) return;
    if (shareExpired || shareError) setMixExpiredOpen(true);
  }, [mixShareToken, shareLoading, shareExpired, shareError]);

  useEffect(() => {
    if (!isSharedMix || !sharedMix) return undefined;

    const setMeta = (name, content, isProperty = false) => {
      const attr = isProperty ? 'property' : 'name';
      let el = document.querySelector(`meta[${attr}="${name}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, name);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content || '');
    };

    const title = mixLabel || `${sharedMix.genre || 'Mix'} janerdagi mixlar`;
    const imgRaw = String(sharedMix.coverImg || '').trim();
    const img = imgRaw
      ? (/^https?:\/\//i.test(imgRaw) ? imgRaw : `${window.location.origin}${imgRaw.startsWith('/') ? imgRaw : `/${imgRaw}`}`)
      : '';
    const pageUrl = window.location.href;

    document.title = `${title} | Violet`;
    setMeta('og:title', title, true);
    setMeta('og:description', `${sharedMix.tracks?.length || 0} ta trek — Violet Mix`, true);
    setMeta('og:url', pageUrl, true);
    setMeta('og:type', 'music.playlist', true);
    if (img) setMeta('og:image', img, true);
    setMeta('twitter:card', 'summary_large_image');
    setMeta('twitter:title', title);
    if (img) setMeta('twitter:image', img);

    return undefined;
  }, [isSharedMix, mixLabel, sharedMix]);

  useEffect(() => {
    if (!mixMode || (!mixRepeat && !mixShuffle)) {
      setMixPlayback(null);
      return undefined;
    }
    setMixPlayback({
      repeat: mixRepeat,
      shuffle: mixShuffle,
      tracks: mixPlayTracks,
    });
    return () => setMixPlayback(null);
  }, [mixMode, mixPlayTracks, mixRepeat, mixShuffle, setMixPlayback]);

  // Lyrics tugmasi - sahifa o'zgaganda yoki openLyrics state kelganda
  useEffect(() => {
    if (location.state?.openLyrics && music?.id) {
      setLyricsModalOpen(true);
      navigate(`${location.pathname}${location.search || ''}`, { replace: true, state: {} });
    }
  }, [location.state?.openLyrics, location.pathname, location.search, music?.id, navigate]);

  const finishLyricsClose = useCallback(() => {
    if (lyricsCloseTimerRef.current) {
      window.clearTimeout(lyricsCloseTimerRef.current);
      lyricsCloseTimerRef.current = null;
    }
    setLyricsModalOpen(false);
    setLyricsSheetOpen(false);
    setLyricsClosing(false);
    setLyricsDragging(false);
    setLyricsDragOffset(0);
    lyricsDragStartRef.current = null;
    lyricsClosingRef.current = false;
  }, []);

  const beginCloseLyricsModal = useCallback(() => {
    if (lyricsClosingRef.current) return;
    if (typeof window !== 'undefined' && window.innerWidth > 768) {
      setLyricsModalOpen(false);
      return;
    }
    lyricsClosingRef.current = true;
    lyricsDragStartRef.current = null;
    setLyricsDragging(false);
    const h = lyricsModalRef.current?.offsetHeight || Math.round(window.innerHeight * 0.5);
    setLyricsDragOffset((prev) => (prev > 0 ? Math.max(prev, h + 24) : h + 24));
    setLyricsSheetOpen(false);
    setLyricsClosing(true);
    lyricsCloseTimerRef.current = window.setTimeout(finishLyricsClose, LYRICS_CLOSE_MS);
  }, [finishLyricsClose]);

  const { releaseHistory: releaseLyricsHistory } = useModalHardwareBack({
    historyKey: 'violetMusicDetailLyrics',
    isOpen: lyricsModalOpen && !lyricsClosing,
    onCloseFromHardware: beginCloseLyricsModal,
  });

  const closeLyricsModal = useCallback(() => {
    if (lyricsClosingRef.current) return;
    releaseLyricsHistory();
    beginCloseLyricsModal();
  }, [beginCloseLyricsModal, releaseLyricsHistory]);

  useEffect(() => {
    if (!lyricsModalOpen) {
      setLyricsSheetOpen(false);
      setLyricsClosing(false);
      return undefined;
    }
    if (typeof window !== 'undefined' && window.innerWidth > 768) {
      setLyricsSheetOpen(true);
      setLyricsDragOffset(0);
      setLyricsDragging(false);
      return undefined;
    }
    if (lyricsCloseTimerRef.current) {
      window.clearTimeout(lyricsCloseTimerRef.current);
      lyricsCloseTimerRef.current = null;
    }
    lyricsClosingRef.current = false;
    setLyricsClosing(false);
    setLyricsDragOffset(0);
    setLyricsDragging(false);
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => setLyricsSheetOpen(true));
    });
    return () => cancelAnimationFrame(id);
  }, [lyricsModalOpen]);

  useEffect(() => () => {
    if (lyricsCloseTimerRef.current) window.clearTimeout(lyricsCloseTimerRef.current);
  }, []);

  useEffect(() => {
    if (!lyricsModalOpen) return;
    const onMove = (e) => {
      if (lyricsClosingRef.current) return;
      const start = lyricsDragStartRef.current;
      if (start && e.cancelable) e.preventDefault();
      const clientY = e.touches ? e.touches[0]?.clientY : e.clientY;
      if (!start || clientY == null) return;
      const dy = clientY - start.y;
      const newOffset = Math.max(0, start.startOffset + dy);
      setLyricsDragOffset(newOffset);
    };
    const onUp = () => {
      if (lyricsClosingRef.current) return;
      lyricsDragStartRef.current = null;
      setLyricsDragging(false);
      const offset = lyricsDragOffsetRef.current;
      if (offset > 100) {
        closeLyricsModal();
      } else {
        setLyricsDragOffset(0);
      }
    };
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onUp);
    return () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onUp);
    };
  }, [lyricsModalOpen, closeLyricsModal]);

  const formatTime = (sec) => {
    if (!sec || isNaN(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const handleDownload = () => {
    if (!music?.audio) return;
    const link = document.createElement('a');
    link.href = music.audio;
    link.download = `${getTitle(music)}.mp3`;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  /* Faqat yuklash tugab trek yo‘q — xato */
  if (!music && !waitingForMusic) {
    return (
      <div className="music-detail">
        <div className="music-detail-error">Musiqa topilmadi</div>
      </div>
    );
  }

  /* Player UI: sahifadagi trek = context dagi trek. syncFromPlayer = prev/next orqali keldik, timing uchun fallback */
  const isCurrentTrack = Boolean(
    music &&
      (matchId(currentMusic?.id, music.id) ||
        (!!location.state?.syncFromPlayer && music.id != null))
  );

  // Bo'lim bo'yicha ro'yxat va title (Trend, Musiqani kashf eting, va hokazo)
  // trendList — Home bilan bir xil personalized tartib (login), aks holda katalog
  const sectionTitle = sectionConfig
    ? t(sectionConfig.titleKey, sectionConfig.titleDefault)
    : t('music.trendMusic', 'Trend Musiqa');

  const trendItemsToRender = showTrendSectionSkeleton
    ? trendSkeletonItems
    : visibleTrendList;

  const topColor = isCurrentTrack ? (pageDominantColor || dominantColor) : null;
  const topStyle =
    topColor && typeof topColor.r === 'number'
      ? {
          background: `linear-gradient(180deg, rgba(${topColor.r}, ${topColor.g}, ${topColor.b}, 0.65) 0%, rgba(${topColor.r}, ${topColor.g}, ${topColor.b}, 0.45) 40%, rgba(${topColor.r}, ${topColor.g}, ${topColor.b}, 0.28) 70%, rgba(${topColor.r}, ${topColor.g}, ${topColor.b}, 0.12) 100%)`,
          borderRadius: '16px',
          padding: '1rem',
          border: `1px solid rgba(${topColor.r}, ${topColor.g}, ${topColor.b}, 0.55)`,
        }
      : undefined;

  const pageBusy = showHeroDataSkeleton || undefined;

  const showMixColumn = isSharedMix
    ? !shareError && (shareLoading || Boolean(sharedMix?.tracks?.length))
    : Boolean(mixGenreParam) && (mixesLoading || mixTracks.length > 0);
  const mixBusy = isSharedMix
    ? shareLoading || (Boolean(sharedMix?.tracks?.length) && mixPlayTracks.length === 0)
    : mixesLoading && mixTracks.length === 0;

  const mixQueryForNav = () => {
    const params = new URLSearchParams();
    if (mixShareToken) params.set('ms', mixShareToken);
    else if (mixGenreParam) params.set('mix', mixGenreParam);
    return params.toString();
  };

  const renderMixCards = () =>
    (mixBusy ? trendSkeletonItems : mixTracks).map((item) => {
      if (item._skeleton) {
        return <MusicDetailTrendCardSkeleton key={item.id} mix />;
      }
      const itemArtist = { name: formatArtistNames(item.artistId, getArtistById) };
      return (
        <MusicDetailTrendCard
          key={item.id}
          mix
          item={item}
          itemArtist={itemArtist}
          isPlayingTrack={false}
          cardDominantColor={null}
          getTitle={getTitle}
          isInWishlist={isInWishlist}
          onWishlistClick={(e, itemId) => {
            e.stopPropagation();
            toggleWishlist(itemId, 'music');
          }}
          onOpen={(itemId) => {
            const query = mixQueryForNav();
            navigate(`/music/${itemId}${query ? `?${query}` : ''}`);
          }}
          analyserRef={analyserRef}
          isPlaying={isPlaying}
          audioGraphReady={audioGraphReady}
          blockClick={mixBusy}
        />
      );
    });

  const renderSectionList = () => (
    <>
      {showTrendSectionSkeleton ? (
        <SkeletonLoader
          variant="music-detail-trend-title"
          className="music-detail-trend-title-skeleton"
        />
      ) : (
        <h3 className="music-detail-trend-title">{sectionTitle}</h3>
      )}
      <div
        ref={trendGridRef}
        className="music-detail-trend-grid"
        aria-busy={showTrendSectionSkeleton || undefined}
      >
        {trendItemsToRender.map((item, index) => {
          const cardRef = index === 0 ? trendItemRef : undefined;
          if (item._skeleton) {
            return <MusicDetailTrendCardSkeleton key={item.id} cardRef={cardRef} />;
          }
          const itemArtist = { name: formatArtistNames(item.artistId, getArtistById) };
          const isPlayingTrack = item.id === currentMusic?.id;
          const cardDominantColor = isPlayingTrack
            ? pageDominantColor || dominantColor
            : null;
          return (
            <MusicDetailTrendCard
              key={item.id}
              item={item}
              itemArtist={itemArtist}
              isPlayingTrack={isPlayingTrack}
              cardDominantColor={cardDominantColor}
              getTitle={getTitle}
              isInWishlist={isInWishlist}
              onWishlistClick={(e, itemId) => {
                e.stopPropagation();
                toggleWishlist(itemId, 'music');
              }}
              onOpen={(itemId) => {
                const params = new URLSearchParams();
                if (resolvedSection) params.set('section', resolvedSection);
                if (mixShareToken) params.set('ms', mixShareToken);
                else if (mixGenreParam) params.set('mix', mixGenreParam);
                const query = params.toString();
                navigate(`/music/${itemId}${query ? `?${query}` : ''}`);
              }}
              analyserRef={analyserRef}
              isPlaying={isPlaying}
              audioGraphReady={audioGraphReady}
              blockClick={showTrendSectionSkeleton}
              cardRef={cardRef}
            />
          );
        })}
        {!showTrendSectionSkeleton && isFetchingNextTrend &&
          Array.from({ length: 3 }, (_, idx) => (
            <MusicDetailTrendCardSkeleton key={`music-trend-next-${idx}`} />
          ))}
      </div>
      {hasMoreTrend && (
        <div ref={trendSentinelRef} aria-hidden="true" style={{ height: 1 }} />
      )}
    </>
  );

  return (
    <div className="music-detail" aria-busy={pageBusy}>
      <div className="music-detail-container">
        <ChatMusicMixExpiredModal
          open={mixExpiredOpen}
          lang={mixNoticeLang}
          onClose={() => setMixExpiredOpen(false)}
        />
        <div className="music-detail-layout">
          <div className="music-detail-left-scroll">
            <div className="music-detail-top" style={topStyle}>
              <div className="music-detail-top-row">
                <div className="music-detail-left" aria-busy={showCoverSkeleton || undefined}>
                  {showCoverSkeleton && (
                    <SkeletonLoader
                      variant="music-detail-cover"
                      className="music-detail-cover-skeleton"
                    />
                  )}
                  {coverSrc && music && (
                    <img
                      ref={setCoverImgRef}
                      src={coverSrc}
                      alt={getTitle(music)}
                      className={`music-detail-image${
                        showCoverSkeleton ? ' music-detail-image--loading' : ''
                      }`}
                      onLoad={coverImg.onLoad}
                      onError={coverImg.onError}
                    />
                  )}
                </div>
                <div className="music-detail-right">
                  {showTitleSkeleton || !music ? (
                    <h1
                      className="music-detail-title music-detail-title--skeleton"
                      aria-hidden="true"
                    >
                      <SkeletonLoader variant="music-detail-title" />
                    </h1>
                  ) : (
                    <h1 className="music-detail-title">{getTitle(music)}</h1>
                  )}
                  <div className="music-detail-artist-row">
                  {(showArtistDataSkeleton || pageArtist) && (
                    <div
                      className={`music-detail-artist-block${
                        showArtistDataSkeleton
                          ? ' music-detail-artist-block--skeleton'
                          : ''
                      }`}
                      onClick={() => {
                        if (showArtistDataSkeleton) return;
                        if (pageArtist?.id) navigate(`/music/artist/${pageArtist.id}`);
                      }}
                      style={
                        showArtistDataSkeleton || !pageArtist?.id
                          ? { cursor: 'default' }
                          : undefined
                      }
                      aria-busy={
                        showArtistDataSkeleton || showArtistImgSkeleton || undefined
                      }
                    >
                      {showArtistDataSkeleton ? (
                        <>
                          <SkeletonLoader variant="music-detail-artist-img" />
                          <div className="music-detail-artist-info">
                            <SkeletonLoader variant="music-detail-artist-name" />
                            <SkeletonLoader variant="music-detail-artist-meta" />
                          </div>
                        </>
                      ) : (
                        <>
                          <div className={`music-detail-artist-img-wrap${artistSwapClass}`}>
                            {showArtistImgSkeleton && artistPhase === 'idle' && (
                              <SkeletonLoader
                                variant="music-detail-artist-img"
                                className="music-detail-artist-img--skeleton"
                              />
                            )}
                            {artistImgSrc && (
                              <img
                                ref={artistImg.imgRef}
                                src={artistImgSrc}
                                alt={pageArtist.name}
                                className={`music-detail-artist-img${
                                  showArtistImgSkeleton && artistPhase === 'idle'
                                    ? ' music-detail-artist-img--loading'
                                    : ''
                                }`}
                                onLoad={artistImg.onLoad}
                                onError={artistImg.onError}
                              />
                            )}
                          </div>
                          <div className="music-detail-artist-info">
                            <span className={`music-detail-artist-name${artistSwapClass}`}>
                              {pageArtist.name}
                            </span>
                            {music?.year && (
                              <span className="music-detail-artist-year">
                                {music.year}
                              </span>
                            )}
                            {isCurrentTrack && duration > 0 && (
                              <span className="music-detail-artist-duration">
                                {formatTime(duration)}
                              </span>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                  {music?.id != null && (
                    <ViewCount itemId={music.id} type="music" variant="text" />
                  )}
                  </div>
                </div>
              </div>
              {music && isCurrentTrack && (
                <div className="music-detail-audio-player">
                  <button
                    className="music-detail-play-btn"
                    onClick={togglePlay}
                    aria-label={isPlaying ? 'Pauza' : 'Ijro etish'}
                  >
                    {isPlaying ? (
                      <svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor">
                        <rect x="6" y="4" width="4" height="16" />
                        <rect x="14" y="4" width="4" height="16" />
                      </svg>
                    ) : (
                      <svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor">
                        <polygon points="5 3 19 12 5 21" />
                      </svg>
                    )}
                  </button>
                  <button
                    className="music-detail-action-btn music-detail-download-btn"
                    onClick={handleDownload}
                    aria-label="Yuklab olish"
                  >
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="7 10 12 15 17 10" />
                      <line x1="12" y1="15" x2="12" y2="3" />
                    </svg>
                  </button>
                  <button
                    className={`music-detail-action-btn music-detail-save-btn ${isInWishlist(music.id, 'music') ? 'active' : ''}`}
                    onClick={() => toggleWishlist(music.id, 'music')}
                    aria-label="Sevimlilarga saqlash"
                  >
                    <svg width="22" height="22" viewBox="0 0 24 24" fill={isInWishlist(music.id, 'music') ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                    </svg>
                  </button>
                  <div className="music-detail-share-wrap">
                    <ShareButton
                      movie={music}
                      contentKind="music"
                      sharePath={`/music/${music.id}`}
                      dropdownInPortal
                    />
                  </div>
                  <Repost
                    className="music-detail-action-btn"
                    item={{
                      id: music.id,
                      type: 'music',
                      title: getTitle(music),
                      image: music.img || '/img/movie1.jpg',
                      route: `/music/${music.id}${resolvedSection ? `?section=${encodeURIComponent(resolvedSection)}` : ''}`,
                    }}
                  />
                  <AudioVisualizerCanvas
                    analyserRef={analyserRef}
                    isPlaying={isPlaying}
                    audioGraphReady={audioGraphReady}
                  />
                </div>
              )}
            </div>
            {showLyricsSkeleton || showHeroDataSkeleton ? (
              <div
                className="load-more-lyrics load-more-lyrics--skeleton"
                aria-hidden="true"
              >
                <span className="load-more-lyrics-inner load-more-lyrics-inner--skeleton">
                  <SkeletonLoader variant="music-detail-lyrics-title" />
                  <SkeletonLoader variant="music-detail-lyrics-icon" />
                </span>
              </div>
            ) : (
              music?.lyricsText &&
              getLyricsText(music.lyricsText)?.trim() && (
                <button
                  type="button"
                  className="load-more-lyrics"
                  onClick={() => setLyricsModalOpen(true)}
                  aria-label="Lyrics"
                >
                  <span className="load-more-lyrics-inner">
                    <h3 className="load-more-lyrics-title">Lyrics</h3>
                    <span className="load-more-lyrics-icon">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M12 2a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3z" />
                        <path d="M19 10v2a7 7 0 0 1-14 0v-2h2v2a5 5 0 0 0 10 0v-2h2z" />
                        <path d="M5 16v2h14v-2H5z" />
                      </svg>
                    </span>
                  </span>
                </button>
              )
            )}
            {showChannelCard && (
              <div
                className={`music-detail-artist-card${
                  showChannelCardDataSkeleton ? ' music-detail-artist-card--skeleton' : ''
                }`}
                onClick={() => {
                  if (showChannelCardDataSkeleton || !channel?.id) return;
                  navigate(`/channel/${encodeURIComponent(channel.id)}`);
                }}
                aria-busy={showChannelCardDataSkeleton || showChannelImgSkeleton || undefined}
              >
                {showChannelCardDataSkeleton ? (
                  <>
                    <SkeletonLoader variant="music-detail-artist-card-img" />
                    <div className="music-detail-artist-card-info">
                      <span className="music-detail-artist-card-name music-detail-artist-card-name--skeleton">
                        <SkeletonLoader variant="music-detail-artist-card-name" />
                      </span>
                      <div className="artist-detail-stat-item music-detail-artist-stat music-detail-artist-stat--skeleton">
                        <SkeletonLoader variant="music-detail-artist-stat-num" />
                        <SkeletonLoader variant="music-detail-artist-stat-label" />
                      </div>
                    </div>
                    <div className="music-detail-artist-card-btn">
                      <span className="following-btn following-btn--skeleton" aria-hidden="true">
                        <SkeletonLoader variant="music-detail-following-btn" />
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="music-detail-artist-card-img-wrap">
                      {showChannelImgSkeleton && (
                        <SkeletonLoader
                          variant="music-detail-artist-card-img"
                          className="music-detail-artist-card-img--skeleton"
                        />
                      )}
                      {channelImgSrc && (
                        <img
                          ref={channelImg.imgRef}
                          src={channelImgSrc}
                          alt={channel.name}
                          className={`music-detail-artist-card-img${
                            showChannelImgSkeleton
                              ? ' music-detail-artist-card-img--loading'
                              : ''
                          }`}
                          onLoad={channelImg.onLoad}
                          onError={channelImg.onError}
                        />
                      )}
                    </div>
                    <div className="music-detail-artist-card-info">
                      <span className="music-detail-artist-card-name">
                        {channel.name}
                        <img
                          src="/img/galichka.png"
                          alt=""
                          className="music-detail-artist-card-verified"
                          aria-hidden
                        />
                      </span>
                      <div className="artist-detail-stat-item music-detail-artist-stat">
                        <span className="artist-detail-track-num">
                          {formatCount(channelSubscribers)}
                        </span>
                        <span className="artist-detail-track-label">Obunachi</span>
                      </div>
                    </div>
                    <FollowingButton
                      artistId={channel.id}
                      entityType="channel"
                      wrapperClassName="music-detail-artist-card-btn"
                      stopPropagation
                    />
                  </>
                )}
              </div>
            )}
            {/* forceSkeleton: refreshda music kelguncha image-wrapper skeletonlar turadi, bo‘lim yo‘qolmaydi */}
            <SimilarSongs music={music} forceSkeleton={showHeroDataSkeleton} />
            <AlbumsForYou
              music={music}
              source="albumHomeFeed"
              forceSkeleton={showHeroDataSkeleton}
            />
            <RecommendedClips
              music={music}
              source="detailRecommend"
              forceSkeleton={showHeroDataSkeleton}
            />
          </div>
          {showMixColumn ? (
            <div className="music-detail-side">
              {!narrowMix && (
                <MusicDetailMixList
                  label={mixLabel}
                  busy={mixBusy}
                  dominantColor={pageDominantColor || (isCurrentTrack ? dominantColor : null)}
                  repeat={mixRepeat}
                  shuffle={mixShuffle}
                  onToggleRepeat={() => setMixRepeat((on) => !on)}
                  onToggleShuffle={() => setMixShuffle((on) => !on)}
                  musicId={music?.id}
                  mixGenre={mixGenre}
                  contentType="music"
                  existingShareToken={isSharedMix ? mixShareToken : ''}
                  existingShareCover={isSharedMix ? String(sharedMix?.coverImg || '') : ''}
                  hideMoreActions={isSharedMix}
                >
                  {renderMixCards()}
                </MusicDetailMixList>
              )}
              <div className="music-detail-right-scroll">{renderSectionList()}</div>
            </div>
          ) : (
            <div className="music-detail-right-scroll">{renderSectionList()}</div>
          )}
        </div>
      </div>

      {showMixColumn && narrowMix && (
        <MusicDetailMixSheet
          label={mixLabel}
          busy={mixBusy}
          dominantColor={pageDominantColor || (isCurrentTrack ? dominantColor : null)}
          repeat={mixRepeat}
          shuffle={mixShuffle}
          onToggleRepeat={() => setMixRepeat((on) => !on)}
          onToggleShuffle={() => setMixShuffle((on) => !on)}
          musicId={music?.id}
          mixGenre={mixGenre}
          contentType="music"
          existingShareToken={isSharedMix ? mixShareToken : ''}
          existingShareCover={isSharedMix ? String(sharedMix?.coverImg || '') : ''}
          hideMoreActions={isSharedMix}
        >
          {renderMixCards()}
        </MusicDetailMixSheet>
      )}

      {lyricsModalOpen && music?.lyricsText && getLyricsText(music.lyricsText)?.trim() && (
        <div
          className={[
            'music-detail-lyrics-modal-overlay',
            lyricsSheetOpen && !lyricsClosing ? 'music-detail-lyrics-modal-overlay--open' : '',
            lyricsClosing ? 'music-detail-lyrics-modal-overlay--closing' : '',
          ].filter(Boolean).join(' ')}
          onClick={closeLyricsModal}
        >
          <div
            ref={lyricsModalRef}
            className={[
              'music-detail-lyrics-modal',
              lyricsDragging ? 'dragging' : '',
              lyricsSheetOpen && !lyricsClosing ? 'music-detail-lyrics-modal--open' : '',
              lyricsClosing ? 'music-detail-lyrics-modal--closing' : '',
            ].filter(Boolean).join(' ')}
            onClick={(e) => e.stopPropagation()}
            style={lyricsDragOffset ? { transform: `translateY(${lyricsDragOffset}px)` } : undefined}
            onPointerDown={(e) => {
              if (lyricsClosingRef.current) return;
              if (e.target.closest('.music-detail-lyrics-modal-back')) return;
              if (e.target.closest('.music-detail-lyrics-modal-header')) {
                lyricsDragStartRef.current = { y: e.clientY, startOffset: lyricsDragOffset };
                setLyricsDragging(true);
                e.currentTarget.setPointerCapture?.(e.pointerId);
              }
            }}
          >
            <div className="music-detail-lyrics-modal-header">
              <div className="music-detail-lyrics-modal-handle" aria-hidden="true">
                <span className="music-detail-lyrics-modal-handle-bar" />
              </div>
              <button
                type="button"
                className="music-detail-lyrics-modal-back"
                onClick={closeLyricsModal}
                onPointerDown={(e) => e.stopPropagation()}
                aria-label="Orqaga"
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" />
                </svg>
              </button>
              <h3 className="music-detail-lyrics-modal-title">Lyrics</h3>
            </div>
            <div className="music-detail-lyrics-modal-content">
              {(getLyricsText(music.lyricsText) || '').split('\n').map((line, i) => (
                <p key={i} className="music-detail-lyrics-modal-line">{line}</p>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MusicDetail;
