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
import { useRecommendedAlbums } from '../../services/recommendedAlbumsService';
import { usePagedAlbumHomeFeed } from '../../hooks/useAlbumHomeFeed';
import { usePagedSimilarMusic } from '../../hooks/usePagedMusicSections';
import { useMusicApi } from '../../context/MusicApiContext';
import SkeletonLoader from '../../components/SkeletonLoader/SkeletonLoader';
import { useImageReady } from '../../utils/useImageReady';
import { formatArtistNames } from '../../pageMusic/useArtistCycle';
import './AlbumsForYou.css';

const DEFAULT_SKELETON_COUNT = 8;

const SECTION_BY_CATEGORY = {
  TopAlbums: 'albums',
  musicDropsData: 'music-drops',
  sevgiVaMusiqaData: 'sevgi-va-musiqa',
  hitCollectionsData: 'hit-collections',
};

const AlbumsForYouSkeletonCard = ({ id, cardRef }) => (
  <div
    ref={cardRef}
    className="albums-for-you-item albums-for-you-item--skeleton"
    aria-hidden="true"
  >
    <div className="albums-for-you-item-image-wrapper">
      <SkeletonLoader
        variant="albums-for-you-image"
        className="albums-for-you-item-image-skeleton"
      />
      <span
        className="albums-for-you-item-wishlist-btn albums-for-you-item-wishlist-btn--skeleton"
        aria-hidden="true"
      />
      <span
        className="albums-for-you-item-play albums-for-you-item-play--skeleton"
        aria-hidden="true"
      />
      <div className="albums-for-you-item-info">
        <SkeletonLoader variant="albums-for-you-item-title" />
        <SkeletonLoader variant="albums-for-you-item-artist" />
      </div>
    </div>
  </div>
);

