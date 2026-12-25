import React, { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import HorizontalScroll from '../../components/HorizontalScroll/HorizontalScroll';
import SkeletonLoader from '../../components/SkeletonLoader/SkeletonLoader';
import FollowingButton from '../FollowingButton/FollowingButton';
import { useMusicApi } from '../../context/MusicApiContext';
import { useHomeResourceRequest } from '../../context/HomeResourcesContext';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useHorizontalSlicePaging } from '../../paged-list/useHorizontalSlicePaging';
import { usePopularArtists } from '../../hooks/usePopularArtists';
import '../RecommendedArtists/RecommendedArtists.css';

/**
 * Mashhur artistlar — thin product wrapper (30 kun, limit 20).
 * Kartochka UI: Tavsiya etilgan artistlar bilan bir xil (+ Following).
 * Data: usePopularArtists — TopArtistsCarousel / rank PNG emas.
 */
const PopularArtists = () => {
  const sectionRef = useRef(null);
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  useHomeResourceRequest(visible ? ['artists'] : null);
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { allArtists, artistsLoading } = useMusicApi();
  const { items, loading } = usePopularArtists(20, visible);

  const displayArtists = useMemo(() => {
    const byId = new Map((allArtists || []).map((a) => [String(a.id), a]));
    const out = [];
    for (const row of items) {
      const artist = byId.get(String(row.artistId));
      if (!artist) continue;
      out.push(artist);
    }
    return out;
  }, [allArtists, items]);

  const waiting =
    !visible ||
    loading ||
    (items.length > 0 && artistsLoading && displayArtists.length === 0);

  const {
    containerRef,
    firstCardRef,
    shownItems: shownArtists,
    pendingSlots,
    hasMore,
    notifyNearEnd,
  } = useHorizontalSlicePaging({
    items: displayArtists,
    isWaiting: waiting,
    fallbackStep: 8,
  });

  if (visible && !waiting && displayArtists.length === 0) return null;

  const renderSkeletonCard = (key, refProp) => (
    <div
      key={key}
      ref={refProp}
      className="recommended-artists-item"
      aria-hidden="true"
    >
      <div className="recommended-artists-img-wrap">
        <SkeletonLoader
          style={{ width: '100%', height: '100%', borderRadius: '50%' }}
        />
      </div>
      <SkeletonLoader
        style={{
          width: '75%',
          height: '1rem',
          marginTop: '0.35rem',
          borderRadius: '4px',
        }}
      />
      <SkeletonLoader
        style={{
          width: '100%',
          height: '1.65rem',
          marginTop: '0.5rem',
          borderRadius: '999px',
        }}
      />
    </div>
  );

  return (
    <div ref={sectionRef} className="recommended-artists" aria-busy={waiting || undefined}>
      <div ref={containerRef} className="recommended-artists-container">
        <div className="recommended-artists-header">
          <h2 className="recommended-artists-title">
            {t('music.mashhurArtistlar', 'Mashhur artistlar')}
          </h2>
        </div>
        <div className="recommended-artists-content">
          <HorizontalScroll
            scrollAmount={140}
            pendingSlots={pendingSlots}
            onVisibleSlots={hasMore ? notifyNearEnd : undefined}
          >
            {waiting
              ? Array.from({ length: 8 }, (_, i) =>
                  renderSkeletonCard(`popular-artist-skel-${i}`, i === 0 ? firstCardRef : undefined)
                )
              : shownArtists.map((artist, i) => (
                  <div
                    key={artist.id}
                    ref={i === 0 ? firstCardRef : undefined}
                    className="recommended-artists-item"
                    onClick={() => navigate(`/music/artist/${artist.id}`)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigate(`/music/artist/${artist.id}`);
                      }
                    }}
                    aria-label={artist.name}
                  >
                    <div className="recommended-artists-img-wrap">
                      <img
                        src={artist.imgArtist || artist.img || '/img/movie1.jpg'}
                        alt={artist.name}
                        className="recommended-artists-img"
                      />
                    </div>
                    <p className="recommended-artists-name">{artist.name}</p>
                    <FollowingButton
                      artistId={artist.id}
                      entityType="artist"
                      wrapperClassName="recommended-artists-follow"
                      stopPropagation
                    />
                  </div>
                ))}
            {!waiting &&
              Array.from({ length: pendingSlots }, (_, i) =>
                renderSkeletonCard(
                  `popular-artist-pending-${i}`,
                  shownArtists.length === 0 && i === 0 ? firstCardRef : undefined
                )
              )}
          </HorizontalScroll>
        </div>
      </div>
    </div>
  );
};

export default PopularArtists;
