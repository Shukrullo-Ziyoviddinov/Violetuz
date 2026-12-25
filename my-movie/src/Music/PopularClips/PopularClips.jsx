import React, { useMemo, useRef } from 'react';
import ClipsCards from '../ClipsCards/ClipsCards';
import { useMusicApi } from '../../context/MusicApiContext';
import { useHomeResourceRequest } from '../../context/HomeResourcesContext';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { usePopularClips } from '../../hooks/usePopularClips';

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
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  useHomeResourceRequest(visible ? ['clips', 'artists'] : null);
  const { items, loading } = usePopularClips(visible);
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
    !visible || loading || (items.length > 0 && clipsLoading && displayClips.length === 0);

  if (visible && !waiting && displayClips.length === 0) return null;

  return (
    <div ref={sectionRef}>
      <ClipsCards
        section={{
          ...POPULAR_CLIPS_SECTION,
          data: waiting ? [] : displayClips,
        }}
        isLoading={waiting}
      />
    </div>
  );
};

export default PopularClips;
