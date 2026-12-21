import React, { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { prefetchMovieDetail } from '../../api/prefetchMovieDetail';
import { useContentLanguage } from '../../context/ContentLanguageContext';
import { useWishlist } from '../../context/WishlistContext';
import { usePagedSimilarMovies } from '../../hooks/useSimilarMovies';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useLoadMoreTrigger } from '../../paged-list/useLoadMoreTrigger';
import HorizontalScroll from '../HorizontalScroll/HorizontalScroll';
import ShowMoreButton, { DEFAULT_LIMIT } from '../ShowMoreButton/ShowMoreButton';
import { useMovieDetailExcludedIds, useMovieDetailRow } from './MovieDetailRows';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';
import { useImageReady } from '../../utils/useImageReady';
import { formatMovieRating } from '../Rating/CalculateRating';
import './SimilarMovies.css';

/** Poster thumb — faqat real item; rasm tayyor bo‘lguncha shu wrapper ichida loader */
const SimilarMovieItem = ({ movie, contentLang, getMovieTitle, onOpen, isInWishlist, toggleWishlist, t, nodeRef }) => {
  const imgSrc = movie.homeImg
    ? movie.homeImg[contentLang] || movie.homeImg.uz || movie.homeImg.ru || ''
    : '';

  const { showSkeleton: showImgSkeleton, imgRef, onLoad, onError, failed: imgFailed } =
    useImageReady(imgSrc);

  const isSoon = movie.category === 'anonslar';
  const showRating =
    !isSoon && movie.rating != null && movie.rating !== '' && movie.rating !== 'none';
  const showAge = movie.ageRestriction != null;

  const year = movie.specs?.year;
  const countries = Array.isArray(movie.specs?.countries)
    ? movie.specs.countries.filter(Boolean).join(', ')
    : '';
  const metaParts = [];
  if (year != null && year !== '') metaParts.push(`${year}-yil`);
  if (countries) metaParts.push(countries);
  const metaText = metaParts.join(' ');

  return (
    <div
      ref={nodeRef}
      className={`similar-movies-item${showImgSkeleton ? ' similar-movies-item--loading' : ''}`}
      onClick={() => movie.id != null && onOpen?.(movie.id)}
      aria-busy={showImgSkeleton || undefined}
    >
      <div className="similar-movies-item-image-wrapper">
        {showImgSkeleton && (
          <SkeletonLoader
            variant="similar-movies-image"
            className="similar-movies-item-image-skeleton"
          />
        )}
        {!imgFailed && imgSrc && (
          <img
            ref={imgRef}
            src={imgSrc}
            alt={getMovieTitle(movie)}
            className={`similar-movies-item-image${
              showImgSkeleton ? ' similar-movies-item-image--loading' : ''
            }`}
            onLoad={onLoad}
            onError={onError}
          />
        )}

        {showImgSkeleton ? (
          <>
            <span
              className="similar-movies-item-wishlist-btn similar-movies-item-wishlist-btn--skeleton"
              aria-hidden="true"
            />
            <span
              className={`similar-movies-item-badge similar-movies-item-badge--skeleton ${
                isSoon ? 'similar-movies-item-badge-soon' : 'similar-movies-item-badge-fhd'
              }`}
              aria-hidden="true"
            />
            {showAge && (
              <span
                className="similar-movies-item-badge similar-movies-item-badge-age similar-movies-item-badge--skeleton"
                aria-hidden="true"
              />
            )}
            {showRating && (
              <span
                className="similar-movies-item-rating similar-movies-item-rating--skeleton"
                aria-hidden="true"
              />
            )}
          </>
        ) : (
          <>
            <button
              className={`similar-movies-item-wishlist-btn ${
                isInWishlist(movie.id, 'movie') ? 'active' : ''
              }`}
              onClick={(e) => {
                e.stopPropagation();
                toggleWishlist(movie.id, 'movie');
              }}
              aria-label={t('wishlist.add') || "Sevimlilarga qo'shish"}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill={isInWishlist(movie.id, 'movie') ? 'currentColor' : 'none'}
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
              </svg>
            </button>
            {isSoon ? (
              <div className="similar-movies-item-badge similar-movies-item-badge-soon">
                {t('searchModal.tezOrada', 'Tez orada')}
              </div>
            ) : (
              <div className="similar-movies-item-badge similar-movies-item-badge-fhd">
                FHD
              </div>
            )}
            {showAge && (
              <div className="similar-movies-item-badge similar-movies-item-badge-age">
                {movie.ageRestriction}+
              </div>
            )}
            {showRating && (
              <div className="similar-movies-item-rating">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="#ffd700"
                  stroke="none"
                >
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
                </svg>
                <span>{formatMovieRating(movie.rating)}</span>
              </div>
            )}
          </>
        )}
      </div>
      <h3 className="similar-movies-item-title">{getMovieTitle(movie)}</h3>
      {metaText ? <p className="similar-movies-item-meta">{metaText}</p> : null}
    </div>
  );
};

