import React, { useCallback, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useContentLanguage } from '../../context/ContentLanguageContext';
import { useWishlist } from '../../context/WishlistContext';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import { useLoadMoreTrigger } from '../../paged-list/useLoadMoreTrigger';
import { useHorizontalSlicePaging } from '../../paged-list/useHorizontalSlicePaging';
import HorizontalScroll from '../../components/HorizontalScroll/HorizontalScroll';
import { useSimilarSongs } from '../../services/similarSongsService';
import { usePagedMusicHomeFeed } from '../../hooks/useMusicHomeFeed';
import {
  usePagedSimilarMusic,
  usePagedDetailRecommend,
} from '../../hooks/usePagedMusicSections';
import { useMusicApi } from '../../context/MusicApiContext';
import SkeletonLoader from '../../components/SkeletonLoader/SkeletonLoader';
import { useImageReady } from '../../utils/useImageReady';
import { formatArtistNames } from '../../pageMusic/useArtistCycle';
import './SimilarSongs.css';

const DEFAULT_SKELETON_COUNT = 8;

const SECTION_BY_CATEGORY = {
  trendMusicData: 'trend',
  discoverMusicData: 'discover-music',
  musicLibraryData: 'music-library',
  musicHubData: 'music-hub',
  bassMusicData: 'bass-music',
  topNasheedsData: 'top-nasheeds',
};

const SimilarSongSkeletonCard = ({ id, cardRef }) => (
  <div
    key={id}
    ref={cardRef}
    className="similar-songs-item similar-songs-item--skeleton"
    aria-hidden="true"
  >
    <div className="similar-songs-item-image-wrapper">
      <SkeletonLoader
        variant="similar-songs-image"
        className="similar-songs-item-image-skeleton"
      />
      <span
        className="similar-songs-item-wishlist-btn similar-songs-item-wishlist-btn--skeleton"
        aria-hidden="true"
      />
      <span
        className="similar-songs-item-play similar-songs-item-play--skeleton"
        aria-hidden="true"
      />
      <div className="similar-songs-item-info">
        <SkeletonLoader variant="similar-songs-item-title" />
        <SkeletonLoader variant="similar-songs-item-artist" />
      </div>
    </div>
  </div>
);

