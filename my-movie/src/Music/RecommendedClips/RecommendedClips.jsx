import React, { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useContentLanguage } from '../../context/ContentLanguageContext';
import { useWishlist } from '../../context/WishlistContext';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useHorizontalSlicePaging } from '../../paged-list/useHorizontalSlicePaging';
import HorizontalScroll from '../../components/HorizontalScroll/HorizontalScroll';
import { useRecommendedClips } from '../../services/recommendedClipsService';
import { useDetailRecommendClips } from '../../hooks/useDetailRecommendClips';
import { useMusicApi } from '../../context/MusicApiContext';
import SkeletonLoader from '../../components/SkeletonLoader/SkeletonLoader';
import { useImageReady } from '../../utils/useImageReady';
import { formatArtistNames } from '../../pageMusic/useArtistCycle';
import './RecommendedClips.css';

const DEFAULT_SKELETON_COUNT = 8;

const isClipOrConcertItem = (item) => {
  const t = String(item?.type || '').toLowerCase();
  return t === 'klip' || t === 'clip' || t === 'konsert' || t === 'concert';
};

const wishlistTypeForVideoItem = (item) => {
  const t = String(item?.type || '').toLowerCase();
  return t === 'konsert' || t === 'concert' ? 'konsert' : 'klip';
};

const RecommendedClipSkeletonCard = ({ id, cardRef }) => (
  <div
    ref={cardRef}
    className="recommended-clips-item recommended-clips-item--skeleton"
    aria-hidden="true"
  >
    <div className="recommended-clips-item-image-wrapper">
      <SkeletonLoader
        variant="recommended-clips-image"
        className="recommended-clips-item-image-skeleton"
      />
      <span
        className="recommended-clips-item-wishlist-btn recommended-clips-item-wishlist-btn--skeleton"
        aria-hidden="true"
      />
      <span
        className="recommended-clips-item-play recommended-clips-item-play--skeleton"
        aria-hidden="true"
      />
      <div className="recommended-clips-item-info">
        <SkeletonLoader variant="recommended-clips-item-title" />
        <SkeletonLoader variant="recommended-clips-item-artist" />
      </div>
    </div>
  </div>
);

