import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useLocation, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getTopRatedMovies } from '../components/TopRatedContent/TopRatedContent';
import { useMoviesApi } from '../context/MoviesApiContext';
import { useAppSelector } from '../store/hooks';
import { selectIsLoggedIn, selectAuthReady, selectProfile } from '../store/slices/userSlice';
import {
  fetchViewerCategoryRecommendations,
  resolveRecommendationCategoryKey,
} from '../api/recommendationsApi';
import { fetchAllStudios } from '../api/studiosApi';
import { getWatchHistory } from '../utils/localStorage/guestHistory/movieGuestHistory';
import { GUEST_MOVIE_HISTORY_CHANGED } from '../utils/localStorage/guestHistory/events';
import Filters from '../components/Filters';
import Movies from '../components/Movies/Movies';
import { getStudioById, movieMatchesStudio } from '../components/MovieStudio';
import { getLocalizedText } from '../utils/utils';
import { useForYouFeed } from '../hooks/useForYouFeed';
import { useMostWatchedMovies } from '../hooks/useMostWatchedMovies';
import { useSimilarMovies } from '../hooks/useSimilarMovies';
import { useVisibleScreen } from '../paged-list/useVisibleCount';
import { measureVisibleGridEnd } from '../paged-list/visibleCount';
import { useLoadMoreTrigger } from '../paged-list/useLoadMoreTrigger';
import { isPagedMovieCategory } from '../paged-list/movieCategories';
import './RecommendedPage.css';

const getRatingFilter = (movie, selectedRatingType, selectedRating) => {
  if (selectedRating === null) return true;
  // Anonslar VL (rating) filteriga aralashmaydi - VL tanlanganda anonslar chiqmaydi, boshqa reytinglarda qatnashadi
  if (selectedRatingType === 'rating' && movie.category === 'anonslar') return false;
  const val = movie[selectedRatingType];
  return val != null && val !== '' && val !== 'none' && (val == selectedRating || Number(val) === Number(selectedRating));
};

const matchesFilterCategory = (movieCategory, filterCategory) => {
  if (filterCategory == null) return false;
  const values = Array.isArray(filterCategory) ? filterCategory : [filterCategory];
  return values.some((value) => String(movieCategory) === String(value));
};

const filterMoviesByNavCategory = (movies, categoryConfig) => {
  if (!categoryConfig) return movies;
  return movies.filter((movie) => matchesFilterCategory(movie.category, categoryConfig.filterCategory));
};

