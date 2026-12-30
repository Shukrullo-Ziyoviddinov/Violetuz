import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useMoviesApi } from '../../context/MoviesApiContext';
import { useHomeResources } from '../../context/HomeResourcesContext';
import { fetchChannelContentWindow } from '../../api/channelsApi';
import { usePagedList } from '../../paged-list/usePagedList';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useVisibleCount, useVisibleScreen } from '../../paged-list/useVisibleCount';
import { measureVisibleGridEnd } from '../../paged-list/visibleCount';
import { useLoadMoreTrigger } from '../../paged-list/useLoadMoreTrigger';
import HorizontalScroll from '../HorizontalScroll/HorizontalScroll';
import ChanelContentCard, { ChanelMovieCardSkeleton } from './ChanelContentCard';
import ChanelMusicCard, { ChanelMusicCardSkeleton } from './ChanelMusicCard';
import ChanelClipCard, { ChanelClipCardSkeleton } from './ChanelClipCard';
import ChanelTrailerCard, { ChanelTrailerCardSkeleton } from './ChanelTrailerCard';
import { channelMovieTrailers } from './channelMovieTrailers';
import ChanelPardaCard from './ChanelPardaCard';
import ChanelShortCard, { ChanelShortCardSkeleton } from './ChanelShortCard';
import ChanelWeeklyTopMovies from './ChanelWeeklyTopMovies';
import ChanelWeeklyTopMusic from './ChanelWeeklyTopMusic';
import { useTrillerList } from '../../hooks/useTrillerList';
import { sortByUploadedAtDesc } from './sortByUploadedAt';
import { movieMatchesGenre } from './channelGenre';
import './ChanelContent.css';
import useChannelFilterCatalogs from './useChannelFilterCatalogs';
import { filterChannelItems } from './channelFilterLogic';
import { usePagedChannelSearchMusicForYou } from '../../hooks/useChannelMusicHomeFeed';
import { usePagedMostWatchedMovies } from '../../hooks/useMostWatchedMovies';

const sameChannel = (item, channelId) => String(item?.channelId || '') === String(channelId || '');

const ChannelSection = ({ title, cards }) => {
  if (!cards.length) return null;
  return (
    <div className="chanel-content-row">
      <h2 className="chanel-content-title">{title}</h2>
      <HorizontalScroll>{cards}</HorizontalScroll>
    </div>
  );
};

const SECTION_ROW_LIMIT = 24;
const HORIZONTAL_PAGED_KINDS = new Set(['movies', 'trailers', 'clips', 'music', 'albums', 'concerts', 'videos', 'shorts']);

const renderSectionCard = (kind, item) => {
  if (kind === 'trailers') {
    return <ChanelTrailerCard key={`trailer-${item.key || item.id}`} item={item} layout="row" />;
  }
  if (kind === 'shorts') {
    return <ChanelShortCard key={`short-${item.id}`} item={item} layout="row" />;
  }
  if (kind === 'music' || kind === 'albums') {
    return (
      <ChanelMusicCard
        key={`${kind}-${item.id}`}
        item={item}
        layout="row"
        wishlistType={kind === 'albums' ? 'album' : 'music'}
        to={kind === 'albums' ? `/music/album/${item.id}` : undefined}
      />
    );
  }
  if (kind === 'clips' || kind === 'concerts') {
    const contentType = kind === 'clips' ? 'klip' : 'konsert';
    return <ChanelClipCard key={`${kind}-${item.id}`} item={item} contentType={contentType} layout="row" />;
  }
  if (kind === 'videos') {
    return <ChanelPardaCard key={`parda-${item.id}`} item={item} layout="row" />;
  }
  return <ChanelContentCard key={`movie-${item.id}`} kind="movie" item={item} layout="row" />;
};

const renderSectionSkeletons = (kind) =>
  Array.from({ length: 6 }, (_, index) => {
    const key = `${kind}-loading-${index}`;
    if (kind === 'trailers') return <ChanelTrailerCardSkeleton key={key} />;
    if (kind === 'shorts') return <ChanelShortCardSkeleton key={key} layout="row" />;
    if (kind === 'music' || kind === 'albums') return <ChanelMusicCardSkeleton key={key} />;
    if (kind === 'clips' || kind === 'concerts' || kind === 'videos') return <ChanelClipCardSkeleton key={key} />;
    return <ChanelMovieCardSkeleton key={key} layout="row" />;
  });

