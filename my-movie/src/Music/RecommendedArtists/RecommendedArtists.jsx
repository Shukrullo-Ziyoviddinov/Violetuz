import React, { useCallback, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import HorizontalScroll from '../../components/HorizontalScroll/HorizontalScroll';
import SkeletonLoader from '../../components/SkeletonLoader/SkeletonLoader';
import { useMusicApi } from '../../context/MusicApiContext';
import { useHomeResourceRequest } from '../../context/HomeResourcesContext';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import { useLoadMoreTrigger } from '../../paged-list/useLoadMoreTrigger';
import { useHorizontalSlicePaging } from '../../paged-list/useHorizontalSlicePaging';
import FollowingButton from '../../Music/FollowingButton/FollowingButton';
import { usePagedRecommendedArtists } from '../../hooks/usePagedMusicSections';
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

  const pushId = (row) => {
    const id = String(row?.artistId ?? '');
    if (!id || seen.has(id)) return;
    const artist = row?.artist || byId.get(id);
    if (!artist) return;
    seen.add(id);
    ordered.push(artist);
  };

  const rankedList = Array.isArray(ranked) ? ranked : [];
  const trendingList = Array.isArray(trending) ? trending : [];

  for (const row of rankedList) pushId(row);
  for (const row of trendingList) pushId(row);

  return ordered;
};

const RecommendedArtists = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const sectionRef = useRef(null);
  const containerRef = useRef(null);
  const firstCardRef = useRef(null);
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  const { allArtists, artistsLoading } = useMusicApi();
  const authReady = useAppSelector(selectAuthReady);
  const visibleCount = useVisibleCount(containerRef, firstCardRef);
  const visibleRef = useRef(0);
  visibleRef.current = visibleCount;
  const getLimit = useCallback(() => visibleRef.current, []);

  const {
    scrollKey,
    items: ranked,
    hasMore: recHasMore,
    remainingSlots: recRemainingSlots,
    hasLoaded: recHasLoaded,
    isLoading: rankingLoading,
    isFetchingNextPage: recFetchingNext,
    fetchNextPage: recFetchNext,
  } = usePagedRecommendedArtists({
    enabled: visible,
    totalLimit: 40,
    includeTrending: true,
    getLimit,
  });

  const useCatalogFallback = Boolean(recHasLoaded && !recHasMore && ranked.length === 0);
  useHomeResourceRequest(visible && useCatalogFallback ? ['artists'] : null);
  const catalogFallbackArtists = useMemo(
    () => (useCatalogFallback ? uniqueArtistsById(allArtists) : []),
    [allArtists, useCatalogFallback]
  );

  const serverArtists = useMemo(
    () => mergeArtistsByPersonalAndTrending(allArtists, ranked, []),
    [allArtists, ranked]
  );

  // Login + guest: shaxsiy + trending server merge kelguncha skeleton (trending flash yo‘q)
  const waitingPersonalized = !authReady || (!recHasLoaded && rankingLoading);
  const waitingAny =
    !visible ||
    waitingPersonalized ||
    ((useCatalogFallback ? catalogFallbackArtists.length === 0 : serverArtists.length === 0) && artistsLoading);

  const localPaging = useHorizontalSlicePaging({
    items: useCatalogFallback ? catalogFallbackArtists : [],
    isWaiting: !useCatalogFallback || waitingAny,
    fallbackStep: 8,
  });

  const { notifyNearEnd: notifyServerNearEnd } = useLoadMoreTrigger({
    enabled: visible && !useCatalogFallback && !waitingAny && recHasMore && !recFetchingNext,
    onLoadMore: (limit) => {
      const step = Math.max(1, Number(limit) || visibleRef.current || 8);
      recFetchNext(step);
    },
  });

  const activeContainerRef = useCatalogFallback ? localPaging.containerRef : containerRef;
  const activeFirstCardRef = useCatalogFallback ? localPaging.firstCardRef : firstCardRef;
  const hasMore = useCatalogFallback ? localPaging.hasMore : recHasMore;
  const pendingSlots = useCatalogFallback
    ? localPaging.pendingSlots
    : (!waitingAny && recHasMore
        ? Math.min(Math.max(0, recRemainingSlots ?? 0), Math.max(1, visibleCount))
        : 0);
  const notifyNearEnd = useCatalogFallback ? localPaging.notifyNearEnd : notifyServerNearEnd;
  const shownArtists = waitingAny
    ? []
    : useCatalogFallback
      ? localPaging.shownItems
      : serverArtists;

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
      <div ref={activeContainerRef} className="recommended-artists-container">
        <div className="recommended-artists-header">
          <h2 className="recommended-artists-title">
            {t('music.tavsiyaEtilganArtistlar', 'Tavsiya etilgan artistlar')}
          </h2>
        </div>
        <div className="recommended-artists-content">
          <HorizontalScroll
            key={useCatalogFallback ? 'catalog' : scrollKey}
            scrollAmount={140}
            pendingSlots={pendingSlots}
            onVisibleSlots={notifyNearEnd}
          >
            {waitingAny
              ? Array.from({ length: 8 }, (_, i) =>
                  renderSkeletonCard(`recommended-artist-skel-${i}`, i === 0 ? activeFirstCardRef : undefined)
                )
              : shownArtists.map((artist, i) => (
                  <div
                    key={artist.id}
                    ref={i === 0 ? activeFirstCardRef : undefined}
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
