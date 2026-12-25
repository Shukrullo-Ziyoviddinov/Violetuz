import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useWeeklyTopMusic } from '../../hooks/useWeeklyTopMusic';
import { useHomeResourceRequest } from '../../context/HomeResourcesContext';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { topRankSrc } from '../../utils/topRankPreview';
import TopMusicChart from '../TopMusicChart/TopMusicChart';

/**
 * Haftaning top musiqalari — thin product wrapper.
 * UI: TopMusicChart. Data: useWeeklyTopMusic.
 */
const WeeklyTopMusic = () => {
  const sectionRef = useRef(null);
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  useHomeResourceRequest(visible ? ['music', 'artists'] : null);
  const { t } = useTranslation();
  const { items, loading } = useWeeklyTopMusic(visible);

  return (
    <div ref={sectionRef}>
      <TopMusicChart
        items={items}
        loading={!visible || loading}
        title={t('music.haftaningTopMusiqalari', 'Haftaning top 10 musiqalari')}
        rankSrc={topRankSrc}
        skeletonKey="weekly-top-music"
      />
    </div>
  );
};

export default WeeklyTopMusic;