const LazyChannelSection = ({ channelId, kind, title }) => {
  const { t } = useTranslation();
  const sectionRef = useRef(null);
  const firstCardRef = useRef(null);
  const visible = useSectionInView(sectionRef);
  const isHorizontalPaged = HORIZONTAL_PAGED_KINDS.has(kind);
  const visibleCount = useVisibleCount(sectionRef, firstCardRef);
  const getLimit = useCallback(
    () => (isHorizontalPaged ? Math.min(40, visibleCount) : SECTION_ROW_LIMIT),
    [isHorizontalPaged, visibleCount]
  );
  const canFetch = Boolean(channelId && visible && (!isHorizontalPaged || visibleCount > 0));
  const {
    items,
    hasLoaded,
    hasMore,
    isLoading,
    isFetchingNextPage,
    fetchNextPage,
    error,
    refresh,
  } = usePagedList({
    queryKey: ['channel-section', String(channelId || ''), kind],
    enabled: canFetch,
    staleTime: 5 * 60_000,
    getLimit,
    fetchPage: ({ offset, limit, signal }) =>
      fetchChannelContentWindow({ channelId, kind, offset, limit, signal }),
  });

  const waiting = !visible || (!hasLoaded && !error && (!canFetch || isLoading));
  const pendingSlots =
    isHorizontalPaged && !waiting && hasMore && !error
      ? Math.max(1, Math.min(visibleCount || 2, 4))
      : 0;
  const { notifyNearEnd } = useLoadMoreTrigger({
    enabled: isHorizontalPaged && visible && hasMore && !error && !isFetchingNextPage && !waiting,
    onLoadMore: (slots) => fetchNextPage(slots),
  });

  if (hasLoaded && !error && items.length === 0) return null;

  const initialSkeletons = isHorizontalPaged
    ? Math.max(1, visibleCount || 1)
    : 6;

  return (
    <div ref={sectionRef} className="chanel-content-row">
      <h2 className="chanel-content-title">{title}</h2>
      {error && items.length === 0 ? (
        <div role="alert" style={{ padding: '8px 0' }}>
          <button type="button" onClick={refresh}>
            {t('trailerFeed.refresh', 'Yangilash')}
          </button>
        </div>
      ) : (
        <HorizontalScroll
          pendingSlots={pendingSlots}
          onVisibleSlots={isHorizontalPaged ? notifyNearEnd : undefined}
        >
          {waiting
            ? Array.from({ length: initialSkeletons }, (_, index) => {
                const node = renderSectionSkeletons(kind)[index % 6];
                if (isHorizontalPaged && index === 0) {
                  return (
                    <div key={`${kind}-measure-${index}`} ref={firstCardRef} style={{ flexShrink: 0 }}>
                      {node}
                    </div>
                  );
                }
                return node;
              })
            : items.map((item, index) => {
                const card = renderSectionCard(kind, item);
                if (isHorizontalPaged && index === 0) {
                  return (
                    <div key={`${kind}-wrap-${item.key || item.id}`} ref={firstCardRef} style={{ flexShrink: 0 }}>
                      {card}
                    </div>
                  );
                }
                return card;
              })}
          {pendingSlots > 0 &&
            Array.from({ length: pendingSlots }, (_, index) =>
              renderSectionSkeletons(kind)[index % 6]
            )}
        </HorizontalScroll>
      )}
    </div>
  );
};

const renderGridCard = (kind, item) => {
  if (kind === 'trailers') {
    return <ChanelTrailerCard item={item} layout="grid" />;
  }
  if (kind === 'clips' || kind === 'concerts') {
    const contentType = kind === 'clips' ? 'klip' : 'konsert';
    return <ChanelClipCard item={item} contentType={contentType} layout="grid" />;
  }
  if (kind === 'music') {
    return <ChanelMusicCard item={item} layout="grid" wishlistType="music" />;
  }
  if (kind === 'albums') {
    return <ChanelMusicCard item={item} layout="grid" wishlistType="album" to={`/music/album/${item.id}`} />;
  }
  if (kind === 'videos') {
    return <ChanelPardaCard item={item} layout="grid" />;
  }
  if (kind === 'shorts') {
    return <ChanelShortCard item={item} layout="grid" />;
  }
  return <ChanelContentCard kind="movie" item={item} layout="grid" />;
};

const renderGridSkeleton = (kind) => {
  if (kind === 'trailers') {
    return <ChanelTrailerCardSkeleton layout="grid" />;
  }
  if (kind === 'clips' || kind === 'concerts' || kind === 'videos') {
    return <ChanelClipCardSkeleton layout="grid" />;
  }
  if (kind === 'shorts') {
    return <ChanelShortCardSkeleton layout="grid" />;
  }
  if (kind === 'music' || kind === 'albums') {
    return <ChanelMusicCardSkeleton layout="grid" />;
  }
  return <ChanelMovieCardSkeleton />;
};

