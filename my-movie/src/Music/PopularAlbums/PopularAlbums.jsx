import React, { useCallback, useMemo, useRef } from 'react';
import MusicCards from '../MusicCards/MusicCards';
import { useMusicApi } from '../../context/MusicApiContext';
import { useHomeResourceRequest } from '../../context/HomeResourcesContext';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import { usePagedMusicEndpoint } from '../../hooks/usePagedMusicSections';

const POPULAR_ALBUMS_SECTION = {
  id: 'popular-albums',
  titleKey: 'music.mashhurAlbomlar',
  titleDefault: 'Mashhur Albomlar',
  moreTo: '/music/more/popular-albums',
  wishlistType: 'album',
  detailPathType: 'album',
  initialCount: 10,
};

/**
 * Mashhur albomlar — thin product wrapper.
 * Home: 10 ta + more. Full list: MusicMorePage.
 * UI: MusicCards — oddiy albom kartochka, rank PNG yo‘q.
 */
const PopularAlbums = () => {
  const sectionRef = useRef(null);
  const containerRef = useRef(null);
  const firstCardRef = useRef(null);
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  useHomeResourceRequest(visible ? ['albums', 'artists'] : null);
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
    queryKey: ['music-popular-albums'],
    endpoint: 'popular-albums',
    enabled: visible,
    maxItems: 10,
    totalLimit: 20,
    getLimit,
  });
  const { allAlbums, albumsLoading } = useMusicApi();

  const displayAlbums = useMemo(() => {
    const byId = new Map((allAlbums || []).map((album) => [String(album.id), album]));
    const out = [];
    for (const row of items) {
      const album = byId.get(String(row.contentId));
      if (!album) continue;
      out.push(album);
    }
    return out;
  }, [allAlbums, items]);

  const waiting =
    !visible ||
    ((!hasLoaded || isLoading) && displayAlbums.length === 0) ||
    (items.length > 0 && albumsLoading && displayAlbums.length === 0);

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

  if (visible && !waiting && displayAlbums.length === 0 && !hasMore) return null;

  return (
    <div ref={sectionRef}>
      <MusicCards
        section={POPULAR_ALBUMS_SECTION}
        items={waiting ? [] : displayAlbums}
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

export default PopularAlbums;
