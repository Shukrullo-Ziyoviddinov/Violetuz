import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useMonthlyTopMusic } from '../../hooks/useMonthlyTopMusic';
import { useHomeResourceRequest } from '../../context/HomeResourcesContext';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { monthlyTopRankSrc } from '../../utils/topRankPreview';
import TopMusicChart from '../TopMusicChart/TopMusicChart';

/**
 * Oyning top musiqalari — thin product wrapper.
 * UI: TopMusicChart. Data: useMonthlyTopMusic.
 */
const MonthlyTopMusic = () => {
  const sectionRef = useRef(null);
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  useHomeResourceRequest(visible ? ['music', 'artists'] : null);
  const { t } = useTranslation();
  const { items, loading } = useMonthlyTopMusic(visible);

  return (
    <div ref={sectionRef}>
      <TopMusicChart
        items={items}
        loading={!visible || loading}
        title={t('music.oyningTopMusiqalari', 'Oyning top 10 musiqalari')}
        rankSrc={monthlyTopRankSrc}
        skeletonKey="monthly-top-music"
      />
    </div>
  );
};

export default MonthlyTopMusic;
