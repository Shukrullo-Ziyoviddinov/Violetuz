import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useTopArtists } from '../../hooks/useTopArtists';
import { useHomeResourceRequest } from '../../context/HomeResourcesContext';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { topRankSrc } from '../../utils/topRankPreview';
import TopArtistsCarousel from '../TopArtistsCarousel/TopArtistsCarousel';

/**
 * Global Top-10 artists — thin product wrapper.
 * UI: TopArtistsCarousel. Data: useTopArtists.
 */
const TopArtist = () => {
  const sectionRef = useRef(null);
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  useHomeResourceRequest(visible ? ['artists'] : null);
  const { t } = useTranslation();
  const { items, loading } = useTopArtists(10, visible);

  return (
    <div ref={sectionRef}>
      <TopArtistsCarousel
        title={t('music.topArtistlar', 'Top 10 artistlar')}
        items={items}
        loading={!visible || loading}
        rankSrc={topRankSrc}
        skeletonKey="top-artist"
      />
    </div>
  );
};

export default TopArtist;
