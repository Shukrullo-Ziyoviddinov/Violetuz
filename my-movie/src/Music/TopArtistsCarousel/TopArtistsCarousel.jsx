import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import HorizontalScroll from '../../components/HorizontalScroll/HorizontalScroll';
import SkeletonLoader from '../../components/SkeletonLoader/SkeletonLoader';
import FollowingButton from '../FollowingButton/FollowingButton';
import { useMusicApi } from '../../context/MusicApiContext';
import { useLoadMoreTrigger } from '../../paged-list/useLoadMoreTrigger';
import { useHorizontalSlicePaging } from '../../paged-list/useHorizontalSlicePaging';
import '../TopArtist/TopArtist.css';

/**
 * Shared Top / Weekly / Mashhur artists carousel (presentational).
 * Data join + UI — product wrappers faqat title / hook / rankSrc beradi.
 *
 * @param {{
 *   title: string,
 *   items: Array<{ artistId: string, score?: number, rank?: number }>,
 *   loading: boolean,
 *   rankSrc?: (rank: number) => string,
 *   skeletonKey?: string,
 * }} props
 */
const TopArtistsCarousel = ({
  title,
  items = [],
  loading = false,
  rankSrc,
  skeletonKey = 'top-artist',
  serverPaging = null,
}) => {
  const navigate = useNavigate();
  const { allArtists, artistsLoading } = useMusicApi();

  const displayArtists = useMemo(() => {
    const byId = new Map((allArtists || []).map((a) => [String(a.id), a]));
    const out = [];
    for (const row of items) {
      const artist = row?.artist || byId.get(String(row.artistId));
      if (!artist) continue;
      out.push({
        ...artist,
        rank: row.rank || out.length + 1,
        score: row.score || 0,
      });
    }
    return out;
  }, [allArtists, items]);

  const isWaiting =
    loading || (items.length > 0 && !items[0]?.artist && artistsLoading && displayArtists.length === 0);

  const isServerPaged = Boolean(serverPaging);
  const localPaging = useHorizontalSlicePaging({
    items: isServerPaged ? [] : displayArtists,
    isWaiting: isServerPaged || isWaiting,
    fallbackStep: 8,
  });

  const { notifyNearEnd: notifyServerNearEnd } = useLoadMoreTrigger({
    enabled: Boolean(
      isServerPaged &&
      !isWaiting &&
      serverPaging?.hasMore &&
      !serverPaging?.isFetchingNextPage
    ),
    onLoadMore: (limit) => serverPaging?.onLoadMore?.(limit),
  });

  const containerRef = isServerPaged ? serverPaging.containerRef : localPaging.containerRef;
  const firstCardRef = isServerPaged ? serverPaging.firstCardRef : localPaging.firstCardRef;
  const shownArtists = isServerPaged ? (isWaiting ? [] : displayArtists) : localPaging.shownItems;
  const hasMore = isServerPaged ? Boolean(serverPaging.hasMore) : localPaging.hasMore;
  const pendingSlots = isServerPaged
    ? (!isWaiting && hasMore
        ? Math.min(Math.max(0, serverPaging.remainingSlots ?? 0), Math.max(1, serverPaging.visibleCount || 8))
        : 0)
    : localPaging.pendingSlots;
  const notifyNearEnd = isServerPaged ? notifyServerNearEnd : localPaging.notifyNearEnd;

  if (!isWaiting && displayArtists.length === 0 && !hasMore) return null;

  const renderSkeletonCard = (key, refProp) => (
    <div
      key={key}
      ref={refProp}
      className="top-artist-item"
      aria-hidden="true"
    >
      <div className="top-artist-img-wrap" style={{ overflow: 'hidden' }}>
        <SkeletonLoader
          style={{ width: '100%', height: '100%', borderRadius: '50%' }}
        />
      </div>
      <SkeletonLoader
        style={{
          width: '75%',
          height: '0.95rem',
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
    <div className="top-artist" aria-busy={isWaiting || undefined}>
      <div ref={containerRef} className="top-artist-container">
        <div className="top-artist-header">
          <h2 className="top-artist-title">{title}</h2>
        </div>
        <div className="top-artist-content">
          <HorizontalScroll
            scrollAmount={130}
            pendingSlots={pendingSlots}
            onVisibleSlots={notifyNearEnd}
          >
            {isWaiting
              ? Array.from({ length: 8 }, (_, i) =>
                  renderSkeletonCard(`${skeletonKey}-skel-${i}`, i === 0 ? firstCardRef : undefined)
                )
              : shownArtists.map((artist, i) => {
                  const rankImage =
                    typeof rankSrc === 'function' ? rankSrc(artist.rank) : '';
                  return (
                    <div
                      key={artist.id}
                      ref={i === 0 ? firstCardRef : undefined}
                      className="top-artist-item"
                      onClick={() => navigate(`/music/artist/${artist.id}`)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          navigate(`/music/artist/${artist.id}`);
                        }
                      }}
                      aria-label={`${artist.rank}. ${artist.name}`}
                    >
                      <div className="top-artist-img-wrap">
                        <img
                          src={artist.imgArtist || artist.img || '/img/movie1.jpg'}
                          alt={artist.name}
                          className="top-artist-img"
                        />
                        {rankImage ? (
                          <img
                            className="top-artist-rank"
                            src={encodeURI(rankImage)}
                            alt=""
                            aria-hidden="true"
                          />
                        ) : null}
                      </div>
                      <p className="top-artist-name">{artist.name}</p>
                      <FollowingButton
                        artistId={artist.id}
                        entityType="artist"
                        wrapperClassName="top-artist-follow"
                        stopPropagation
                      />
                    </div>
                  );
                })}
            {!isWaiting &&
              Array.from({ length: pendingSlots }, (_, i) =>
                renderSkeletonCard(
                  `${skeletonKey}-pending-${i}`,
                  shownArtists.length === 0 && i === 0 ? firstCardRef : undefined
                )
              )}
          </HorizontalScroll>
        </div>
      </div>
    </div>
  );
};

export default TopArtistsCarousel;
