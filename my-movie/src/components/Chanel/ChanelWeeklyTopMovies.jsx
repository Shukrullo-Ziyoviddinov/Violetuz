import React, { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import HorizontalScroll from '../HorizontalScroll/HorizontalScroll';
import { usePagedChannelWeeklyTopMovies } from '../../hooks/useChannelWeeklyTopMovies';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import { useLoadMoreTrigger } from '../../paged-list/useLoadMoreTrigger';
import ChanelContentCard from './ChanelContentCard';
import './ChanelWeeklyTopMovies.css';

/**
 * Kanal sahifasidagi haftaning top filmlari.
 * Alohida server-hydrated endpoint (/api/recommendations/weekly-top/channel/:channelId?offset=&limit=)
 * orqali yon scroll bilan yuklanadi — allMovies chaqirilmaydi.
 */
const ChanelWeeklyTopMovies = ({ channelId }) => {
  const { t } = useTranslation();
  const channel = String(channelId || '').trim();
  const sectionRef = useRef(null);
  const firstCardRef = useRef(null);
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  const visibleCount = useVisibleCount(sectionRef, firstCardRef, channel);
  const visibleRef = useRef(0);
  visibleRef.current = visibleCount;
  const getLimit = useCallback(() => visibleRef.current, []);

  const {
    items,
    hasMore,
    remainingSlots,
    hasLoaded,
    isLoading,
    isFetchingNextPage,
    error,
    fetchNextPage,
  } = usePagedChannelWeeklyTopMovies({
    channelId: channel,
    enabled: Boolean(channel && visible),
    getLimit,
  });

  const waiting =
    !error &&
    items.length === 0 &&
    (!visible || (!hasLoaded && isLoading));

  const onLoadMore = useCallback(
    (limit) => {
      const step = Math.max(1, Number(limit) || visibleRef.current || 6);
      fetchNextPage(step);
    },
    [fetchNextPage]
  );

  const { notifyNearEnd } = useLoadMoreTrigger({
    enabled: Boolean(!waiting && !error && hasMore && !isFetchingNextPage),
    onLoadMore,
  });

  if (!channel) return null;
  if (!waiting && items.length === 0) return null;

  const pendingSlots =
    !waiting && !error && hasMore
      ? Math.min(Math.max(0, remainingSlots), Math.max(1, visibleCount || 6))
      : 0;

  return (
    <div ref={sectionRef} className="chanel-content-row" aria-busy={waiting || undefined}>
      <h2 className="chanel-content-title">
        {t('movies.haftaningTopFilmlari', 'Haftaning top 10 filmlari')}
      </h2>
      <HorizontalScroll
        key={channel}
        pendingSlots={pendingSlots}
        onVisibleSlots={notifyNearEnd}
      >
        {waiting
          ? Array.from({ length: 6 }, (_, index) => {
              const skel = (
                <ChanelContentCard
                  key={`channel-weekly-skel-${index}`}
                  kind="movie"
                  item={{ id: `sk-${index}` }}
                  layout="row"
                  forceSkeleton
                />
              );
              if (index === 0) {
                return (
                  <div key={`channel-weekly-skel-wrap-${index}`} ref={firstCardRef} style={{ flexShrink: 0 }}>
                    {skel}
                  </div>
                );
              }
              return skel;
            })
          : items.map((movie, index) => {
              const rank = Number(movie?.rank) || index + 1;
              const card = (
                <ChanelContentCard
                  key={`channel-weekly-${movie.id}`}
                  kind="movie"
                  item={movie}
                  layout="row"
                  rank={rank}
                />
              );
              if (index === 0) {
                return (
                  <div key={`channel-weekly-wrap-${movie.id}`} ref={firstCardRef} style={{ flexShrink: 0 }}>
                    {card}
                  </div>
                );
              }
              return card;
            })}
        {pendingSlots > 0 &&
          Array.from({ length: pendingSlots }, (_, index) => (
            <ChanelContentCard
              key={`channel-weekly-pending-${index}`}
              kind="movie"
              item={{ id: `pending-${index}` }}
              layout="row"
              forceSkeleton
            />
          ))}
      </HorizontalScroll>
    </div>
  );
};

export default ChanelWeeklyTopMovies;
