import React, { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useContentLanguage } from '../../context/ContentLanguageContext';
import { useSearchModalTavsiya } from '../../hooks/useSearchModalTavsiya';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import { useLoadMoreTrigger } from '../../paged-list/useLoadMoreTrigger';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';
import {
  SearchModalTavsiyaItem,
  SearchModalTavsiyaItemSkeleton,
} from '../SearchModalTavsiya/SearchModalTavsiya';
import '../SearchModalTavsiya/SearchModalTavsiya.css';

const ROWS_PER_PAGE = 2;
const MAX_PAGE_LIMIT = 24;

const ChanelSearchTavsiya = ({ channelId, onOpen }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { contentLang } = useContentLanguage();
  const sectionRef = useRef(null);
  const listRef = useRef(null);
  const firstItemRef = useRef(null);
  const hasChannel = Boolean(String(channelId || '').trim());
  const visible = useSectionInView(sectionRef, hasChannel ? undefined : false, {
    once: true,
    rootMargin: '220px 0px',
    useNearestScrollRoot: true,
  });
  const columns = useVisibleCount(listRef, firstItemRef, hasChannel && visible);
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
    channelId,
    enabled: Boolean(hasChannel && visible && pageSize > 0),
    getLimit,
  });

  const waiting =
    hasChannel &&
    !error &&
    recommendations.length === 0 &&
    (!visible || columns === 0 || isLoading || !hasLoaded);
  const skeletonCount = columns > 0 ? Math.min(12, columns * ROWS_PER_PAGE) : 6;
  const tailCount = !waiting && isFetchingNextPage ? Math.max(1, columns || 3) : 0;

  const { sentinelRef } = useLoadMoreTrigger({
    rootMargin: '280px',
    useNearestScrollRoot: true,
    watch: recommendations.length,
    enabled: Boolean(
      hasChannel &&
      visible &&
      hasMore &&
      !error &&
      !isFetchingNextPage &&
      !waiting &&
      pageSize > 0
    ),
    onLoadMore: () => fetchNextPage(getLimit()),
  });

  if (!hasChannel || (!waiting && recommendations.length === 0)) return null;

  const titleOf = (movie) => {
    if (movie?.title && typeof movie.title === 'object') {
      return movie.title[contentLang] || movie.title.uz || movie.title.ru || '';
    }
    return movie?.title || '';
  };

  const imageOf = (movie) => {
    if (movie?.homeImg && typeof movie.homeImg === 'object') {
      return movie.homeImg[contentLang] || movie.homeImg.uz || movie.homeImg.ru || '';
    }
    return movie?.homeImg || '';
  };

  const openMovie = (movie) => {
    if (movie?.id == null) return;
    onOpen?.();
    navigate(`/movie/${movie.id}`);
  };

  return (
    <div
      ref={sectionRef}
      className="search-modal-tavsiya"
      aria-busy={waiting || isFetchingNextPage || undefined}
    >
      {waiting ? (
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
        {waiting
          ? Array.from({ length: skeletonCount }, (_, index) => (
              <SearchModalTavsiyaItemSkeleton
                key={`ch-tavsiya-sk-${index}`}
                itemRef={index === 0 ? firstItemRef : undefined}
              />
            ))
          : recommendations.map((movie, index) => (
              <SearchModalTavsiyaItem
                key={movie.id}
                movie={movie}
                title={titleOf(movie)}
                imgSrc={imageOf(movie)}
                onOpen={openMovie}
                t={t}
                itemRef={index === 0 ? firstItemRef : undefined}
              />
            ))}
        {Array.from({ length: tailCount }, (_, index) => (
          <SearchModalTavsiyaItemSkeleton key={`ch-tavsiya-tail-${index}`} />
        ))}
        {!waiting && hasMore && !error ? (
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

export default ChanelSearchTavsiya;
