import React, { useMemo, useRef } from 'react';
import MusicCards from '../MusicCards/MusicCards';
import { useMusicApi } from '../../context/MusicApiContext';
import { useHomeResourceRequest } from '../../context/HomeResourcesContext';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { usePopularAlbums } from '../../hooks/usePopularAlbums';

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
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  useHomeResourceRequest(visible ? ['albums', 'artists'] : null);
  const { items, loading } = usePopularAlbums(visible);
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
    !visible || loading || (items.length > 0 && albumsLoading && displayAlbums.length === 0);

  if (visible && !waiting && displayAlbums.length === 0) return null;

  return (
    <div ref={sectionRef}>
      <MusicCards
        section={POPULAR_ALBUMS_SECTION}
        items={waiting ? [] : displayAlbums}
        isLoading={waiting}
      />
    </div>
  );
};

export default PopularAlbums;
