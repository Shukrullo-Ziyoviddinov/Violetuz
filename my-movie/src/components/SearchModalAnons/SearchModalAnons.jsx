import React, { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import HorizontalScroll from '../HorizontalScroll/HorizontalScroll';
import ShowMoreButton from '../ShowMoreButton/ShowMoreButton';
import { useContentLanguage } from '../../context/ContentLanguageContext';
import { fetchCatalogMoviesWindow } from '../../api/moviesApi';
import { usePagedList } from '../../paged-list/usePagedList';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import { useLoadMoreTrigger } from '../../paged-list/useLoadMoreTrigger';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';
import { useImageReady } from '../../utils/useImageReady';
import { normalizeImagePath } from '../../utils/utils';
import './SearchModalAnons.css';

const ANONS_FILTERS = { categoryKey: 'anonslar' };
const MAX_ANONS_PAGE = 24;

const SearchModalAnonsItemSkeleton = ({ itemRef }) => (
  <div
    ref={itemRef}
    className="search-modal-anons-item search-modal-anons-item--loading"
    aria-hidden="true"
  >
    <div className="search-modal-anons-item-image-wrapper">
      <SkeletonLoader
        variant="search-modal-anons-image"
        className="search-modal-anons-item-image-skeleton"
      />
    </div>
  </div>
);

/** Faqat real anons item — rasm/badge tayyor bo‘lguncha shu blok ichida loader */
const SearchModalAnonsItem = ({ item, title, imgSrc, onOpen, t, itemRef }) => {
  const src = normalizeImagePath(imgSrc || '');
  const { showSkeleton, imgRef, onLoad, onError, failed } = useImageReady(src);
  const showAge = item.ageRestriction != null;

  return (
    <div
      ref={itemRef}
      className={`search-modal-anons-item${showSkeleton ? ' search-modal-anons-item--loading' : ''}`}
      onClick={() => !showSkeleton && onOpen?.(item)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (showSkeleton) return;
        if (e.key === 'Enter') onOpen?.(item);
      }}
      aria-busy={showSkeleton || undefined}
    >
      <div className="search-modal-anons-item-image-wrapper">
        {showSkeleton && (
          <SkeletonLoader
            variant="search-modal-anons-image"
            className="search-modal-anons-item-image-skeleton"
          />
        )}
        {!failed && src && (
          <img
            ref={imgRef}
            src={src}
            alt={title}
            className={`search-modal-anons-item-image${
              showSkeleton ? ' search-modal-anons-item-image--loading' : ''
            }`}
            onLoad={onLoad}
            onError={onError}
          />
        )}

        {showSkeleton ? (
          <>
            <span
              className="search-modal-anons-badge search-modal-anons-badge-soon search-modal-anons-badge--skeleton"
              aria-hidden="true"
            >
              {t('searchModal.tezOrada', 'Tez orada')}
            </span>
            {showAge && (
              <span
                className="search-modal-anons-badge search-modal-anons-badge-age search-modal-anons-badge--skeleton"
                aria-hidden="true"
              >
                {item.ageRestriction}+
              </span>
            )}
          </>
        ) : (
          <>
            <span className="search-modal-anons-badge search-modal-anons-badge-soon">
              {t('searchModal.tezOrada', 'Tez orada')}
            </span>
            {showAge && (
              <span className="search-modal-anons-badge search-modal-anons-badge-age">
                {item.ageRestriction}+
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
};

const SearchModalAnons = ({ onAnonsClick }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { contentLang } = useContentLanguage();
  const containerRef = useRef(null);
  const firstItemRef = useRef(null);
  const visibleCount = useVisibleCount(containerRef, firstItemRef);
  const getLimit = useCallback(
    () => (visibleCount > 0 ? Math.min(MAX_ANONS_PAGE, visibleCount) : 0),
    [visibleCount]
  );

  const {
    items: anonslar,
    hasMore,
    hasLoaded,
    isLoading,
    isFetchingNextPage,
    error,
    fetchNextPage,
  } = usePagedList({
    queryKey: ['search-modal-anons'],
    enabled: visibleCount > 0,
    staleTime: 2 * 60_000,
    getLimit,
    fetchPage: ({ offset, limit, signal }) =>
      fetchCatalogMoviesWindow({ offset, limit, filters: ANONS_FILTERS, signal }),
  });

  const waitingForList = !error && anonslar.length === 0 && (visibleCount === 0 || isLoading || !hasLoaded);
  const skeletonCount = visibleCount > 0 ? Math.min(MAX_ANONS_PAGE, visibleCount) : 1;
  const tailCount = !waitingForList && hasMore && !error ? Math.max(1, Math.min(4, visibleCount || 2)) : 0;

  const { notifyNearEnd } = useLoadMoreTrigger({
    enabled: visibleCount > 0 && hasMore && !waitingForList && !isFetchingNextPage && !error,
    onLoadMore: (slots) => fetchNextPage(Math.min(MAX_ANONS_PAGE, Math.max(1, slots || visibleCount || 4))),
  });

  const getTitle = (item) => {
    if (item.title && typeof item.title === 'object') {
      return item.title[contentLang] || item.title.uz || item.title.ru;
    }
    return item.title || '';
  };

  const getImg = (item) => {
    if (item.homeImg && typeof item.homeImg === 'object') {
      return item.homeImg[contentLang] || item.homeImg.uz || item.homeImg.ru;
    }
    return item.homeImg || item.img || '';
  };

  const handleClick = (item) => {
    if (onAnonsClick) onAnonsClick();
    navigate(`/movie/${item.id}`);
  };

  const handleMoreClick = () => {
    if (onAnonsClick) onAnonsClick();
    navigate('/category/anonslar');
  };

  /* Fake kartalar yo‘q — faqat real anonslar */
  if (!waitingForList && anonslar.length === 0) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      className="search-modal-anons"
      aria-busy={waitingForList || isFetchingNextPage || undefined}
    >
      <div className="search-modal-anons-header">
        {waitingForList ? (
          <SkeletonLoader
            variant="search-modal-anons-title"
            className="search-modal-anons-title-skeleton"
          />
        ) : (
          <h3 className="search-modal-anons-title">
            {t('searchModal.anonslar', 'Anonslar')}
          </h3>
        )}
        {!waitingForList && (
          <ShowMoreButton
            to="/category/anonslar"
            onClick={handleMoreClick}
            className="search-modal-anons-more-btn"
          />
        )}
      </div>
      <HorizontalScroll
        scrollAmount={120}
        pendingSlots={tailCount}
        onVisibleSlots={notifyNearEnd}
      >
        {waitingForList
          ? Array.from({ length: skeletonCount }, (_, index) => (
              <SearchModalAnonsItemSkeleton
                key={`anons-sk-${index}`}
                itemRef={index === 0 ? firstItemRef : undefined}
              />
            ))
          : anonslar.map((item, index) => (
              <SearchModalAnonsItem
                key={item.id}
                item={item}
                title={getTitle(item)}
                imgSrc={getImg(item)}
                onOpen={handleClick}
                t={t}
                itemRef={index === 0 ? firstItemRef : undefined}
              />
            ))}
        {Array.from({ length: tailCount }, (_, index) => (
          <SearchModalAnonsItemSkeleton key={`anons-tail-${index}`} />
        ))}
      </HorizontalScroll>
    </div>
  );
};

export default SearchModalAnons;
