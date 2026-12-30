import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useContentLanguage } from '../../context/ContentLanguageContext';
import { useSearchModalTavsiya } from '../../hooks/useSearchModalTavsiya';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import { useLoadMoreTrigger } from '../../paged-list/useLoadMoreTrigger';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';
import { normalizeImagePath } from '../../utils/utils';
import './SearchModalTavsiya.css';

const ROWS_PER_PAGE = 2;
const MAX_PAGE_LIMIT = 24;
const LOADED_TAVSIYA_IMGS = new Set();

export const SearchModalTavsiyaItemSkeleton = ({ itemRef }) => (
  <div
    ref={itemRef}
    className="search-modal-tavsiya-item search-modal-tavsiya-item--loading"
    aria-hidden="true"
  >
    <div className="search-modal-tavsiya-item-image-wrapper">
      <SkeletonLoader
        variant="search-modal-tavsiya-image"
        className="search-modal-tavsiya-item-image-skeleton"
      />
    </div>
  </div>
);

/** Faqat real tavsiya item — rasm tayyor bo‘lguncha skeleton, 1 marta auto-retry va 0ms kesh */
export const SearchModalTavsiyaItem = ({ movie, title, imgSrc, onOpen, t, itemRef }) => {
  const src = normalizeImagePath(imgSrc || '');
  const [loaded, setLoaded] = useState(() => Boolean(src && LOADED_TAVSIYA_IMGS.has(src)));
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const isSoon = movie.category === 'anonslar';
  const showAge = movie.ageRestriction != null;

  useEffect(() => {
    setAttempt(0);
    if (!src) {
      setLoaded(false);
      setFailed(true);
      return;
    }
    if (LOADED_TAVSIYA_IMGS.has(src)) {
      setLoaded(true);
      setFailed(false);
      return;
    }
    setLoaded(false);
    setFailed(false);
  }, [src]);

  const imgRef = useCallback(
    (el) => {
      if (!el || !src) return;
      if (el.complete && el.naturalWidth > 0) {
        LOADED_TAVSIYA_IMGS.add(src);
        setLoaded(true);
        setFailed(false);
      }
    },
    [src]
  );

  const handleLoad = useCallback(() => {
    if (src) LOADED_TAVSIYA_IMGS.add(src);
    setLoaded(true);
    setFailed(false);
  }, [src]);

  const handleError = useCallback(() => {
    if (attempt < 1 && src) {
      setAttempt((n) => n + 1);
      return;
    }
    setFailed(true);
    setLoaded(true);
  }, [attempt, src]);

  const renderSrc =
    attempt > 0 && src
      ? `${src}${src.includes('?') ? '&' : '?'}r=${attempt}`
      : src;
  const showSkeleton = Boolean(src) && !loaded && !failed;

  return (
    <div
      ref={itemRef}
      className={`search-modal-tavsiya-item${showSkeleton ? ' search-modal-tavsiya-item--loading' : ''}`}
      onClick={() => !showSkeleton && onOpen?.(movie)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (showSkeleton) return;
        if (e.key === 'Enter') onOpen?.(movie);
      }}
      aria-busy={showSkeleton || undefined}
    >
      <div className="search-modal-tavsiya-item-image-wrapper">
        {showSkeleton && (
          <SkeletonLoader
            variant="search-modal-tavsiya-image"
            className="search-modal-tavsiya-item-image-skeleton"
          />
        )}
        {!failed && renderSrc && (
          <img
            ref={imgRef}
            src={renderSrc}
            alt={title}
            decoding="async"
            className={`search-modal-tavsiya-item-image${
              showSkeleton ? ' search-modal-tavsiya-item-image--loading' : ''
            }`}
            onLoad={handleLoad}
            onError={handleError}
          />
        )}

        {showSkeleton ? (
          <>
            {isSoon ? (
              <span
                className="search-modal-tavsiya-badge search-modal-tavsiya-badge-soon search-modal-tavsiya-badge--skeleton"
                aria-hidden="true"
              >
                {t('searchModal.tezOrada', 'Tez orada')}
              </span>
            ) : (
              <span
                className="search-modal-tavsiya-badge search-modal-tavsiya-badge-fhd search-modal-tavsiya-badge--skeleton"
                aria-hidden="true"
              >
                FHD
              </span>
            )}
            {showAge && (
              <span
                className="search-modal-tavsiya-badge search-modal-tavsiya-badge-age search-modal-tavsiya-badge--skeleton"
                aria-hidden="true"
              >
                {movie.ageRestriction}+
              </span>
            )}
          </>
        ) : (
          <>
            {isSoon ? (
              <span className="search-modal-tavsiya-badge search-modal-tavsiya-badge-soon">
                {t('searchModal.tezOrada', 'Tez orada')}
              </span>
            ) : (
              <span className="search-modal-tavsiya-badge search-modal-tavsiya-badge-fhd">
                FHD
              </span>
            )}
            {showAge && (
              <span className="search-modal-tavsiya-badge search-modal-tavsiya-badge-age">
                {movie.ageRestriction}+
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
};

const SearchModalTavsiya = ({ onMovieClick, enabled = true }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { contentLang } = useContentLanguage();
  const sectionRef = useRef(null);
  const listRef = useRef(null);
  const firstItemRef = useRef(null);
  const visible = useSectionInView(sectionRef, enabled ? undefined : false, {
    once: true,
    rootMargin: '220px 0px',
    useNearestScrollRoot: true,
  });
  const columns = useVisibleCount(listRef, firstItemRef, enabled && visible);
  const pageSize = columns > 0 ? Math.min(MAX_PAGE_LIMIT, Math.max(6, columns * ROWS_PER_PAGE)) : 0;
  const getLimit = useCallback(() => pageSize, [pageSize]);

  const {
    items: recommendations,
    hasMore,
    hasLoaded,
    isLoading,
    isFetchingNextPage,
    error,
    fetchNextPage,
  } = useSearchModalTavsiya({
    enabled: Boolean(enabled && visible && pageSize > 0),
    getLimit,
  });

  const waitingForList =
    !error &&
    recommendations.length === 0 &&
    (!visible || columns === 0 || isLoading || !hasLoaded);
  const skeletonCount = columns > 0 ? Math.min(12, columns * ROWS_PER_PAGE) : 6;
  const tailCount = !waitingForList && isFetchingNextPage ? Math.max(1, columns || 3) : 0;

  const { sentinelRef } = useLoadMoreTrigger({
    rootMargin: '280px',
    useNearestScrollRoot: true,
    watch: recommendations.length,
    enabled: Boolean(
      enabled &&
      visible &&
      hasMore &&
      !error &&
      !isFetchingNextPage &&
      !waitingForList &&
      pageSize > 0
    ),
    onLoadMore: () => fetchNextPage(getLimit()),
  });

  const getTitle = (m) => {
    if (m?.title && typeof m.title === 'object') {
      return m.title[contentLang] || m.title.uz || m.title.ru;
    }
    return m?.title || '';
  };

  const getImg = (m) => {
    if (m?.homeImg && typeof m.homeImg === 'object') {
      return m.homeImg[contentLang] || m.homeImg.uz || m.homeImg.ru;
    }
    return m?.homeImg || '';
  };

  const handleClick = (movie) => {
    if (movie?.id == null) return;
    if (onMovieClick) onMovieClick();
    navigate(`/movie/${movie.id}`);
  };

  /* Fake kartalar yo‘q — faqat real tavsiyalar */
  if (!waitingForList && recommendations.length === 0) {
    return null;
  }

  return (
    <div
      ref={sectionRef}
      className="search-modal-tavsiya"
      aria-busy={waitingForList || isFetchingNextPage || undefined}
    >
      {waitingForList ? (
        <SkeletonLoader
          variant="search-modal-tavsiya-title"
          className="search-modal-tavsiya-title-skeleton"
        />
      ) : (
        <h3 className="search-modal-tavsiya-title">
          {t('searchModal.tavsiyaEtamiz', 'Tavsiya etamiz')}
        </h3>
      )}
      <div ref={listRef} className="search-modal-tavsiya-list">
        {waitingForList
          ? Array.from({ length: skeletonCount }, (_, index) => (
              <SearchModalTavsiyaItemSkeleton
                key={`tavsiya-sk-${index}`}
                itemRef={index === 0 ? firstItemRef : undefined}
              />
            ))
          : recommendations.map((movie, index) => (
              <SearchModalTavsiyaItem
                key={movie.id}
                movie={movie}
                title={getTitle(movie)}
                imgSrc={getImg(movie)}
                onOpen={handleClick}
                t={t}
                itemRef={index === 0 ? firstItemRef : undefined}
              />
            ))}
        {Array.from({ length: tailCount }, (_, index) => (
          <SearchModalTavsiyaItemSkeleton key={`tavsiya-tail-${index}`} />
        ))}
        {!waitingForList && hasMore && !error ? (
          <div
            ref={sentinelRef}
            className="search-modal-tavsiya-sentinel"
            aria-hidden="true"
          />
        ) : null}
      </div>
    </div>
  );
};

export default SearchModalTavsiya;