const ChannelKindGrid = ({ channelId, kind, gridClassName }) => {
  const { t } = useTranslation();
  const gridRef = useRef(null);
  const itemRef = useRef(null);
  const requested = useRef(0);
  const count = useVisibleScreen(gridRef, itemRef);
  const getLimit = useCallback(() => Math.min(40, count), [count]);
  const {
    items,
    hasLoaded,
    hasMore,
    isLoading,
    isFetchingNextPage,
    fetchNextPage,
    error,
    refresh,
  } = usePagedList({
    queryKey: ['channel-section', String(channelId || ''), kind],
    enabled: Boolean(channelId && count > 0),
    staleTime: 5 * 60_000,
    getLimit,
    fetchPage: ({ offset, limit, signal }) =>
      fetchChannelContentWindow({ channelId, kind, offset, limit, signal }),
  });

  const waiting = !hasLoaded && !error;
  const loadingCount = waiting ? count || 6 : isFetchingNextPage ? requested.current : 0;
  const canLoad = hasMore && !waiting && !error && !isFetchingNextPage && count > 0;
  const { sentinelRef } = useLoadMoreTrigger({
    enabled: canLoad,
    rootMargin: '0px',
    watch: items.length,
    onLoadMore: () => {
      const end = measureVisibleGridEnd(gridRef.current, itemRef.current, items.length, window.innerHeight);
      requested.current = Math.min(getLimit(), Math.max(1, end - items.length));
      if (requested.current > 0) fetchNextPage(requested.current);
    },
  });

  return (
    <>
      <div
        className={gridClassName}
        ref={gridRef}
        aria-busy={waiting || isFetchingNextPage || undefined}
      >
        {items.map((item, index) => (
          <div key={`${kind}-${item.key || item.id}`} ref={index === 0 ? itemRef : undefined}>
            {renderGridCard(kind, item)}
          </div>
        ))}
        {Array.from({ length: loadingCount }, (_, index) => (
          <div key={`${kind}-grid-sk-${index}`} ref={waiting && index === 0 ? itemRef : undefined}>
            {renderGridSkeleton(kind)}
          </div>
        ))}
        {hasMore && !error && (
          <div
            ref={sentinelRef}
            aria-hidden="true"
            style={{ gridColumn: '1 / -1', height: 1 }}
          />
        )}
      </div>
      {error && (
        <div role="alert" style={{ padding: '12px 0' }}>
          <button type="button" onClick={refresh} disabled={isLoading || isFetchingNextPage}>
            {t('trailerFeed.refresh', 'Yangilash')}
          </button>
        </div>
      )}
    </>
  );
};

const ChannelMusicForYouGrid = ({ channelId }) => {
  const { t } = useTranslation();
  const gridRef = useRef(null);
  const itemRef = useRef(null);
  const requested = useRef(0);
  const columns = useVisibleCount(gridRef, itemRef, channelId);
  const pageSize = columns > 0 ? Math.min(24, Math.max(6, columns * 3)) : 0;
  const getLimit = useCallback(() => pageSize, [pageSize]);

  const {
    items,
    hasLoaded,
    hasMore,
    isLoading,
    isFetchingNextPage,
    fetchNextPage,
    error,
    refresh,
  } = usePagedChannelSearchMusicForYou({
    channelId,
    scope: 'grid',
    enabled: Boolean(channelId && pageSize > 0),
    getLimit,
  });

  const waiting = !error && items.length === 0 && (pageSize === 0 || isLoading || !hasLoaded);
  const loadingCount = waiting ? (pageSize || 6) : isFetchingNextPage ? Math.max(2, columns || 4) : 0;
  const canLoad = Boolean(channelId && hasMore && !waiting && !error && !isFetchingNextPage && pageSize > 0);

  const { sentinelRef } = useLoadMoreTrigger({
    enabled: canLoad,
    rootMargin: '200px',
    watch: items.length,
    onLoadMore: () => {
      const next = getLimit();
      if (!(next > 0)) return;
      requested.current = next;
      fetchNextPage(next);
    },
  });

  return (
    <>
      <div
        className="chanel-music-grid"
        ref={gridRef}
        aria-busy={waiting || isFetchingNextPage || undefined}
      >
        {items.map((item, index) => (
          <div key={`music-foryou-${item.id}`} ref={index === 0 ? itemRef : undefined}>
            <ChanelMusicCard item={item} layout="grid" wishlistType="music" />
          </div>
        ))}
        {Array.from({ length: loadingCount }, (_, index) => (
          <div key={`music-foryou-sk-${index}`} ref={waiting && index === 0 ? itemRef : undefined}>
            <ChanelMusicCardSkeleton layout="grid" />
          </div>
        ))}
        {hasMore && !error && !waiting ? (
          <div
            ref={sentinelRef}
            aria-hidden="true"
            style={{ gridColumn: '1 / -1', height: 1 }}
          />
        ) : null}
      </div>
      {error ? (
        <div role="alert" style={{ padding: '12px 0' }}>
          <button type="button" onClick={refresh} disabled={isLoading || isFetchingNextPage}>
            {t('trailerFeed.refresh', 'Yangilash')}
          </button>
        </div>
      ) : null}
    </>
  );
};

