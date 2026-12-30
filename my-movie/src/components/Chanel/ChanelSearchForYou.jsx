import React, { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import ScrollTouch from '../ScrollTouch/ScrollTouch';
import { useContentLanguage } from '../../context/ContentLanguageContext';
import { useMusicApi } from '../../context/MusicApiContext';
import { usePagedChannelSearchMusicForYou } from '../../hooks/useChannelMusicHomeFeed';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import { useLoadMoreTrigger } from '../../paged-list/useLoadMoreTrigger';
import { formatArtistNames } from '../../pageMusic/useArtistCycle';
import '../../Music/SearchMusicResults/SearchModalForYou.css';

const MAX_PAGE_LIMIT = 16;

const titleOf = (item, contentLang) => {
  if (!item?.title) return '';
  if (typeof item.title === 'object') {
    return item.title[contentLang] || item.title.uz || item.title.ru || item.title.en || '';
  }
  return String(item.title);
};

const ChanelSearchForYou = ({ channelId, onShowAll, onOpen }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { contentLang } = useContentLanguage();
  const { getArtistById } = useMusicApi();
  const listRef = useRef(null);
  const firstItemRef = useRef(null);
  const hasChannel = Boolean(String(channelId || '').trim());

  const visibleCount = useVisibleCount(listRef, firstItemRef, hasChannel);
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
  } = usePagedChannelSearchMusicForYou({
    channelId,
    scope: 'modal',
    enabled: Boolean(hasChannel && pageSize > 0),
    getLimit,
  });

  const waiting =
    hasChannel &&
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
      hasChannel &&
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

  if (!hasChannel || (!waiting && tracks.length === 0)) return null;

  const artistOf = (item) =>
    formatArtistNames(item?.artistId, resolveArtist) || item?.artist || '';

  const showAll = () => {
    onShowAll?.(tracks.map((track) => track.id));
  };

  const openTrack = (item) => {
    if (item?.id == null) return;
    onOpen?.();
    navigate(`/music/${item.id}`);
  };

  return (
    <section
      className="search-modal-foryou"
      aria-busy={waiting || isFetchingNextPage || undefined}
    >
      <div className="search-modal-foryou-header">
        <h2 className="search-modal-foryou-title">
          {t('music.sizUchunTavsiyalar', 'Siz uchun tavsiyalar')}
        </h2>
        {!waiting && tracks.length > 0 ? (
          <button type="button" className="search-modal-foryou-more" onClick={showAll}>
            {t('music.barchasiniKorish', "Barchasini ko'rish")}
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M9.3 6.3 14.9 12l-5.6 5.7 1.4 1.4L17.8 12 10.7 4.9z" />
            </svg>
          </button>
        ) : null}
      </div>

      <ScrollTouch ref={listRef} className="search-modal-foryou-list">
        {waiting
          ? Array.from({ length: skeletonCount }, (_, index) => (
            <div
              key={`channel-foryou-skel-${index}`}
              ref={index === 0 ? firstItemRef : undefined}
              className="search-modal-foryou-card search-modal-foryou-card--skeleton"
              aria-hidden="true"
            />
          ))
          : tracks.map((item, index) => (
            <button
              key={item.id}
              ref={index === 0 ? firstItemRef : undefined}
              type="button"
              className="search-modal-foryou-card"
              onClick={() => openTrack(item)}
            >
              <span className="search-modal-foryou-cover">
                <img src={item.img || '/img/movie1.jpg'} alt="" decoding="async" />
              </span>
              <span className="search-modal-foryou-name">{titleOf(item, contentLang)}</span>
              <span className="search-modal-foryou-artist">{artistOf(item)}</span>
            </button>
          ))}
        {Array.from({ length: tailCount }, (_, index) => (
          <div
            key={`channel-foryou-tail-${index}`}
            className="search-modal-foryou-card search-modal-foryou-card--skeleton"
            aria-hidden="true"
          />
        ))}
        {!waiting && hasMore && !error ? (
          <div
            ref={sentinelRef}
            className="search-modal-foryou-sentinel"
            aria-hidden="true"
          />
        ) : null}
      </ScrollTouch>
    </section>
  );
};

export default ChanelSearchForYou;
