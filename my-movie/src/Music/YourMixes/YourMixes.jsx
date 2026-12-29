import React, { useCallback, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useMusicApi } from '../../context/MusicApiContext';
import { fetchMusicByIds } from '../../api/musicApi';
import { fetchClipsByIds } from '../../api/clipsApi';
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
  const { t } = useTranslation();
  const { allMusic, allClips } = useMusicApi();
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
    isGuest,
  } = usePagedMusicMixes({ enabled: visible, getLimit });

  const guestCoverIds = useMemo(() => {
    if (!isGuest || !mixes?.length) return { musicIds: [], clipIds: [] };
    const musicIds = [];
    const clipIds = [];
    for (const mix of mixes) {
      if (Array.isArray(mix.covers) && mix.covers.length) continue;
      const target = isClipMix(mix) ? clipIds : musicIds;
      for (const row of (mix.tracks || []).slice(0, 6)) {
        const id = Number(row?.contentId);
        if (Number.isSafeInteger(id) && id > 0) target.push(id);
      }
    }
    return {
      musicIds: [...new Set(musicIds)],
      clipIds: [...new Set(clipIds)],
    };
  }, [isGuest, mixes]);

  const guestCoversQuery = useQuery({
    queryKey: ['guest-mix-covers', guestCoverIds.musicIds, guestCoverIds.clipIds],
    enabled: Boolean(
      visible &&
      isGuest &&
      (guestCoverIds.musicIds.length > 0 || guestCoverIds.clipIds.length > 0)
    ),
    staleTime: 5 * 60_000,
    queryFn: async ({ signal }) => {
      const [musicDocs, clipDocs] = await Promise.all([
        guestCoverIds.musicIds.length
          ? fetchMusicByIds(guestCoverIds.musicIds.slice(0, 50), { signal })
          : Promise.resolve([]),
        guestCoverIds.clipIds.length
          ? fetchClipsByIds(guestCoverIds.clipIds.slice(0, 50), { signal })
          : Promise.resolve([]),
      ]);
      return { musicDocs, clipDocs };
    },
  });

  const cards = useMemo(() => {
    const musicSource = guestCoversQuery.data?.musicDocs?.length ? guestCoversQuery.data.musicDocs : allMusic;
    const clipSource = guestCoversQuery.data?.clipDocs?.length ? guestCoversQuery.data.clipDocs : allClips;
    const musicById = new Map((musicSource || []).map((track) => [String(track.id), track]));
    const clipById = new Map((clipSource || []).map((clip) => [String(clip.id), clip]));
    return (mixes || []).map((mix) => {
      if (Array.isArray(mix.covers) && mix.covers.length) {
        return { mix, covers: mix.covers.slice(0, COVER_LIMIT) };
      }
      const byId = isClipMix(mix) ? clipById : musicById;
      const covers = [];
      for (const row of mix.tracks || []) {
        if (covers.length >= COVER_LIMIT) break;
        const src = byId.get(String(row.contentId))?.img || '';
        if (src && !covers.includes(src)) covers.push(src);
      }
      return { mix, covers };
    });
  }, [allClips, allMusic, guestCoversQuery.data, mixes]);

  const coversStillLoading = isGuest && guestCoversQuery.isPending && (
    guestCoverIds.musicIds.length > 0 || guestCoverIds.clipIds.length > 0
  );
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
