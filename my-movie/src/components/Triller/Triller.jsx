import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { useContentLanguage } from '../../context/ContentLanguageContext';
import { getLocalizedField } from '../../utils/shortsMovieUtils';
import { fetchTrillerById } from '../../api/trillersApi';
import { usePagedTrillers } from '../../hooks/usePagedTrillers';
import { fetchMovieById } from '../../api/moviesApi';
import VideoPlayerControls from '../VideoPlayerControls/VideoPlayerControls';
import { MINI_VIDEO_KIND } from '../../MiniVideo/miniVideoSession';
import { useMiniVideoPlayback } from '../../MiniVideo/MiniVideoPlaybackContext';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';
import TrillerSideCard from './TrillerSideCard';
import MediaGenreFilter from './MediaGenreFilter';
import TrillerMetaRow from './TrillerMetaRow';
import TrillerDescription from './TrillerDescription';
import MovieComments from '../MovieDetail/MovieComments';
import ViewCount from '../ViewCount/ViewCount';
import UploadedAtTime from '../UploadedAtTime/UploadedAtTime';
import ChanelDetailProfile from '../Chanel/ChanelDetailProfile';
import './Triller.css';

const MOBILE_MAX = 900;
const SHEET_ACTIVATE_PX = 18;
const SHEET_FLING_VELOCITY = 0.72;
const SHEET_FLING_MIN_RATIO = 0.18;
const SHEET_SETTLE_MS = 420;
const SIDE_SKELETON_COUNT = 6;
const SIDE_PAGE_SIZE = 6;
const GENRE_RESET_SKELETON_MS = 700;
const trillerRetry = (count, error) => count < 2 && ![409, 410].includes(error?.status);
const trillerRetryDelay = (attemptIndex, error) =>
  error?.status === 429 ? 1500 : Math.min(800 * (attemptIndex + 1), 2500);

