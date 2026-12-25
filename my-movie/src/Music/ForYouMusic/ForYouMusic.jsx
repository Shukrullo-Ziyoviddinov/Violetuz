import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useContentLanguage } from '../../context/ContentLanguageContext';
import { useMusicApi } from '../../context/MusicApiContext';
import { useHomeResourceRequest } from '../../context/HomeResourcesContext';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import { useLoadMoreTrigger } from '../../paged-list/useLoadMoreTrigger';
import { useMusicHomeFeed } from '../../hooks/useMusicHomeFeed';
import HorizontalScroll from '../../components/HorizontalScroll/HorizontalScroll';
import MusicButtonMore from '../MusicButtonMore/MusicButtonMore';
import CartochkaHoverModal from '../../components/cartochkaHoverModal';
import SkeletonLoader from '../../components/SkeletonLoader/SkeletonLoader';
import { ForYouMusicCard, ForYouMusicCardSkeleton } from './ForYouMusicCard';
import { formatArtistNames } from '../../pageMusic/useArtistCycle';
import '../MusicCards/MusicCards.css';

const HOME_LIMIT = 10;
const MORE_PATH = '/music/more/sizga-mos-musiqalar';

const artistTextOf = (item, getArtistById) =>
  formatArtistNames(item?.artistId, getArtistById) || item?.artist || '';

const titleOf = (item, contentLang) => {
  if (!item?.title) return '';
  if (typeof item.title === 'object') {
    return item.title[contentLang] || item.title.uz || item.title.ru || item.title.en || '';
  }
  return String(item.title);
};

const ForYouMusic = () => {
  const sectionRef = useRef(null);
  const containerRef = useRef(null);
  const firstCardRef = useRef(null);
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  useHomeResourceRequest(visible ? ['music', 'artists'] : null);
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { contentLang } = useContentLanguage();
  const { allMusic, getArtistById, musicLoading } = useMusicApi();
  const { items, isLoading } = useMusicHomeFeed({ enabled: visible });
  const visibleCount = useVisibleCount(containerRef, firstCardRef);
  const [renderedCount, setRenderedCount] = useState(0);

  const tracks = useMemo(() => {
    const byId = new Map((allMusic || []).map((track) => [String(track.id), track]));
    const out = [];
    for (const row of items) {
      const track = byId.get(String(row.contentId));
      if (!track) continue;
      out.push(track);
    }
    return out;
  }, [allMusic, items]);

  useEffect(() => {
    if (visibleCount > 0) {
      setRenderedCount((prev) => (prev < visibleCount ? visibleCount : prev));
    }
  }, [visibleCount]);

  const waiting = !visible || ((isLoading || musicLoading) && tracks.length === 0);
  const visibleTracks = tracks.slice(0, HOME_LIMIT);
  const effectiveLimit = Math.min(
    visibleTracks.length,
    renderedCount || visibleCount || HOME_LIMIT
  );
  const shownTracks = waiting ? [] : visibleTracks.slice(0, effectiveLimit);
  const pendingSlots = !waiting ? Math.max(0, visibleTracks.length - shownTracks.length) : 0;
  const hasMore = pendingSlots > 0;

  const { notifyNearEnd } = useLoadMoreTrigger({
    enabled: visible && !waiting && hasMore,
    onLoadMore: (limit) => {
      const step = Math.max(1, Number(limit) || visibleCount || HOME_LIMIT);
      setRenderedCount((prev) => {
        const base = prev || visibleCount || HOME_LIMIT;
        return Math.min(visibleTracks.length, base + step);
      });
    },
  });

  if (visible && !waiting && tracks.length === 0) return null;

  return (
    <div ref={sectionRef} className="music-cards music-cards--sizga-mos-musiqalar" aria-busy={waiting || undefined}>
      <div ref={containerRef} className="music-cards-container">
        <div className="music-cards-header">
          {waiting ? (
            <SkeletonLoader variant="music-cards-title" className="music-cards-title-skeleton" />
          ) : (
            <h2 className="music-cards-title">
              <span className="music-cards-title-text">
                {t('music.forYouMusic', 'Siz uchun mos musiqalar')}
              </span>
            </h2>
          )}
        </div>
        <div className="music-cards-content">
          <HorizontalScroll
            pendingSlots={pendingSlots}
            onVisibleSlots={hasMore ? notifyNearEnd : undefined}
          >
            {waiting
              ? Array.from({ length: HOME_LIMIT }, (_, index) => (
                  <ForYouMusicCardSkeleton
                    key={`for-you-music-skel-${index}`}
                    cardRef={index === 0 ? firstCardRef : undefined}
                  />
                ))
              : shownTracks.map((item, index) => (
                  <CartochkaHoverModal
                    key={item.id}
                    item={item}
                    getTitle={(track) => titleOf(track, contentLang)}
                    getArtistText={(track) => artistTextOf(track, getArtistById)}
                  >
                    <ForYouMusicCard
                      item={item}
                      contentLang={contentLang}
                      artistText={artistTextOf(item, getArtistById)}
                      onOpen={(id) => navigate(`/music/${id}?section=sizga-mos-musiqalar`)}
                      cardRef={index === 0 ? firstCardRef : undefined}
                    />
                  </CartochkaHoverModal>
                ))}
            {!waiting &&
              Array.from({ length: pendingSlots }, (_, index) => (
                <ForYouMusicCardSkeleton
                  key={`for-you-music-pending-${index}`}
                  cardRef={shownTracks.length === 0 && index === 0 ? firstCardRef : undefined}
                />
              ))}
            {!waiting && !hasMore && tracks.length > 0 ? <MusicButtonMore to={MORE_PATH} /> : null}
          </HorizontalScroll>
        </div>
      </div>
    </div>
  );
};

export default ForYouMusic;
