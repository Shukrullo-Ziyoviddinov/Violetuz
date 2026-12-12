import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useContentLanguage } from '../../context/ContentLanguageContext';
import { useMusicApi } from '../../context/MusicApiContext';
import ScrollTouch from '../ScrollTouch/ScrollTouch';
import FilterSearchRezult from '../FilterSearchRezult/FilterSearchRezult';
import SearchLoader from '../SearchLoader/SearchLoader';
import { fetchSearchResults, cloneEmptyMetaSections } from '../../api/searchApi';
import { recordSearchPoiscHistoryClick } from '../../api/searchPoiscHistoryApi';
import { useAuth } from '../../context/AuthContext';
import {
  SEARCH_FILTER_ALL,
  getAvailableSearchFilters,
  isSearchSectionVisible,
} from '../../utils/searchFilterTypes';
import SearchMusicResultsItem from '../../Music/SearchMusicResults/SearchMusicResultsItem';
import { formatArtistNames } from '../../pageMusic/useArtistCycle';
import SearchModalResultsMovieItem from './SearchModalResultsMovieItem';
import SearchModalResultsActorItem from './SearchModalResultsActorItem';
import SearchShortsCard from '../SearchShorts/SearchShortsCard';
import SearchModalIdentityRow from './SearchModalIdentityRow';
import GroupChatBlockedNoticeModal from '../Message/GroupChat/GroupChatBlockedNoticeModal';
import { assertGroupVisit, isGroupBlockedError } from '../../api/groupsApi';
import './SearchModalResults.css';
import '../../Music/SearchMusicResults/SearchMusicResults.css';

const SECTION_KEYS = [
  'actors',
  'musicArtists',
  'movies',
  'music',
  'albums',
  'clips',
  'concerts',
  'people',
  'channels',
  'groups',
];

const mergeUniqueById = (prev = [], next = []) => {
  if (!next.length) return prev;
  const seen = new Set(prev.map((item) => String(item.id)));
  const merged = [...prev];
  for (const item of next) {
    const key = String(item?.id);
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(item);
    }
  }
  return merged;
};