/** Cover + overlay skeletons until image is ready */
const SimilarSongItem = ({
  item,
  getTitleText,
  getArtistName,
  onOpen,
  isInWishlist,
  onWishlistClick,
  blockClick,
  cardRef,
}) => {
  const imgSrc = item.img || '';
  const { showSkeleton: showImgSkeleton, imgRef, onLoad, onError } = useImageReady(imgSrc);

  return (
    <div
      ref={cardRef}
      className={`similar-songs-item${showImgSkeleton ? ' similar-songs-item--loading' : ''}`}
      onClick={() => !blockClick && item.id != null && onOpen?.(item.id, item.sectionId)}
      aria-busy={showImgSkeleton || undefined}
    >
      <div className="similar-songs-item-image-wrapper">
        {showImgSkeleton && (
          <SkeletonLoader
            variant="similar-songs-image"
            className="similar-songs-item-image-skeleton"
          />
        )}
        {imgSrc && (
          <img
            ref={imgRef}
            src={imgSrc}
            alt={getTitleText(item)}
            className={`similar-songs-item-image${
              showImgSkeleton ? ' similar-songs-item-image--loading' : ''
            }`}
            onLoad={onLoad}
            onError={onError}
          />
        )}

        {showImgSkeleton ? (
          <>
            <span
              className="similar-songs-item-wishlist-btn similar-songs-item-wishlist-btn--skeleton"
              aria-hidden="true"
            />
            <span
              className="similar-songs-item-play similar-songs-item-play--skeleton"
              aria-hidden="true"
            />
            <div className="similar-songs-item-info" aria-hidden="true">
              <SkeletonLoader variant="similar-songs-item-title" />
              <SkeletonLoader variant="similar-songs-item-artist" />
            </div>
          </>
        ) : (
          <>
            <button
              className={`similar-songs-item-wishlist-btn ${
                isInWishlist(item.id, 'music') ? 'active' : ''
              }`}
              onClick={(e) => onWishlistClick(e, item.id)}
              aria-label="Sevimlilarga qo'shish"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill={isInWishlist(item.id, 'music') ? 'currentColor' : 'none'}
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
              </svg>
            </button>
            <div className="similar-songs-item-play">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="5 3 19 12 5 21" />
              </svg>
            </div>
            <div className="similar-songs-item-info">
              <h3 className="similar-songs-item-title">{getTitleText(item)}</h3>
              <p className="similar-songs-item-artist">{getArtistName(item.artistId)}</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

/**
 * O'xshash musiqalar / Tavsiya etilgan musiqalar bo'limi.
 * music: type 'music'. album: type 'musicAlbom'. klip: type 'klip' yoki 'konsert' (VideoPage).
 * titleKey: VideoPage da "music.recommendedMusic" (Tavsiya etilgan musiqalar).
 *
 * forceSkeleton — parent hali music topmagan (refresh); image-wrapper skeletonlar darhol turadi.
 */
const SimilarSongs = ({
  music,
  album,
  klip,
  titleKey = 'music.similarSongs',
  forceSkeleton = false,
  /** 'homeFeed' — album detail. 'detailRecommend' — video klip va konsert qo'shiqlari. */
  source,
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { contentLang } = useContentLanguage();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const { allMusic, musicLoading, getArtistById } = useMusicApi();

  const sectionRef = useRef(null);
  const containerRef = useRef(null);
  const firstCardRef = useRef(null);
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  const item = music || album || klip;
  const detailRecommend = source === 'detailRecommend';
  const homeFeedMode = source === 'homeFeed';
  const musicSimilarMode = !detailRecommend && !homeFeedMode && music?.type === 'music';

  const visibleCount = useVisibleCount(
    containerRef,
    firstCardRef,
    `${detailRecommend}:${homeFeedMode}:${musicSimilarMode}:${visible}:${forceSkeleton}:${item?.id ?? ''}`
  );
  const visibleRef = useRef(0);
  visibleRef.current = visibleCount;
  const getLimit = useCallback(() => visibleRef.current, []);

  const pagedDetail = usePagedDetailRecommend({
    pageType: klip?.type,
    pageId: klip?.id,
    expectedResultType: 'music',
    enabled: detailRecommend && visible,
    getLimit,
  });
  const pagedHomeFeed = usePagedMusicHomeFeed({
    enabled: homeFeedMode && visible,
    maxItems: 12,
    getLimit,
  });
  const pagedSimilar = usePagedSimilarMusic({
    id: music?.id,
    type: 'music',
    enabled: musicSimilarMode && visible,
    getLimit,
  });

  const similarColdEmpty =
    musicSimilarMode &&
    pagedSimilar.hasLoaded &&
    !pagedSimilar.hasMore &&
    pagedSimilar.items.length === 0;
  const isServerPaged = detailRecommend || homeFeedMode || (musicSimilarMode && !similarColdEmpty);

  const { items: localSongs, isLoading: localLoading } = useSimilarSongs(
    isServerPaged || !visible ? null : item,
    { source }
  );

  const activePaged = detailRecommend
    ? pagedDetail
    : homeFeedMode
    ? pagedHomeFeed
    : pagedSimilar;

  const joinedServerSongs = useMemo(() => {
    if (!isServerPaged) return [];
    if (musicSimilarMode) {
      return (activePaged.items || []).map((track) => ({
        ...track,
        sectionId: SECTION_BY_CATEGORY[track.categoryNameMusic] || 'trend',
      }));
    }
    const byId = new Map(
      (Array.isArray(allMusic) ? allMusic : []).map((track) => [String(track.id), track])
    );
    const out = [];
    for (const row of activePaged.items) {
      const track = row?.card || (row?.title != null ? row : null) || byId.get(String(row.contentId ?? row.id ?? ''));
      if (track) {
        out.push({
          ...track,
          sectionId: SECTION_BY_CATEGORY[track.categoryNameMusic] || 'trend',
        });
      }
    }
    return out;
  }, [activePaged.items, allMusic, isServerPaged, musicSimilarMode]);

  const songs = isServerPaged ? joinedServerSongs : localSongs;
  const isLoading = isServerPaged
    ? ((!activePaged.hasLoaded && activePaged.isLoading) ||
      (!musicSimilarMode && activePaged.items.length > 0 && !activePaged.items[0]?.card && activePaged.items[0]?.title == null && musicLoading && joinedServerSongs.length === 0))
    : localLoading;

  const getTitleText = (song) => {
    if (!song?.title) return '';
    if (typeof song.title === 'object') {
      return song.title[contentLang] || song.title.uz || song.title.ru || song.title.en || '';
    }
    return String(song.title);
  };

  const getArtistName = (artistId) => formatArtistNames(artistId, getArtistById);

  const handleCardClick = (itemId, sectionId) => {
    const path = `/music/${itemId}${sectionId ? `?section=${encodeURIComponent(sectionId)}` : ''}`;
    navigate(path, { replace: false });
  };

  const handleWishlistClick = (e, itemId) => {
    e.stopPropagation();
    toggleWishlist(itemId, 'music');
  };

  const skeletonItems = useMemo(
    () =>
      Array.from({ length: DEFAULT_SKELETON_COUNT }, (_, index) => ({
        id: `similar-songs-skeleton-${index}`,
        _skeleton: true,
      })),
    []
  );

  /* Feed/similar loading → skeleton; tayyor + bo'sh → null */
  const showSectionSkeleton =
    !visible ||
    Boolean(forceSkeleton) ||
    (Boolean(isLoading) && songs.length === 0);

  const localPaging = useHorizontalSlicePaging({
    items: isServerPaged ? [] : songs,
    isWaiting: isServerPaged || showSectionSkeleton,
    fallbackStep: DEFAULT_SKELETON_COUNT,
  });

  const { notifyNearEnd: notifyServerNearEnd } = useLoadMoreTrigger({
    enabled: Boolean(
      isServerPaged &&
      !showSectionSkeleton &&
      activePaged.hasMore &&
      !activePaged.isFetchingNextPage
    ),
    onLoadMore: (limit) => {
      const step = Math.max(1, Number(limit) || visibleRef.current || DEFAULT_SKELETON_COUNT);
      activePaged.fetchNextPage(step);
    },
  });

  const activeContainerRef = isServerPaged ? containerRef : localPaging.containerRef;
  const activeFirstCardRef = isServerPaged ? firstCardRef : localPaging.firstCardRef;
  const shownSongs = isServerPaged ? (showSectionSkeleton ? [] : songs) : localPaging.shownItems;
  const hasMore = isServerPaged ? Boolean(activePaged.hasMore) : localPaging.hasMore;
  const pendingSlots = isServerPaged
    ? (!showSectionSkeleton && hasMore
        ? Math.min(Math.max(0, activePaged.remainingSlots ?? 0), Math.max(1, visibleCount))
        : 0)
    : localPaging.pendingSlots;
  const notifyNearEnd = isServerPaged ? notifyServerNearEnd : localPaging.notifyNearEnd;

  const itemsToRender = showSectionSkeleton ? skeletonItems : shownSongs;
  const showTitleSkeleton = showSectionSkeleton;

  if (music && music.type !== 'music') return null;
  if (album && album.type !== 'musicAlbom') return null;
  if (klip && klip.type !== 'klip' && klip.type !== 'konsert') return null;
  if (visible && !item && !showSectionSkeleton) return null;
  if (visible && !showSectionSkeleton && !songs.length && !hasMore) return null;

  const renderCard = (song, index) => {
    const refProp = index === 0 ? activeFirstCardRef : undefined;
    if (song._skeleton) {
      return <SimilarSongSkeletonCard key={song.id} id={song.id} cardRef={refProp} />;
    }

    return (
      <SimilarSongItem
        key={song.id}
        item={song}
        getTitleText={getTitleText}
        getArtistName={getArtistName}
        onOpen={handleCardClick}
        isInWishlist={isInWishlist}
        onWishlistClick={handleWishlistClick}
        blockClick={Boolean(isLoading) || showSectionSkeleton}
        cardRef={refProp}
      />
    );
  };

  return (
    <div
      ref={sectionRef}
      className="similar-songs"
      aria-busy={showSectionSkeleton || isLoading || undefined}
    >
      <div ref={activeContainerRef} className="similar-songs-container">
        {showTitleSkeleton ? (
          <SkeletonLoader
            variant="similar-songs-title"
            className="similar-songs-title-skeleton"
          />
        ) : (
          <h2 className="similar-songs-title">{t(titleKey, "O'xshash musiqalar")}</h2>
        )}
        <div className="similar-songs-content">
          <HorizontalScroll
            key={isServerPaged ? activePaged.scrollKey : undefined}
            pendingSlots={pendingSlots}
            onVisibleSlots={notifyNearEnd}
          >
            {itemsToRender.map((song, index) => renderCard(song, index))}
            {!showSectionSkeleton &&
              Array.from({ length: pendingSlots }, (_, index) => (
                <SimilarSongSkeletonCard
                  key={`similar-songs-pending-${index}`}
                  id={`similar-songs-pending-${index}`}
                  cardRef={shownSongs.length === 0 && index === 0 ? activeFirstCardRef : undefined}
                />
              ))}
          </HorizontalScroll>
        </div>
      </div>
    </div>
  );
};

export default SimilarSongs;
