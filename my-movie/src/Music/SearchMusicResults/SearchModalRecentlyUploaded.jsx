import React, { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import ScrollTouch from '../../components/ScrollTouch/ScrollTouch';
import { useContentLanguage } from '../../context/ContentLanguageContext';
import { useMusicApi } from '../../context/MusicApiContext';
import { usePagedRecentlyUploadedMusic } from '../../hooks/useRecentlyUploadedMusic';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import { useLoadMoreTrigger } from '../../paged-list/useLoadMoreTrigger';
import { formatArtistNames } from '../../pageMusic/useArtistCycle';
import './SearchModalRecentlyUploaded.css';

const MAX_PAGE_LIMIT = 16;
const MORE_PATH = '/music/more/yangi-yuklanganlar';
const SEARCH_RECENT_QUERY_KEY = ['search-modal-recently-uploaded', 'paged'];

const titleOf = (item, contentLang) => {
  if (!item?.title) return '';
  if (typeof item.title === 'object') {
    return item.title[contentLang] || item.title.uz || item.title.ru || item.title.en || '';
  }
  return String(item.title);
};

/**
 * Qidiruv modalidagi “Yangi yuklanganlar”.
 * Ma’lumot: serverdagi uploadedAt (GET /api/music/recently-uploaded?offset=&limit=),
 * yon scroll bo‘yicha sahifalab yuklanadi — allMusic ga bog‘liq emas.
 */
const SearchModalRecentlyUploaded = ({ onNavigateAway, enabled = true }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { contentLang } = useContentLanguage();
  const { getArtistById } = useMusicApi();
  const listRef = useRef(null);
  const firstItemRef = useRef(null);

  const visibleCount = useVisibleCount(listRef, firstItemRef, enabled);
  const pageSize = visibleCount > 0 ? Math.min(MAX_PAGE_LIMIT, Math.max(4, visibleCount)) : 0;
  const getLimit = useCallback(() => pageSize, [pageSize]);

  const {
    items: tracks,
    artistById,
    hasMore,
    hasLoaded,
    isLoading,
    isFetchingNextPage,
    error,
    fetchNextPage,
  } = usePagedRecentlyUploadedMusic({
    queryKey: SEARCH_RECENT_QUERY_KEY,
    enabled: Boolean(enabled && pageSize > 0),
    getLimit,
  });

  const waiting =
    enabled &&
    !error &&
    tracks.length === 0 &&
    (pageSize === 0 || isLoading || !hasLoaded);
  const skeletonCount = pageSize > 0 ? Math.min(6, pageSize) : 4;
  const tailCount = !waiting && isFetchingNextPage ? Math.max(2, Math.min(4, pageSize || 3)) : 0;

  const { sentinelRef } = useLoadMoreTrigger({
    rootRef: listRef,
    rootMargin: '0px 32px 0px 0px',
    watch: tracks.length,
    enabled: Boolean(
      enabled &&
      hasMore &&
      !error &&
      !isFetchingNextPage &&
      !waiting &&
      pageSize > 0
    ),
    onLoadMore: () => fetchNextPage(getLimit()),
  });

  const resolveArtist = useCallback(
    (id) => artistById.get(String(id ?? '')) || getArtistById?.(id) || null,
    [artistById, getArtistById]
  );

  const artistOf = (item) =>
    formatArtistNames(item?.artistId, resolveArtist) || item?.artist || '';

  const goMore = () => {
    onNavigateAway?.();
    navigate(MORE_PATH);
  };

  const openTrack = (item) => {
    if (item?.id == null) return;
    onNavigateAway?.();
    navigate(`/music/${item.id}?section=yangi-yuklanganlar`);
  };

  if (!enabled || (!waiting && tracks.length === 0)) return null;

  return (
    <section
      className="search-modal-recent"
      aria-busy={waiting || isFetchingNextPage || undefined}
    >
      <div className="search-modal-recent-header">
        <h2 className="search-modal-recent-title">
          {t('music.yangiYuklanganlar', 'Yangi yuklanganlar')}
        </h2>
        <button type="button" className="search-modal-recent-more" onClick={goMore}>
          {t('music.barchasiniKorish', "Barchasini ko'rish")}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M9.3 6.3 14.9 12l-5.6 5.7 1.4 1.4L17.8 12 10.7 4.9z" />
          </svg>
        </button>
      </div>

      <ScrollTouch ref={listRef} className="search-modal-recent-list">
        {waiting
          ? Array.from({ length: skeletonCount }, (_, index) => (
              <div
                key={`search-recent-skel-${index}`}
                ref={index === 0 ? firstItemRef : undefined}
                className="search-modal-recent-card search-modal-recent-card--skeleton"
                aria-hidden="true"
              />
            ))
          : tracks.map((item, index) => {
              const title = titleOf(item, contentLang);
              return (
                <button
                  key={item.id}
                  ref={index === 0 ? firstItemRef : undefined}
                  type="button"
                  className="search-modal-recent-card"
                  onClick={() => openTrack(item)}
                >
                  <span className="search-modal-recent-cover">
                    <img src={item.img || '/img/movie1.jpg'} alt="" decoding="async" />
                  </span>
                  <span className="search-modal-recent-name">{title}</span>
                  <span className="search-modal-recent-artist">{artistOf(item)}</span>
                </button>
              );
            })}
        {Array.from({ length: tailCount }, (_, index) => (
          <div
            key={`search-recent-tail-${index}`}
            className="search-modal-recent-card search-modal-recent-card--skeleton"
            aria-hidden="true"
          />
        ))}
        {!waiting && hasMore && !error ? (
          <div
            ref={sentinelRef}
            className="search-modal-recent-sentinel"
            aria-hidden="true"
          />
        ) : null}
      </ScrollTouch>
    </section>
  );
};

export default SearchModalRecentlyUploaded;