const ChannelTrendGrid = ({ channelId }) => {
  const { t } = useTranslation();
  const gridRef = useRef(null);
  const itemRef = useRef(null);
  const columns = useVisibleCount(gridRef, itemRef, channelId);
  const pageSize = columns > 0 ? Math.min(24, Math.max(6, columns * 3)) : 0;
  const getLimit = useCallback(() => pageSize, [pageSize]);

  const {
    items,
    hasLoaded,
    hasMore,
    isLoading,
    isFetchingNextPage,
    fetchNextPage,
    error,
    refresh,
  } = usePagedMostWatchedMovies({
    channelId,
    enabled: Boolean(channelId && pageSize > 0),
    getLimit,
  });

  const waiting = !error && items.length === 0 && (pageSize === 0 || isLoading || !hasLoaded);
  const loadingCount = waiting ? (pageSize || 6) : isFetchingNextPage ? Math.max(2, columns || 4) : 0;
  const canLoad = Boolean(channelId && hasMore && !waiting && !error && !isFetchingNextPage && pageSize > 0);

  const { sentinelRef } = useLoadMoreTrigger({
    enabled: canLoad,
    rootMargin: '200px',
    watch: items.length,
    onLoadMore: () => {
      const next = getLimit();
      if (next > 0) fetchNextPage(next);
    },
  });

  return (
    <>
      <div
        className="chanel-content-grid"
        ref={gridRef}
        aria-busy={waiting || isFetchingNextPage || undefined}
      >
        {items.map((item, index) => (
          <div key={`trend-movie-${item.id}`} ref={index === 0 ? itemRef : undefined}>
            <ChanelContentCard kind="movie" item={item} layout="grid" />
          </div>
        ))}
        {Array.from({ length: loadingCount }, (_, index) => (
          <div key={`trend-movie-sk-${index}`} ref={waiting && index === 0 ? itemRef : undefined}>
            <ChanelMovieCardSkeleton />
          </div>
        ))}
        {hasMore && !error && !waiting ? (
          <div
            ref={sentinelRef}
            aria-hidden="true"
            style={{ gridColumn: '1 / -1', height: 1 }}
          />
        ) : null}
      </div>
      {error ? (
        <div role="alert" style={{ padding: '12px 0' }}>
          <button type="button" onClick={refresh} disabled={isLoading || isFetchingNextPage}>
            {t('trailerFeed.refresh', 'Yangilash')}
          </button>
        </div>
      ) : null}
    </>
  );
};

const LazyChannelWeeklySection = ({ children }) => {
  const sectionRef = useRef(null);
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  return <div ref={sectionRef}>{visible ? children : null}</div>;
};