const RecommendedPage = () => {
  const { t, i18n } = useTranslation();
  const { categoryId, movieId, studioId } = useParams();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const genreFromUrl = searchParams.get('genre');
  const isStudioPage = Boolean(studioId);
  const studiosQuery = useQuery({
    queryKey: ['studios'],
    queryFn: fetchAllStudios,
    staleTime: 5 * 60_000,
    retry: 1,
    enabled: isStudioPage,
  });
  const studioConfig = isStudioPage
    ? getStudioById(studiosQuery.data, studioId)
    : null;
  const { allMovies, allGenres, getCategoryById, moviesLoading, sections } = useMoviesApi();
  const authReady = useAppSelector(selectAuthReady);
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const profile = useAppSelector(selectProfile);
  const isSimilarMoviesPage = location.pathname.startsWith('/similar-movies/');
  const { movies: similarApiMovies, isLoading: similarLoading } = useSimilarMovies({
    movieId,
    enabled: isSimilarMoviesPage && movieId != null && movieId !== '',
    limit: 100,
  });


  const getGenresFromUrl = useCallback((g) => {
    if (!g) return [];
    const genreConfig = allGenres.find(
      (c) => c.filterGenre === g || (Array.isArray(c.filterGenre) && c.filterGenre.includes(g))
    );
    if (genreConfig) {
      return Array.isArray(genreConfig.filterGenre) ? [...genreConfig.filterGenre] : [genreConfig.filterGenre];
    }
    return [g];
  }, [allGenres]);

  const [selectedRatingType, setSelectedRatingType] = useState('rating');
  const [selectedRating, setSelectedRating] = useState(null);
  const [selectedCountry, setSelectedCountry] = useState(null);
  const [selectedGenres, setSelectedGenres] = useState([]);
  const [selectedAge, setSelectedAge] = useState(null);
  const [personalizedMovies, setPersonalizedMovies] = useState(null);
  // true by default — authReady oldin katalog flash yo‘q
  const [recommendationsLoading, setRecommendationsLoading] = useState(true);
  const [guestHistoryEpoch, setGuestHistoryEpoch] = useState(0);

  useEffect(() => {
    const onHistory = () => setGuestHistoryEpoch((n) => n + 1);
    window.addEventListener(GUEST_MOVIE_HISTORY_CHANGED, onHistory);
    return () => window.removeEventListener(GUEST_MOVIE_HISTORY_CHANGED, onHistory);
  }, []);

  useEffect(() => {
    if (genreFromUrl) {
      setSelectedGenres(getGenresFromUrl(genreFromUrl));
    }
  }, [genreFromUrl, getGenresFromUrl]);

  const isForYouPage = location.pathname === '/recommended';
  const isPlainForYou = isForYouPage && !genreFromUrl;
  const pagedCategory = categoryId === 'topRated' || isPagedMovieCategory(categoryId) ? categoryId : undefined;
  const isPaged = isPlainForYou || Boolean(pagedCategory);
  const categoryFilters = pagedCategory && (selectedRating !== null || selectedCountry !== null || selectedGenres.length || selectedAge !== null)
    ? { ratingType: selectedRatingType, rating: selectedRating, country: selectedCountry, genres: selectedGenres, age: selectedAge }
    : undefined;
  const isTrendingPage = location.pathname === '/recommended/hozir-trendda';
  const gridRef = useRef(null);
  const itemRef = useRef(null);
  const screenCount = useVisibleScreen(gridRef, itemRef, isPaged);
  const screenRef = useRef(0);
  const requestedSlots = useRef(0);
  screenRef.current = screenCount;
  const getLimit = useCallback(() => (isPaged ? screenRef.current : 0), [isPaged]);
  const {
    items: forYouItems,
    hasMore: forYouHasMore,
    isLoading: forYouLoading,
    isFetchingNextPage: forYouFetching,
    fetchNextPage: fetchForYouNext,
    error: forYouError,
    refresh: refreshForYou,
  } = useForYouFeed({
    enabled: isPaged,
    getLimit,
    category: pagedCategory,
    filters: categoryFilters,
    preserveOrder: pagedCategory
      ? !categoryFilters && location.state?.continueCategory === pagedCategory
      : location.state?.continueForYou === true,
  });
  const { movies: trendingRows, loading: trendingLoading } = useMostWatchedMovies({
    enabled: isTrendingPage,
  });

  // Genre filter bo'lsa (URL ?genre=) - barcha kinolardan qidirish (allMovies)
  const useAllMoviesForGenre = genreFromUrl && selectedGenres.length > 0;

  // Categories bar (/category/romantika va h.k.) - DB categories.filterCategory
  const navCategory = categoryId ? getCategoryById(categoryId) : null;
  const isNavCategory = Boolean(navCategory);

  const trendingMovies = useMemo(() => {
    if (!isTrendingPage) return [];
    const byId = new Map(allMovies.map((movie) => [String(movie.id), movie]));
    return (trendingRows || [])
      .map((row) => byId.get(String(row.movieId)))
      .filter(Boolean);
  }, [allMovies, isTrendingPage, trendingRows]);

  const localCategoryMovies = useMemo(() => {
    // Similar — faqat server cache API (front filter yo'q)
    if (isSimilarMoviesPage) return similarApiMovies;
    if (isTrendingPage) return trendingMovies;
    if (isStudioPage) {
      return allMovies.filter((movie) =>
        movieMatchesStudio(movie, studioId, studioConfig)
      );
    }
    if (genreFromUrl || useAllMoviesForGenre) return allMovies;
    if (categoryId === 'topRated') return getTopRatedMovies(allMovies);
    if (isNavCategory) return filterMoviesByNavCategory(allMovies, navCategory);
    if (categoryId) {
      return allMovies.filter(
        (movie) =>
          movie.typeCategory?.includes(categoryId) ||
          movie.category === categoryId ||
          movie.categoryName === categoryId
      );
    }
    return allMovies;
  }, [
    allMovies,
    categoryId,
    genreFromUrl,
    isNavCategory,
    isSimilarMoviesPage,
    isStudioPage,
    isTrendingPage,
    navCategory,
    similarApiMovies,
    studioConfig,
    studioId,
    trendingMovies,
    useAllMoviesForGenre,
  ]);

  const sectionCategoryNames = useMemo(
    () =>
      (Array.isArray(sections) ? sections : [])
        .map((section) => section?.categoryName)
        .filter((name) => typeof name === 'string' && name.trim()),
    [sections]
  );

  const recommendationCategoryKey = useMemo(
    () =>
      pagedCategory ? null : resolveRecommendationCategoryKey({
        pathname: location.pathname,
        categoryId,
        sectionCategoryNames,
      }),
    [categoryId, location.pathname, sectionCategoryNames, pagedCategory]
  );

  useEffect(() => {
    let cancelled = false;

    // Nav chip / similar — personalized API yo‘q
    if (!recommendationCategoryKey) {
      setPersonalizedMovies(null);
      setRecommendationsLoading(false);
      return undefined;
    }

    // authReady / movies / login profile — katalog flash emas
    if (!authReady || moviesLoading || (isLoggedIn && !profile?.id)) {
      setPersonalizedMovies(null);
      setRecommendationsLoading(true);
      return undefined;
    }

    // Kategoriya almashganda eski ro‘yxatni darhol tozalash
    setPersonalizedMovies(null);
    setRecommendationsLoading(true);
    fetchViewerCategoryRecommendations({
      isLoggedIn,
      category: recommendationCategoryKey,
      limit: 120,
      localHistory: isLoggedIn ? undefined : getWatchHistory(),
    })
      .then((result) => {
        if (cancelled) return;
        const movies = Array.isArray(result.movies) ? result.movies : [];
        setPersonalizedMovies(movies.length ? movies : null);
      })
      .catch(() => {
        if (!cancelled) setPersonalizedMovies(null);
      })
      .finally(() => {
        if (!cancelled) setRecommendationsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    authReady,
    isLoggedIn,
    profile?.id,
    recommendationCategoryKey,
    moviesLoading,
    guestHistoryEpoch,
  ]);

  // Fetch davomida / authReady oldin — eski personalized yo‘q, katalog flash yo‘q
  const showRecLoading =
    Boolean(recommendationCategoryKey) && recommendationsLoading;

  const categoryFiltered =
    personalizedMovies && personalizedMovies.length > 0
      ? personalizedMovies
      : showRecLoading
        ? []
        : localCategoryMovies;

  // VL faqat anonslar sahifasida yashiriladi; aralash kontentda VL ko'rinadi, lekin anonslar VL filteriga kirmaydi
  const hideVlFilter = categoryId === 'anonslar';

  useEffect(() => {
    if (hideVlFilter && selectedRatingType === 'rating') {
      setSelectedRatingType('ratingImdb');
      setSelectedRating(null);
    }
  }, [hideVlFilter]);

  let filteredMovies = categoryFiltered;
  if (!isPlainForYou && selectedRating !== null) {
    filteredMovies = filteredMovies.filter(movie =>
      getRatingFilter(movie, selectedRatingType, selectedRating)
    );
  }
  if (!isPlainForYou && selectedCountry !== null) {
    filteredMovies = filteredMovies.filter(movie => movie.filterCountry === selectedCountry);
  }
  if (!isPlainForYou && selectedGenres.length > 0) {
    filteredMovies = filteredMovies.filter(movie =>
      (movie.filterGenre || []).some(g => selectedGenres.includes(g))
    );
  }
  if (!isPlainForYou && selectedAge !== null) {
    filteredMovies = filteredMovies.filter(movie => movie.ageRestriction === selectedAge);
  }

  const measuring = screenCount === 0;
  const forYouWaiting = !forYouError && forYouItems.length === 0 && (measuring || forYouLoading);
  const forYouSkeletonCount = measuring ? 1 : screenCount;
  const loadForYouMore = useCallback(() => {
    const end = measureVisibleGridEnd(gridRef.current, itemRef.current, forYouItems.length, window.innerHeight);
    const limit = Math.min(screenRef.current, Math.max(1, end - forYouItems.length));
    if (limit > 0) {
      requestedSlots.current = limit;
      fetchForYouNext(limit);
    }
  }, [fetchForYouNext, forYouItems.length]);
  const { sentinelRef } = useLoadMoreTrigger({
    rootMargin: '0px',
    watch: forYouItems.length,
    enabled: isPaged && forYouHasMore && !forYouError && !forYouFetching && !forYouWaiting && screenCount > 0,
    onLoadMore: loadForYouMore,
  });

  const listLoading = isSimilarMoviesPage
    ? similarLoading
    : isTrendingPage
      ? moviesLoading || trendingLoading
      : isPlainForYou
        ? false
        : moviesLoading || recommendationsLoading;

  return (
    <div className="recommended-page">
      {isPaged && forYouError && (
        <div role="alert">
          {forYouError.status === 409 ? t('movies.recommendationsChanged', 'Tavsiyalar yangilandi.') : t('trailerFeed.error', 'Tavsiyalarni yuklab bo‘lmadi.')}
          {' '}<button type="button" onClick={refreshForYou}>{t('trailerFeed.refresh', 'Yangilash')}</button>
        </div>
      )}
      <Filters
        movies={categoryFiltered}
        hideVlFilter={hideVlFilter}
        selectedRatingType={selectedRatingType}
        selectedRating={selectedRating}
        onRatingTypeSelect={setSelectedRatingType}
        onRatingSelect={setSelectedRating}
        selectedCountry={selectedCountry}
        onCountrySelect={setSelectedCountry}
        selectedGenres={selectedGenres}
        onGenreSelect={setSelectedGenres}
        selectedAge={selectedAge}
        onAgeSelect={setSelectedAge}
        isLoading={isPaged ? moviesLoading : listLoading}
      />
      {isPaged ? (
        <Movies
          sectionType="all"
          limit={forYouWaiting ? forYouSkeletonCount : null}
          filteredMovies={forYouItems}
          hideHeader
          isLoading={forYouWaiting}
          gridRef={gridRef}
          itemRef={itemRef}
          tailCount={forYouFetching ? requestedSlots.current : 0}
          endRef={sentinelRef}
        />
      ) : (
        <Movies
          sectionType="all"
          limit={null}
          filteredMovies={filteredMovies}
          hideHeader={!isTrendingPage && !isStudioPage}
          headerTitle={
            isStudioPage
              ? (getLocalizedText(studioConfig?.title, i18n.language || 'uz') || studioId)
              : isTrendingPage
                ? t('movies.hozirTrendda', 'Hozir trendda')
                : undefined
          }
          isLoading={listLoading}
        />
      )}
    </div>
  );
};

export default RecommendedPage;
