import React, { useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useContentLanguage } from '../../context/ContentLanguageContext';
import { useMusicApi } from '../../context/MusicApiContext';
import { useHomeResourceRequest } from '../../context/HomeResourcesContext';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import { useLoadMoreTrigger } from '../../paged-list/useLoadMoreTrigger';
import { usePagedMusicHomeFeed } from '../../hooks/useMusicHomeFeed';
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
  const visibleCount = useVisibleCount(containerRef, firstCardRef);
  const visibleRef = useRef(0);
  visibleRef.current = visibleCount;
  const getLimit = useCallback(() => Math.min(visibleRef.current, HOME_LIMIT), []);

  const {
    scrollKey,
    items,
    hasMore,
    remainingSlots,
    hasLoaded,
    isLoading,
    isFetchingNextPage,
    fetchNextPage,
  } = usePagedMusicHomeFeed({
    enabled: visible,
    maxItems: HOME_LIMIT,
    getLimit,
  });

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

  const waiting =
    !visible ||
    ((!hasLoaded || isLoading || musicLoading) && tracks.length === 0);
  const room = Math.max(0, HOME_LIMIT - items.length);
  const pendingSlots = !waiting && hasMore ? Math.max(0, remainingSlots ?? room) : 0;

  const loadMore = useCallback(
    (visibleSlots) => {
      const limit = Math.min(
        Number.isFinite(visibleSlots) ? visibleSlots : visibleRef.current,
        HOME_LIMIT - items.length
      );
      if (limit > 0) fetchNextPage(limit);
    },
    [fetchNextPage, items.length]
  );

  const { notifyNearEnd } = useLoadMoreTrigger({
    enabled: visible && !waiting && hasMore && !isFetchingNextPage && room > 0,
    onLoadMore: loadMore,
  });

  if (visible && !waiting && tracks.length === 0 && !hasMore) return null;

  return (
    <div ref={sectionRef} className="music-cards music-cards--sizga-mos-musiqalar" aria-busy={waiting || isFetchingNextPage || undefined}>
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
            key={scrollKey}
            pendingSlots={pendingSlots}
            onVisibleSlots={notifyNearEnd}
          >
            {waiting
              ? Array.from({ length: HOME_LIMIT }, (_, index) => (
                  <ForYouMusicCardSkeleton
                    key={`for-you-music-skel-${index}`}
                    cardRef={index === 0 ? firstCardRef : undefined}
                  />
                ))
              : tracks.map((item, index) => (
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
                  cardRef={tracks.length === 0 && index === 0 ? firstCardRef : undefined}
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
