import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useWeeklyTopArtists } from '../../hooks/useWeeklyTopArtists';
import { useHomeResourceRequest } from '../../context/HomeResourcesContext';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { topRankSrc } from '../../utils/topRankPreview';
import TopArtistsCarousel from '../TopArtistsCarousel/TopArtistsCarousel';

/**
 * Haftaning Top-10 artistlari — thin product wrapper.
 * UI: TopArtistsCarousel. Data: useWeeklyTopArtists.
 */
const WeeklyTopArtist = () => {
  const sectionRef = useRef(null);
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  useHomeResourceRequest(visible ? ['artists'] : null);
  const { t } = useTranslation();
  const { items, loading } = useWeeklyTopArtists(10, visible);

  return (
    <div ref={sectionRef}>
      <TopArtistsCarousel
        title={t('music.haftaningTopArtistlari', 'Haftaning top 10 artistlari')}
        items={items}
        loading={!visible || loading}
        rankSrc={topRankSrc}
        skeletonKey="weekly-top-artist"
      />
    </div>
  );
};

export default WeeklyTopArtist;
