import React, { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { useAppSelector } from '../store/hooks';
import { selectAuthReady, selectIsLoggedIn, selectProfile } from '../store/slices/userSlice';
import { fetchTrailerSlice, resetTrailerFeedGate } from './trailerFeedGate';
import ShowMoreButton from '../components/ShowMoreButton/ShowMoreButton';
import TrailerHomeCard, { TrailerHomeCardSkeleton } from './TrailerHomeCard';
import HorizontalScroll from '../components/HorizontalScroll/HorizontalScroll';
import { usePagedList } from '../paged-list/usePagedList';
import { useVisibleCount } from '../paged-list/useVisibleCount';
import { useSectionInView } from '../paged-list/useSectionInView';
import { useLoadMoreTrigger } from '../paged-list/useLoadMoreTrigger';
import './HomeTrailerSection.css';

const BLOCK_TITLES = [
  'Siz uchun treylerlar',
  'Tomosha qilishga arziydi',
  'Yana nimalarni ko‘ramiz?',
  'Yangi taassurotlar',
];
const BLOCK_MAX = 10;

function WindowTrailerBlock({ title, blockIndex }) {
  const windowStart = blockIndex * BLOCK_MAX;
  const containerRef = useRef(null);
  const itemRef = useRef(null);
  const visibleCount = useVisibleCount(containerRef, itemRef);
  const visibleRef = useRef(visibleCount);
  visibleRef.current = visibleCount;
  const inView = useSectionInView(containerRef, undefined, { once: true });
  const authReady = useAppSelector(selectAuthReady);
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const accountId = useAppSelector(selectProfile)?.id;
  const viewer = authReady && (!isLoggedIn || accountId) ? (isLoggedIn ? `account:${accountId}` : 'guest') : null;
  const queryClient = useQueryClient();
  const getLimit = useCallback(() => visibleRef.current, []);
  const {
    items, hasMore, isLoading, hasLoaded, isFetchingNextPage, fetchNextPage, error, refresh,
  } = usePagedList({
    queryKey: ['trailer-home-block', blockIndex, viewer],
    enabled: inView && Boolean(viewer) && visibleCount > 0,
    staleTime: Infinity,
    maxItems: BLOCK_MAX,
    getLimit,
    /* direct parallel fetch without homeRequestQueue */
    fetchPage: async ({ offset, limit, signal }) => {
      const room = Math.min(limit, BLOCK_MAX - offset);
      if (!(room > 0)) return { items: [], hasMore: false };
      const page = await fetchTrailerSlice({ isLoggedIn, signal, offset: windowStart + offset, limit: room, viewer });
      const cards = Array.isArray(page?.items) ? page.items.slice(0, room) : [];
      return {
        items: cards,
        cursor: page.pageCursor,
        feedHasMore: page.hasMore,
        nextCursor: page.nextCursor,
        hasMore: cards.length === room && offset + cards.length < BLOCK_MAX && page?.hasMore !== false,
      };
    },
  });
  const room = Math.max(0, BLOCK_MAX - items.length);
  const nextChunk = Math.min(visibleCount, room);
  const loadMore = useCallback((visibleSlots) => {
    const limit = Math.min(Number.isFinite(visibleSlots) ? visibleSlots : visibleRef.current, BLOCK_MAX - items.length);
    if (limit > 0) fetchNextPage(limit);
  }, [fetchNextPage, items.length]);
  const { notifyNearEnd } = useLoadMoreTrigger({
    enabled: inView && hasMore && !error && !isFetchingNextPage && !isLoading && nextChunk > 0,
    onLoadMore: loadMore,
  });
  const measuring = visibleCount === 0;
  const waiting = !hasLoaded && !error && items.length === 0 && (!inView || !viewer || measuring || isLoading);
  if (!waiting && !error && items.length === 0) return null;
  const skeletonCount = measuring ? 1 : Math.min(visibleCount, BLOCK_MAX);
  const initialTail = waiting && inView && !measuring ? Math.max(0, BLOCK_MAX - skeletonCount) : 0;
  const tailCount = waiting ? initialTail : hasMore ? room : 0;
  return <section className="home-trailer-section" aria-label={title} data-trailer-block={blockIndex + 1} aria-busy={waiting || isFetchingNextPage || undefined}>
    <div className="home-trailer-section-container" ref={containerRef}>
      <div className="home-trailer-section-header">
        <h2>{title}</h2>
        {items.length > 0 && <ShowMoreButton to="/recommended/trailers" />}
      </div>
      <div className="home-trailer-section-row">
        <HorizontalScroll key={viewer} pendingSlots={tailCount} onVisibleSlots={notifyNearEnd}>
          {waiting
            ? Array.from({ length: skeletonCount }, (_, index) => (
              <div key={`lead-skeleton-${index}`} ref={index === 0 ? itemRef : undefined}>
                <TrailerHomeCardSkeleton />
              </div>
            ))
            : items.map((item, index) => (
              <div key={item.key} ref={index === 0 ? itemRef : undefined}>
                <TrailerHomeCard item={item} />
              </div>
            ))}
          {Array.from({ length: tailCount }, (_, index) => <TrailerHomeCardSkeleton key={`lead-tail-${index}`} />)}
        </HorizontalScroll>
      </div>
      {error && <button type="button" onClick={() => {
        if (error.status !== 410) return refresh();
        resetTrailerFeedGate(viewer);
        return Promise.all([0, 1, 2, 3].map((block) =>
          queryClient.resetQueries({ queryKey: ['trailer-home-block', block, viewer], exact: true })
        ));
      }}>Yangilash</button>}
    </div>
  </section>;
}

export default function HomeTrailerSection({ blockIndex = 0 }) {
  const { t } = useTranslation();
  const title = t(`trailerHomeBlocks.block${blockIndex + 1}`, { defaultValue: BLOCK_TITLES[blockIndex] || BLOCK_TITLES[0] });
  return <WindowTrailerBlock title={title} blockIndex={blockIndex} />;
}
