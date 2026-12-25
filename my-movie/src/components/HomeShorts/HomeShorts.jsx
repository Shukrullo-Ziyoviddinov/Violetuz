import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { DeferredSectionContext } from '../../context/DeferredSectionContext';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useContentLanguage } from '../../context/ContentLanguageContext';
import { useMoviesApi } from '../../context/MoviesApiContext';
import { useMusicApi } from '../../context/MusicApiContext';
import { useHomeResources, useHomeResourceRequest } from '../../context/HomeResourcesContext';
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
    musicShortsResolved,
  } = useMusicApi();
  const isMusic = source === 'music';
  const containerRef = useRef(null);
  const firstCardRef = useRef(null);
  const sectionVisible = useContext(DeferredSectionContext);
  const visible = useSectionInView(containerRef, sectionVisible, { once: isMusic });
  const visibleCount = useVisibleCount(containerRef, firstCardRef);
  const authReady = useAppSelector(selectAuthReady);
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const accountId = useAppSelector(selectProfile)?.id;
  const viewer = isLoggedIn ? `account:${accountId ?? ''}` : 'guest';
  const [shelfRetry, setShelfRetry] = useState(0);
  const [musicRenderedCount, setMusicRenderedCount] = useState(0);

  useEffect(() => {
    if (isMusic && visibleCount > 0) {
      setMusicRenderedCount((prev) => (prev < visibleCount ? visibleCount : prev));
    }
  }, [isMusic, visibleCount]);

  const isMovieHome = useHomeResources()?.home && !isMusic;
  useHomeResourceRequest(isMusic && visible ? ['musicShorts'] : null);
  const blockIndex = blockIndexMap[variant] ?? 0;
  const ready = !isMovieHome || (authReady && (!isLoggedIn || Boolean(accountId)));
  const shelfType = isMusic ? 'musicshorts' : 'movieShorts';
  const shelfQueryMeta = useQuery({
    queryKey: ['home-shorts-shelf', viewer, shelfType, blockIndex, shelfRetry],
    enabled: Boolean(ready && (visible || (!isMovieHome && !isMusic))),
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: ({ signal }) => {
      const request = () => fetchShortsShelf({
        type: shelfType,
        block: blockIndex,
        limit: SHELF_SIZE,
        signal,
      });
      return isMovieHome ? queueHomeRequest(request, { node: containerRef, signal }) : request();
    },
  });
  const shelfFailed = shelfQueryMeta.isError;
  const rank = Array.isArray(shelfQueryMeta.data?.items) ? shelfQueryMeta.data.items : null;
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
    ? !visible || musicShortsLoading || !musicShortsResolved
    : isMovieHome ? useFallback ? shortsLoading : ids.length > 0 && !shelfQuery.hasLoaded && !shelfQuery.error
      : shortsLoading || moviesLoading;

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
  const musicCappedShorts = isMusic ? homeShorts.slice(0, SHELF_SIZE) : [];
  const musicEffectiveLimit = Math.min(
    musicCappedShorts.length,
    musicRenderedCount || visibleCount
  );
  const displayedShorts = isMusic
    ? (showSectionSkeleton ? [] : musicCappedShorts.slice(0, musicEffectiveLimit))
    : homeShorts.slice(0, SHELF_SIZE);
  const musicPendingSlots =
    isMusic && !showSectionSkeleton
      ? Math.max(0, musicCappedShorts.length - displayedShorts.length)
      : 0;
  const hasMusicMore = isMusic && musicPendingSlots > 0;
  const pendingSlots = isMusic
    ? musicPendingSlots
    : canPage && shelfQuery.hasMore
      ? ids.length - homeShorts.length
      : 0;
  const { notifyNearEnd } = useLoadMoreTrigger({
    enabled:
      (canPage && visible && shelfQuery.hasMore && !shelfQuery.isFetchingNextPage && !pageError) ||
      (hasMusicMore && visible && !showSectionSkeleton),
    onLoadMore: (limit) => {
      if (isMusic) {
        const step = Math.max(1, Number(limit) || visibleCount || HOME_SHORTS_SKELETON_COUNT);
        setMusicRenderedCount((prev) => {
          const base = prev || visibleCount || HOME_SHORTS_SKELETON_COUNT;
          return Math.min(musicCappedShorts.length, base + step);
        });
        return;
      }
      shelfQuery.fetchNextPage(limit);
    },
  });

  const getVideo = (item) => item.video?.[contentLang] || item.video?.uz || '';
  const getThumbImg = (item) => item.thumbImg?.[contentLang] || item.thumbImg?.uz || item.thumbImg?.ru || '';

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
          key={canPage ? `${viewer}:${blockIndex}` : isMusic ? `music:${blockIndex}` : 'catalog'}
          scrollAmount={200}
          pendingSlots={pendingSlots}
          onVisibleSlots={canPage || hasMusicMore ? notifyNearEnd : undefined}
        >
          {showSectionSkeleton
            ? renderSkeletons(isMovieHome ? ids.length || 1 : HOME_SHORTS_SKELETON_COUNT, true)
            : displayedShorts.map((item, index) => {
                return (
                  <Link
                    key={`${item.type || 'short'}-${item.id}`}
                    ref={index === 0 ? firstCardRef : undefined}
                    to={`/shorts?shortId=${item.id}`}
                    state={{ shortsReturnTo: isMusic ? '/music' : '/' }}
                    className="shorts-video-card home-shorts-card"
                  >
                    <ShortsVideoThumb
                      videoSrc={getVideo(item)}
                      thumbImg={getThumbImg(item)}
                      deferMedia={Boolean(isMovieHome)}
                      still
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
          {!showSectionSkeleton && renderSkeletons(pendingSlots, displayedShorts.length === 0)}
        </HorizontalScroll>
        {pageError && <button type="button" onClick={shelfQuery.refresh}>{t('trailerFeed.refresh', 'Yangilash')}</button>}
        {isMovieHome && shelfFailed && <button type="button" onClick={() => setShelfRetry((value) => value + 1)}>{t('trailerFeed.refresh', 'Yangilash')}</button>}
      </div>
    </section>
  );
};

export default HomeShorts;
