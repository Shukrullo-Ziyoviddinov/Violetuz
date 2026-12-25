import React, { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import HorizontalScroll from '../../components/HorizontalScroll/HorizontalScroll';
import SkeletonLoader from '../../components/SkeletonLoader/SkeletonLoader';
import { useMusicApi } from '../../context/MusicApiContext';
import { useHomeResourceRequest } from '../../context/HomeResourcesContext';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useHorizontalSlicePaging } from '../../paged-list/useHorizontalSlicePaging';
import FollowingButton from '../../Music/FollowingButton/FollowingButton';
import { useRecommendedArtistsRanking } from '../../hooks/useRecommendedArtistsRanking';
import { useTrendingArtistsRanking } from '../../hooks/useTrendingArtistsRanking';
import { useAppSelector } from '../../store/hooks';
import { selectAuthReady } from '../../store/slices/userSlice';
import './RecommendedArtists.css';

const uniqueArtistsById = (list) => {
  const seen = new Set();
  return (list || []).filter((a) => {
    const id = String(a?.id ?? '');
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
};

/**
 * Merge personal + trending into one ordered list:
 * personal first (ranked), then trending (no duplicates).
 */
const mergeArtistsByPersonalAndTrending = (catalogArtists, ranked, trending) => {
  const unique = uniqueArtistsById(catalogArtists);
  const byId = new Map(unique.map((a) => [String(a.id), a]));

  const ordered = [];
  const seen = new Set();

  const pushId = (artistId) => {
    const id = String(artistId ?? '');
    if (!id || seen.has(id)) return;
    const artist = byId.get(id);
    if (!artist) return;
    seen.add(id);
    ordered.push(artist);
  };

  const rankedList = Array.isArray(ranked) ? ranked : [];
  const trendingList = Array.isArray(trending) ? trending : [];

  for (const row of rankedList) pushId(row?.artistId);
  for (const row of trendingList) pushId(row?.artistId);

  return ordered.length ? ordered : unique;
};

const RecommendedArtists = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const sectionRef = useRef(null);
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  useHomeResourceRequest(visible ? ['artists'] : null);
  const { allArtists, artistsLoading } = useMusicApi();
  const authReady = useAppSelector(selectAuthReady);
  const { ranked, loading: rankingLoading } = useRecommendedArtistsRanking(visible);
  const { trending, loading: trendingLoading } = useTrendingArtistsRanking(visible);

  const displayArtists = useMemo(
    () => mergeArtistsByPersonalAndTrending(allArtists, ranked, trending),
    [allArtists, ranked, trending]
  );
  // Login + guest: shaxsiy ranking kelguncha skeleton (trending flash yo‘q)
  // Merge tartibi o‘zgarmaydi: shaxsiy → trending
  const waitingPersonalized = !authReady || rankingLoading;
  const waitingAny =
    !visible ||
    waitingPersonalized ||
    trendingLoading ||
    (displayArtists.length === 0 && artistsLoading);

  const {
    containerRef,
    firstCardRef,
    shownItems: shownArtists,
    pendingSlots,
    hasMore,
    notifyNearEnd,
  } = useHorizontalSlicePaging({
    items: displayArtists,
    isWaiting: waitingAny,
    fallbackStep: 8,
  });

  const handleArtistClick = (artistId) => {
    navigate(`/music/artist/${artistId}`);
  };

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
    <div ref={sectionRef} className="recommended-artists" aria-busy={waitingAny || undefined}>
      <div ref={containerRef} className="recommended-artists-container">
        <div className="recommended-artists-header">
          <h2 className="recommended-artists-title">
            {t('music.tavsiyaEtilganArtistlar', 'Tavsiya etilgan artistlar')}
          </h2>
        </div>
        <div className="recommended-artists-content">
          <HorizontalScroll
            scrollAmount={140}
            pendingSlots={pendingSlots}
            onVisibleSlots={hasMore ? notifyNearEnd : undefined}
          >
            {waitingAny
              ? Array.from({ length: 8 }, (_, i) =>
                  renderSkeletonCard(`recommended-artist-skel-${i}`, i === 0 ? firstCardRef : undefined)
                )
              : shownArtists.map((artist, i) => (
                  <div
                    key={artist.id}
                    ref={i === 0 ? firstCardRef : undefined}
                    className="recommended-artists-item"
                    onClick={() => handleArtistClick(artist.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleArtistClick(artist.id);
                      }
                    }}
                    aria-label={`${artist.name} - ${t('music.title', 'Musiqa')}`}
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
            {!waitingAny &&
              Array.from({ length: pendingSlots }, (_, i) =>
                renderSkeletonCard(
                  `recommended-artist-pending-${i}`,
                  shownArtists.length === 0 && i === 0 ? firstCardRef : undefined
                )
              )}
          </HorizontalScroll>
        </div>
      </div>
    </div>
  );
};

export default RecommendedArtists;