const SimilarMovieSkeletonItem = ({ nodeRef }) => (
  <div ref={nodeRef} className="similar-movies-item similar-movies-item--skeleton" aria-hidden="true">
    <div className="similar-movies-item-image-wrapper">
      <SkeletonLoader
        variant="similar-movies-image"
        className="similar-movies-item-image-skeleton"
      />
      <span
        className="similar-movies-item-wishlist-btn similar-movies-item-wishlist-btn--skeleton"
        aria-hidden="true"
      />
      <span
        className="similar-movies-item-badge similar-movies-item-badge-fhd similar-movies-item-badge--skeleton"
        aria-hidden="true"
      />
      <span
        className="similar-movies-item-badge similar-movies-item-badge-age similar-movies-item-badge--skeleton"
        aria-hidden="true"
      />
      <span
        className="similar-movies-item-rating similar-movies-item-rating--skeleton"
        aria-hidden="true"
      />
    </div>
    <span className="similar-movies-item-title similar-movies-item-title--skeleton" aria-hidden="true" />
    <span className="similar-movies-item-meta similar-movies-item-meta--skeleton" aria-hidden="true" />
  </div>
);

const SimilarMovies = ({ currentMovie }) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { contentLang } = useContentLanguage();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const movieId = currentMovie?.id;
  const sectionRef = useRef(null);
  const gridRef = useRef(null);
  const itemRef = useRef(null);
  const visible = useSectionInView(sectionRef);
  const count = useVisibleCount(gridRef, itemRef);
  const getLimit = useCallback(() => Math.min(count, DEFAULT_LIMIT), [count]);
  const excludeIds = useMovieDetailExcludedIds('similar');
  const { items, lastPage, hasLoaded, hasMore, isFetchingNextPage, fetchNextPage, error, refresh } =
    usePagedSimilarMovies({ movieId, enabled: visible && count > 0, getLimit, excludeIds });
  const ownedMovies = useMovieDetailRow('similar', items, DEFAULT_LIMIT);
  const showSectionSkeleton = !currentMovie || (!hasLoaded && !error);
  const remaining = Number.isSafeInteger(lastPage?.remaining) ? lastPage.remaining : Number.isSafeInteger(lastPage?.total)
    ? Math.max(0, lastPage.total - lastPage.nextOffset)
    : DEFAULT_LIMIT;
  const pendingSlots = showSectionSkeleton
    ? currentMovie && !count ? 1 : DEFAULT_LIMIT
    : hasMore ? Math.min(remaining, DEFAULT_LIMIT - ownedMovies.length) : 0;
  const { notifyNearEnd } = useLoadMoreTrigger({
    enabled: visible && hasMore && !error && !isFetchingNextPage && !showSectionSkeleton && pendingSlots > 0,
    onLoadMore: (slots) => fetchNextPage(Math.min(slots, DEFAULT_LIMIT - ownedMovies.length)),
  });

  const getMovieTitle = (movie) => {
    if (movie.title && typeof movie.title === 'object') {
      return movie.title[contentLang] || movie.title.uz || movie.title.ru;
    }
    return movie.title || '';
  };

  const handleMovieClick = (movieId) => {
    prefetchMovieDetail(queryClient, movieId);
    navigate(`/movie/${movieId}`);
  };

  /* Yuklanish tugagach o‘xshash yo‘q — yashirish; loader paytida null emas */
  if (!showSectionSkeleton && !error && !hasMore && ownedMovies.length === 0) {
    return null;
  }

  const moreToPath = currentMovie ? `/similar-movies/${currentMovie.id}` : '#';

  return (
    <div
      ref={sectionRef}
      className={`similar-movies${showSectionSkeleton ? ' similar-movies--skeleton' : ''}`}
      aria-busy={showSectionSkeleton || undefined}
    >
      <div className="similar-movies-header">
        {showSectionSkeleton ? (
          <SkeletonLoader
            variant="similar-movies-title"
            className="similar-movies-title-skeleton"
          />
        ) : (
          <h3 className="similar-movies-title">
            {i18n.language === 'uz' ? "O'xshash filimlar" : 'Похожие фильмы'}
          </h3>
        )}
        {!showSectionSkeleton && <ShowMoreButton to={moreToPath} />}
      </div>
      <div ref={gridRef}>
        <HorizontalScroll scrollAmount={300} pendingSlots={pendingSlots} onVisibleSlots={notifyNearEnd}>
          {ownedMovies.map((movie, index) => (
            <SimilarMovieItem
              key={movie.id}
              nodeRef={index === 0 ? itemRef : undefined}
              movie={movie}
              contentLang={contentLang}
              getMovieTitle={getMovieTitle}
              onOpen={handleMovieClick}
              isInWishlist={isInWishlist}
              toggleWishlist={toggleWishlist}
              t={t}
            />
          ))}
          {Array.from({ length: pendingSlots }, (_, index) => (
            <SimilarMovieSkeletonItem key={`similar-pending-${index}`}
              nodeRef={!ownedMovies.length && index === 0 ? itemRef : undefined} />
          ))}
        </HorizontalScroll>
      </div>
      {error && <button type="button" onClick={refresh}>{t('trailerFeed.refresh', 'Yangilash')}</button>}
    </div>
  );
};

export default SimilarMovies;
