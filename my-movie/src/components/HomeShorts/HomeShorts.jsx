import React, { useContext, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { DeferredSectionContext } from '../../context/DeferredSectionContext';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useContentLanguage } from '../../context/ContentLanguageContext';
import { useMoviesApi } from '../../context/MoviesApiContext';
import { useMusicApi } from '../../context/MusicApiContext';
import { useHomeResources } from '../../context/HomeResourcesContext';
import { fetchShortsByIds } from '../../api/shortsApi';
import { fetchMusicShortsByIds } from '../../api/musicShortsApi';
import { useAppSelector } from '../../store/hooks';
import { selectAuthReady, selectIsLoggedIn, selectProfile } from '../../store/slices/userSlice';
import { usePagedList } from '../../paged-list/usePagedList';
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
  } = useMusicApi();
  const isMusic = source === 'music';
  const isMovieHome = Boolean(useHomeResources()?.home && !isMusic);
  const isPagedHome = isMovieHome || isMusic;
  const containerRef = useRef(null);
  const firstCardRef = useRef(null);
  const sectionVisible = useContext(DeferredSectionContext);
  const visible = useSectionInView(containerRef, sectionVisible, { once: isPagedHome });
  const visibleCount = useVisibleCount(containerRef, firstCardRef);
  const authReady = useAppSelector(selectAuthReady);
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const accountId = useAppSelector(selectProfile)?.id;
  const viewer = isLoggedIn ? `account:${accountId ?? ''}` : 'guest';
  const [shelfRetry, setShelfRetry] = useState(0);

  const blockIndex = blockIndexMap[variant] ?? 0;
  const ready = !isPagedHome || (authReady && (!isLoggedIn || Boolean(accountId)));
  const shelfType = isMusic ? 'musicshorts' : 'movieShorts';
  const shelfQueryMeta = useQuery({
    queryKey: [isMusic ? 'music-home-shorts-shelf' : 'home-shorts-shelf', viewer, shelfType, blockIndex, isPagedHome ? 'h1' : 'h0', shelfRetry],
    enabled: Boolean(ready && (visible || !isPagedHome)),
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: ({ signal }) => fetchShortsShelf({
      type: shelfType,
      block: blockIndex,
      limit: SHELF_SIZE,
      hydrate: isPagedHome,
      signal,
    }),
  });
  const shelfFailed = shelfQueryMeta.isError;
  const rank = Array.isArray(shelfQueryMeta.data?.items) ? shelfQueryMeta.data.items : null;
  const ids = (rank ?? []).filter(({ id }) => Number.isSafeInteger(Number(id)) && Number(id) > 0);
  const shelfQuery = usePagedList({
    queryKey: [
      isMusic ? 'music-home-short-cards' : 'home-short-cards',
      viewer,
      blockIndex,
      ids.map(({ id, type, short }) => [id, type, short ? 1 : 0]),
    ],
    enabled: Boolean(isPagedHome && ready && visible && visibleCount && ids.length),
    getLimit: () => visibleCount,
    staleTime: 5 * 60_000,
    fetchPage: async ({ offset, limit, signal }) => {
      const slice = ids.slice(offset, offset + limit);
      const missingIds = slice
        .filter((row) => !(row.short && row.short.id != null))
        .map(({ id }) => id);
      let fetchedCards = [];
      if (missingIds.length) {
        const fetchByIds = isMusic ? fetchMusicShortsByIds : fetchShortsByIds;
        fetchedCards = await fetchByIds(missingIds, signal);
      }
      const items = slice
        .map((row) => {
          if (row.short && row.short.id != null) {
            return row.short.type || !row.type ? row.short : { ...row.short, type: row.type };
          }
          return fetchedCards.find(
            (card) =>
              String(card.id) === String(row.id) &&
              (!row.type || !card.type || row.type === card.type)
          );
        })
        .filter(Boolean);
      const nextOffset = offset + slice.length;
      return { items, nextOffset, hasMore: nextOffset < ids.length };
    },
  });
  const useFallback = shelfFailed && !isPagedHome;
  const rawShorts = isPagedHome
    ? shelfQuery.items
    : allShortsVideos;
  const allShorts = useMemo(
    () => isPagedHome
      ? rawShorts ?? []
      : resolveShortsWithMovies(rawShorts, allMovies, allMusic, allClips, allConcerts),
    [isPagedHome, rawShorts, allMovies, allMusic, allClips, allConcerts]
  );
  /* API + bog‘liq kataloglar tugaguncha skeleton */
  const isDataLoading = isPagedHome
    ? !visible || (ids.length > 0 && !shelfQuery.hasLoaded && !shelfQuery.error)
    : shortsLoading || moviesLoading;

  const homeShorts = useMemo(() => {
    const fallback = () => getShortsForHomeBlock(allShorts, [], blockIndex).slice(0, SHELF_SIZE);
    if (useFallback) return fallback();
    if (isPagedHome) return allShorts;
    if (!rank) return [];
    return rank
      .map((row) => allShorts.find((item) => {
        if (String(item.id) !== String(row.id)) return false;
        if (!row.type || !item.type) return true;
        return item.type === row.type;
      }))
      .filter(Boolean)
      .slice(0, SHELF_SIZE);
  }, [allShorts, blockIndex, isPagedHome, useFallback, rank]);

  const shelfLoading = !visible || (!shelfFailed && rank == null);
  const showSectionSkeleton = shelfLoading || (isDataLoading && homeShorts.length === 0);
  const showHeaderSkeleton = shelfLoading || isDataLoading;
  const pageError = isPagedHome && !useFallback ? shelfQuery.error : null;
  const canPage = Boolean(isPagedHome && !useFallback);
  const displayedShorts = homeShorts.slice(0, SHELF_SIZE);
  const pendingSlots = canPage && shelfQuery.hasMore
    ? Math.max(0, ids.length - displayedShorts.length)
    : 0;
  const { notifyNearEnd } = useLoadMoreTrigger({
    enabled: canPage && visible && shelfQuery.hasMore && !shelfQuery.isFetchingNextPage && !pageError,
    onLoadMore: (limit) => {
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
          key={canPage ? `${shelfType}:${viewer}:${blockIndex}` : 'catalog'}
          scrollAmount={200}
          pendingSlots={pendingSlots}
          onVisibleSlots={canPage ? notifyNearEnd : undefined}
        >
          {showSectionSkeleton
            ? renderSkeletons(isMovieHome ? ids.length || HOME_SHORTS_SKELETON_COUNT : HOME_SHORTS_SKELETON_COUNT, true)
            : displayedShorts.map((item, index) => {
                return (
                  <Link
                    key={`${item.type || 'short'}-${item.id}`}
                    ref={index === 0 ? firstCardRef : undefined}
                    to={`/shorts?shortId=${item.id}`}
                    state={{ shortsReturnTo: isMusic ? '/music' : '/', initialShort: item }}
                    className="shorts-video-card home-shorts-card"
                  >
                    <ShortsVideoThumb
                      videoSrc={getVideo(item)}
                      thumbImg={getThumbImg(item)}
                      deferMedia={Boolean(isPagedHome)}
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
        {isPagedHome && shelfFailed && <button type="button" onClick={() => setShelfRetry((value) => value + 1)}>{t('trailerFeed.refresh', 'Yangilash')}</button>}
      </div>
    </section>
  );
};

export default HomeShorts;
