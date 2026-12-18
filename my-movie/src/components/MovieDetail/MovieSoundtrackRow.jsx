import React, { useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchMovieSoundtrackWindow } from '../../api/moviesApi';
import { usePagedList } from '../../paged-list/usePagedList';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import { useLoadMoreTrigger } from '../../paged-list/useLoadMoreTrigger';
import HorizontalScroll from '../HorizontalScroll/HorizontalScroll';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';

export default function MovieSoundtrackRow(props) {
  const { movie, kind, pending = false } = props;
  const source = kind === 'music' ? movie?.movieSauntrik : movie?.movieSauntrikVideo;
  const ids = [...new Set((Array.isArray(source) ? source : []).map(Number)
    .filter((id) => Number.isSafeInteger(id) && id > 0))];
  if (!pending && !ids.length) return null;

  return <SoundtrackWindowRow key={JSON.stringify([movie?.id, kind, pending, ids])} {...props} total={ids.length} />;
}

function SoundtrackWindowRow({
  movie, kind, pending = false, heading, className, titleVariant, renderCard, CardSkeleton,
  total,
}) {
  const { t } = useTranslation();
  const visitId = useId();
  const sectionRef = useRef(null);
  const gridRef = useRef(null);
  const itemRef = useRef(null);
  const visible = useSectionInView(sectionRef);
  const count = useVisibleCount(gridRef, itemRef);
  const page = usePagedList({
    queryKey: ['movie-soundtracks-window', movie?.id, kind, visitId],
    enabled: !pending && Boolean(movie?.id && total && visible && count),
    staleTime: Infinity,
    getLimit: () => Math.min(count, 50),
    fetchPage: (options) => fetchMovieSoundtrackWindow(movie.id, kind, options),
  });
  const waiting = pending || (!page.hasLoaded && !page.error);
  let pendingSlots = 0;
  if (waiting) {
    pendingSlots = pending ? total || 4 : count ? total : 1;
  } else if (page.hasMore && !page.error) {
    pendingSlots = Math.max(0, page.lastPage.total - page.lastPage.nextOffset);
  }
  const { notifyNearEnd } = useLoadMoreTrigger({
    enabled: visible && !waiting && page.hasMore && !page.error && !page.isFetchingNextPage && pendingSlots > 0,
    onLoadMore: (slots) => page.fetchNextPage(Math.min(slots, 50)),
  });

  if (!waiting && !page.error && !page.hasMore && !page.items.length) return null;

  return (
    <section ref={sectionRef} className={`${className}${pending ? ` ${className}--skeleton` : ''}`}
      aria-busy={waiting || page.isFetchingNextPage || undefined} aria-label={heading}>
      <h2 className={`${className}-title${waiting ? ` ${className}-title--skeleton` : ''}`}>
        {waiting ? <SkeletonLoader variant={titleVariant} /> : heading}
      </h2>
      <div ref={gridRef}>
        <HorizontalScroll pendingSlots={pendingSlots} onVisibleSlots={notifyNearEnd}>
          {page.items.map((item, index) => renderCard(item, index === 0 ? itemRef : undefined))}
          {Array.from({ length: pendingSlots }, (_, index) => (
            <CardSkeleton key={`${kind}-pending-${index}`} nodeRef={!page.items.length && index === 0 ? itemRef : undefined} />
          ))}
        </HorizontalScroll>
      </div>
      {page.error && <button type="button" onClick={page.refresh}>{t('trailerFeed.refresh', 'Yangilash')}</button>}
    </section>
  );
}
