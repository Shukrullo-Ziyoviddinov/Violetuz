import React, { useCallback, useMemo, useRef } from 'react';
import ClipsCards from '../ClipsCards/ClipsCards';
import { useMusicApi } from '../../context/MusicApiContext';
import { useHomeResourceRequest } from '../../context/HomeResourcesContext';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import { usePagedMusicEndpoint } from '../../hooks/usePagedMusicSections';

const POPULAR_CLIPS_SECTION = {
  id: 'popular-clips',
  titleKey: 'music.mashhurKliplar',
  titleDefault: 'Mashhur kliplar',
  moreTo: '/music/more/popular-clips',
  wishlistType: 'klip',
  initialCount: 10,
};

/**
 * Mashhur kliplar — thin product wrapper.
 * Home: 10 ta + more. Full list: MusicMorePage.
 * UI: ClipsCards — oddiy klip kartochka, rank PNG yo‘q.
 */
const PopularClips = () => {
  const sectionRef = useRef(null);
  const containerRef = useRef(null);
  const firstCardRef = useRef(null);
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  useHomeResourceRequest(visible ? ['clips', 'artists'] : null);
  const visibleCount = useVisibleCount(containerRef, firstCardRef);
  const visibleRef = useRef(0);
  visibleRef.current = visibleCount;
  const getLimit = useCallback(() => Math.min(visibleRef.current, 10), []);

  const {
    items,
    hasMore,
    remainingSlots,
    hasLoaded,
    isLoading,
    isFetchingNextPage,
    fetchNextPage,
  } = usePagedMusicEndpoint({
    queryKey: ['music-popular-clips'],
    endpoint: 'popular-clips',
    enabled: visible,
    maxItems: 10,
    totalLimit: 20,
    getLimit,
  });
  const { allClips, clipsLoading } = useMusicApi();

  const displayClips = useMemo(() => {
    const byId = new Map((allClips || []).map((clip) => [String(clip.id), clip]));
    const out = [];
    for (const row of items) {
      const clip = byId.get(String(row.contentId));
      if (!clip) continue;
      out.push(clip);
    }
    return out;
  }, [allClips, items]);

  const waiting =
    !visible ||
    ((!hasLoaded || isLoading) && displayClips.length === 0) ||
    (items.length > 0 && clipsLoading && displayClips.length === 0);

  const onLoadMore = useCallback(
    (limit) => {
      const step = Math.min(
        Math.max(1, Number(limit) || visibleRef.current || 8),
        Math.max(0, 10 - items.length)
      );
      if (step > 0) fetchNextPage(step);
    },
    [fetchNextPage, items.length]
  );

  if (visible && !waiting && displayClips.length === 0 && !hasMore) return null;

  return (
    <div ref={sectionRef}>
      <ClipsCards
        section={{
          ...POPULAR_CLIPS_SECTION,
          data: waiting ? [] : displayClips,
        }}
        isLoading={waiting}
        serverPaging={{
          containerRef,
          firstCardRef,
          visibleCount,
          remainingSlots,
          hasMore,
          isFetchingNextPage,
          onLoadMore,
        }}
      />
    </div>
  );
};

export default PopularClips;
