import React, { useCallback, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useMusicApi } from '../../context/MusicApiContext';
import { useHomeResourceRequest } from '../../context/HomeResourcesContext';
import { usePagedMusicMixes } from '../../hooks/useMusicMixes';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import { useLoadMoreTrigger } from '../../paged-list/useLoadMoreTrigger';
import HorizontalScroll from '../../components/HorizontalScroll/HorizontalScroll';
import SkeletonLoader from '../../components/SkeletonLoader/SkeletonLoader';
import { YourMixCard, YourMixCardSkeleton } from './YourMixCard';
import '../MusicCards/MusicCards.css';
import './YourMixes.css';

const SKELETON_COUNT = 4;
const COVER_LIMIT = 4;

const isClipMix = (mix) => {
  const type = String(mix?.contentType || 'music').trim().toLowerCase();
  return type === 'klip' || type === 'clip';
};

const YourMixes = () => {
  const sectionRef = useRef(null);
  const containerRef = useRef(null);
  const firstCardRef = useRef(null);
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  useHomeResourceRequest(visible ? ['music', 'clips'] : null);
  const { t } = useTranslation();
  const { allMusic, allClips, musicLoading, clipsLoading } = useMusicApi();
  const visibleCount = useVisibleCount(containerRef, firstCardRef);
  const visibleRef = useRef(0);
  visibleRef.current = visibleCount;
  const getLimit = useCallback(() => visibleRef.current, []);
  const {
    mixes,
    hasMore,
    remainingSlots,
    isLoading,
    isFetchingNextPage,
    fetchNextPage,
  } = usePagedMusicMixes({ enabled: visible, getLimit });

  const cards = useMemo(() => {
    const musicById = new Map((allMusic || []).map((track) => [String(track.id), track]));
    const clipById = new Map((allClips || []).map((clip) => [String(clip.id), clip]));
    return (mixes || []).map((mix) => {
      const byId = isClipMix(mix) ? clipById : musicById;
      const covers = [];
      for (const row of mix.tracks || []) {
        if (covers.length >= COVER_LIMIT) break;
        const src = byId.get(String(row.contentId))?.img || '';
        if (src && !covers.includes(src)) covers.push(src);
      }
      return { mix, covers };
    });
  }, [allClips, allMusic, mixes]);

  const coversStillLoading = cards.some(({ mix, covers }) => {
    if (covers.length > 0 || !(mix?.tracks || []).length) return false;
    return isClipMix(mix) ? clipsLoading : musicLoading;
  });
  const waiting =
    !visible ||
    (isLoading && cards.length === 0) ||
    (coversStillLoading && cards.every((card) => card.covers.length === 0));

  const pendingSlots = !waiting && hasMore
    ? Math.min(Math.max(0, remainingSlots ?? 0), Math.max(1, visibleCount))
    : 0;

  const { notifyNearEnd } = useLoadMoreTrigger({
    enabled: visible && !waiting && hasMore && !isFetchingNextPage,
    onLoadMore: (limit) => {
      const step = Math.max(1, Number(limit) || visibleRef.current || SKELETON_COUNT);
      fetchNextPage(step);
    },
  });

  if (visible && !waiting && cards.length === 0 && !hasMore) return null;

  return (
    <div ref={sectionRef} className="music-cards music-cards--your-mixes" aria-busy={waiting || isFetchingNextPage || undefined}>
      <div ref={containerRef} className="music-cards-container">
        <div className="music-cards-header">
          {waiting ? (
            <SkeletonLoader variant="music-cards-title" className="music-cards-title-skeleton" />
          ) : (
            <h2 className="music-cards-title">
              <span className="music-cards-title-text">
                {t('music.yourMixes', 'Sizning mixlaringiz')}
              </span>
            </h2>
          )}
        </div>
        <div className="music-cards-content">
          <HorizontalScroll
            pendingSlots={pendingSlots}
            onVisibleSlots={notifyNearEnd}
          >
            {waiting
              ? Array.from({ length: SKELETON_COUNT }, (_, index) => (
                  <YourMixCardSkeleton
                    key={`your-mix-skel-${index}`}
                    cardRef={index === 0 ? firstCardRef : undefined}
                  />
                ))
              : cards.map(({ mix, covers }, index) => (
                  <YourMixCard
                    key={`${mix.contentType || 'music'}-${mix.genre}`}
                    mix={mix}
                    covers={covers}
                    cardRef={index === 0 ? firstCardRef : undefined}
                  />
                ))}
            {!waiting &&
              Array.from({ length: pendingSlots }, (_, index) => (
                <YourMixCardSkeleton
                  key={`your-mix-pending-${index}`}
                  cardRef={cards.length === 0 && index === 0 ? firstCardRef : undefined}
                />
              ))}
          </HorizontalScroll>
        </div>
      </div>
    </div>
  );
};

export default YourMixes;
