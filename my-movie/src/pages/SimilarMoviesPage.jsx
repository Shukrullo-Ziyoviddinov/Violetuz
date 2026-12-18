import React, { useId, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { fetchSimilarMovieFilters } from '../api/movieSimilarApi';
import { fetchHomeMovieCards } from '../api/moviesApi';
import { usePagedList } from '../paged-list/usePagedList';
import { useVisibleScreen } from '../paged-list/useVisibleCount';
import { measureVisibleGridEnd } from '../paged-list/visibleCount';
import { useLoadMoreTrigger } from '../paged-list/useLoadMoreTrigger';
import Filters from '../components/Filters';
import Movies from '../components/Movies/Movies';
import './RecommendedPage.css';

export default function SimilarMoviesPage() {
  const { movieId } = useParams();
  const visitId = useId();
  const { t } = useTranslation();
  const [ratingType, setRatingType] = useState('rating');
  const [rating, setRating] = useState(null);
  const [country, setCountry] = useState(null);
  const [genres, setGenres] = useState([]);
  const [age, setAge] = useState(null);
  const metadata = useQuery({
    queryKey: ['similar-movie-filters', movieId, visitId],
    queryFn: ({ signal }) => fetchSimilarMovieFilters(movieId, signal),
    staleTime: Infinity,
  });
  const ids = useMemo(() => (metadata.data ?? []).filter((movie) =>
    (rating === null || (
      !(ratingType === 'rating' && movie.category === 'anonslar') &&
      movie[ratingType] != null && movie[ratingType] !== '' &&
      movie[ratingType] !== 'none' && Number(movie[ratingType]) === Number(rating)
    )) &&
    (country === null || movie.filterCountry === country) &&
    (!genres.length || (movie.filterGenre || []).some((genre) => genres.includes(genre))) &&
    (age === null || movie.ageRestriction === age)
  ).map(({ id }) => id), [metadata.data, ratingType, rating, country, genres, age]);

  const gridRef = useRef(null);
  const itemRef = useRef(null);
  const requestedSlots = useRef(0);
  const count = useVisibleScreen(gridRef, itemRef, true);
  const page = usePagedList({
    queryKey: ['similar-movie-grid', movieId, visitId, ids],
    enabled: metadata.isSuccess && ids.length > 0 && count > 0,
    getLimit: () => Math.min(count, 50),
    staleTime: Infinity,
    fetchPage: async ({ offset, limit, signal }) => {
      const window = ids.slice(offset, offset + Math.min(limit, 50));
      const cards = window.length ? await fetchHomeMovieCards({ ids: window, signal }) : [];
      const byId = new Map(cards.map((card) => [String(card.id), card]));
      const nextOffset = offset + window.length;
      return {
        items: window.map((id) => byId.get(String(id))).filter(Boolean),
        nextOffset,
        hasMore: nextOffset < ids.length,
      };
    },
  });
  const waiting = !metadata.error && !page.error && (metadata.isPending ||
    (ids.length > 0 && (!count || !page.hasLoaded)));
  const { sentinelRef } = useLoadMoreTrigger({
    rootMargin: '0px',
    watch: page.items.length,
    enabled: page.hasMore && !page.error && !page.isFetchingNextPage && !waiting && count > 0,
    onLoadMore: () => {
      const end = gridRef.current && itemRef.current
        ? measureVisibleGridEnd(gridRef.current, itemRef.current, page.items.length, window.innerHeight)
        : page.items.length + count;
      requestedSlots.current = Math.min(count, 50, Math.max(1, end - page.items.length));
      page.fetchNextPage(requestedSlots.current);
    },
  });

  return (
    <div className="recommended-page">
      {(metadata.error || page.error) && (
        <div role="alert">
          <button type="button" onClick={() => metadata.error ? metadata.refetch() : page.refresh()}>
            {t('trailerFeed.refresh', 'Yangilash')}
          </button>
        </div>
      )}
      <Filters
        movies={metadata.data ?? []}
        selectedRatingType={ratingType}
        selectedRating={rating}
        onRatingTypeSelect={setRatingType}
        onRatingSelect={setRating}
        selectedCountry={country}
        onCountrySelect={setCountry}
        selectedGenres={genres}
        onGenreSelect={setGenres}
        selectedAge={age}
        onAgeSelect={setAge}
        isLoading={metadata.isPending}
      />
      <Movies sectionType="all" limit={waiting ? count || 1 : null}
        filteredMovies={page.items} hideHeader isLoading={waiting}
        gridRef={gridRef} itemRef={itemRef} endRef={sentinelRef}
        tailCount={page.isFetchingNextPage ? requestedSlots.current : 0}
      />
    </div>
  );
}