const ChanelContent = (props) => {
  const { t } = useTranslation();
  const {
    channelId,
    filter = 'all',
    genreId = null,
    trendIds = null,
    musicForYouIds = null,
    advancedFilter = null,
  } = props;

  const isAllVerticalFeed =
    filter === 'all' &&
    !genreId &&
    !advancedFilter &&
    !(Array.isArray(trendIds) && trendIds.length > 0) &&
    !(Array.isArray(musicForYouIds) && musicForYouIds.length > 0);

  if (isAllVerticalFeed) {
    return (
      <>
        <LazyChannelSection channelId={channelId} kind="movies" title={t('channel.movies', 'Kinolar')} />
        <LazyChannelSection channelId={channelId} kind="trailers" title={t('channel.trailers', 'Treylerlar')} />
        <LazyChannelSection channelId={channelId} kind="clips" title={t('channel.clips', 'Kliplar')} />
        <LazyChannelSection channelId={channelId} kind="music" title={t('channel.music', 'Musiqalar')} />
        <LazyChannelWeeklySection>
          <ChanelWeeklyTopMusic channelId={channelId} />
        </LazyChannelWeeklySection>
        <LazyChannelWeeklySection>
          <ChanelWeeklyTopMovies channelId={channelId} />
        </LazyChannelWeeklySection>
        <LazyChannelSection channelId={channelId} kind="albums" title={t('channel.albums', 'Albomlar')} />
        <LazyChannelSection channelId={channelId} kind="concerts" title={t('channel.concerts', 'Konsertlar')} />
        <LazyChannelSection channelId={channelId} kind="videos" title={t('channel.videos', 'Videolar')} />
        <LazyChannelSection channelId={channelId} kind="shorts" title={t('channel.shorts', 'Shortslar')} />
      </>
    );
  }

  if (
    filter === 'movies' &&
    !genreId &&
    !advancedFilter &&
    !(Array.isArray(trendIds) && trendIds.length > 0) &&
    !(Array.isArray(musicForYouIds) && musicForYouIds.length > 0)
  ) {
    return (
      <>
        <ChanelWeeklyTopMovies channelId={channelId} />
        <ChannelKindGrid channelId={channelId} kind="movies" gridClassName="chanel-content-grid" />
      </>
    );
  }

  if (
    filter === 'trailers' &&
    !genreId &&
    !advancedFilter &&
    !(Array.isArray(trendIds) && trendIds.length > 0) &&
    !(Array.isArray(musicForYouIds) && musicForYouIds.length > 0)
  ) {
    return <ChannelKindGrid channelId={channelId} kind="trailers" gridClassName="chanel-clip-grid" />;
  }

  if (
    filter === 'klip' &&
    !genreId &&
    !advancedFilter &&
    !(Array.isArray(trendIds) && trendIds.length > 0) &&
    !(Array.isArray(musicForYouIds) && musicForYouIds.length > 0)
  ) {
    return <ChannelKindGrid channelId={channelId} kind="clips" gridClassName="chanel-clip-grid" />;
  }

  if (
    filter === 'music' &&
    !genreId &&
    !advancedFilter &&
    !(Array.isArray(trendIds) && trendIds.length > 0) &&
    !(Array.isArray(musicForYouIds) && musicForYouIds.length > 0)
  ) {
    return (
      <>
        <ChanelWeeklyTopMusic channelId={channelId} />
        <ChannelKindGrid channelId={channelId} kind="music" gridClassName="chanel-music-grid" />
      </>
    );
  }

  if (
    filter === 'album' &&
    !genreId &&
    !advancedFilter &&
    !(Array.isArray(trendIds) && trendIds.length > 0) &&
    !(Array.isArray(musicForYouIds) && musicForYouIds.length > 0)
  ) {
    return <ChannelKindGrid channelId={channelId} kind="albums" gridClassName="chanel-music-grid" />;
  }

  if (
    filter === 'konsert' &&
    !genreId &&
    !advancedFilter &&
    !(Array.isArray(trendIds) && trendIds.length > 0) &&
    !(Array.isArray(musicForYouIds) && musicForYouIds.length > 0)
  ) {
    return <ChannelKindGrid channelId={channelId} kind="concerts" gridClassName="chanel-clip-grid" />;
  }

  if (
    filter === 'videos' &&
    !genreId &&
    !advancedFilter &&
    !(Array.isArray(trendIds) && trendIds.length > 0) &&
    !(Array.isArray(musicForYouIds) && musicForYouIds.length > 0)
  ) {
    return <ChannelKindGrid channelId={channelId} kind="videos" gridClassName="chanel-clip-grid" />;
  }

  if (
    filter === 'shorts' &&
    !genreId &&
    !advancedFilter &&
    !(Array.isArray(trendIds) && trendIds.length > 0) &&
    !(Array.isArray(musicForYouIds) && musicForYouIds.length > 0)
  ) {
    return <ChannelKindGrid channelId={channelId} kind="shorts" gridClassName="chanel-content-shorts" />;
  }

  if (
    !genreId &&
    !advancedFilter &&
    !(Array.isArray(trendIds) && trendIds.length > 0) &&
    Array.isArray(musicForYouIds) &&
    musicForYouIds.length > 0
  ) {
    return <ChannelMusicForYouGrid channelId={channelId} />;
  }

  if (
    !genreId &&
    !advancedFilter &&
    !(Array.isArray(musicForYouIds) && musicForYouIds.length > 0) &&
    Array.isArray(trendIds) &&
    trendIds.length > 0
  ) {
    return <ChannelTrendGrid channelId={channelId} />;
  }

  return <ChanelFilteredContent {...props} />;
};

