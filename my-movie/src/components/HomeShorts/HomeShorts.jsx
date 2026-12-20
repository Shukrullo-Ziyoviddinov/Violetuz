import React, { useContext, useMemo, useRef, useEffect, useState } from 'react';
import { DeferredSectionContext } from '../../context/DeferredSectionContext';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useContentLanguage } from '../../context/ContentLanguageContext';
import { useMoviesApi } from '../../context/MoviesApiContext';
import { useMusicApi } from '../../context/MusicApiContext';
import { useHomeResources } from '../../context/HomeResourcesContext';
import { fetchShortsByIds } from '../../api/shortsApi';
import { useAppSelector } from '../../store/hooks';
import { selectAuthReady, selectIsLoggedIn, selectProfile } from '../../store/slices/userSlice';
import { usePagedList } from '../../paged-list/usePagedList';
import { queueHomeRequest } from '../../paged-list/homeRequestQueue';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useLoadMoreTrigger } from '../../paged-list/useLoadMoreTrigger';
import { resolveShortsWithMovies } from '../../utils/resolveShortsWithMovies';
import { fetchShortsShelf } from '../../api/shortsRecoApi';
import { getShortsForHomeBlock } from '../../algo/shortsRecommendationAlgo';
import HorizontalScroll from '../HorizontalScroll/HorizontalScroll';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';
import ShortsVideoThumb from '../ShortsVideos/ShortsVideoThumb';
import ViewCount from '../ViewCount/ViewCount';
import '../ShortsVideos/ShortsVideos.css';
import './HomeShorts.css';

const blockIndexMap = { default: 0, primary: 0, secondary: 1, tertiary: 2, quaternary: 3, quinary: 4 };
const HOME_SHORTS_SKELETON_COUNT = 8;
const SHELF_SIZE = 10;

/** 2-, 4-, 6-... pozitsiyadagi videolar ko'rinishda avto-ijro */
const shouldAutoPlay = (index) => (index + 1) % 2 === 0;