const SearchModalResults = ({ query, onMovieClick }) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { contentLang } = useContentLanguage();
  const { getArtistById } = useMusicApi();
  const { isLoggedIn } = useAuth();
  const queryClient = useQueryClient();
  const [activeFilter, setActiveFilter] = useState(SEARCH_FILTER_ALL);
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [accumulated, setAccumulated] = useState({
    actors: [],
    musicArtists: [],
    movies: [],
    music: [],
    albums: [],
    clips: [],
    concerts: [],
    shorts: [],
    people: [],
    channels: [],
    groups: [],
  });
  const [sectionsMeta, setSectionsMeta] = useState(() => cloneEmptyMetaSections());
  const [blockedNotice, setBlockedNotice] = useState(false);
  const visitLock = useRef(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const loadMoreLockRef = useRef(false);
  const requestIdRef = useRef(0);
  const sentinelRef = useRef(null);

  const trimmedQuery = query?.trim() || '';

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(trimmedQuery), 300);
    return () => clearTimeout(timer);
  }, [trimmedQuery]);

  useEffect(() => {
    requestIdRef.current = debouncedQuery;
    setAccumulated({
      actors: [],
      musicArtists: [],
      movies: [],
      music: [],
      albums: [],
      clips: [],
      concerts: [],
      shorts: [],
      people: [],
      channels: [],
      groups: [],
    });
    setSectionsMeta(cloneEmptyMetaSections());
    setActiveFilter(SEARCH_FILTER_ALL);
    loadMoreLockRef.current = false;
    setIsLoadingMore(false);
  }, [debouncedQuery]);

  const {
    data: firstPage,
    isFetching,
    isError,
    isSuccess,
  } = useQuery({
    queryKey: ['search', debouncedQuery, contentLang],
    queryFn: () => fetchSearchResults(debouncedQuery, contentLang),
    enabled: debouncedQuery.length > 0,
    staleTime: 30_000,
  });

  useEffect(() => {
    if (!isSuccess || !firstPage) return;
    if (requestIdRef.current !== debouncedQuery) return;
    setAccumulated({
      actors: firstPage.actors || [],
      musicArtists: firstPage.musicArtists || [],
      movies: firstPage.movies || [],
      music: firstPage.music || [],
      albums: firstPage.albums || [],
      clips: firstPage.clips || [],
      concerts: firstPage.concerts || [],
      shorts: firstPage.shorts || [],
      people: firstPage.people || [],
      channels: firstPage.channels || [],
      groups: firstPage.groups || [],
    });
    setSectionsMeta(firstPage.meta?.sections || cloneEmptyMetaSections());
  }, [isSuccess, firstPage, debouncedQuery]);

  const {
    actors,
    musicArtists,
    movies,
    music,
    albums,
    clips,
    concerts,
    shorts = [],
    people = [],
    channels = [],
    groups = [],
  } = accumulated;

  const availableFilters = useMemo(
    () =>
      getAvailableSearchFilters(accumulated).map((filter) => ({
        id: filter.id,
        label: t(filter.labelKey, filter.labelDefault),
      })),
    [accumulated, t]
  );

  useEffect(() => {
    if (
      activeFilter !== SEARCH_FILTER_ALL &&
      !availableFilters.some((filter) => filter.id === activeFilter)
    ) {
      setActiveFilter(SEARCH_FILTER_ALL);
    }
  }, [activeFilter, availableFilters]);

  const show = (sectionId) => isSearchSectionVisible(activeFilter, sectionId);
  const isInitialLoading =
    trimmedQuery.length > 0 &&
    (trimmedQuery !== debouncedQuery || (isFetching && !firstPage));

  const getSectionsToLoadMore = useCallback(() => {
    const map = {
      actor: 'actors',
      movie: 'movies',
      music: 'music',
      artist: 'musicArtists',
      album: 'albums',
      klip: 'clips',
      konsert: 'concerts',
      people: 'people',
      channel: 'channels',
      group: 'groups',
    };

    return SECTION_KEYS.filter((key) => {
      const meta = sectionsMeta?.[key];
      if (!meta?.hasMore || !meta.nextCursor) return false;
      if (activeFilter === SEARCH_FILTER_ALL) return true;
      const filterKey = Object.entries(map).find(([, section]) => section === key)?.[0];
      return filterKey ? isSearchSectionVisible(activeFilter, filterKey) : false;
    });
  }, [sectionsMeta, activeFilter]);

  const loadMore = useCallback(async () => {
    if (!debouncedQuery || loadMoreLockRef.current) return;
    const sections = getSectionsToLoadMore();
    if (!sections.length) return;

    const requestQuery = debouncedQuery;
    const requestLang = contentLang;
    const cursors = Object.fromEntries(
      sections.map((section) => [section, sectionsMeta[section]?.nextCursor])
    );

    loadMoreLockRef.current = true;
    setIsLoadingMore(true);
    try {
      const pages = await Promise.all(
        sections.map((section) =>
          fetchSearchResults(requestQuery, requestLang, {
            section,
            cursor: cursors[section],
          })
        )
      );

      // So'rov o'zgargan bo'lsa — eski javobni qo'shma
      if (requestIdRef.current !== requestQuery) return;

      setAccumulated((prev) => {
        const next = { ...prev };
        pages.forEach((page, index) => {
          const section = sections[index];
          next[section] = mergeUniqueById(prev[section], page[section] || []);
        });
        return next;
      });

      setSectionsMeta((prev) => {
        const next = { ...prev };
        pages.forEach((page, index) => {
          const section = sections[index];
          next[section] = page.meta?.sections?.[section] || {
            hasMore: false,
            nextCursor: null,
            total: next[section]?.total || 0,
          };
        });
        return next;
      });
    } catch {
      // keep existing results
    } finally {
      setIsLoadingMore(false);
      loadMoreLockRef.current = false;
    }
  }, [debouncedQuery, contentLang, getSectionsToLoadMore, sectionsMeta]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || isInitialLoading) return undefined;

    const scrollRoot =
      node.closest('.navbar-search-modal-inner') ||
      node.closest('.navbar-mobile-search-box') ||
      null;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadMore();
        }
      },
      { root: scrollRoot, rootMargin: '160px', threshold: 0 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [loadMore, isInitialLoading, debouncedQuery, sectionsMeta]);

  const getMovieTitle = (m) => {
    if (m?.title && typeof m.title === 'object') {
      return m.title[contentLang] || m.title.uz || m.title.ru;
    }
    return m?.title || '';
  };

  const getMovieImg = (m) => {
    if (m?.homeImg && typeof m.homeImg === 'object') {
      return m.homeImg[contentLang] || m.homeImg.uz || m.homeImg.ru;
    }
    return m?.homeImg || '';
  };

  const getMovieMeta = (m) => {
    const year = m?.specs?.year;
    const countries = Array.isArray(m?.specs?.countries)
      ? m.specs.countries.filter(Boolean).join(', ')
      : '';
    const parts = [];
    if (year != null && year !== '') parts.push(`${year}-yil`);
    if (countries) parts.push(countries);
    return parts.join(' ');
  };

  const getMusicTitle = (item) => {
    if (item?.name && !item?.title) return item.name;
    if (!item?.title) return '';
    if (typeof item.title === 'object') {
      return item.title[contentLang] || item.title.uz || item.title.ru || item.title.en || '';
    }
    return String(item.title);
  };

  const getMusicArtistName = (item) =>
    formatArtistNames(item?.artistId, getArtistById) || item?.artist || '';

  const closeAndNavigate = (path) => {
    if (onMovieClick) onMovieClick();
    navigate(path);
  };

  /** Faqat login + B1 turlari. Query yuborilmaydi. Navigatsiyani to‘xtatmaydi. */
  const recordHistoryClick = useCallback(
    (id, type) => {
      if (!isLoggedIn || id == null || id === '') return;
      void recordSearchPoiscHistoryClick({ id, type })
        .then(() => {
          queryClient.invalidateQueries({ queryKey: ['searchPoiscHistory'] });
        })
        .catch(() => {});
    },
    [isLoggedIn, queryClient]
  );

  const handleMovieClick = (movie) => {
    recordHistoryClick(movie?.id, 'movie');
    closeAndNavigate(`/movie/${movie.id}`);
  };

  const openSearchShort = (item) => {
    if (item?.id == null) return;
    const playlist = shorts
      .filter((row) => row?.id != null && (row.type === 'movieShorts' || row.type === 'musicshorts'))
      .map((row) => `${row.type}:${row.id}`)
      .join(',');
    const params = new URLSearchParams();
    params.set('shortId', String(item.id));
    if (item.type) params.set('shortsType', String(item.type));
    if (playlist) params.set('searchShorts', playlist);
    closeAndNavigate(`/shorts?${params.toString()}`);
  };

  const handleActorClick = (actor) => {
    recordHistoryClick(actor?.id, 'actor');
    closeAndNavigate(`/actor/${actor.id}`);
  };

  const openChannel = (channel) => {
    if (channel?.id == null || channel.id === '') return;
    closeAndNavigate(`/channel/${encodeURIComponent(channel.id)}`);
  };

  const openPerson = (person) => {
    if (person?.id == null || person.id === '') return;
    closeAndNavigate(`/user/${encodeURIComponent(person.id)}`);
  };

  const openGroup = async (group) => {
    if (group?.id == null || group.id === '' || visitLock.current) return;
    visitLock.current = true;
    try {
      await assertGroupVisit(group.id);
    } catch (err) {
      visitLock.current = false;
      if (isGroupBlockedError(err)) {
        setBlockedNotice(true);
        return;
      }
    }
    visitLock.current = false;
    closeAndNavigate(`/groups/${encodeURIComponent(group.id)}`);
  };

  const handleMusicClick = (item, type) => {
    if (
      type === 'music' ||
      type === 'klip' ||
      type === 'konsert' ||
      type === 'artist'
    ) {
      recordHistoryClick(item?.id, type);
    }
    if (type === 'artist') {
      closeAndNavigate(`/music/artist/${item.id}`);
    } else if (type === 'album') {
      closeAndNavigate(`/music/album/${item.id}`);
    } else if (type === 'klip' || type === 'konsert') {
      closeAndNavigate(`/music/video/${item.id}`);
    } else {
      closeAndNavigate(`/music/${item.id}`);
    }
  };

  const getActorName = (actor) => {
    for (const lang of [contentLang, 'uz', 'ru']) {
      const v = actor?.name?.[lang];
      if (typeof v === 'string' && v.trim()) return v.trim();
    }
    return '';
  };

  if (!trimmedQuery) return null;

  if (isInitialLoading) {
    return <SearchLoader />;
  }

  const musicSections = [
    { key: 'music', items: music, label: t('music.searchTypeMusic', 'Musiqa') },
    { key: 'artist', items: musicArtists, label: t('music.searchTypeArtist', 'Artistlar') },
    { key: 'album', items: albums, label: t('music.searchTypeAlbum', 'Albom') },
    { key: 'klip', items: clips, label: t('music.searchTypeClip', 'Klip') },
    { key: 'konsert', items: concerts, label: t('music.searchTypeConcert', 'Konsert') },
  ];

  const identityBlocks = [
    {
      id: 'people',
      items: people,
      title: t('searchModal.filterPeople', 'Odamlar'),
      topScore: Number(sectionsMeta?.people?.topScore) || 0,
    },
    {
      id: 'channel',
      items: channels,
      title: t('searchModal.filterChannel', 'Kanal'),
      topScore: Number(sectionsMeta?.channels?.topScore) || 0,
    },
    {
      id: 'group',
      items: groups,
      title: t('searchModal.filterGroup', 'Guruh'),
      topScore: Number(sectionsMeta?.groups?.topScore) || 0,
    },
  ].sort((a, b) => {
    if (b.topScore !== a.topScore) return b.topScore - a.topScore;
    if (a.id === 'people') return -1;
    if (b.id === 'people') return 1;
    return 0;
  });

  const hasAny =
    actors.length > 0 ||
    movies.length > 0 ||
    shorts.length > 0 ||
    people.length > 0 ||
    channels.length > 0 ||
    groups.length > 0 ||
    musicSections.some((s) => s.items.length > 0);

  const hasMoreAny = getSectionsToLoadMore().length > 0;

  if (isError && !hasAny) {
    return (
      <p className="search-modal-results-empty">
        {t('searchModal.error', 'Qidiruvda xatolik yuz berdi')}
      </p>
    );
  }

  return (
    <div className="search-modal-results">
      {hasAny && (
        <FilterSearchRezult
          filters={availableFilters}
          activeFilter={activeFilter}
          onSelect={setActiveFilter}
        />
      )}

      {show('actor') && actors.length > 0 && (
        <div className="search-modal-results-actors-block">
          <h3 className="search-modal-results-section-title">
            {t('searchModal.actorsSection', 'Aktyor')}
          </h3>
          <ScrollTouch className="search-modal-results-actors-scroll">
            <div className="search-modal-results-actors-row">
              {actors.map((actor) => (
                <SearchModalResultsActorItem
                  key={`actor-${actor.id}`}
                  imgSrc={actor.image}
                  name={getActorName(actor)}
                  onClick={() => handleActorClick(actor)}
                />
              ))}
            </div>
          </ScrollTouch>
        </div>
      )}

      {show('movie') && movies.length > 0 && (
        <div
          className={`search-modal-results-movies-block${show('actor') && actors.length > 0 ? ' search-modal-results-movies-block--after-actors' : ''}`}
        >
          <h3 className="search-modal-results-section-title">
            {t('searchModal.moviesSection', 'Kinolar')}
          </h3>
          <div className="search-modal-results-grid">
            {movies.map((movie) => (
              <SearchModalResultsMovieItem
                key={`movie-${movie.id}`}
                imgSrc={getMovieImg(movie)}
                title={getMovieTitle(movie)}
                metaText={getMovieMeta(movie)}
                isSoon={movie.category === 'anonslar'}
                ageRestriction={movie.ageRestriction}
                soonLabel={t('searchModal.tezOrada', 'Tez orada')}
                onClick={() => handleMovieClick(movie)}
              />
            ))}
          </div>
        </div>
      )}

      <div className="search-music-results">
        {musicSections.map(({ key, items, label }) => {
          if (!show(key) || items.length === 0) return null;
          const isVideo = key === 'klip' || key === 'konsert';
          return (
            <div key={key} className="search-music-results-section">
              <h4 className="search-music-results-section-title">{label}</h4>
              {key === 'artist' ? (
                <ScrollTouch className="search-music-results-scroll">
                  <div className="search-music-results-horizontal">
                    {items.map((item) => (
                      <SearchMusicResultsItem
                        key={`artist-${item.id}`}
                        variant="artist"
                        imgSrc={(item.imgArtist || item.img) || '/img/movie1.jpg'}
                        title={getMusicTitle(item)}
                        onClick={() => handleMusicClick(item, 'artist')}
                      />
                    ))}
                  </div>
                </ScrollTouch>
              ) : isVideo ? (
                <ScrollTouch className="search-music-results-scroll">
                  <div className="search-music-results-horizontal">
                    {items.map((item) => (
                      <SearchMusicResultsItem
                        key={`${key}-${item.id}`}
                        variant="video"
                        imgSrc={item.imgArtist || item.img || '/img/movie1.jpg'}
                        title={getMusicTitle(item)}
                        artist={getMusicArtistName(item)}
                        onClick={() => handleMusicClick(item, key)}
                      />
                    ))}
                  </div>
                </ScrollTouch>
              ) : (
                <div className="search-music-results-grid">
                  {items.map((item) => (
                    <SearchMusicResultsItem
                      key={`${key}-${item.id}`}
                      variant="grid"
                      imgSrc={item.img || '/img/movie1.jpg'}
                      title={getMusicTitle(item)}
                      artist={getMusicArtistName(item)}
                      onClick={() => handleMusicClick(item, key)}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {show('shorts') && shorts.length > 0 ? (
        <div className="search-shorts-row">
          <h3 className="search-shorts-row-title">
            {t('searchModal.shortsSection', 'Shortslar')}
          </h3>
          <ScrollTouch className="search-music-results-scroll">
            <div className="search-shorts-row-track">
              {shorts.map((item) => (
                <SearchShortsCard
                  key={`${item.type}-${item.id}`}
                  item={item}
                  onOpen={() => openSearchShort(item)}
                />
              ))}
            </div>
          </ScrollTouch>
        </div>
      ) : null}

      {identityBlocks.map((block) => {
        if (!show(block.id) || block.items.length === 0) return null;
        return (
          <section key={block.id} className="search-modal-identity-block" aria-label={block.title}>
            <h3 className="search-modal-results-section-title">{block.title}</h3>
            <div className="search-modal-identity-list">
              {block.items.map((item) => (
                <SearchModalIdentityRow
                  key={`${block.id}-${item.id}`}
                  name={item.name}
                  username={block.id === 'group' ? '' : item.username}
                  caption={
                    block.id === 'group'
                      ? t('searchModal.filterGroup', String(i18n.language || '').startsWith('ru') ? 'Группа' : 'Guruh')
                      : ''
                  }
                  avatar={item.avatar}
                  onClick={
                    block.id === 'channel'
                      ? () => openChannel(item)
                      : block.id === 'people'
                        ? () => openPerson(item)
                        : block.id === 'group'
                          ? () => openGroup(item)
                          : undefined
                  }
                />
              ))}
            </div>
          </section>
        );
      })}

      {blockedNotice ? (
        <GroupChatBlockedNoticeModal
          lang={String(i18n.language || '').startsWith('ru') ? 'ru' : 'uz'}
          onClose={() => setBlockedNotice(false)}
        />
      ) : null}

      {!hasAny && (
        <p className="search-modal-results-empty">{t('searchModal.noResults', 'Natija topilmadi')}</p>
      )}

      {(hasMoreAny || isLoadingMore) && (
        <>
          <div
            ref={sentinelRef}
            className="search-modal-results-sentinel"
            aria-hidden="true"
          />
          <div
            className={`search-modal-results-load-more${
              isLoadingMore ? ' search-modal-results-load-more--visible' : ''
            }`}
            aria-hidden={!isLoadingMore}
            aria-busy={isLoadingMore || undefined}
          >
            {isLoadingMore ? <SearchLoader /> : null}
          </div>
        </>
      )}
    </div>
  );
};

export default SearchModalResults;