/** Cover + overlay skeletons until image is ready */
const AlbumsForYouItem = ({
  item,
  getTitleText,
  getArtistText,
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
      className={`albums-for-you-item${showImgSkeleton ? ' albums-for-you-item--loading' : ''}`}
      onClick={() => !blockClick && item.id != null && onOpen?.(item.id, item.sectionId)}
      aria-busy={showImgSkeleton || undefined}
    >
      <div className="albums-for-you-item-image-wrapper">
        {showImgSkeleton && (
          <SkeletonLoader
            variant="albums-for-you-image"
            className="albums-for-you-item-image-skeleton"
          />
        )}
        {imgSrc && (
          <img
            ref={imgRef}
            src={imgSrc}
            alt={getTitleText(item)}
            className={`albums-for-you-item-image${
              showImgSkeleton ? ' albums-for-you-item-image--loading' : ''
            }`}
            onLoad={onLoad}
            onError={onError}
          />
        )}

        {showImgSkeleton ? (
          <>
            <span
              className="albums-for-you-item-wishlist-btn albums-for-you-item-wishlist-btn--skeleton"
              aria-hidden="true"
            />
            <span
              className="albums-for-you-item-play albums-for-you-item-play--skeleton"
              aria-hidden="true"
            />
            <div className="albums-for-you-item-info" aria-hidden="true">
              <SkeletonLoader variant="albums-for-you-item-title" />
              <SkeletonLoader variant="albums-for-you-item-artist" />
            </div>
          </>
        ) : (
          <>
            <button
              className={`albums-for-you-item-wishlist-btn ${
                isInWishlist(item.id, 'album') ? 'active' : ''
              }`}
              onClick={(e) => onWishlistClick(e, item.id)}
              aria-label="Sevimlilarga qo'shish"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill={isInWishlist(item.id, 'album') ? 'currentColor' : 'none'}
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
              </svg>
            </button>
            <div className="albums-for-you-item-play">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="5 3 19 12 5 21" />
              </svg>
            </div>
            <div className="albums-for-you-item-info">
              <h3 className="albums-for-you-item-title">{getTitleText(item)}</h3>
              <p className="albums-for-you-item-artist">{getArtistText(item)}</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

/**
 * Siz uchun albomlar / O'xshash albomlar bo'limi.
 * music va klip + source albumHomeFeed: useAlbumHomeFeed.
 * Konsert va albom detail o'xshash albomlar o'z yo'lida qoladi.
 * album: type 'musicAlbom'. klip: type 'klip' yoki 'konsert' (VideoPage).
 *
 * forceSkeleton — parent hali music topmagan (refresh); image-wrapper skeletonlar darhol turadi.
 */
const AlbumsForYou = ({
  music,
  album,
  klip,
  source,
  titleKey = 'music.albumsForYou',
  forceSkeleton = false,
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { contentLang } = useContentLanguage();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const { getArtistById, allAlbums, albumsLoading } = useMusicApi();

  const sectionRef = useRef(null);
  const containerRef = useRef(null);
  const firstCardRef = useRef(null);
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  const fromAlbumHomeFeed = source === 'albumHomeFeed';
  const albumSimilarMode = !fromAlbumHomeFeed && album?.type === 'musicAlbom';
  const item = music || album || klip;
  const visibleCount = useVisibleCount(
    containerRef,
    firstCardRef,
    `${fromAlbumHomeFeed}:${albumSimilarMode}:${visible}:${forceSkeleton}:${item?.id ?? ''}`
  );
  const visibleRef = useRef(0);
  visibleRef.current = visibleCount;
  const getLimit = useCallback(() => visibleRef.current, []);
  const {
    scrollKey: feedScrollKey,
    items: feedRows,
    hasMore: feedHasMore,
    remainingSlots: feedRemainingSlots,
    isLoading: feedLoading,
    isFetchingNextPage: feedFetchingNext,
    fetchNextPage: feedFetchNext,
  } = usePagedAlbumHomeFeed({
    enabled: fromAlbumHomeFeed && visible,
    getLimit,
  });
  const {
    scrollKey: similarScrollKey,
    items: similarAlbumRows,
    hasMore: similarHasMore,
    remainingSlots: similarRemainingSlots,
    hasLoaded: similarHasLoaded,
    isLoading: similarLoading,
    isFetchingNextPage: similarFetchingNext,
    fetchNextPage: similarFetchNext,
  } = usePagedSimilarMusic({
    id: album?.id,
    type: 'album',
    enabled: albumSimilarMode && visible,
    getLimit,
  });
  const similarColdEmpty =
    albumSimilarMode &&
    similarHasLoaded &&
    !similarHasMore &&
    similarAlbumRows.length === 0;
  const isServerPaged = fromAlbumHomeFeed || (albumSimilarMode && !similarColdEmpty);
  const { items: recommendedAlbums, isLoading: localLoading } = useRecommendedAlbums(
    isServerPaged || !visible ? null : item,
    album ? { excludeId: album.id } : {}
  );

  const homeFeedAlbums = useMemo(() => {
    if (!fromAlbumHomeFeed) return [];
    const byId = new Map((allAlbums || []).map((row) => [String(row.id), row]));
    const out = [];
    for (const row of feedRows) {
      const albumItem = row?.card || byId.get(String(row.contentId));
      if (!albumItem) continue;
      const type = String(albumItem.type || '');
      if (type && type !== 'musicAlbom' && type !== 'album' && type !== 'music_album') continue;
      out.push({
        ...albumItem,
        sectionId: SECTION_BY_CATEGORY[albumItem.categoryNameMusic] || 'albums',
      });
    }
    return out;
  }, [fromAlbumHomeFeed, allAlbums, feedRows]);

  const similarAlbums = useMemo(() => {
    if (!albumSimilarMode) return [];
    return (similarAlbumRows || []).map((albumItem) => ({
      ...albumItem,
      sectionId: SECTION_BY_CATEGORY[albumItem.categoryNameMusic] || 'albums',
    }));
  }, [albumSimilarMode, similarAlbumRows]);

  const displayAlbums = fromAlbumHomeFeed
    ? homeFeedAlbums
    : albumSimilarMode
    ? similarAlbums
    : recommendedAlbums;
  const isLoading = fromAlbumHomeFeed
    ? feedLoading || (feedRows.length > 0 && !feedRows[0]?.card && albumsLoading && homeFeedAlbums.length === 0)
    : albumSimilarMode
    ? (!similarHasLoaded && similarLoading)
    : localLoading;

  const getTitleText = (albumItem) => {
    if (!albumItem?.title) return '';
    if (typeof albumItem.title === 'object') {
      return (
        albumItem.title[contentLang] ||
        albumItem.title.uz ||
        albumItem.title.ru ||
        albumItem.title.en ||
        ''
      );
    }
    return String(albumItem.title);
  };

  const getArtistText = (albumItem) =>
    formatArtistNames(albumItem?.artistId, getArtistById) || albumItem?.artist || '';

  const handleCardClick = (albumId, sectionId) => {
    const path = `/music/album/${albumId}${sectionId ? `?section=${encodeURIComponent(sectionId)}` : ''}`;
    navigate(path, { replace: false });
  };

  const handleWishlistClick = (e, albumId) => {
    e.stopPropagation();
    toggleWishlist(albumId, 'album');
  };

  const skeletonItems = useMemo(
    () =>
      Array.from({ length: DEFAULT_SKELETON_COUNT }, (_, index) => ({
        id: `albums-for-you-skeleton-${index}`,
        _skeleton: true,
      })),
    []
  );

  const awaitingCatalog =
    !visible || Boolean(forceSkeleton) || (!item && Boolean(isLoading));
  const showSectionSkeleton =
    awaitingCatalog || (Boolean(isLoading) && displayAlbums.length === 0);

  const localPaging = useHorizontalSlicePaging({
    items: isServerPaged ? [] : displayAlbums,
    isWaiting: isServerPaged || showSectionSkeleton,
    fallbackStep: DEFAULT_SKELETON_COUNT,
  });

  const activeServerHasMore = fromAlbumHomeFeed ? feedHasMore : similarHasMore;
  const activeServerFetching = fromAlbumHomeFeed ? feedFetchingNext : similarFetchingNext;

  const { notifyNearEnd: notifyFeedNearEnd } = useLoadMoreTrigger({
    enabled: isServerPaged && visible && !showSectionSkeleton && activeServerHasMore && !activeServerFetching,
    onLoadMore: (limit) => {
      const step = Math.max(1, Number(limit) || visibleRef.current || DEFAULT_SKELETON_COUNT);
      if (fromAlbumHomeFeed) {
        feedFetchNext(step);
      } else if (albumSimilarMode) {
        similarFetchNext(step);
      }
    },
  });

  const shownAlbums = isServerPaged
    ? (showSectionSkeleton ? [] : displayAlbums)
    : localPaging.shownItems;
  const activeServerRemaining = fromAlbumHomeFeed ? feedRemainingSlots : similarRemainingSlots;
  const activeServerScrollKey = fromAlbumHomeFeed ? feedScrollKey : similarScrollKey;
  const pendingSlots = isServerPaged
    ? (!showSectionSkeleton && activeServerHasMore
        ? Math.min(Math.max(0, activeServerRemaining ?? 0), Math.max(1, visibleCount))
        : 0)
    : localPaging.pendingSlots;
  const hasMore = isServerPaged ? activeServerHasMore : localPaging.hasMore;
  const notifyNearEnd = isServerPaged ? notifyFeedNearEnd : localPaging.notifyNearEnd;
  const activeContainerRef = isServerPaged ? containerRef : localPaging.containerRef;
  const activeFirstCardRef = isServerPaged ? firstCardRef : localPaging.firstCardRef;

  const itemsToRender = showSectionSkeleton ? skeletonItems : shownAlbums;
  const showTitleSkeleton = showSectionSkeleton;

  if (music && music.type !== 'music') return null;
  if (album && album.type !== 'musicAlbom') return null;
  if (klip && klip.type !== 'klip' && klip.type !== 'konsert') return null;
  if (visible && !item && !showSectionSkeleton) return null;
  if (visible && !showSectionSkeleton && !displayAlbums.length && !hasMore) return null;

  const renderCard = (albumItem, index) => {
    const refProp = index === 0 ? activeFirstCardRef : undefined;
    if (albumItem._skeleton) {
      return <AlbumsForYouSkeletonCard key={albumItem.id} id={albumItem.id} cardRef={refProp} />;
    }

    return (
      <AlbumsForYouItem
        key={albumItem.id}
        item={albumItem}
        getTitleText={getTitleText}
        getArtistText={getArtistText}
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
      className="albums-for-you"
      aria-busy={showSectionSkeleton || isLoading || undefined}
    >
      <div ref={activeContainerRef} className="albums-for-you-container">
        {showTitleSkeleton ? (
          <SkeletonLoader
            variant="albums-for-you-title"
            className="albums-for-you-title-skeleton"
          />
        ) : (
          <h2 className="albums-for-you-title">{t(titleKey, 'Siz uchun albomlar')}</h2>
        )}
        <div className="albums-for-you-content">
          <HorizontalScroll
            key={isServerPaged ? activeServerScrollKey : undefined}
            pendingSlots={pendingSlots}
            onVisibleSlots={notifyNearEnd}
          >
            {itemsToRender.map((albumItem, index) => renderCard(albumItem, index))}
            {!showSectionSkeleton &&
              Array.from({ length: pendingSlots }, (_, index) => (
                <AlbumsForYouSkeletonCard
                  key={`albums-for-you-pending-${index}`}
                  id={`albums-for-you-pending-${index}`}
                  cardRef={shownAlbums.length === 0 && index === 0 ? activeFirstCardRef : undefined}
                />
              ))}
          </HorizontalScroll>
        </div>
      </div>
    </div>
  );
};

export default AlbumsForYou;
