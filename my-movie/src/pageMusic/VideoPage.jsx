import React, { useCallback, useRef, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useWishlist } from '../context/WishlistContext';
import { useMusicApi } from '../context/MusicApiContext';
import { fetchClipsByIds } from '../api/clipsApi';
import { useHomeResourceRequest, useHomeResources } from '../context/HomeResourcesContext';
import { useVisibleScreen } from '../paged-list/useVisibleCount';
import { useLoadMoreTrigger } from '../paged-list/useLoadMoreTrigger';
import { matchId } from '../utils/musicDataUtils';
import ShareButton from '../components/ShareButton/ShareButton';
import ScrollTouch from '../components/ScrollTouch/ScrollTouch';
import FollowingButton from '../Music/FollowingButton/FollowingButton';
import LikeButton from '../Music/LikeButton/LikeButton';
import Repost from '../components/Repost/Repost';
import ViewCount from '../components/ViewCount/ViewCount';
import UploadedAtTime from '../components/UploadedAtTime/UploadedAtTime';
import MusicVideoPlayer from '../Music/MusicVideoPlayer/MusicVideoPlayer';
import ClipMovieFilmLink, {
  ClipMovieFilmButton,
  ClipMovieFilmCard,
} from '../Music/ClipMovieFilmLink/ClipMovieFilmLink';
import { MINI_VIDEO_KIND } from '../MiniVideo/miniVideoSession';
import { useMiniVideoDetailPage, useMiniVideoPlayback } from '../MiniVideo/MiniVideoPlaybackContext';
import MusicVideoGenreFilter from '../Music/MusicVideoGenreFilter/MusicVideoGenreFilter';
import VideoDetailTrendCard from './VideoDetailTrendCard';
import MovieComments from '../components/MovieDetail/MovieComments';
import RecommendedClips from '../Music/RecommendedClips/RecommendedClips';
import ClipCreators from './ClipCreators';
import SimilarSongs from '../Music/SimilarSongs/SimilarSongs';
import AlbumsForYou from '../Music/AlbumsForYou/AlbumsForYou';
import SkeletonLoader from '../components/SkeletonLoader/SkeletonLoader';
import { useImageReady } from '../utils/useImageReady';
import { useDominantColor } from '../hooks/useDominantColor';
import { formatCount } from '../utils/utils';
import { formatArtistNames, artistIdsOf } from './useArtistCycle';
import { fetchChannelById } from '../api/channelsApi';
import { useIsFollowing } from '../context/FollowingContext';
import { useMusicMixes } from '../hooks/useMusicMixes';
import { useSharedMix } from '../hooks/useSharedMix';
import ChatMusicMixExpiredModal from '../components/Message/Chat/ContentShare/ChatMusicMixExpiredModal';
import MusicDetailMixList from '../Music/YourMixes/MusicDetailMixList';
import MusicDetailMixSheet, { useNarrowLayout } from '../Music/YourMixes/MusicDetailMixSheet';
import { mixSectionLabel } from '../Music/YourMixes/mixSectionLabel';
import { takeMixTrack } from '../Music/YourMixes/mixPlaybackQueue';
import useImmersiveSheetDrag from '../hooks/useImmersiveSheetDrag';
import '../Music/YourMixes/YourMixes.css';
import { usePagedMusicCategory } from '../hooks/usePagedMusicSections';
import './VideoPage.css';

const formatGenreLabel = (genre) => {
  const value = String(genre || '').trim();
  if (!value) return '';
  return value.charAt(0).toUpperCase() + value.slice(1);
};

const TREND_SKELETON_COUNT = 8;
const VIDEO_DETAIL_RESOURCES = ['musicCatalog'];
const ACTION_SKELETON_COUNT = 5;
const GENRE_RESET_SKELETON_MS = 700;

const trendSkeletonItems = Array.from({ length: TREND_SKELETON_COUNT }, (_, i) => ({
  id: `video-trend-skel-${i}`,
}));

const VideoTrendCardSkeleton = ({ cardRef }) => (
  <div ref={cardRef} className="video-detail-trend-card video-detail-trend-card--skeleton" aria-hidden="true">
    <div className="video-detail-trend-card-img-wrap">
      <SkeletonLoader
        variant="video-detail-trend-img"
        className="video-detail-trend-card-img-skeleton"
      />
    </div>
    <div className="video-detail-trend-card-info">
      <SkeletonLoader variant="video-detail-trend-card-title" />
      <SkeletonLoader variant="video-detail-trend-card-artist" />
      <SkeletonLoader variant="video-detail-trend-card-year" />
    </div>
  </div>
);

const VideoPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const mixShareTokenRaw = String(searchParams.get('ms') || '').trim();
  const mixGenreParamRaw = searchParams.get('mix') || '';
  const { t, i18n } = useTranslation();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const {
    allClips,
    allConcerts,
    clipSections,
    concertSections,
    getClipsByCategory,
    getConcertsByCategory,
    getArtistById,
    ensureArtists,
    fetchClipByIdRemote,
    fetchConcertByIdRemote,
    clipsLoading,
    concertsLoading,
  } = useMusicApi();
  const videoRef = useRef(null);
  const { mediaRef, session, bindSession, activateSession, registerDetailSlot } = useMiniVideoPlayback();
  useMiniVideoDetailPage();
  const mixQueueMemoryRef = useRef({});
  const commentsRef = useRef(null);
  const mainScrollRef = useRef(null);
  const filterPinnedRef = useRef(false);
  const resetTimerRef = useRef(0);
  const [selectedGenre, setSelectedGenre] = useState('all');
  const [showGenreFilter, setShowGenreFilter] = useState(false);
  const [listResetting, setListResetting] = useState(false);

  const {
    scrollRef,
    pinRef,
    isImmersive,
    rootClassNames: sheetClassNames,
    sheetStyle,
    handleExpandToggle,
    isMobileViewport,
    scrollTouchHandlers,
    pinTouchHandlers,
  } = useImmersiveSheetDrag({
    mobileMax: 900,
    resetKey: id,
  });

  const concertHit = (Array.isArray(allConcerts) ? allConcerts : []).find((row) => matchId(row.id, id));
  const clipHit = (Array.isArray(allClips) ? allClips : []).find((row) => matchId(row.id, id));
  const validVideoId = /^\d+$/.test(String(id)) && Number.isSafeInteger(Number(id)) && Number(id) > 0;
  const needsVideoById = validVideoId && !concertHit && !clipHit;
  const concertQuery = useQuery({
    queryKey: ['concert-detail', id],
    queryFn: () => fetchConcertByIdRemote(id),
    enabled: needsVideoById,
    staleTime: 60_000,
    retry: (count, error) => !/404/.test(String(error?.message)) && count < 1,
  });
  const clipQuery = useQuery({
    queryKey: ['clip-detail', id],
    queryFn: () => fetchClipByIdRemote(id),
    enabled: needsVideoById,
    staleTime: 60_000,
    retry: (count, error) => !/404/.test(String(error?.message)) && count < 1,
  });
  const concertVideo = concertQuery.data || concertHit;
  const clipVideo = clipQuery.data || clipHit;
  const isConcertVideo = Boolean(concertVideo);
  const video = concertVideo || (!needsVideoById || !concertQuery.isPending ? clipVideo : null);
  const catalogRequested = useHomeResources()?.keys.includes('musicCatalog');
  const directFailed = concertQuery.isError && clipQuery.isError &&
    (!/404/.test(String(concertQuery.error?.message)) || !/404/.test(String(clipQuery.error?.message)));
  useHomeResourceRequest(directFailed ? VIDEO_DETAIL_RESOURCES : null);
  useHomeResourceRequest(video?.id != null && !clipSections?.length && !concertSections?.length ? ['musicHomeMeta'] : null);
  useEffect(() => {
    if (video?.artistId && ensureArtists) {
      ensureArtists(artistIdsOf(video.artistId));
    }
  }, [video?.artistId, ensureArtists]);
  const videosLoading = Boolean(clipsLoading) || Boolean(concertsLoading) ||
    (needsVideoById && (concertQuery.isPending || clipQuery.isPending || (directFailed && !catalogRequested)));
  const mixShareToken = isConcertVideo ? '' : mixShareTokenRaw;
  const mixGenreParam = isConcertVideo ? '' : mixGenreParamRaw;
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
  const sharedClipOk =
    Boolean(sharedMix) &&
    ['klip', 'clip'].includes(String(sharedMix.contentType || '').trim().toLowerCase());
  const isSharedMix = Boolean(mixShareToken);
  const clipMixGenre = isSharedMix
    ? String(sharedMix?.genre || '').trim()
    : mixGenreParam;
  const mixMode = isSharedMix || Boolean(mixGenreParam);
  const pageDominantColor = useDominantColor(typeof video?.img === 'string' ? video.img : null);
  const [mixRepeat, setMixRepeat] = useState(false);
  const [mixShuffle, setMixShuffle] = useState(false);
  const videoLikeQuery = useQuery({
    queryKey: ['catalog-like-counts', isConcertVideo ? 'konsert' : 'klip', video?.id],
    queryFn: () =>
      isConcertVideo ? fetchConcertByIdRemote(video.id) : fetchClipByIdRemote(video.id),
    enabled: video?.id != null && !(isConcertVideo ? concertQuery.data : clipQuery.data),
    staleTime: 30_000,
  });
  const videoLikeCount = videoLikeQuery.data?.like ?? video?.like;
  const videoDislikeCount = videoLikeQuery.data?.dislike ?? video?.dislike;
  const artistLabel = video ? formatArtistNames(video.artistId, getArtistById) : '';
  const channelId = String(video?.channelId || '').trim();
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

  const showHeroDataSkeleton = Boolean(videosLoading) && !video;
  const showInfoSkeleton = showHeroDataSkeleton;
  const showActionsSkeleton = showHeroDataSkeleton;
  const showChannelCardDataSkeleton =
    showHeroDataSkeleton || (Boolean(channelId) && channelQuery.isLoading && !channel);
  const showChannelImgSkeleton = Boolean(channel?.avatar) && channelImg.showSkeleton;
  const showChannelCard = showChannelCardDataSkeleton || Boolean(channel?.id);

  const catalogRelatedMeta = useMemo(() => {
    if (!video) {
      return { list: [], titleKey: 'music.trendClips', titleDefault: 'Trend Kliplar' };
    }

    const apiClipSection = (clipSections || []).find(
      (s) => s.categoryNameMusic === video.categoryNameMusic
    );
    if (apiClipSection) {
      return {
        list: getClipsByCategory(apiClipSection.categoryNameMusic),
        titleKey: apiClipSection.titleKey,
        titleDefault: apiClipSection.titleDefault,
      };
    }

    const apiConcertSection = (concertSections || []).find(
      (s) => s.categoryNameMusic === video.categoryNameMusic
    );
    if (apiConcertSection) {
      return {
        list: getConcertsByCategory(apiConcertSection.categoryNameMusic),
        titleKey: apiConcertSection.titleKey,
        titleDefault: apiConcertSection.titleDefault,
      };
    }

    return {
      list: isConcertVideo
        ? getConcertsByCategory(video.categoryNameMusic)
        : getClipsByCategory(video.categoryNameMusic),
      titleKey: 'music.trendClips',
      titleDefault: 'Trend Kliplar',
    };
  }, [
    video,
    isConcertVideo,
    clipSections,
    concertSections,
    getClipsByCategory,
    getConcertsByCategory,
  ]);

  const trendGridRef = useRef(null);
  const trendItemRef = useRef(null);
  const trendScreenRef = useRef(TREND_SKELETON_COUNT);
  const getTrendLimit = useCallback(
    () => Math.max(1, trendScreenRef.current || TREND_SKELETON_COUNT),
    []
  );
  const recCategory = String(video?.categoryNameMusic || '').trim();
  const recContentType = isConcertVideo ? 'concert' : 'clip';
  const hasRecConfig = Boolean(recCategory && video);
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
  const isRelatedServerPaged = hasRecConfig && !useRecFallback;

  const relatedMeta = useMemo(() => {
    if (isRelatedServerPaged) {
      const sourceCatalog = isConcertVideo ? allConcerts : allClips;
      const byId = new Map((sourceCatalog || []).map((item) => [String(item.id), item]));
      const out = [];
      for (const row of pagedRecs.items) {
        const found = row?.card || byId.get(String(row.contentId ?? row.id ?? ''));
        if (found) out.push(found);
      }
      return {
        ...catalogRelatedMeta,
        list: out,
      };
    }
    return catalogRelatedMeta;
  }, [
    isRelatedServerPaged,
    isConcertVideo,
    allConcerts,
    allClips,
    pagedRecs.items,
    catalogRelatedMeta,
  ]);

  const relatedList = Array.isArray(relatedMeta.list) ? relatedMeta.list : [];
  const relatedTitleKey = relatedMeta.titleKey;
  const relatedTitleDefault = relatedMeta.titleDefault;
  const wishlistType = isConcertVideo ? 'konsert' : 'klip';
  const otherRelatedList = useMemo(
    () => relatedList.filter((item) => !matchId(item?.id, video?.id)),
    [relatedList, video?.id]
  );

  const genreOptions = useMemo(() => {
    const map = new Map();
    for (const item of otherRelatedList) {
      const genreId = String(item?.genre || '').trim();
      if (!genreId || map.has(genreId)) continue;
      map.set(genreId, {
        id: genreId,
        label: formatGenreLabel(genreId),
      });
    }
    return Array.from(map.values());
  }, [otherRelatedList]);

  useEffect(() => {
    if (selectedGenre === 'all') return;
    if (genreOptions.some((genre) => genre.id === selectedGenre)) return;
    setSelectedGenre('all');
  }, [genreOptions, selectedGenre]);

  const filteredRelatedList = useMemo(() => {
    if (selectedGenre === 'all') return relatedList;
    return relatedList.filter(
      (item) => String(item?.genre || '').trim() === selectedGenre
    );
  }, [relatedList, selectedGenre]);

  const showTrendSectionSkeleton =
    showHeroDataSkeleton ||
    ((Boolean(video?.id != null && !isRelatedServerPaged && !catalogRequested) ||
      Boolean(videosLoading) ||
      Boolean(recsLoading)) &&
      relatedList.length === 0);
  const trendScreenCount = useVisibleScreen(
    trendGridRef,
    trendItemRef,
    showTrendSectionSkeleton || listResetting
      ? trendSkeletonItems.length
      : filteredRelatedList.length || TREND_SKELETON_COUNT
  );
  trendScreenRef.current = trendScreenCount || TREND_SKELETON_COUNT;
  const [trendRenderedCount, setTrendRenderedCount] = useState(0);

  useEffect(() => {
    setTrendRenderedCount(0);
  }, [id, selectedGenre]);

  useEffect(() => {
    if (!isRelatedServerPaged && trendScreenCount > 0) {
      setTrendRenderedCount((prev) => (prev < trendScreenCount ? trendScreenCount : prev));
    }
  }, [isRelatedServerPaged, trendScreenCount]);

  const trendEffectiveLimit = Math.min(
    filteredRelatedList.length,
    trendRenderedCount || trendScreenCount || TREND_SKELETON_COUNT
  );
  const visibleRelatedList =
    showTrendSectionSkeleton || listResetting
      ? []
      : isRelatedServerPaged
        ? filteredRelatedList
        : filteredRelatedList.slice(0, trendEffectiveLimit);
  const hasMoreTrend =
    !showTrendSectionSkeleton &&
    !listResetting &&
    (isRelatedServerPaged
      ? Boolean(pagedRecs.hasMore)
      : visibleRelatedList.length < filteredRelatedList.length);
  const isFetchingNextRelated = Boolean(isRelatedServerPaged && pagedRecs.isFetchingNextPage);

  const { sentinelRef: trendSentinelRef } = useLoadMoreTrigger({
    rootMargin: '200px',
    watch: isRelatedServerPaged
      ? `${visibleRelatedList.length}:${pagedRecs.items.length}:${isFetchingNextRelated}`
      : visibleRelatedList.length,
    enabled: !showTrendSectionSkeleton && !listResetting && hasMoreTrend && !isFetchingNextRelated,
    onLoadMore: () => {
      const step = Math.max(1, trendScreenRef.current || TREND_SKELETON_COUNT);
      if (isRelatedServerPaged) {
        pagedRecs.fetchNextPage(step);
        return;
      }
      setTrendRenderedCount((prev) => {
        const base = prev || trendScreenCount || TREND_SKELETON_COUNT;
        return Math.min(filteredRelatedList.length, base + step);
      });
    },
  });

  const trendItemsToRender = showTrendSectionSkeleton || listResetting
    ? trendSkeletonItems
    : visibleRelatedList;

  useEffect(() => {
    setSelectedGenre('all');
    setShowGenreFilter(false);
    setListResetting(false);
    window.clearTimeout(resetTimerRef.current);
    filterPinnedRef.current = false;
  }, [id]);

  useEffect(() => () => window.clearTimeout(resetTimerRef.current), []);

  const handleBodyScroll = () => {
    if (isImmersive) return;
    if (!isMobileViewport()) return;
    const root = scrollRef.current;
    const head = mainScrollRef.current;
    if (!root || !head) return;

    const threshold = Math.max(head.offsetHeight - 2, 0);
    const top = root.scrollTop;

    // Sticky yopishgan → filter; yuqoriga qaytib head ko‘rinsa → title animatsiya
    if (top >= threshold) {
      if (!filterPinnedRef.current) {
        filterPinnedRef.current = true;
        setShowGenreFilter(true);
      }
      return;
    }

    if (filterPinnedRef.current) {
      filterPinnedRef.current = false;
      setShowGenreFilter(false);
    }
  };

  const handleGenreSelect = (genreId) => {
    filterPinnedRef.current = true;
    setShowGenreFilter(true);
    setSelectedGenre(genreId);
  };

  const handleResetGenre = () => {
    if (selectedGenre === 'all' || listResetting) return;
    filterPinnedRef.current = false;
    setShowGenreFilter(false);
    setSelectedGenre('all');
    setListResetting(true);
    window.clearTimeout(resetTimerRef.current);
    resetTimerRef.current = window.setTimeout(() => setListResetting(false), GENRE_RESET_SKELETON_MS);
  };

  useLayoutEffect(() => {
    if (!filterPinnedRef.current || isImmersive) return;
    if (!isMobileViewport()) return;
    const root = scrollRef.current;
    const head = mainScrollRef.current;
    if (!root || !head) return;
    root.scrollTop = Math.max(head.offsetHeight, 0);
    setShowGenreFilter(true);
  }, [selectedGenre, isImmersive]);

  useEffect(() => {
    document.documentElement.classList.add('video-detail-page-lock');
    document.body.classList.add('video-detail-page-active');
    return () => {
      document.documentElement.classList.remove('video-detail-page-lock');
      document.body.classList.remove('video-detail-page-active');
    };
  }, []);

  const clipSession = useMemo(() => {
    if (!video?.video || video.id == null) return null;
    const query = searchParams.toString();
    return {
      id: video.id,
      kind: isConcertVideo ? MINI_VIDEO_KIND.KONSERT : MINI_VIDEO_KIND.KLIP,
      title: video.title || '',
      subtitle: artistLabel,
      cover: typeof video.img === 'string' ? video.img : '',
      src: video.video,
      route: `/music/video/${video.id}${query ? `?${query}` : ''}`,
    };
  }, [artistLabel, isConcertVideo, searchParams, video]);

  const clipMediaActive = Boolean(
    clipSession
    && session?.kind === clipSession.kind
    && String(session.id) === String(clipSession.id)
  );

  useEffect(() => {
    if (!clipSession) return;
    const el = mediaRef.current;
    if (el?.dataset.miniVideoKind !== clipSession.kind) return;
    if (String(el.dataset.miniVideoId) !== String(clipSession.id)) return;
    bindSession(clipSession);
  }, [bindSession, clipSession, mediaRef]);

  const activeMixTracks = useMemo(() => {
    if (isSharedMix) {
      if (!sharedClipOk) return [];
      return sharedMix.tracks || [];
    }
    if (!mixGenreParam) return [];
    const mix = (mixes || []).find(
      (row) => row.genre === mixGenreParam && (row.contentType || 'music') === 'klip'
    );
    return mix?.tracks || [];
  }, [isSharedMix, mixGenreParam, mixes, sharedClipOk, sharedMix]);

  const mixClipIds = useMemo(() => {
    if (!activeMixTracks.length) return [];
    return [...new Set(
      activeMixTracks
        .map((row) => Number(row?.contentId))
        .filter((n) => Number.isSafeInteger(n) && n > 0)
    )];
  }, [activeMixTracks]);

  const mixClipsQuery = useQuery({
    queryKey: ['video-detail-mix-clips', mixClipIds],
    enabled: Boolean(mixClipIds.length > 0 && !(allClips && allClips.length)),
    staleTime: 5 * 60_000,
    queryFn: ({ signal }) => fetchClipsByIds(mixClipIds.slice(0, 100), { signal }),
  });

  const mixClipsSource = allClips && allClips.length ? allClips : (mixClipsQuery.data || []);

  const mixTracks = useMemo(() => {
    if (!activeMixTracks.length) return [];
    const byId = new Map((mixClipsSource || []).map((clip) => [String(clip.id), clip]));
    const out = [];
    for (const row of activeMixTracks) {
      const clip = byId.get(String(row.contentId));
      if (!clip || matchId(clip.id, video?.id)) continue;
      out.push(clip);
    }
    return out;
  }, [activeMixTracks, mixClipsSource, video?.id]);

  const mixPlayTracks = useMemo(() => {
    if (!activeMixTracks.length) return [];
    const byId = new Map((mixClipsSource || []).map((clip) => [String(clip.id), clip]));
    const out = [];
    for (const row of activeMixTracks) {
      const clip = byId.get(String(row.contentId));
      if (clip) out.push(clip);
    }
    return out;
  }, [activeMixTracks, mixClipsSource]);

  const mixLabel = useMemo(
    () =>
      mixSectionLabel({
        genre: clipMixGenre || mixGenreParam,
        tracks: activeMixTracks,
        allMusic: mixClipsSource,
        sections: clipSections,
        t,
      }),
    [activeMixTracks, mixClipsSource, clipMixGenre, clipSections, mixGenreParam, t]
  );

  const mixBusy = isSharedMix
    ? shareLoading || (sharedClipOk && activeMixTracks.length > 0 && mixPlayTracks.length === 0)
    : Boolean(mixGenreParam) && (mixesLoading || clipsLoading || mixClipsQuery.isPending) && mixTracks.length === 0;
  const showMixColumn = isSharedMix
    ? !shareError && (shareLoading || sharedClipOk)
    : Boolean(mixGenreParam) && (mixBusy || mixTracks.length > 0);

  useEffect(() => {
    setMixRepeat(false);
    setMixShuffle(false);
    mixQueueMemoryRef.current = {};
  }, [mixGenreParam, mixShareToken]);

  useEffect(() => {
    if (!mixShareToken || shareLoading) return;
    if (shareExpired || shareError) setMixExpiredOpen(true);
  }, [mixShareToken, shareLoading, shareExpired, shareError]);

  useEffect(() => {
    if (!isSharedMix || shareLoading || !sharedMix) return;
    const type = String(sharedMix.contentType || 'music').trim().toLowerCase();
    if (type === 'klip' || type === 'clip') return;
    const lead = sharedMix.leadId || id;
    if (lead == null || lead === '') return;
    navigate(`/music/${lead}?ms=${encodeURIComponent(mixShareToken)}`, { replace: true });
  }, [id, isSharedMix, mixShareToken, navigate, shareLoading, sharedMix]);

  useEffect(() => {
    if (!isSharedMix || !sharedMix || !sharedClipOk) return undefined;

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

    document.title = `${title} | Violet`;
    setMeta('og:title', title, true);
    setMeta('og:description', `${sharedMix.tracks?.length || 0} ta klip — Violet Mix`, true);
    setMeta('og:url', window.location.href, true);
    setMeta('og:type', 'video.other', true);
    if (img) setMeta('og:image', img, true);
    setMeta('twitter:card', 'summary_large_image');
    setMeta('twitter:title', title);
    if (img) setMeta('twitter:image', img);

    return undefined;
  }, [isSharedMix, mixLabel, sharedClipOk, sharedMix]);

  const openMixVideo = (clipId) => {
    if (clipId == null || clipId === '') return;
    const params = new URLSearchParams();
    if (mixShareToken) params.set('ms', mixShareToken);
    else if (mixGenreParam) params.set('mix', mixGenreParam);
    const query = params.toString();
    navigate(`/music/video/${clipId}${query ? `?${query}` : ''}`);
  };

  const handleVideoEnded = () => {
    if (mixMode && (mixRepeat || mixShuffle) && video?.id != null) {
      const next = takeMixTrack(
        { repeat: mixRepeat, shuffle: mixShuffle, tracks: mixPlayTracks },
        mixQueueMemoryRef.current,
        video.id,
        'next'
      );
      if (next?.id != null) {
        openMixVideo(next.id);
        return;
      }
      if (next === null) return;
    }
    const idx = relatedList.findIndex((v) => v.id === video?.id);
    if (idx >= 0 && idx < relatedList.length - 1) {
      const next = relatedList[idx + 1];
      if (mixMode) openMixVideo(next.id);
      else navigate(`/music/video/${next.id}`);
    }
  };

  const handleCardClick = (clipId) => {
    if (mixMode) openMixVideo(clipId);
    else navigate(`/music/video/${clipId}`);
  };

  const getArtistName = (artistId) => formatArtistNames(artistId, getArtistById);

  const handleDownload = () => {
    if (!video?.video) return;
    const link = document.createElement('a');
    link.href = video.video;
    link.download = `${video.title || 'video'}.mp4`;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const renderMixCards = () => (
    mixBusy
      ? trendSkeletonItems.map((item) => <VideoTrendCardSkeleton key={item.id} />)
      : mixTracks.map((item) => (
          <VideoDetailTrendCard
            key={item.id}
            item={item}
            isActive={false}
            onClick={() => openMixVideo(item.id)}
            getArtistName={getArtistName}
          />
        ))
  );

  const renderRelatedColumn = () => (
    <>
      {showTrendSectionSkeleton ? (
        <SkeletonLoader
          variant="video-detail-trend-title"
          className="video-detail-trend-title video-detail-trend-title--side video-detail-trend-title-skeleton"
        />
      ) : (
        <h3 className="video-detail-trend-title video-detail-trend-title--side">
          {t(relatedTitleKey, relatedTitleDefault)}
        </h3>
      )}
      <div ref={trendGridRef} className="video-detail-trend-grid">
        {showTrendSectionSkeleton || listResetting
          ? trendItemsToRender.map((item, index) => (
              <VideoTrendCardSkeleton
                key={item.id}
                cardRef={index === 0 ? trendItemRef : undefined}
              />
            ))
          : trendItemsToRender.map((item, index) => (
              <VideoDetailTrendCard
                key={item.id}
                item={item}
                isActive={item.id === video?.id}
                onClick={() => handleCardClick(item.id)}
                getArtistName={getArtistName}
                cardRef={index === 0 ? trendItemRef : undefined}
              />
            ))}
        {!showTrendSectionSkeleton && !listResetting && isFetchingNextRelated &&
          Array.from({ length: 3 }, (_, idx) => (
            <VideoTrendCardSkeleton key={`video-related-next-${idx}`} />
          ))}
      </div>
      {hasMoreTrend && (
        <div ref={trendSentinelRef} aria-hidden="true" style={{ height: 1 }} />
      )}
    </>
  );

  if (!video && !videosLoading) {
    return (
      <div className="video-detail">
        <div className="video-detail-error">Video topilmadi</div>
      </div>
    );
  }

  return (
    <div
      className={['video-detail', sheetClassNames].filter(Boolean).join(' ')}
      style={sheetStyle}
      aria-busy={showHeroDataSkeleton || undefined}
    >
      <div className="video-detail-container">
        <ChatMusicMixExpiredModal
          open={mixExpiredOpen}
          lang={mixNoticeLang}
          onClose={() => setMixExpiredOpen(false)}
        />
        <div className="video-detail-layout">
          <div
            className="video-detail-pin"
            ref={pinRef}
            {...pinTouchHandlers}
          >
            <div className="video-detail-player-wrap">
              {video?.video ? (
                <MusicVideoPlayer
                  ref={videoRef}
                  sharedMediaRef={mediaRef}
                  onMediaSlot={registerDetailSlot}
                  mediaActive={clipMediaActive}
                  onActivate={clipSession ? () => activateSession(clipSession) : null}
                  src={video.video}
                  poster={video.img}
                  autoPlay
                  onEnded={handleVideoEnded}
                  onExpandToggle={isMobileViewport() ? handleExpandToggle : undefined}
                  expanded={isImmersive}
                  contentType={isConcertVideo ? 'concert' : 'clip'}
                  clip={video}
                  contentId={video.id}
                  categoryNameMusic={video.categoryNameMusic}
                  genre={video.genre}
                />
              ) : null}
            </div>
          </div>

          <div
            className={`video-detail-body-scroll${showGenreFilter ? ' is-filter-pinned' : ''}`}
            ref={scrollRef}
            onScroll={handleBodyScroll}
            {...scrollTouchHandlers}
          >
            <div className="video-detail-main-scroll" ref={mainScrollRef}>
              <div className="video-detail-top">
              <div className="video-detail-heading view-count-heading">
              <div
                className={`video-detail-info${showInfoSkeleton ? ' video-detail-info--skeleton' : ''}`}
                aria-busy={showInfoSkeleton || undefined}
              >
                {showInfoSkeleton ? (
                  <>
                    <SkeletonLoader variant="video-detail-info-artist" />
                    <SkeletonLoader variant="video-detail-info-title" />
                  </>
                ) : (
                  <>
                    {artistLabel ? <span className="video-detail-artist-name">{artistLabel}</span> : null}
                    {artistLabel ? <span className="video-detail-info-sep"> - </span> : null}
                    <span className="video-detail-title">{video.title}</span>
                  </>
                )}
              </div>

              {!showInfoSkeleton && video?.id != null && (
                <div className="view-count-meta-row">
                  <ViewCount
                    itemId={video.id}
                    type={wishlistType}
                    variant="text"
                  />
                  <UploadedAtTime at={video.createdAt || video.uploadedAt} />
                </div>
              )}
              </div>

              <ClipMovieFilmLink clip={video}>
              <div
                className="video-detail-actions"
                aria-busy={showActionsSkeleton || undefined}
              >
                {showActionsSkeleton ? (
                  <div className="video-detail-actions-scroll video-detail-actions--skeleton" aria-hidden="true">
                    {Array.from({ length: ACTION_SKELETON_COUNT }, (_, i) => (
                      <SkeletonLoader
                        key={`video-action-skel-${i}`}
                        variant={i < 2 ? 'video-detail-action-sm' : 'video-detail-action'}
                      />
                    ))}
                  </div>
                ) : (
                  <ScrollTouch className="video-detail-actions-scroll">
                    <LikeButton
                      contentId={String(video.id)}
                      persistKey={`video_${video.id}`}
                      initialLikeCount={videoLikeCount}
                      initialDislikeCount={videoDislikeCount}
                      likeMeta={{
                        category: wishlistType,
                        title: video?.title || '',
                        image: video?.img || '',
                        route: `/music/video/${video.id}`,
                      }}
                    />
                    <ClipMovieFilmButton />
                    <button
                      type="button"
                      className="video-detail-action-btn video-detail-download-btn"
                      onClick={handleDownload}
                      aria-label="Yuklab olish"
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                        <polyline points="7 10 12 15 17 10" />
                        <line x1="12" y1="15" x2="12" y2="3" />
                      </svg>
                      <span>Yuklab olish</span>
                    </button>
                    <div className="video-detail-share-wrap">
                      <ShareButton
                        movie={video}
                        contentKind={isConcertVideo ? 'concert' : 'clip'}
                        sharePath={`/music/video/${video.id}`}
                        dropdownInPortal
                        label="Ulashish"
                      />
                    </div>
                    <button
                      type="button"
                      className={`video-detail-action-btn video-detail-save-btn ${isInWishlist(video.id, wishlistType) ? 'active' : ''}`}
                      onClick={() => toggleWishlist(video.id, wishlistType)}
                      aria-label="Saqlash"
                    >
                      <svg viewBox="0 0 24 24" fill={isInWishlist(video.id, wishlistType) ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                      </svg>
                      <span>Saqlash</span>
                    </button>
                    <Repost
                      className="video-detail-action-btn video-detail-repost-btn"
                      label="Repost"
                      item={{
                        id: video.id,
                        type: wishlistType,
                        title: video.title || '',
                        artistName: artistLabel,
                        image: video.img || '/img/movie1.jpg',
                        route: `/music/video/${video.id}`,
                      }}
                    />
                  </ScrollTouch>
                )}
              </div>
              {!showActionsSkeleton ? <ClipMovieFilmCard /> : null}
              </ClipMovieFilmLink>
            </div>

            {showChannelCard && (
              <div
                className={`video-detail-artist-card${
                  showChannelCardDataSkeleton ? ' video-detail-artist-card--skeleton' : ''
                }`}
                onClick={() => {
                  if (showChannelCardDataSkeleton || !channel?.id) return;
                  navigate(`/channel/${encodeURIComponent(channel.id)}`);
                }}
                style={
                  showChannelCardDataSkeleton || !channel?.id ? { cursor: 'default' } : undefined
                }
                aria-busy={showChannelCardDataSkeleton || showChannelImgSkeleton || undefined}
              >
                {showChannelCardDataSkeleton ? (
                  <>
                    <SkeletonLoader variant="music-detail-artist-card-img" />
                    <div className="video-detail-artist-card-info">
                      <SkeletonLoader variant="music-detail-artist-card-name" />
                      <div className="artist-detail-stat-item video-detail-artist-stat video-detail-artist-stat--skeleton">
                        <SkeletonLoader variant="music-detail-artist-stat-num" />
                        <SkeletonLoader variant="music-detail-artist-stat-label" />
                      </div>
                    </div>
                    <SkeletonLoader
                      variant="music-detail-following-btn"
                      className="video-detail-artist-card-btn"
                    />
                  </>
                ) : (
                  <>
                    <div className="video-detail-artist-card-img-wrap">
                      {showChannelImgSkeleton && (
                        <SkeletonLoader
                          variant="music-detail-artist-card-img"
                          className="video-detail-artist-card-img--skeleton"
                        />
                      )}
                      {channelImgSrc && (
                        <img
                          ref={channelImg.imgRef}
                          src={channelImgSrc}
                          alt={channel.name}
                          className={`video-detail-artist-card-img${
                            showChannelImgSkeleton ? ' video-detail-artist-card-img--loading' : ''
                          }`}
                          onLoad={channelImg.onLoad}
                          onError={channelImg.onError}
                        />
                      )}
                    </div>
                    <div className="video-detail-artist-card-info">
                      <span className="video-detail-artist-card-name">{channel.name}</span>
                      <div className="artist-detail-stat-item video-detail-artist-stat">
                        <span className="artist-detail-track-num">{formatCount(channelSubscribers)}</span>
                        <span className="artist-detail-track-label">Obunachi</span>
                      </div>
                    </div>
                    <FollowingButton
                      artistId={channel.id}
                      entityType="channel"
                      wrapperClassName="video-detail-artist-card-btn"
                      stopPropagation
                    />
                  </>
                )}
              </div>
            )}

            {video && (
              <MovieComments
                key={String(id)}
                ref={commentsRef}
                movieId={`music:${String(id)}`}
                targetType={wishlistType}
                mobileSheetUi
              />
            )}
            {video && !isConcertVideo ? <ClipCreators video={video} /> : null}
            <RecommendedClips
              klip={video}
              titleKey="music.similarClips"
              forceSkeleton={showHeroDataSkeleton}
            />
            <SimilarSongs
              klip={video}
              titleKey="music.recommendedMusic"
              source="detailRecommend"
              forceSkeleton={showHeroDataSkeleton}
            />
            <AlbumsForYou
              klip={video}
              source={String(video?.type || '') === 'klip' ? 'albumHomeFeed' : undefined}
              forceSkeleton={showHeroDataSkeleton}
            />
            </div>

            <div
              className={`video-detail-sticky-bar${showGenreFilter ? ' is-filter' : ''}`}
            >
              {showTrendSectionSkeleton ? (
                <SkeletonLoader
                  variant="video-detail-trend-title"
                  className="video-detail-sticky-title video-detail-trend-title-skeleton"
                />
              ) : (
                <h3 className="video-detail-sticky-title">
                  <span className="video-detail-sticky-title-text">
                    {t(relatedTitleKey, relatedTitleDefault)}
                  </span>
                  {selectedGenre !== 'all' ? (
                    <button
                      type="button"
                      className="video-detail-sticky-title-reset"
                      aria-label={t('triller.filterAll', 'Barchasi')}
                      onClick={handleResetGenre}
                    >
                      <svg viewBox="4 4 16 16" aria-hidden="true">
                        <path
                          fill="currentColor"
                          d="M17.65 6.35A7.95 7.95 0 0 0 12 4a8 8 0 1 0 7.75 10h-2.1A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"
                        />
                      </svg>
                    </button>
                  ) : null}
                </h3>
              )}
              <div
                className="video-detail-sticky-filter"
                aria-hidden={!showGenreFilter}
              >
                <MusicVideoGenreFilter
                  genres={genreOptions}
                  selectedId={selectedGenre}
                  onSelect={handleGenreSelect}
                />
              </div>
            </div>

            {showMixColumn && !narrowMix ? (
              <div className="video-detail-side">
                <MusicDetailMixList
                  label={mixLabel}
                  busy={mixBusy}
                  dominantColor={pageDominantColor}
                  repeat={mixRepeat}
                  shuffle={mixShuffle}
                  onToggleRepeat={() => setMixRepeat((on) => !on)}
                  onToggleShuffle={() => setMixShuffle((on) => !on)}
                  musicId={video?.id}
                  mixGenre={clipMixGenre}
                  contentType="klip"
                  existingShareToken={isSharedMix ? mixShareToken : ''}
                  existingShareCover={isSharedMix ? String(sharedMix?.coverImg || '') : ''}
                  hideMoreActions={isSharedMix}
                >
                  {renderMixCards()}
                </MusicDetailMixList>
                <div className="video-detail-right-scroll">
                  {renderRelatedColumn()}
                </div>
              </div>
            ) : (
              <div className="video-detail-right-scroll">
                {renderRelatedColumn()}
              </div>
            )}
          </div>
        </div>
      </div>

      {showMixColumn && narrowMix && (
        <MusicDetailMixSheet
          label={mixLabel}
          busy={mixBusy}
          dominantColor={pageDominantColor}
          repeat={mixRepeat}
          shuffle={mixShuffle}
          onToggleRepeat={() => setMixRepeat((on) => !on)}
          onToggleShuffle={() => setMixShuffle((on) => !on)}
          musicId={video?.id}
          mixGenre={clipMixGenre}
          contentType="klip"
          existingShareToken={isSharedMix ? mixShareToken : ''}
          existingShareCover={isSharedMix ? String(sharedMix?.coverImg || '') : ''}
          hideMoreActions={isSharedMix}
        >
          {renderMixCards()}
        </MusicDetailMixSheet>
      )}
    </div>
  );
};

export default VideoPage;