/** Cover + overlay skeletons until image is ready */
const RecommendedClipItem = ({
  item,
  getTitleText,
  getArtistText,
  onOpen,
  isInWishlist,
  onWishlistClick,
  wishlistType,
  blockClick,
}) => {
  const imgSrc = item.img || '';
  const { showSkeleton: showImgSkeleton, imgRef, onLoad, onError } = useImageReady(imgSrc);

  return (
    <div
      className={`recommended-clips-item${
        showImgSkeleton ? ' recommended-clips-item--loading' : ''
      }`}
      onClick={() => !blockClick && item.id != null && onOpen?.(item.id)}
      aria-busy={showImgSkeleton || undefined}
    >
      <div className="recommended-clips-item-image-wrapper">
        {showImgSkeleton && (
          <SkeletonLoader
            variant="recommended-clips-image"
            className="recommended-clips-item-image-skeleton"
          />
        )}
        {imgSrc && (
          <img
            ref={imgRef}
            src={imgSrc}
            alt={getTitleText(item)}
            className={`recommended-clips-item-image${
              showImgSkeleton ? ' recommended-clips-item-image--loading' : ''
            }`}
            onLoad={onLoad}
            onError={onError}
          />
        )}

        {showImgSkeleton ? (
          <>
            <span
              className="recommended-clips-item-wishlist-btn recommended-clips-item-wishlist-btn--skeleton"
              aria-hidden="true"
            />
            <span
              className="recommended-clips-item-play recommended-clips-item-play--skeleton"
              aria-hidden="true"
            />
            <div className="recommended-clips-item-info" aria-hidden="true">
              <SkeletonLoader variant="recommended-clips-item-title" />
              <SkeletonLoader variant="recommended-clips-item-artist" />
            </div>
          </>
        ) : (
          <>
            <button
              className={`recommended-clips-item-wishlist-btn ${
                isInWishlist(item.id, wishlistType) ? 'active' : ''
              }`}
              onClick={(e) => onWishlistClick(e, item.id, wishlistType)}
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
            <div className="recommended-clips-item-play">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="5 3 19 12 5 21" />
              </svg>
            </div>
            <div className="recommended-clips-item-info">
              <h3 className="recommended-clips-item-title">{getTitleText(item)}</h3>
              <p className="recommended-clips-item-artist">{getArtistText(item.artistId)}</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

/**
 * Tavsiya etilgan kliplar / O'xshash kliplar bo'limi.
 * music: type 'music'. album: type 'musicAlbom'. klip: type 'klip' yoki 'konsert' (VideoPage).
 *
 * forceSkeleton — parent hali music topmagan (refresh); image-wrapper skeletonlar darhol turadi.
 */
const RecommendedClips = ({
  music,
  album,
  klip,
  titleKey = 'music.recommendedClips',
  forceSkeleton = false,
  /** 'detailRecommend' — musiqa va albom sahifasidagi kliplar. */
  source,
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { contentLang } = useContentLanguage();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const { getArtistById } = useMusicApi();

  const sectionRef = useRef(null);
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  const item = music || album || klip;
  const detailRecommend = source === 'detailRecommend';
  const page = music || album;
  const { items: localClips, isLoading: localLoading } = useRecommendedClips(
    detailRecommend || !visible ? null : item,
    klip ? { excludeId: klip.id } : {}
  );
  const { items: routeClips, isLoading: routeLoading } = useDetailRecommendClips({
    enabled: detailRecommend && visible,
    pageType: page?.type,
    pageId: page?.id,
  });
  const recommendedClips = detailRecommend ? routeClips : localClips;
  const isLoading = detailRecommend ? routeLoading : localLoading;

  const getTitleText = (it) => {
    if (!it?.title) return '';
    if (typeof it.title === 'object') {
      return it.title[contentLang] || it.title.uz || it.title.ru || it.title.en || '';
    }
    return String(it.title);
  };

  const getArtistText = (artistId) => formatArtistNames(artistId, getArtistById);

  const handleCardClick = (clipId) => {
    navigate(`/music/video/${clipId}`, { replace: false });
  };

  const handleWishlistClick = (e, clipId, wishlistType) => {
    e.stopPropagation();
    toggleWishlist(clipId, wishlistType || 'klip');
  };

  const skeletonItems = useMemo(
    () =>
      Array.from({ length: DEFAULT_SKELETON_COUNT }, (_, index) => ({
        id: `recommended-clips-skeleton-${index}`,
        _skeleton: true,
      })),
    []
  );

  const awaitingCatalog =
    !visible || Boolean(forceSkeleton) || (!item && Boolean(isLoading));
  const showSectionSkeleton =
    awaitingCatalog || (Boolean(isLoading) && recommendedClips.length === 0);

  const {
    containerRef,
    firstCardRef,
    shownItems: shownClips,
    pendingSlots,
    hasMore,
    notifyNearEnd,
  } = useHorizontalSlicePaging({
    items: recommendedClips,
    isWaiting: showSectionSkeleton,
    fallbackStep: DEFAULT_SKELETON_COUNT,
  });

  const itemsToRender = showSectionSkeleton ? skeletonItems : shownClips;
  const showTitleSkeleton = showSectionSkeleton;

  if (music && music.type !== 'music') return null;
  if (album && album.type !== 'musicAlbom') return null;
  if (klip && !isClipOrConcertItem(klip)) return null;
  if (visible && !item && !showSectionSkeleton) return null;
  if (visible && !showSectionSkeleton && !recommendedClips.length) return null;

  const renderCard = (clipItem, index) => {
    const refProp = index === 0 ? firstCardRef : undefined;
    if (clipItem._skeleton) {
      return <RecommendedClipSkeletonCard key={clipItem.id} id={clipItem.id} cardRef={refProp} />;
    }

    return (
      <RecommendedClipItem
        key={clipItem.id}
        item={clipItem}
        getTitleText={getTitleText}
        getArtistText={getArtistText}
        onOpen={handleCardClick}
        isInWishlist={isInWishlist}
        onWishlistClick={handleWishlistClick}
        wishlistType={wishlistTypeForVideoItem(clipItem)}
        blockClick={Boolean(isLoading) || showSectionSkeleton}
        cardRef={refProp}
      />
    );
  };

  return (
    <div
      ref={sectionRef}
      className="recommended-clips"
      aria-busy={showSectionSkeleton || isLoading || undefined}
    >
      <div ref={containerRef} className="recommended-clips-container">
        {showTitleSkeleton ? (
          <SkeletonLoader
            variant="recommended-clips-title"
            className="recommended-clips-title-skeleton"
          />
        ) : (
          <h2 className="recommended-clips-title">
            {t(titleKey, 'Tavsiya etilgan kliplar')}
          </h2>
        )}
        <div className="recommended-clips-content">
          <HorizontalScroll
            pendingSlots={pendingSlots}
            onVisibleSlots={hasMore ? notifyNearEnd : undefined}
          >
            {itemsToRender.map((clipItem, index) => renderCard(clipItem, index))}
            {!showSectionSkeleton &&
              Array.from({ length: pendingSlots }, (_, index) => (
                <RecommendedClipSkeletonCard
                  key={`recommended-clips-pending-${index}`}
                  id={`recommended-clips-pending-${index}`}
                  cardRef={shownClips.length === 0 && index === 0 ? firstCardRef : undefined}
                />
              ))}
          </HorizontalScroll>
        </div>
      </div>
    </div>
  );
};

export default RecommendedClips;