const HomeShorts = ({ variant = 'primary', source = 'movie' }) => {
  const { t } = useTranslation();
  const { contentLang } = useContentLanguage();
  const { allShortsVideos, allMovies, shortsLoading, moviesLoading } = useMoviesApi();
  const {
    allMusic,
    allClips,
    allConcerts,
    musicShortsCatalog,
    musicShortsLoading,
  } = useMusicApi();
  const containerRef = useRef(null);
  const firstCardRef = useRef(null);
  const sectionVisible = useContext(DeferredSectionContext);
  const visible = useSectionInView(containerRef, sectionVisible);
  const visibleCount = useVisibleCount(containerRef, firstCardRef);
  const authReady = useAppSelector(selectAuthReady);
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const accountId = useAppSelector(selectProfile)?.id;
  const viewer = isLoggedIn ? `account:${accountId ?? ''}` : 'guest';
  const [shelfIds, setShelfIds] = useState(null);
  const [shelfFailed, setShelfFailed] = useState(false);
  const [shelfRetry, setShelfRetry] = useState(0);
  const [shelfActivated, setShelfActivated] = useState(false);

  const isMusic = source === 'music';
  const isMovieHome = useHomeResources()?.home && !isMusic;
  useEffect(() => {
    if (isMovieHome && visible) setShelfActivated(true);
  }, [isMovieHome, visible]);
  const blockIndex = blockIndexMap[variant] ?? 0;
  const ready = !isMovieHome || (authReady && (!isLoggedIn || Boolean(accountId)));
  const rank = shelfIds?.viewer === viewer && shelfIds?.block === blockIndex && shelfIds?.type === source
    ? shelfIds.rows : null;
  const ids = (rank ?? []).filter(({ id }) => Number.isSafeInteger(Number(id)) && Number(id) > 0);
  const shelfQuery = usePagedList({
    queryKey: ['home-short-cards', viewer, blockIndex, ids.map(({ id, type }) => [id, type])],
    enabled: Boolean(isMovieHome && ready && visible && visibleCount && ids.length),
    getLimit: () => visibleCount,
    homePriorityRef: isMovieHome ? containerRef : undefined,
    fetchPage: async ({ offset, limit, signal }) => {
      const slice = ids.slice(offset, offset + limit);
      const cards = await fetchShortsByIds(slice.map(({ id }) => id), signal);
      const items = slice.map((row) => cards.find((card) =>
        String(card.id) === String(row.id) && (!row.type || !card.type || row.type === card.type)
      )).filter(Boolean);
      const nextOffset = offset + slice.length;
      return { items, nextOffset, hasMore: nextOffset < ids.length };
    },
  });
  const useFallback = shelfFailed && !isMovieHome;
  const rawShorts = isMovieHome
    ? useFallback ? getShortsForHomeBlock(allShortsVideos, [], blockIndex).slice(0, SHELF_SIZE) : shelfQuery.items
    : allShortsVideos;
  const movieShortsCatalog = useMemo(
    () => isMovieHome
      ? rawShorts ?? []
      : resolveShortsWithMovies(rawShorts, allMovies, allMusic, allClips, allConcerts),
    [isMovieHome, rawShorts, allMovies, allMusic, allClips, allConcerts]
  );
  const allShorts = isMusic ? musicShortsCatalog : movieShortsCatalog;
  /* API + bog‘liq kataloglar tugaguncha skeleton */
  const isDataLoading = isMusic
    ? musicShortsLoading
    : isMovieHome ? useFallback ? shortsLoading : ids.length > 0 && !shelfQuery.hasLoaded && !shelfQuery.error
      : shortsLoading || moviesLoading;

  useEffect(() => {
    const controller = new AbortController();
    setShelfIds(null);
    setShelfFailed(false);
    if (!ready || (isMovieHome && !shelfActivated)) return undefined;
    const request = () => fetchShortsShelf({
      type: isMusic ? 'musicshorts' : 'movieShorts',
      block: blockIndex,
      limit: SHELF_SIZE,
      signal: controller.signal,
    });
    (isMovieHome ? queueHomeRequest(request, { node: containerRef, signal: controller.signal }) : request())
      .then((page) => {
        if (controller.signal.aborted) return;
        setShelfIds({ viewer, block: blockIndex, type: source, rows: Array.isArray(page?.items) ? page.items : [] });
      })
      .catch(() => {
        if (!controller.signal.aborted) setShelfFailed(true);
      });
    return () => controller.abort();
  }, [isMusic, blockIndex, ready, source, viewer, isMovieHome, shelfActivated, shelfRetry]);

  const homeShorts = useMemo(() => {
    const fallback = () => getShortsForHomeBlock(allShorts, [], blockIndex).slice(0, SHELF_SIZE);
    if (useFallback) return isMovieHome ? allShorts : fallback();
    if (isMovieHome) return allShorts;
    if (!rank) return [];
    return rank
      .map((row) => allShorts.find((item) => {
        if (String(item.id) !== String(row.id)) return false;
        if (!row.type || !item.type) return true;
        return item.type === row.type;
      }))
      .filter(Boolean)
      .slice(0, SHELF_SIZE);
  }, [allShorts, blockIndex, isMovieHome, useFallback, rank]);

  const shelfLoading = !shelfFailed && rank == null;
  const showSectionSkeleton = shelfLoading || (isDataLoading && homeShorts.length === 0);
  const showHeaderSkeleton = shelfLoading || isDataLoading;
  const pageError = isMovieHome && !useFallback ? shelfQuery.error : null;
  const canPage = Boolean(isMovieHome && !useFallback);
  const pendingSlots = canPage && shelfQuery.hasMore ? ids.length - homeShorts.length : 0;
  const { notifyNearEnd } = useLoadMoreTrigger({
    enabled: canPage && visible && shelfQuery.hasMore && !shelfQuery.isFetchingNextPage && !pageError,
    onLoadMore: (limit) => shelfQuery.fetchNextPage(limit),
  });

  useEffect(() => {
    if (!containerRef.current || showSectionSkeleton || typeof IntersectionObserver === 'undefined') return;
    const videos = containerRef.current.querySelectorAll('.home-shorts-card');
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const card = entry.target;
          const idx = parseInt(card.dataset.index, 10);
          if (!shouldAutoPlay(idx)) return;
          const v = card.querySelector('video');
          if (!v) return;
          if (entry.isIntersecting) v.play().catch(() => {});
          else {
            v.pause();
            v.currentTime = 0;
          }
        });
      },
      { rootMargin: '50px', threshold: 0.25 }
    );
    videos.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [homeShorts, showSectionSkeleton]);

  const getVideo = (item) => item.video?.[contentLang] || item.video?.uz || '';

  const renderSkeletons = (count, measureFirst) =>
      Array.from({ length: count }, (_, index) => (
        <div
          key={`home-shorts-skeleton-${index}`}
          ref={measureFirst && index === 0 ? firstCardRef : undefined}
          className="shorts-video-card home-shorts-card home-shorts-card--skeleton"
          aria-hidden="true"
        >
          <div className="shorts-video-thumb">
            <SkeletonLoader
              variant="shorts-thumb"
              className="shorts-video-thumb-skeleton"
            />
          </div>
        </div>
      ));

  if (!showSectionSkeleton && homeShorts.length === 0 && !pendingSlots && !pageError && !shelfFailed) return null;

  return (
    <section
      className={`home-shorts ${isMusic ? 'home-shorts--music music-cards' : ''}`}
      aria-busy={showHeaderSkeleton || showSectionSkeleton || undefined}
    >
      <div className={`home-shorts-container ${isMusic ? 'music-cards-container' : ''}`} ref={containerRef}>
        <div
          className={`home-shorts-header${showHeaderSkeleton ? ' home-shorts-header--skeleton' : ''}`}
          aria-busy={showHeaderSkeleton || undefined}
        >
          {showHeaderSkeleton ? (
            <SkeletonLoader
              variant="home-shorts-title"
              className="home-shorts-title-skeleton"
            />
          ) : (
            <h2 className="home-shorts-title">
              {isMusic ? t('music.shorts', 'Shorts') : t('navbar.shorts', 'Shorts')}
            </h2>
          )}
        </div>
        <HorizontalScroll
          key={canPage ? `${viewer}:${blockIndex}` : 'catalog'}
          scrollAmount={200}
          pendingSlots={pendingSlots}
          onVisibleSlots={canPage ? notifyNearEnd : undefined}
        >
          {showSectionSkeleton
            ? renderSkeletons(isMovieHome ? ids.length || 1 : HOME_SHORTS_SKELETON_COUNT, true)
            : homeShorts.slice(0, SHELF_SIZE).map((item, index) => {
                const isAutoPlay = shouldAutoPlay(index);
                return (
                  <Link
                    key={`${item.type || 'short'}-${item.id}`}
                    ref={index === 0 ? firstCardRef : undefined}
                    to={`/shorts?shortId=${item.id}`}
                    state={{ shortsReturnTo: isMusic ? '/music' : '/' }}
                    className="shorts-video-card home-shorts-card"
                    data-index={index}
                  >
                    <ShortsVideoThumb
                      videoSrc={getVideo(item)}
                      deferMedia={Boolean(isMovieHome)}
                      onMouseEnter={
                        !isAutoPlay
                          ? (e) => {
                              const v = e.currentTarget.querySelector('video');
                              if (v) v.play().catch(() => {});
                            }
                          : undefined
                      }
                      onMouseLeave={
                        !isAutoPlay
                          ? (e) => {
                              const v = e.currentTarget.querySelector('video');
                              if (v) {
                                v.pause();
                                v.currentTime = 0;
                              }
                            }
                          : undefined
                      }
                    >
                      {item?.id != null ? (
                        <ViewCount
                          itemId={item.id}
                          type={
                            item?.type === 'musicshorts' || isMusic
                              ? 'musicshorts'
                              : 'movieShorts'
                          }
                          variant="icon"
                          record={false}
                          className="shorts-video-card-views"
                        />
                      ) : null}
                    </ShortsVideoThumb>
                  </Link>
                );
              })}
          {!showSectionSkeleton && renderSkeletons(pendingSlots, homeShorts.length === 0)}
        </HorizontalScroll>
        {pageError && <button type="button" onClick={shelfQuery.refresh}>{t('trailerFeed.refresh', 'Yangilash')}</button>}
        {isMovieHome && shelfFailed && <button type="button" onClick={() => setShelfRetry((value) => value + 1)}>{t('trailerFeed.refresh', 'Yangilash')}</button>}
      </div>
    </section>
  );
};

export default HomeShorts;
