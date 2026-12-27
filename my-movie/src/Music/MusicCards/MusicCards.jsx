import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useContentLanguage } from '../../context/ContentLanguageContext';
import { useWishlist } from '../../context/WishlistContext';
import { useMusicApi } from '../../context/MusicApiContext';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import { useLoadMoreTrigger } from '../../paged-list/useLoadMoreTrigger';
import HorizontalScroll from '../../components/HorizontalScroll/HorizontalScroll';
import MusicButtonMore from '../MusicButtonMore/MusicButtonMore';
import CartochkaHoverModal from '../../components/cartochkaHoverModal';
import SkeletonLoader from '../../components/SkeletonLoader/SkeletonLoader';
import { useImageReady } from '../../utils/useImageReady';
import { formatArtistNames } from '../../pageMusic/useArtistCycle';
import './MusicCards.css';

const DEFAULT_SKELETON_COUNT = 10;

/** Image + overlay skeletons until cover loads (cache-safe) */
const MusicCardItem = ({
  item,
  wishlistType,
  getTitle,
  getArtistText,
  onOpen,
  isInWishlist,
  onWishlistClick,
  rankSrc = '',
  cardRef,
}) => {
  const imgSrc = item.img || '';
  const { showSkeleton: showImgSkeleton, imgRef, onLoad, onError, failed: imgFailed } =
    useImageReady(imgSrc);

  return (
    <div
      ref={cardRef}
      className={`music-cards-item${showImgSkeleton ? ' music-cards-item--loading' : ''}`}
      onClick={() => item.id != null && onOpen?.(item.id)}
      aria-busy={showImgSkeleton || undefined}
    >
      <div className="music-cards-item-image-wrapper">
        {showImgSkeleton && (
          <SkeletonLoader
            variant="music-cards-image"
            className="music-cards-item-image-skeleton"
          />
        )}
        {!imgFailed && imgSrc && (
          <img
            ref={imgRef}
            src={imgSrc}
            alt={getTitle(item)}
            className={`music-cards-item-image${
              showImgSkeleton ? ' music-cards-item-image--loading' : ''
            }`}
            onLoad={onLoad}
            onError={onError}
          />
        )}

        {showImgSkeleton ? (
          <>
            <span
              className="music-cards-item-wishlist-btn music-cards-item-wishlist-btn--skeleton"
              aria-hidden="true"
            />
            <span
              className="music-cards-item-play music-cards-item-play--skeleton"
              aria-hidden="true"
            />
            <div className="music-cards-item-info" aria-hidden="true">
              <SkeletonLoader variant="music-cards-item-title" />
              <SkeletonLoader variant="music-cards-item-artist" />
            </div>
          </>
        ) : (
          <>
            <button
              className={`music-cards-item-wishlist-btn ${
                isInWishlist(item.id, wishlistType) ? 'active' : ''
              }`}
              onClick={(e) => onWishlistClick(e, item.id)}
              aria-label="Sevimlilarga qo'shish"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill={isInWishlist(item.id, wishlistType) ? 'currentColor' : 'none'}
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
              </svg>
            </button>
            <div className="music-cards-item-play">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="5 3 19 12 5 21" />
              </svg>
            </div>
            {rankSrc ? (
              <img
                className="music-cards-item-weekly-rank"
                src={encodeURI(rankSrc)}
                alt=""
                aria-hidden="true"
              />
            ) : null}
            <div className="music-cards-item-info">
              <h3 className="music-cards-item-title">{getTitle(item)}</h3>
              <p className="music-cards-item-artist">{getArtistText(item)}</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

/**
 * Umumiy musiqa bo'limlari kartochkasi.
 * Har qanday musiqa bo'limi uchun ishlatiladi (Trend, Discover, Music Library va hokazo).
 * Section config orqali data, title, moreTo boshqariladi.
 */
const MusicCards = ({
  section,
  items: itemsProp = null,
  isLoading: isLoadingProp = null,
  serverPaging = null,
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { contentLang } = useContentLanguage();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const {
    getSectionItems,
    getArtistById,
    musicLoading,
    albumsLoading,
    sectionsLoading,
    pageContentLoading,
  } = useMusicApi();

  const {
    id,
    titleKey,
    titleDefault,
    moreTo,
    wishlistType = 'music',
    initialCount,
    detailPathType,
  } = section;

  const dataLoading = wishlistType === 'album' ? albumsLoading : musicLoading;
  const isLoading =
    Boolean(isLoadingProp) ||
    (itemsProp == null && dataLoading) ||
    sectionsLoading ||
    pageContentLoading;

  const getDetailPath = (itemId) =>
    detailPathType === 'album' ? `/music/album/${itemId}` : `/music/${itemId}`;

  // Login: Music Home personalized list; guest / empty → katalog
  const resolvedData = useMemo(() => {
    // null/undefined → katalog; [] → majburiy bo‘sh (weekly top / waiting)
    if (itemsProp != null) return Array.isArray(itemsProp) ? itemsProp : [];
    return getSectionItems(section);
  }, [getSectionItems, section, itemsProp]);

  const getTitle = (item) => {
    if (!item?.title) return '';
    if (typeof item.title === 'object') {
      return item.title[contentLang] || item.title.uz || item.title.ru || item.title.en || '';
    }
    return String(item.title);
  };

  const getArtistName = (artistId) => formatArtistNames(artistId, getArtistById);

  const handleCardClick = (itemId) => {
    const path = getDetailPath(itemId);
    navigate(`${path}?section=${encodeURIComponent(section.id)}`, { replace: false });
  };

  const getArtistText = (item) =>
    getArtistName(item.artistId) || item.artist || '';

  const handleWishlistClick = (e, itemId) => {
    e.stopPropagation();
    toggleWishlist(itemId, wishlistType);
  };

  const localContainerRef = useRef(null);
  const localFirstCardRef = useRef(null);
  const isServerPaged = Boolean(serverPaging);
  const containerRef = isServerPaged ? serverPaging.containerRef : localContainerRef;
  const firstCardRef = isServerPaged ? serverPaging.firstCardRef : localFirstCardRef;
  const localVisibleCount = useVisibleCount(containerRef, firstCardRef);
  const visibleCount = isServerPaged ? serverPaging.visibleCount : localVisibleCount;
  const [renderedCount, setRenderedCount] = useState(0);

  const safeData = Array.isArray(resolvedData) ? resolvedData : [];
  const displayItems = safeData.slice(0, initialCount);

  const skeletonCount =
    Number(initialCount) > 0 ? Number(initialCount) : DEFAULT_SKELETON_COUNT;
  const skeletonItems = useMemo(
    () =>
      Array.from({ length: skeletonCount }, (_, index) => ({
        id: `music-card-skeleton-${id || 'section'}-${index}`,
        _skeleton: true,
      })),
    [skeletonCount, id]
  );

  useEffect(() => {
    if (!isServerPaged && visibleCount > 0) {
      setRenderedCount((prev) => (prev < visibleCount ? visibleCount : prev));
    }
  }, [isServerPaged, visibleCount]);

  const showSectionSkeleton = Boolean(isLoading) && displayItems.length === 0;
  const effectiveLimit = Math.min(
    displayItems.length,
    renderedCount || visibleCount || skeletonCount
  );
  const shownItems = showSectionSkeleton
    ? []
    : isServerPaged
    ? displayItems
    : displayItems.slice(0, effectiveLimit);
  const hasMore = isServerPaged
    ? Boolean(serverPaging.hasMore)
    : !showSectionSkeleton && displayItems.length > shownItems.length;
  const pendingSlots = isServerPaged
    ? (!showSectionSkeleton && hasMore
        ? Math.min(Math.max(0, serverPaging.remainingSlots ?? 0), Math.max(1, visibleCount))
        : 0)
    : (!showSectionSkeleton ? Math.max(0, displayItems.length - shownItems.length) : 0);

  const { notifyNearEnd } = useLoadMoreTrigger({
    enabled: isServerPaged
      ? Boolean(!showSectionSkeleton && hasMore && !serverPaging?.isFetchingNextPage)
      : (!showSectionSkeleton && hasMore),
    onLoadMore: (limit) => {
      if (isServerPaged) {
        serverPaging?.onLoadMore?.(limit);
        return;
      }
      const step = Math.max(1, Number(limit) || visibleCount || skeletonCount);
      setRenderedCount((prev) => {
        const base = prev || visibleCount || skeletonCount;
        return Math.min(displayItems.length, base + step);
      });
    },
  });

  const itemsToRender = showSectionSkeleton ? skeletonItems : shownItems;
  const showTitleSkeleton = showSectionSkeleton;

  const renderCard = (item, index) => {
    const refProp = index === 0 ? firstCardRef : undefined;
    if (item._skeleton) {
      return (
        <div
          key={item.id}
          ref={refProp}
          className="music-cards-item music-cards-item--skeleton"
          aria-hidden="true"
        >
          <div className="music-cards-item-image-wrapper">
            <SkeletonLoader
              variant="music-cards-image"
              className="music-cards-item-image-skeleton"
            />
            <span
              className="music-cards-item-wishlist-btn music-cards-item-wishlist-btn--skeleton"
              aria-hidden="true"
            />
            <span
              className="music-cards-item-play music-cards-item-play--skeleton"
              aria-hidden="true"
            />
            <div className="music-cards-item-info">
              <SkeletonLoader variant="music-cards-item-title" />
              <SkeletonLoader variant="music-cards-item-artist" />
            </div>
          </div>
        </div>
      );
    }

    return (
      <CartochkaHoverModal
        key={item.id}
        item={item}
        getArtistText={getArtistText}
        getTitle={getTitle}
      >
        <MusicCardItem
          item={item}
          wishlistType={wishlistType}
          getTitle={getTitle}
          getArtistText={getArtistText}
          onOpen={handleCardClick}
          isInWishlist={isInWishlist}
          onWishlistClick={handleWishlistClick}
          rankSrc={item.weeklyRankSrc || ''}
          cardRef={refProp}
        />
      </CartochkaHoverModal>
    );
  };

  return (
    <div
      className={`music-cards music-cards--${id}`}
      aria-busy={isLoading || showSectionSkeleton || undefined}
    >
      <div ref={containerRef} className="music-cards-container">
        <div className="music-cards-header">
          {showTitleSkeleton ? (
            <SkeletonLoader
              variant="music-cards-title"
              className="music-cards-title-skeleton"
            />
          ) : (
            <h2 className="music-cards-title">
              <span className="music-cards-title-text">
                {t(titleKey, titleDefault)}
              </span>
            </h2>
          )}
        </div>
        <div className="music-cards-content">
          <HorizontalScroll
            pendingSlots={pendingSlots}
            onVisibleSlots={notifyNearEnd}
          >
            {itemsToRender.map((item, index) => renderCard(item, index))}
            {!showSectionSkeleton &&
              Array.from({ length: pendingSlots }, (_, index) =>
                renderCard(
                  {
                    id: `music-card-pending-${id || 'section'}-${index}`,
                    _skeleton: true,
                  },
                  shownItems.length === 0 && index === 0 ? 0 : -1
                )
              )}
            {moreTo && safeData.length > 0 && !showSectionSkeleton && !hasMore && (
              <MusicButtonMore to={moreTo} />
            )}
          </HorizontalScroll>
        </div>
      </div>
    </div>
  );
};

export default MusicCards;
