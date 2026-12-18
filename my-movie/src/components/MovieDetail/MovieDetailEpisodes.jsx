import React, { useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchMovieEpisodeWindow } from '../../api/moviesApi';
import { usePagedList } from '../../paged-list/usePagedList';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import { useLoadMoreTrigger } from '../../paged-list/useLoadMoreTrigger';
import HorizontalScroll from '../HorizontalScroll/HorizontalScroll';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';

const EpisodeSkeleton = ({ nodeRef }) => (
  <div ref={nodeRef} className="movie-detail-episode-item movie-detail-episode-item--skeleton" aria-hidden="true">
    <SkeletonLoader variant="movie-detail-episode" className="movie-detail-episode-skeleton" />
    <SkeletonLoader variant="movie-detail-episode-part" className="movie-detail-episode-part-skeleton" />
    <SkeletonLoader variant="movie-detail-episode-duration" className="movie-detail-episode-duration-skeleton" />
  </div>
);

export default function MovieDetailEpisodes({ movieId, seasonNumber, videoLang, labelLang, total, onOpen, EpisodeThumb }) {
  const { t } = useTranslation();
  const visitId = useId();
  const rowRef = useRef(null);
  const itemRef = useRef(null);
  const visible = useSectionInView(rowRef);
  const count = useVisibleCount(rowRef, itemRef);
  const page = usePagedList({
    queryKey: ['movie-episode-window', movieId, seasonNumber, videoLang, visitId],
    enabled: Boolean(visible && count && total),
    getLimit: () => Math.min(count, 50),
    staleTime: Infinity,
    fetchPage: (options) => fetchMovieEpisodeWindow(movieId, seasonNumber, videoLang, options),
  });
  const waiting = !page.hasLoaded && !page.error;
  let pendingSlots = 0;
  if (waiting) {
    pendingSlots = count ? total : Math.min(total, 1);
  } else if (page.hasMore && !page.error) {
    pendingSlots = Math.max(0, page.lastPage.total - page.lastPage.nextOffset);
  }
  const { notifyNearEnd } = useLoadMoreTrigger({
    enabled: visible && !waiting && page.hasMore && !page.error && !page.isFetchingNextPage && pendingSlots > 0,
    onLoadMore: (slots) => page.fetchNextPage(Math.min(slots, 50)),
  });

  return (
    <>
      <div ref={rowRef} className="movie-detail-episodes-scroll"
        aria-busy={waiting || page.isFetchingNextPage || undefined}>
        <HorizontalScroll wheelScroll pendingSlots={pendingSlots} onVisibleSlots={notifyNearEnd}>
          {page.items.map(({ episodeNumber, videoSrc }, index) => (
            <EpisodeThumb key={episodeNumber} nodeRef={index === 0 ? itemRef : undefined}
              videoSrc={videoSrc} episodeNumber={episodeNumber} lang={labelLang} onOpen={onOpen} />
          ))}
          {Array.from({ length: pendingSlots }, (_, index) => (
            <EpisodeSkeleton key={`episode-pending-${index}`} nodeRef={!page.items.length && index === 0 ? itemRef : undefined} />
          ))}
        </HorizontalScroll>
      </div>
      {page.error && <button type="button" onClick={page.refresh}>{t('trailerFeed.refresh', 'Yangilash')}</button>}
    </>
  );
}