const ChanelFilteredContent = ({ channelId, filter = 'all', genreId = null, trendIds = null, musicForYouIds = null, advancedFilter = null }) => {
  const { t } = useTranslation();
  const { allShortsVideos, allGenres, shortsLoading } = useMoviesApi();
  const { data: allTrillers = [] } = useTrillerList();
  const catalogs = useChannelFilterCatalogs(channelId);
  const needsShorts = filter === 'shorts' || filter === 'all';
  const requestResources = useHomeResources()?.request;
  useEffect(() => {
    const keys = [];
    if (genreId) keys.push('genres');
    if (needsShorts && !advancedFilter && !genreId && !trendIds && !musicForYouIds) {
      keys.push('shorts');
    }
    if (keys.length) requestResources?.(keys);
  }, [requestResources, needsShorts, advancedFilter, genreId, trendIds, musicForYouIds]);

  const items = useMemo(() => {
    if (advancedFilter) {
      return sortByUploadedAtDesc(filterChannelItems(catalogs, advancedFilter)).map((item) => ({
        kind: advancedFilter.type, key: `${advancedFilter.type}-${item.id}`, item,
      }));
    }
    const toMovie = (movie) => ({ kind: 'movie', key: `movie-${movie.id}`, item: movie });
    const toShort = (short) => ({ kind: 'short', key: `short-${short.id}`, item: short });
    const toKind = (kind) => (item) => ({ kind, key: `${kind}-${item.id}`, item });
    const movies = catalogs.movie;
    const movieTrailers = channelMovieTrailers(movies, channelId);
    const music = catalogs.music;
    const clips = catalogs.klip;
    const albums = catalogs.album;
    const shorts = (allShortsVideos || []).filter((short) => sameChannel(short, channelId));
    const trailers = (allTrillers || []).filter((video) => sameChannel(video, channelId));
    const genre = genreId ? (allGenres || []).find((item) => item.id === genreId) : null;

    if (Array.isArray(musicForYouIds) && musicForYouIds.length) {
      const byId = new Map(music.map((track) => [String(track.id), track]));
      return musicForYouIds.map((id) => byId.get(String(id))).filter(Boolean).map(toKind('music'));
    }

    if (Array.isArray(trendIds) && trendIds.length) {
      const byId = new Map(movies.map((movie) => [String(movie.id), movie]));
      return trendIds.map((id) => byId.get(String(id))).filter(Boolean).map(toMovie);
    }

    if (genre) {
      return sortByUploadedAtDesc(movies.filter((movie) => movieMatchesGenre(movie, genre))).map(toMovie);
    }

    if (filter === 'movies') return sortByUploadedAtDesc(movies).map(toMovie);
    if (filter === 'trailers') return movieTrailers.map((item) => ({ kind: 'trailer', key: `trailer-${item.key}`, item }));
    if (filter === 'music') return sortByUploadedAtDesc(music).map(toKind('music'));
    if (filter === 'klip') return sortByUploadedAtDesc(clips).map(toKind('klip'));
    if (filter === 'album') return sortByUploadedAtDesc(albums).map(toKind('album'));
    if (filter === 'konsert') return sortByUploadedAtDesc(catalogs.konsert).map(toKind('konsert'));
    if (filter === 'videos') return sortByUploadedAtDesc(trailers).map(toKind('parda'));
    if (filter === 'shorts') return sortByUploadedAtDesc(shorts).map(toShort);
    if (filter === 'playlists') return [];
    if (filter === 'posts') return [];
    return [
      ...movies.map(toMovie),
      ...movieTrailers.map((item) => ({ kind: 'trailer', key: `trailer-${item.key}`, item })),
      ...sortByUploadedAtDesc(music).map(toKind('music')),
      ...sortByUploadedAtDesc(albums).map(toKind('album')),
      ...sortByUploadedAtDesc(catalogs.konsert).map(toKind('konsert')),
      ...sortByUploadedAtDesc(trailers).map(toKind('parda')),
      ...sortByUploadedAtDesc(clips).map(toKind('klip')),
      ...shorts.map(toShort),
    ];
  }, [allTrillers, allShortsVideos, allGenres, channelId, filter, genreId, trendIds, musicForYouIds, advancedFilter, catalogs]);

  const movieScope = advancedFilter ? advancedFilter.type === 'movie'
    : !(Array.isArray(musicForYouIds) && musicForYouIds.length)
      && (filter === 'all' || filter === 'movies' || Boolean(genreId) || (Array.isArray(trendIds) && trendIds.length > 0));
  const moviesPending = Boolean(catalogs.loading && movieScope && !items.some((entry) => entry.kind === 'movie'));
  const trailerScope = !advancedFilter && !genreId && !(Array.isArray(trendIds) && trendIds.length)
    && !(Array.isArray(musicForYouIds) && musicForYouIds.length) && (filter === 'all' || filter === 'trailers');
  const trailersPending = Boolean(catalogs.loading && trailerScope && !items.some((entry) => entry.kind === 'trailer'));
  const mediaScope = !genreId && !(Array.isArray(trendIds) && trendIds.length)
    && !(Array.isArray(musicForYouIds) && musicForYouIds.length);
  const clipsPending = Boolean(catalogs.loading && !items.some((entry) => entry.kind === 'klip')
    && (advancedFilter ? advancedFilter.type === 'klip' : mediaScope && (filter === 'all' || filter === 'klip')));
  const concertsPending = Boolean(catalogs.loading && !items.some((entry) => entry.kind === 'konsert')
    && (advancedFilter ? advancedFilter.type === 'konsert' : mediaScope && (filter === 'all' || filter === 'konsert')));
  const musicPending = Boolean(catalogs.loading && !items.some((entry) => entry.kind === 'music')
    && (advancedFilter ? advancedFilter.type === 'music'
      : (mediaScope && (filter === 'all' || filter === 'music')) || (Array.isArray(musicForYouIds) && musicForYouIds.length > 0)));
  const albumsPending = Boolean(catalogs.loading && !items.some((entry) => entry.kind === 'album')
    && (advancedFilter ? advancedFilter.type === 'album' : mediaScope && (filter === 'all' || filter === 'album')));
  const shortsPending = Boolean(shortsLoading && !advancedFilter && mediaScope
    && (filter === 'all' || filter === 'shorts') && !items.some((entry) => entry.kind === 'short'));
  if (shortsPending && filter === 'shorts') {
    return <div className="chanel-content-shorts" aria-busy="true">
      {Array.from({ length: 6 }, (_, index) => <ChanelShortCardSkeleton key={index} />)}
    </div>;
  }
  if ((musicPending || albumsPending) && (advancedFilter || filter !== 'all' || (Array.isArray(musicForYouIds) && musicForYouIds.length))) {
    return <div className="chanel-music-grid" aria-busy="true">
      {Array.from({ length: 6 }, (_, index) => <ChanelMusicCardSkeleton key={index} layout="grid" />)}
    </div>;
  }
  if ((clipsPending || concertsPending) && (advancedFilter || filter !== 'all')) {
    return <div className="chanel-clip-grid" aria-busy="true">
      {Array.from({ length: 6 }, (_, index) => <ChanelClipCardSkeleton key={index} layout="grid" />)}
    </div>;
  }
  if (trailersPending && filter === 'trailers') {
    return <div className="chanel-clip-grid" aria-busy="true">
      {Array.from({ length: 6 }, (_, index) => <ChanelTrailerCardSkeleton key={index} layout="grid" />)}
    </div>;
  }
  if (moviesPending && (advancedFilter || filter !== 'all' || genreId || (Array.isArray(trendIds) && trendIds.length))) {
    return <div className="chanel-content-grid" aria-busy="true">
      {Array.from({ length: 6 }, (_, index) => <ChanelMovieCardSkeleton key={index} />)}
    </div>;
  }
  if (!items.length && !moviesPending && !trailersPending && !clipsPending && !concertsPending && !musicPending && !albumsPending && !shortsPending) return advancedFilter ? <p className="channel-page-message">{t('channel.noFilterResults', 'Mos ma’lumot topilmadi')}</p> : null;

  const layout = filter === 'all' ? 'row' : 'grid';
  const renderCard = (entry, cardLayout) => {
    if (entry.kind === 'trailer') {
      return <ChanelTrailerCard key={entry.key} item={entry.item} layout={cardLayout} />;
    }
    if (entry.kind === 'short') {
      return <ChanelShortCard key={entry.key} item={entry.item} layout={cardLayout} />;
    }
    if (entry.kind === 'music' || entry.kind === 'album') {
      return (
        <ChanelMusicCard
          key={entry.key}
          item={entry.item}
          layout={cardLayout === 'row' ? 'row' : 'grid'}
          wishlistType={entry.kind === 'album' ? 'album' : 'music'}
          to={entry.kind === 'album' ? `/music/album/${entry.item.id}` : undefined}
        />
      );
    }
    if (entry.kind === 'klip' || entry.kind === 'konsert') {
      return <ChanelClipCard key={entry.key} item={entry.item} contentType={entry.kind} layout={cardLayout === 'row' ? 'row' : 'grid'} />;
    }
    if (entry.kind === 'parda') {
      return <ChanelPardaCard key={entry.key} item={entry.item} layout={cardLayout === 'row' ? 'row' : 'grid'} />;
    }
    return (
      <ChanelContentCard
        key={entry.key}
        kind={entry.kind}
        item={entry.item}
        layout={cardLayout}
      />
    );
  };

  if (advancedFilter) {
    const gridClass = advancedFilter.type === 'music' || advancedFilter.type === 'album'
      ? 'chanel-music-grid' : advancedFilter.type === 'movie' ? 'chanel-content-grid' : 'chanel-clip-grid';
    return <div className={gridClass}>{items.map((entry) => renderCard(entry, 'grid'))}</div>;
  }

  if (Array.isArray(musicForYouIds) && musicForYouIds.length) {
    return <div className="chanel-music-grid">{items.map((entry) => renderCard(entry, 'grid'))}</div>;
  }

  if (genreId || (Array.isArray(trendIds) && trendIds.length)) {
    return <div className="chanel-content-grid">{items.map((entry) => renderCard(entry, 'grid'))}</div>;
  }

  if (filter === 'all') {
    const movieCards = moviesPending
      ? Array.from({ length: 6 }, (_, index) => <ChanelMovieCardSkeleton key={`movie-loading-${index}`} layout="row" />)
      : items.filter((entry) => entry.kind === 'movie').map((entry) => renderCard(entry, 'row'));
    const trailerCards = trailersPending
      ? Array.from({ length: 6 }, (_, index) => <ChanelTrailerCardSkeleton key={`trailer-loading-${index}`} />)
      : items.filter((entry) => entry.kind === 'trailer').map((entry) => renderCard(entry, 'row'));
    const musicCards = musicPending
      ? Array.from({ length: 6 }, (_, index) => <ChanelMusicCardSkeleton key={`music-loading-${index}`} />)
      : items.filter((entry) => entry.kind === 'music').map((entry) => renderCard(entry, 'row'));
    const albumCards = albumsPending
      ? Array.from({ length: 6 }, (_, index) => <ChanelMusicCardSkeleton key={`album-loading-${index}`} />)
      : items.filter((entry) => entry.kind === 'album').map((entry) => renderCard(entry, 'row'));
    const pardaCards = items.filter((entry) => entry.kind === 'parda').map((entry) => renderCard(entry, 'row'));
    const clipCards = clipsPending
      ? Array.from({ length: 6 }, (_, index) => <ChanelClipCardSkeleton key={`clip-loading-${index}`} />)
      : items.filter((entry) => entry.kind === 'klip').map((entry) => renderCard(entry, 'row'));
    const shortCards = shortsPending
      ? Array.from({ length: 6 }, (_, index) => <ChanelShortCardSkeleton key={`short-loading-${index}`} layout="row" />)
      : items.filter((entry) => entry.kind === 'short').map((entry) => renderCard(entry, 'row'));
    const concertCards = concertsPending
      ? Array.from({ length: 6 }, (_, index) => <ChanelClipCardSkeleton key={`concert-loading-${index}`} />)
      : items.filter((entry) => entry.kind === 'konsert').map((entry) => renderCard(entry, 'row'));
    return (
      <>
        <ChannelSection title={t('channel.movies', 'Kinolar')} cards={movieCards} />
        <ChannelSection title={t('channel.trailers', 'Treylerlar')} cards={trailerCards} />
        <ChannelSection title={t('channel.clips', 'Kliplar')} cards={clipCards} />
        <ChannelSection title={t('channel.music', 'Musiqalar')} cards={musicCards} />
        <ChanelWeeklyTopMusic channelId={channelId} />
        <ChanelWeeklyTopMovies channelId={channelId} />
        <ChannelSection title={t('channel.albums', 'Albomlar')} cards={albumCards} />
        <ChannelSection title={t('channel.concerts', 'Konsertlar')} cards={concertCards} />
        <ChannelSection title={t('channel.videos', 'Videolar')} cards={pardaCards} />
        <ChannelSection title={t('channel.shorts', 'Shortslar')} cards={shortCards} />
      </>
    );
  }

  if (filter === 'music' || filter === 'album') {
    const grid = <div className="chanel-music-grid">{items.map((entry) => renderCard(entry, 'grid'))}</div>;
    if (filter === 'album') return grid;
    return (
      <>
        <ChanelWeeklyTopMusic channelId={channelId} />
        {grid}
      </>
    );
  }

  if (filter === 'klip' || filter === 'konsert' || filter === 'videos' || filter === 'trailers') {
    return <div className="chanel-clip-grid">{items.map((entry) => renderCard(entry, 'grid'))}</div>;
  }

  const cards = items.map((entry) => renderCard(entry, layout));

  if (filter === 'shorts') {
    return <div className="chanel-content-shorts">{cards}</div>;
  }

  if (filter === 'movies') {
    return (
      <>
        <ChanelWeeklyTopMovies channelId={channelId} />
        <div className="chanel-content-grid">{cards}</div>
      </>
    );
  }

  return <div className="chanel-content-grid">{cards}</div>;
};

export default ChanelContent;