const TrillerCommentsSkeleton = ({ className = '', count = 4 }) => (
  <div className={`triller-comments${className ? ` ${className}` : ''}`} aria-hidden="true">
    <div className="movie-detail-comments">
      <SkeletonLoader variant="triller-comments-title" />
      <div className="movie-detail-comments-list">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="movie-detail-comment-item">
            <div className="movie-detail-comment-main">
              <SkeletonLoader variant="movie-detail-comment-avatar" />
              <div className="movie-detail-comment-body">
                <SkeletonLoader variant="movie-detail-comment-author" />
                <SkeletonLoader variant="movie-detail-comment-text" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

const emptySheetDrag = () => ({
  active: false,
  mode: null,
  startY: 0,
  startX: 0,
  canDrag: false,
  locked: false,
  rawDy: 0,
  lastY: 0,
  lastT: 0,
  velocity: 0,
});

const isMobileViewport = () =>
  typeof window !== 'undefined' && window.innerWidth <= MOBILE_MAX;

const getSheetThreshold = () =>
  (typeof window !== 'undefined' ? window.innerHeight : 800) * 0.35;

const Triller = ({ activeId }) => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { contentLang } = useContentLanguage();
  const { mediaRef, session, bindSession, activateSession, registerDetailSlot, registerDetailKey } = useMiniVideoPlayback();
  const scrollRef = useRef(null);
  const pinRef = useRef(null);
  const mobileTitleRef = useRef(null);
  const filterPinnedRef = useRef(false);
  const sheetDragRef = useRef(emptySheetDrag());
  const isImmersiveVideoRef = useRef(false);
  const sheetSettlingRef = useRef(null);
  const settleTimerRef = useRef(null);
  const resetTimerRef = useRef(0);

  const [selectedGenre, setSelectedGenre] = useState('all');
  const [showGenreFilter, setShowGenreFilter] = useState(false);
  const [listResetting, setListResetting] = useState(false);
  const [isImmersiveVideo, setIsImmersiveVideo] = useState(false);
  const [sheetDragProgress, setSheetDragProgress] = useState(0);
  const [isSheetDragging, setIsSheetDragging] = useState(false);
  const [sheetGesture, setSheetGesture] = useState(null);
  const [sheetSettling, setSheetSettling] = useState(null);
  const [sheetSnap, setSheetSnap] = useState(false);

  const hasActiveId = activeId != null && String(activeId) !== '';
  const getSideLimit = useCallback(() => SIDE_PAGE_SIZE, []);
  const {
    items: list = [],
    hasLoaded: sideHasLoaded,
    isLoading: isSideLoading,
    hasMore,
    isFetchingNextPage,
    fetchNextPage,
    error: sideError,
    refresh: refreshSide,
  } = usePagedTrillers({
    enabled: true,
    getLimit: getSideLimit,
    preserveOrder: true,
    retry: trillerRetry,
    retryDelay: trillerRetryDelay,
  });

  const resolvedActiveId = hasActiveId ? activeId : list[0]?.id ?? null;
  const activeQuery = useQuery({
    queryKey: ['triller-detail', String(resolvedActiveId || '')],
    queryFn: ({ signal }) => fetchTrillerById(resolvedActiveId, signal),
    enabled: resolvedActiveId != null && String(resolvedActiveId) !== '',
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const activeTriller = useMemo(() => {
    if (hasActiveId) {
      return activeQuery.data ?? null;
    }
    // Detail endpoint full description bilan kelgach list[0] ustiga birlashtiramiz.
    return activeQuery.data ?? list[0] ?? null;
  }, [hasActiveId, activeQuery.data, list]);

  const isPending = hasActiveId
    ? activeQuery.isPending
    : !sideHasLoaded && isSideLoading;
  const isError = hasActiveId
    ? activeQuery.isError
    : Boolean(sideError && list.length === 0);
  const loadMoreRef = useRef(null);

  useEffect(() => {
    const node = loadMoreRef.current;
    if (!node || !hasMore || isFetchingNextPage || sideError || listResetting) return undefined;
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          fetchNextPage(SIDE_PAGE_SIZE);
        }
      },
      { root: null, rootMargin: '0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, isFetchingNextPage, sideError, listResetting, fetchNextPage, list.length, selectedGenre]);

  const franchiseMovieId = activeTriller?.franchiseMovieId;
  const { data: promoMovie = null } = useQuery({
    queryKey: ['triller-franchise-movie', franchiseMovieId],
    queryFn: ({ signal }) => fetchMovieById(franchiseMovieId, signal),
    enabled: franchiseMovieId != null && franchiseMovieId !== '',
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const sideTrillers = useMemo(() => {
    if (!activeTriller) return list;
    return list.filter((item) => item.id !== activeTriller.id);
  }, [list, activeTriller]);

  const genreOptions = useMemo(() => {
    const map = new Map();
    for (const item of sideTrillers) {
      const genre = item?.trillerGenre;
      if (!genre || typeof genre !== 'object') continue;
      const id = String(genre.uz || genre.ru || '').trim();
      if (!id || map.has(id)) continue;
      map.set(id, {
        id,
        label: getLocalizedField(genre, contentLang) || id,
      });
    }
    return Array.from(map.values());
  }, [sideTrillers, contentLang]);

  useEffect(() => {
    if (selectedGenre === 'all') return;
    if (genreOptions.some((genre) => genre.id === selectedGenre)) return;
    setSelectedGenre('all');
  }, [genreOptions, selectedGenre]);

  const filteredSideTrillers = useMemo(() => {
    if (selectedGenre === 'all') return sideTrillers;
    return sideTrillers.filter(
      (item) => String(item?.trillerGenre?.uz || '').trim() === selectedGenre
    );
  }, [sideTrillers, selectedGenre]);

  const videoSrc = getLocalizedField(activeTriller?.video, contentLang);
  const title = getLocalizedField(activeTriller?.title, contentLang);
  const poster = getLocalizedField(activeTriller?.videoImg, contentLang);
  const forYouTitle = t('triller.forYou', 'Sizga yoqadi');
  const commentsMovieId =
    activeTriller?.id != null ? `triller:${String(activeTriller.id)}` : '';

  const setSheetProgress = (progress) => {
    setSheetDragProgress(Math.max(0, Math.min(1, progress)));
  };

  const clearSettleTimer = () => {
    if (settleTimerRef.current) {
      clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  };

  const resetSheetVisual = () => {
    setSheetProgress(0);
    setIsSheetDragging(false);
    setSheetGesture(null);
    setSheetSettling(null);
    sheetSettlingRef.current = null;
    sheetDragRef.current = emptySheetDrag();
  };

  const snapThenClearMotion = (apply) => {
    setSheetSnap(true);
    apply();
    requestAnimationFrame(() => {
      requestAnimationFrame(() => setSheetSnap(false));
    });
  };

  const animateCommitExpand = () => {
    if (sheetSettlingRef.current === 'expand') return;
    clearSettleTimer();
    setIsSheetDragging(false);
    setSheetGesture('expand');
    setSheetSettling('expand');
    sheetSettlingRef.current = 'expand';
    requestAnimationFrame(() => setSheetProgress(1));
    settleTimerRef.current = setTimeout(() => {
      sheetSettlingRef.current = null;
      snapThenClearMotion(() => {
        isImmersiveVideoRef.current = true;
        setIsImmersiveVideo(true);
        setSheetSettling(null);
        setSheetGesture(null);
        setSheetProgress(0);
      });
    }, SHEET_SETTLE_MS);
  };

  const animateCommitCollapse = () => {
    if (sheetSettlingRef.current === 'collapse') return;
    clearSettleTimer();
    setIsSheetDragging(false);
    setSheetGesture('collapse');
    setSheetSettling('collapse');
    sheetSettlingRef.current = 'collapse';
    requestAnimationFrame(() => setSheetProgress(1));
    settleTimerRef.current = setTimeout(() => {
      sheetSettlingRef.current = null;
      snapThenClearMotion(() => {
        isImmersiveVideoRef.current = false;
        setIsImmersiveVideo(false);
        setSheetSettling(null);
        setSheetGesture(null);
        setSheetProgress(0);
      });
    }, SHEET_SETTLE_MS);
  };

  const collapseImmersiveVideo = ({ instant = false } = {}) => {
    if (!instant && isMobileViewport() && isImmersiveVideoRef.current && !sheetSettlingRef.current) {
      animateCommitCollapse();
      return;
    }
    clearSettleTimer();
    isImmersiveVideoRef.current = false;
    setIsImmersiveVideo(false);
    resetSheetVisual();
  };

  const expandImmersiveVideo = ({ instant = false } = {}) => {
    if (!instant && isMobileViewport() && !isImmersiveVideoRef.current && !sheetSettlingRef.current) {
      animateCommitExpand();
      return;
    }
    clearSettleTimer();
    isImmersiveVideoRef.current = true;
    setIsImmersiveVideo(true);
    resetSheetVisual();
  };

  const updateSheetVelocity = (clientY) => {
    const now = performance.now();
    const prev = sheetDragRef.current;
    const dt = Math.max(now - (prev.lastT || now), 1);
    const vy = (clientY - (prev.lastY || clientY)) / dt;
    sheetDragRef.current.lastY = clientY;
    sheetDragRef.current.lastT = now;
    sheetDragRef.current.velocity = prev.velocity * 0.65 + vy * 0.35;
  };

  const shouldCommitSheet = (rawAbs, velocitySigned, direction) => {
    const threshold = getSheetThreshold();
    if (rawAbs >= threshold) return true;
    const flingOk =
      direction === 'expand'
        ? velocitySigned >= SHEET_FLING_VELOCITY
        : velocitySigned <= -SHEET_FLING_VELOCITY;
    return flingOk && rawAbs >= threshold * SHEET_FLING_MIN_RATIO;
  };

  /* Expand: scroll-area tepada, pastga tortish */
  const handleSheetTouchStart = (e) => {
    if (!isMobileViewport() || isImmersiveVideoRef.current || sheetSettlingRef.current) return;
    const scrollEl = scrollRef.current;
    if (!scrollEl || scrollEl.scrollTop > 2) return;
    const touch = e.touches[0];
    if (!touch) return;
    const now = performance.now();
    sheetDragRef.current = {
      active: true,
      mode: 'expand',
      startY: touch.clientY,
      startX: touch.clientX,
      canDrag: true,
      locked: false,
      rawDy: 0,
      lastY: touch.clientY,
      lastT: now,
      velocity: 0,
    };
  };

  const handleSheetTouchMove = (e) => {
    const drag = sheetDragRef.current;
    if (
      !drag.active ||
      drag.mode !== 'expand' ||
      !drag.canDrag ||
      isImmersiveVideoRef.current ||
      sheetSettlingRef.current
    ) {
      return;
    }
    const touch = e.touches[0];
    if (!touch) return;
    const rawDy = touch.clientY - drag.startY;
    const dx = Math.abs(touch.clientX - drag.startX);

    if (rawDy < -SHEET_ACTIVATE_PX && !drag.locked) {
      sheetDragRef.current.canDrag = false;
      resetSheetVisual();
      return;
    }

    if (rawDy <= 0) return;

    if (!drag.locked) {
      if (rawDy < SHEET_ACTIVATE_PX || rawDy < dx * 1.15) return;
      sheetDragRef.current.locked = true;
      setSheetGesture('expand');
      setIsSheetDragging(true);
    }

    if (e.cancelable) e.preventDefault();
    updateSheetVelocity(touch.clientY);
    sheetDragRef.current.rawDy = rawDy;
    const threshold = getSheetThreshold();
    setSheetProgress(Math.min(rawDy / (threshold * 1.25), 1));
  };

  const handleSheetTouchEnd = () => {
    const drag = sheetDragRef.current;
    if (!drag.active || drag.mode !== 'expand') return;
    const rawDy = drag.rawDy;
    const velocity = drag.velocity;
    const wasLocked = drag.locked;
    sheetDragRef.current = emptySheetDrag();
    setIsSheetDragging(false);

    if (wasLocked && shouldCommitSheet(rawDy, velocity, 'expand')) {
      expandImmersiveVideo();
    } else {
      setSheetGesture(null);
      requestAnimationFrame(() => setSheetProgress(0));
    }
  };

  const isCollapseIgnoreTarget = (target) => {
    if (!(target instanceof Element)) return false;
    return Boolean(
      target.closest('.trailer-modal-control-btn') ||
        target.closest('.trailer-modal-progress-container') ||
        target.closest('.trailer-modal-icon-btn') ||
        target.closest('input') ||
        target.closest('.trailer-modal-speed-menu') ||
        target.closest('.watch-settings-modal') ||
        target.closest('.watch-settings-modal-backdrop')
    );
  };

  /* Collapse: video pin ichida yuqoriga */
  const handleCollapseTouchStart = (e) => {
    if (!isMobileViewport() || !isImmersiveVideoRef.current || sheetSettlingRef.current) return;
    if (isCollapseIgnoreTarget(e.target)) return;
    const touch = e.touches[0];
    if (!touch) return;
    const now = performance.now();
    sheetDragRef.current = {
      active: true,
      mode: 'collapse',
      startY: touch.clientY,
      startX: touch.clientX,
      canDrag: true,
      locked: false,
      rawDy: 0,
      lastY: touch.clientY,
      lastT: now,
      velocity: 0,
    };
  };

  const handleCollapseTouchMove = (e) => {
    const drag = sheetDragRef.current;
    if (
      !drag.active ||
      drag.mode !== 'collapse' ||
      !drag.canDrag ||
      !isImmersiveVideoRef.current ||
      sheetSettlingRef.current
    ) {
      return;
    }
    const touch = e.touches[0];
    if (!touch) return;
    const rawDy = touch.clientY - drag.startY;
    const upDy = -rawDy;
    const dx = Math.abs(touch.clientX - drag.startX);

    if (rawDy > SHEET_ACTIVATE_PX && !drag.locked) {
      sheetDragRef.current.canDrag = false;
      resetSheetVisual();
      return;
    }

    if (upDy <= 0) return;

    if (!drag.locked) {
      if (upDy < SHEET_ACTIVATE_PX || upDy < dx * 1.15) return;
      sheetDragRef.current.locked = true;
      setSheetGesture('collapse');
      setIsSheetDragging(true);
    }

    if (e.cancelable) e.preventDefault();
    updateSheetVelocity(touch.clientY);
    sheetDragRef.current.rawDy = rawDy;
    const threshold = getSheetThreshold();
    setSheetProgress(Math.min(upDy / (threshold * 1.25), 1));
  };

  const handleCollapseTouchEnd = () => {
    const drag = sheetDragRef.current;
    if (!drag.active || drag.mode !== 'collapse') return;
    const upDy = Math.max(-drag.rawDy, 0);
    const velocity = drag.velocity;
    const wasLocked = drag.locked;
    const threshold = getSheetThreshold();
    const progressSnapshot = Math.min(upDy / (threshold * 1.25), 1);
    sheetDragRef.current = emptySheetDrag();
    setIsSheetDragging(false);

    if (wasLocked && shouldCommitSheet(upDy, velocity, 'collapse')) {
      collapseImmersiveVideo();
    } else if (wasLocked && progressSnapshot > 0.02) {
      requestAnimationFrame(() => {
        setSheetProgress(0);
        requestAnimationFrame(() => setSheetGesture(null));
      });
    } else {
      setSheetGesture(null);
      setSheetProgress(0);
    }
  };

  const handleExpandToggle = (e) => {
    e?.stopPropagation?.();
    if (isImmersiveVideoRef.current || isImmersiveVideo) collapseImmersiveVideo();
    else expandImmersiveVideo();
  };

  useEffect(() => {
    setSelectedGenre('all');
    setShowGenreFilter(false);
    setListResetting(false);
    window.clearTimeout(resetTimerRef.current);
    filterPinnedRef.current = false;
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    collapseImmersiveVideo({ instant: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTriller?.id]);

  useEffect(() => () => window.clearTimeout(resetTimerRef.current), []);

  useEffect(() => {
    isImmersiveVideoRef.current = isImmersiveVideo;
  }, [isImmersiveVideo]);

  useEffect(
    () => () => {
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
    },
    []
  );

  const sheetHandlersRef = useRef({
    onExpandMove: handleSheetTouchMove,
    onCollapseMove: handleCollapseTouchMove,
  });
  sheetHandlersRef.current.onExpandMove = handleSheetTouchMove;
  sheetHandlersRef.current.onCollapseMove = handleCollapseTouchMove;

  /* touchmove: preventDefault uchun non-passive */
  useEffect(() => {
    const scrollEl = scrollRef.current;
    const pinEl = pinRef.current;
    if (!scrollEl && !pinEl) return undefined;

    const onScrollMove = (e) => sheetHandlersRef.current.onExpandMove(e);
    const onPinMove = (e) => sheetHandlersRef.current.onCollapseMove(e);

    scrollEl?.addEventListener('touchmove', onScrollMove, { passive: false });
    pinEl?.addEventListener('touchmove', onPinMove, { passive: false });
    return () => {
      scrollEl?.removeEventListener('touchmove', onScrollMove);
      pinEl?.removeEventListener('touchmove', onPinMove);
    };
  }, [activeTriller?.id, isPending, isError]);
  const handleScrollAreaScroll = () => {
    if (isImmersiveVideoRef.current) return;
    const root = scrollRef.current;
    const titleEl = mobileTitleRef.current;
    if (!root || !titleEl) return;

    const threshold = Math.max(titleEl.offsetHeight - 2, 0);
    const top = root.scrollTop;

    // Video tagiga yopishganda filter. Video filtrdan pastga tushsa title.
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

  useLayoutEffect(() => {
    if (!filterPinnedRef.current || isImmersiveVideo) return;
    const root = scrollRef.current;
    const titleEl = mobileTitleRef.current;
    if (!root || !titleEl) return;

    const threshold = Math.max(titleEl.offsetHeight, 0);
    root.scrollTop = threshold;
    setShowGenreFilter(true);
  }, [selectedGenre, isImmersiveVideo]);

  const handleGenreSelect = (id) => {
    filterPinnedRef.current = true;
    setShowGenreFilter(true);
    setSelectedGenre(id);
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

  const handleSelect = (item) => {
    if (!item?.id) return;
    navigate(`/triller/${item.id}`, { replace: true });
  };

  const trillerSession = useMemo(() => {
    if (!activeTriller?.id || !videoSrc) return null;
    return {
      kind: MINI_VIDEO_KIND.TRILLER,
      id: activeTriller.id,
      title: title || '',
      cover: poster || '',
      src: encodeURI(videoSrc),
      route: `/triller/${activeTriller.id}`,
    };
  }, [activeTriller?.id, poster, title, videoSrc]);

  const mediaActive = Boolean(
    trillerSession
    && session?.kind === MINI_VIDEO_KIND.TRILLER
    && String(session.id) === String(trillerSession.id)
  );

  useLayoutEffect(() => {
    registerDetailKey(trillerSession?.id ?? null);
  }, [registerDetailKey, trillerSession?.id]);

  useLayoutEffect(() => () => registerDetailKey(null), [registerDetailKey]);

  useEffect(() => {
    if (!trillerSession) return;
    const el = mediaRef.current;
    if (el?.dataset.miniVideoKind !== MINI_VIDEO_KIND.TRILLER) return;
    if (String(el.dataset.miniVideoId) !== String(trillerSession.id)) return;
    bindSession(trillerSession);
  }, [bindSession, mediaRef, trillerSession]);

  const showLoading = Boolean(isPending);

  if (!showLoading && (isError || !activeTriller)) {
    return (
      <div className="triller triller--empty">
        <p>Triller topilmadi</p>
      </div>
    );
  }

  const trillerClassName = [
    'triller',
    showLoading ? 'triller--loading' : '',
    isImmersiveVideo ? 'triller--immersive' : '',
    isSheetDragging ? 'triller--sheet-dragging' : '',
    sheetGesture === 'collapse' || sheetSettling === 'collapse' ? 'triller--collapsing' : '',
    sheetSettling === 'expand' ? 'triller--expanding' : '',
    sheetSnap ? 'triller--snap' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const trillerStyle = isMobileViewport()
    ? { '--triller-sheet-progress': sheetDragProgress }
    : undefined;

  const sideLoading = showLoading || listResetting || (!sideHasLoaded && isSideLoading);
  const sideItems = sideLoading
    ? Array.from({ length: SIDE_SKELETON_COUNT }, (_, i) => ({ id: `sk-side-${i}` }))
    : filteredSideTrillers;

  return (
    <div className={trillerClassName} style={trillerStyle} aria-busy={showLoading || undefined}>
      <div className="triller-main">
        <div className="triller-primary">
          <div
            className="triller-pin"
            ref={pinRef}
            onTouchStart={showLoading ? undefined : handleCollapseTouchStart}
            onTouchEnd={showLoading ? undefined : handleCollapseTouchEnd}
            onTouchCancel={showLoading ? undefined : handleCollapseTouchEnd}
          >
            <div className="triller-player-frame">
              <VideoPlayerControls
                src={trillerSession?.src || ''}
                poster={poster || undefined}
                resetKey={activeTriller?.id ?? 'triller-pending'}
                videoClassName="trailer-modal-video"
                objectFit="contain"
                onExpandToggle={
                  !showLoading && isMobileViewport() ? handleExpandToggle : undefined
                }
                expanded={isImmersiveVideo}
                sharedMediaRef={mediaRef}
                onMediaSlot={registerDetailSlot}
                mediaActive={mediaActive}
                onActivate={trillerSession ? () => activateSession(trillerSession) : null}
                promoMovie={showLoading ? null : promoMovie}
              />
            </div>
          </div>
          <div className="triller-primary-info">
            <div className="triller-heading triller-heading--desktop view-count-heading">
              {showLoading ? (
                <SkeletonLoader
                  variant="triller-player-title"
                  className="triller-player-title triller-player-title--desktop"
                />
              ) : title ? (
                <h1 className="triller-player-title triller-player-title--desktop">{title}</h1>
              ) : null}
              {!showLoading && activeTriller?.id != null ? (
                <div className="view-count-meta-row">
                  <ViewCount
                    itemId={activeTriller.id}
                    type="triller"
                    variant="text"
                    className="view-count-text triller-view-count"
                  />
                  <UploadedAtTime at={activeTriller.createdAt || activeTriller.uploadedAt} />
                </div>
              ) : null}
            </div>
            <TrillerMetaRow
              className="triller-meta-row--desktop"
              loading={showLoading}
              trillerId={activeTriller?.id}
              like={activeTriller?.like}
              dislike={activeTriller?.dislike}
              reytingImdb={activeTriller?.reytingImdb}
              reytingKinopoisk={activeTriller?.reytingKinopoisk}
              title={title}
              image={poster}
            />
            {!showLoading && activeTriller?.channelId ? (
              <div className="triller-channel triller-channel--desktop">
                <ChanelDetailProfile channelId={activeTriller.channelId} />
              </div>
            ) : null}
            <TrillerDescription
              className="triller-description--desktop"
              loading={showLoading}
              description={activeTriller?.description}
            />
            {showLoading ? (
              <TrillerCommentsSkeleton className="triller-comments--desktop" count={4} />
            ) : commentsMovieId ? (
              <div className="triller-comments triller-comments--desktop">
                <MovieComments
                key={`triller-comments-desktop-${activeTriller.id}`}
                movieId={commentsMovieId}
                targetType="triller"
                previewLimit={4}
                mobileSheetUi
              />
              </div>
            ) : null}
          </div>
        </div>

        <div
          className={`triller-scroll-area${showGenreFilter ? ' is-filter-pinned' : ''}`}
          ref={scrollRef}
          onScroll={showLoading ? undefined : handleScrollAreaScroll}
          onTouchStart={showLoading ? undefined : handleSheetTouchStart}
          onTouchEnd={showLoading ? undefined : handleSheetTouchEnd}
          onTouchCancel={showLoading ? undefined : handleSheetTouchEnd}
        >
          <div ref={mobileTitleRef} className="triller-scroll-head">
            <div className="triller-heading triller-heading--mobile view-count-heading">
              {showLoading ? (
                <SkeletonLoader
                  variant="triller-player-title"
                  className="triller-player-title triller-player-title--mobile"
                />
              ) : title ? (
                <h1 className="triller-player-title triller-player-title--mobile">{title}</h1>
              ) : null}
              {!showLoading && activeTriller?.id != null ? (
                <div className="view-count-meta-row">
                  <ViewCount
                    itemId={activeTriller.id}
                    type="triller"
                    variant="text"
                    className="view-count-text triller-view-count"
                  />
                  <UploadedAtTime at={activeTriller.createdAt || activeTriller.uploadedAt} />
                </div>
              ) : null}
            </div>

            <TrillerMetaRow
              className="triller-meta-row--mobile"
              loading={showLoading}
              trillerId={activeTriller?.id}
              like={activeTriller?.like}
              dislike={activeTriller?.dislike}
              reytingImdb={activeTriller?.reytingImdb}
              reytingKinopoisk={activeTriller?.reytingKinopoisk}
              title={title}
              image={poster}
            />
            {!showLoading && activeTriller?.channelId ? (
              <div className="triller-channel triller-channel--mobile">
                <ChanelDetailProfile channelId={activeTriller.channelId} />
              </div>
            ) : null}
            <TrillerDescription
              className="triller-description--mobile"
              loading={showLoading}
              description={activeTriller?.description}
            />
            {showLoading ? (
              <TrillerCommentsSkeleton className="triller-comments--mobile" count={1} />
            ) : commentsMovieId ? (
              <div className="triller-comments triller-comments--mobile">
                <MovieComments
                  key={`triller-comments-mobile-${activeTriller.id}`}
                  movieId={commentsMovieId}
                  targetType="triller"
                  previewLimit={1}
                  mobileSheetUi
                />
              </div>
            ) : null}
          </div>

          <div className={`triller-sticky-bar${showGenreFilter ? ' is-filter' : ''}`}>
            {showLoading ? (
              <SkeletonLoader
                variant="triller-side-title"
                className="triller-side-title triller-side-title--pin triller-sticky-title"
              />
            ) : (
              <h2 className="triller-side-title triller-side-title--pin triller-sticky-title">
                <span className="triller-side-title-text">{forYouTitle}</span>
                {selectedGenre !== 'all' ? (
                  <button
                    type="button"
                    className="triller-side-title-reset"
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
              </h2>
            )}
            <div className="triller-sticky-filter" aria-hidden={!showGenreFilter}>
              {!showLoading ? (
                <MediaGenreFilter
                  genres={genreOptions}
                  selectedId={selectedGenre}
                  onSelect={handleGenreSelect}
                />
              ) : null}
            </div>
          </div>

          <aside className="triller-side">
            {showLoading ? (
              <SkeletonLoader
                variant="triller-side-title"
                className="triller-side-title triller-side-title--side"
              />
            ) : (
              <h2 className="triller-side-title triller-side-title--side">{forYouTitle}</h2>
            )}
            <div className="triller-side-list">
              {sideItems.map((item) =>
                sideLoading ? (
                  <TrillerSideCard key={item.id} loading />
                ) : (
                  <TrillerSideCard key={item.id} triller={item} onSelect={handleSelect} />
                )
              )}
              {!sideLoading && (hasMore || isFetchingNextPage) && !sideError && (
                <>
                  <div ref={loadMoreRef} aria-hidden="true" style={{ height: 1 }} />
                  <TrillerSideCard loading />
                  <TrillerSideCard loading />
                </>
              )}
              {!sideLoading && sideError && (
                <div className="triller-side-refresh-wrap" role="alert">
                  <button type="button" className="triller-side-refresh-btn" onClick={refreshSide}>
                    {t('trailerFeed.refresh', 'Yangilash')}
                  </button>
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default Triller;
