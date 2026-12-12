import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useContentLanguage } from '../../context/ContentLanguageContext';
import { fetchHomeMovieCards } from '../../api/moviesApi';
import { useAppSelector } from '../../store/hooks';
import { selectAuthReady, selectIsLoggedIn, selectProfile } from '../../store/slices/userSlice';
import { useMovieDetailRow } from './MovieDetailRows';
import { fetchViewerHomeFeedPage, isHomeFeedCard } from '../../api/homeFeedApi';
import { getWatchHistory } from '../../utils/localStorage/guestHistory/movieGuestHistory';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';
import ScrollTouch from '../ScrollTouch/ScrollTouch';
import SemicircleLoader from '../SemicircleLoader/SemicircleLoader';
import MovieDetailForYouCard, { MovieDetailForYouCardSkeleton } from './MovieDetailForYouCard';
import './MovieDetailForYou.css';

const DESKTOP_QUERY = '(min-width: 901px)';
const DESKTOP_FIRST_PAGE = 10;
const DESKTOP_NEXT_PAGE = 5;
const MOBILE_PAGE = 4;
const SKELETON_REVEAL_MS = 700;

const useDesktopRail = () => {
  const [desktop, setDesktop] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(DESKTOP_QUERY).matches
  );

  useEffect(() => {
    const media = window.matchMedia(DESKTOP_QUERY);
    const sync = () => setDesktop(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  return desktop;
};

const MovieDetailForYou = ({ movieId }) => {
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const authReady = useAppSelector(selectAuthReady);
  const accountId = useAppSelector(selectProfile)?.id;
  const ready = authReady && (!isLoggedIn || Boolean(accountId));
  const viewer = isLoggedIn ? `account:${accountId ?? ''}` : 'guest';

  return <MovieDetailRecommendations key={viewer} movieId={movieId} isLoggedIn={isLoggedIn} ready={ready} />;
};

const MovieDetailRecommendations = ({ movieId, isLoggedIn, ready }) => {
  const { t } = useTranslation();
  const { contentLang } = useContentLanguage();
  const isDesktop = useDesktopRail();
  const firstPage = isDesktop ? DESKTOP_FIRST_PAGE : MOBILE_PAGE;
  const nextPage = isDesktop ? DESKTOP_NEXT_PAGE : MOBILE_PAGE;

  const [pageMovies, setPageMovies] = useState([]);
  const [pageOffset, setPageOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [phase, setPhase] = useState('idle');
  const [pendingCount, setPendingCount] = useState(0);
  const [moreKey, setMoreKey] = useState(0);
  const [selectedGenre, setSelectedGenre] = useState('all');
  const [genreOptions, setGenreOptions] = useState([]);
  const [replacing, setReplacing] = useState(false);
  const [showGenreFilter, setShowGenreFilter] = useState(false);
  const revealTimerRef = useRef(0);
  const headingBarRef = useRef(null);
  const filterPinnedRef = useRef(false);
  const loadTokenRef = useRef(0);
  const versionRef = useRef(undefined);
  const pageRequestRef = useRef(null);
  const selectedGenreRef = useRef('all');

  const excludeIds = movieId != null && movieId !== '' ? [String(movieId)] : [];

  const resolveMovies = async (rows, signal) => {
    const missingIds = rows.filter((row) => !isHomeFeedCard(row)).map((row) => row.movieId);
    const cards = missingIds.length ? await fetchHomeMovieCards({ ids: missingIds, signal }) : [];
    const byId = new Map(cards.map((movie) => [String(movie.id), movie]));
    return rows
      .map((row) => isHomeFeedCard(row)
        ? { ...row, id: row.id ?? row.movieId }
        : byId.get(String(row.movieId)))
      .filter(Boolean);
  };

  const cursorOf = (result, fallback) => {
    const next = Number(result?.nextOffset);
    return Number.isFinite(next) ? next : fallback;
  };

  useEffect(() => () => {
    loadTokenRef.current += 1;
    pageRequestRef.current?.abort();
    window.clearTimeout(revealTimerRef.current);
  }, []);

  useEffect(() => {
    if (!ready || movieId == null) return undefined;

    pageRequestRef.current?.abort();
    versionRef.current = undefined;

    let cancelled = false;
    const controller = new AbortController();
    const token = ++loadTokenRef.current;
    selectedGenreRef.current = 'all';
    setSelectedGenre('all');
    setGenreOptions([]);
    setReplacing(false);
    setInitialLoading(true);
    setPhase('idle');
    setPendingCount(0);
    setPageMovies([]);
    setPageOffset(0);
    setHasMore(false);
    window.clearTimeout(revealTimerRef.current);

    fetchViewerHomeFeedPage({
      isLoggedIn,
      localHistory: isLoggedIn ? undefined : getWatchHistory(),
      offset: 0,
      limit: firstPage,
      excludeIds,
      signal: controller.signal,
    })
      .then(async (result) => {
        const movies = await resolveMovies(result.movies, controller.signal);
        if (cancelled || token !== loadTokenRef.current) return;
        setGenreOptions(result.genres);
        versionRef.current = result.version;
        setPageMovies(movies);
        setPageOffset(cursorOf(result, result.movies.length));
        setHasMore(result.hasMore);
      })
      .catch(() => {
        if (cancelled) return;
        setPageMovies([]);
        setHasMore(false);
      })
      .finally(() => {
        if (!cancelled && token === loadTokenRef.current) setInitialLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDesktop, firstPage, isLoggedIn, movieId, ready]);

  const handleMore = () => {
    if (phase !== 'idle' || !hasMore || initialLoading || replacing) return;
    const token = ++loadTokenRef.current;
    const genre = selectedGenreRef.current;
    const controller = new AbortController();
    pageRequestRef.current = controller;
    setPhase('arc');
    fetchViewerHomeFeedPage({
      isLoggedIn,
      localHistory: isLoggedIn ? undefined : getWatchHistory(),
      offset: pageOffset,
      limit: nextPage,
      excludeIds,
      genre,
      version: versionRef.current,
      signal: controller.signal,
    })
      .then(async (result) => {
        const next = await resolveMovies(result.movies, controller.signal);
        if (token !== loadTokenRef.current) return;
        setGenreOptions(result.genres);
        setPageOffset((current) => cursorOf(result, current + result.movies.length));
        setHasMore(result.hasMore);
        if (!next.length) {
          setPhase('idle');
          return;
        }
        setPendingCount(next.length);
        setPhase('skeleton');
        window.clearTimeout(revealTimerRef.current);
        revealTimerRef.current = window.setTimeout(() => {
          if (token !== loadTokenRef.current) return;
          setPageMovies((current) => [...current, ...next]);
          setPendingCount(0);
          setPhase('idle');
          setMoreKey((key) => key + 1);
        }, SKELETON_REVEAL_MS);
      })
      .catch((error) => {
        if (token !== loadTokenRef.current || controller.signal.aborted) return;
        if (error.status === 409) {
          handleGenreSelect(genre, { pin: false, refresh: true });
          return;
        }
        setPhase('idle');
      });
  };

  const handleGenreSelect = (genre, { pin = true, refresh = false } = {}) => {
    if ((!refresh && genre === selectedGenreRef.current) || initialLoading || replacing) return;
    selectedGenreRef.current = genre;
    setSelectedGenre(genre);
    if (pin && !isDesktop) {
      const bar = headingBarRef.current;
      const sheet = bar?.closest('.movie-detail-sheet');
      if (bar && sheet) {
        const delta = bar.getBoundingClientRect().top - sheet.getBoundingClientRect().top;
        if (delta > 1) sheet.scrollTop += delta;
        filterPinnedRef.current = true;
        setShowGenreFilter(true);
      }
    }

    const token = ++loadTokenRef.current;
    pageRequestRef.current?.abort();
    const controller = new AbortController();
    pageRequestRef.current = controller;
    window.clearTimeout(revealTimerRef.current);
    setPhase('idle');
    setPendingCount(0);
    setPageOffset(0);
    setHasMore(false);
    setReplacing(true);
    fetchViewerHomeFeedPage({
      isLoggedIn,
      localHistory: isLoggedIn ? undefined : getWatchHistory(),
      offset: 0,
      limit: firstPage,
      excludeIds,
      genre,
      signal: controller.signal,
    })
      .then(async (result) => {
        const movies = await resolveMovies(result.movies, controller.signal);
        if (token !== loadTokenRef.current) return;
        setGenreOptions(result.genres);
        versionRef.current = result.version;
        setPageMovies(movies);
        setPageOffset(cursorOf(result, result.movies.length));
        setHasMore(result.hasMore);
      })
      .catch(() => {
        if (token !== loadTokenRef.current) return;
        setPageMovies([]);
        setPageOffset(0);
        setHasMore(false);
      })
      .finally(() => {
        if (token === loadTokenRef.current) setReplacing(false);
      });
  };

  const genresOfMovie = (movie) => {
    const value = movie?.filterGenre;
    if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
    if (value != null && String(value).trim()) return [String(value).trim()];
    return [];
  };

  const candidates = useMemo(
    () => pageMovies.filter((movie) => String(movie.id) !== String(movieId)),
    [pageMovies, movieId]
  );
  const visibleMovies = useMovieDetailRow('for-you', candidates);

  const visibleGenres = useMemo(() => {
    if (hasMore) return genreOptions;
    const present = new Set();
    for (const movie of pageMovies) {
      for (const name of genresOfMovie(movie)) present.add(name);
    }
    return genreOptions.filter((genre) => present.has(genre));
  }, [genreOptions, pageMovies, hasMore]);

  const waiting = !ready || initialLoading;

  useEffect(() => {
    if (waiting || replacing || hasMore) return;
    if (selectedGenreRef.current === 'all') return;
    if (visibleGenres.includes(selectedGenreRef.current)) return;
    handleGenreSelect('all', { pin: false });
  }, [waiting, replacing, hasMore, visibleGenres]);

  useEffect(() => {
    if (isDesktop) {
      filterPinnedRef.current = false;
      setShowGenreFilter(false);
      return undefined;
    }
    const bar = headingBarRef.current;
    const sheet = bar?.closest('.movie-detail-sheet');
    if (!bar || !sheet) return undefined;

    const onScroll = () => {
      const stuck = bar.getBoundingClientRect().top <= sheet.getBoundingClientRect().top + 1;
      if (stuck === filterPinnedRef.current) return;
      filterPinnedRef.current = stuck;
      setShowGenreFilter(stuck);
    };

    onScroll();
    sheet.addEventListener('scroll', onScroll, { passive: true });
    return () => sheet.removeEventListener('scroll', onScroll);
  }, [isDesktop, waiting, pageMovies.length]);

  const showMoreButton = !waiting && !replacing && phase === 'idle' && hasMore;
  const showArc = phase === 'arc';
  const showListShadow = hasMore || phase !== 'idle';

  if (!waiting && !replacing && selectedGenre === 'all' && visibleMovies.length === 0 && pendingCount === 0 && !hasMore) {
    return null;
  }

  return (
    <aside className="movie-detail-for-you" aria-busy={waiting || phase !== 'idle' || undefined}>
      <div className="movie-detail-for-you-sticky">
        {waiting ? (
          <SkeletonLoader variant="movies-title" className="movie-detail-for-you-heading-skeleton" />
        ) : (
          <div
            ref={headingBarRef}
            className={`movie-detail-for-you-heading-bar${showGenreFilter ? ' is-filter' : ''}`}
          >
            <h2 className="movie-detail-for-you-heading">
              <span className="movie-detail-for-you-heading-text">
                {t('movies.forYou', 'Siz uchun tavsiyalar')}
              </span>
              {selectedGenre !== 'all' ? (
                <button
                  type="button"
                  className="movie-detail-for-you-heading-reset"
                  aria-label={t('movies.filterAll', 'Hammasi')}
                  onClick={() => handleGenreSelect('all', { pin: false })}
                >
                  <svg viewBox="4 4 16 16" aria-hidden="true">
                    <path
                      fill="currentColor"
                      d="M17.65 6.35A7.95 7.95 0 0 0 12 4a8 8 0 1 0 7.75 10h-2.1A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"
                    />
                  </svg>
                </button>
              ) : null}
            </h2>
            <div className="movie-detail-for-you-heading-filter" aria-hidden={!showGenreFilter}>
              <ScrollTouch className="movie-detail-for-you-filter">
                <button
                  type="button"
                  className={`movie-detail-for-you-filter-chip${selectedGenre === 'all' ? ' is-active' : ''}`}
                  onClick={() => handleGenreSelect('all')}
                >
                  {t('movies.filterAll', 'Hammasi')}
                </button>
                {visibleGenres.map((genre) => (
                  <button
                    key={genre}
                    type="button"
                    className={`movie-detail-for-you-filter-chip${selectedGenre === genre ? ' is-active' : ''}`}
                    onClick={() => handleGenreSelect(genre)}
                  >
                    {genre}
                  </button>
                ))}
              </ScrollTouch>
            </div>
          </div>
        )}
        <div className={`movie-detail-for-you-list${showListShadow ? ' movie-detail-for-you-list--more' : ''}`}>
          {waiting || replacing
            ? Array.from({ length: firstPage }, (_, index) => (
                <MovieDetailForYouCardSkeleton key={`movie-detail-for-you-skeleton-${index}`} />
              ))
            : visibleMovies.map((movie) => (
                <MovieDetailForYouCard
                  key={movie.id}
                  movie={movie}
                  contentLang={contentLang}
                />
              ))}
          {phase === 'skeleton'
            ? Array.from({ length: pendingCount }, (_, index) => (
                <MovieDetailForYouCardSkeleton key={`movie-detail-for-you-more-skeleton-${index}`} />
              ))
            : null}
        </div>
        {showArc || showMoreButton || phase === 'skeleton' ? (
          <div className="movie-detail-for-you-more-wrap">
            {showArc ? (
              <SemicircleLoader />
            ) : (
              <button
                key={moreKey}
                type="button"
                className="show-more-btn movie-detail-for-you-more"
                onClick={handleMore}
              >
                {t('movies.more', "Ko'proq")}
              </button>
            )}
          </div>
        ) : null}
      </div>
    </aside>
  );
};

export default MovieDetailForYou;
