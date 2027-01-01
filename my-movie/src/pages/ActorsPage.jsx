import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useActorsApi } from '../context/ActorsApiContext';
import { fetchActorById, fetchActorContentSummary, fetchActorContentWindow } from '../api/actorsApi';
import { useSectionInView } from '../paged-list/useSectionInView';
import { usePagedList } from '../paged-list/usePagedList';
import { useVisibleCount } from '../paged-list/useVisibleCount';
import { useLoadMoreTrigger } from '../paged-list/useLoadMoreTrigger';
import { useContentLanguage } from '../context/ContentLanguageContext';
import Movies from '../components/Movies/Movies';
import FollowingButton from '../Music/FollowingButton/FollowingButton';
import ActorAwardsSection, {
  ActorAwardsSectionSkeleton,
} from '../components/ActorAwardsSection/ActorAwardsSection';
import SimilarActors, { SimilarActorsSkeleton } from '../components/SimilarActors/SimilarActors';
import ActorTopRatedKinolar, {
  ActorTopRatedKinolarSkeleton,
} from '../components/ActorTopRatedKinolar/ActorTopRatedKinolar';
import Filters from '../components/Filters';
import SkeletonLoader from '../components/SkeletonLoader/SkeletonLoader';
import { useImageReady } from '../utils/useImageReady';
import { formatCount } from '../utils/utils';
import './ActorsPage.css';

const getRatingFilter = (movie, selectedRatingType, selectedRating) => {
  if (selectedRating === null) return true;
  const val = movie[selectedRatingType];
  return val != null && val !== '' && val !== 'none' && (val == selectedRating || Number(val) === Number(selectedRating));
};

/** Refresh / birinchi yuklash — profile bloklari yo‘qolmasin, px real bilan bir xil */
const ActorsPageProfileSkeleton = () => (
  <div className="actors-page actors-page--skeleton" aria-busy="true">
    <div className="actors-page-header">
      <div className="actors-page-profile actors-page-profile--has-bg actors-page-profile--skeleton">
        <div className="actors-page-hero-row">
          <div className="actors-page-image actors-page-image--skeleton">
            <SkeletonLoader
              variant="actors-page-image"
              className="actors-page-image-skeleton"
            />
          </div>
          <div className="actors-page-info">
            <div className="actors-page-name actors-page-name--skeleton">
              <SkeletonLoader
                variant="actors-page-name"
                className="actors-page-name-skeleton"
              />
            </div>
            <div className="actors-page-subscribe">
              <div className="actors-page-stat-item actors-page-movies-title actors-page-movies-title--skeleton" aria-hidden="true">
                <SkeletonLoader
                  variant="actors-page-movies-title"
                  className="actors-page-movies-title-skeleton"
                />
              </div>
              <span className="actors-page-stat-divider" aria-hidden="true" />
              <div className="actors-page-stat-item actors-page-subscribers-count actors-page-subscribers-count--skeleton" aria-hidden="true">
                <SkeletonLoader
                  variant="actors-page-subscribers-count"
                  className="actors-page-subscribers-count-skeleton"
                />
              </div>
              <div className="actors-page-follow-btn actors-page-follow-btn--desktop">
                <span className="following-btn following-btn--skeleton" aria-hidden="true">
                  <SkeletonLoader
                    variant="actors-page-following-btn"
                    className="actors-page-following-btn-skeleton"
                  />
                </span>
              </div>
            </div>
          </div>
        </div>
        <div className="actors-page-follow-btn actors-page-follow-btn--mobile">
          <span className="following-btn following-btn--skeleton" aria-hidden="true">
            <SkeletonLoader
              variant="actors-page-following-btn"
              className="actors-page-following-btn-skeleton"
            />
          </span>
        </div>
      </div>
    </div>

      <div className="actors-page-extras-wrap actors-page-extras-wrap--skeleton" aria-hidden="true">
        <ActorAwardsSectionSkeleton />
        <SimilarActorsSkeleton />
        <ActorTopRatedKinolarSkeleton />
      </div>

      <div className="actors-page-movies actors-page-movies--skeleton" aria-hidden="true">
        <Filters isLoading />
        <Movies
          sectionType="all"
          limit={null}
          filteredMovies={[]}
          hideHeader
          isLoading
          showHorizontalScroll
        />
      </div>
  </div>
);

const ACTOR_SECTION_LIMIT = 24;

function useActorLazySection({
  actorId,
  kind,
  hasContent,
  summaryPending,
  sectionRef,
  limit = ACTOR_SECTION_LIMIT,
  getLimit,
  readyToFetch = true,
}) {
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  const enabled = Boolean(actorId && hasContent && visible && readyToFetch);
  const list = usePagedList({
    queryKey: ['actor-content', String(actorId || ''), kind],
    enabled,
    getLimit: getLimit || (() => limit),
    fetchPage: ({ offset, limit: pageLimit, signal }) =>
      fetchActorContentWindow(actorId, {
        kind,
        offset,
        limit: pageLimit ?? limit,
        signal,
      }),
  });
  const showSkeleton =
    (summaryPending || (hasContent && (list.isLoading || !list.hasLoaded || !visible || !readyToFetch))) &&
    list.items.length === 0 &&
    !list.error;
  return { ...list, visible, showSkeleton };
}

const ActorsPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const { contentLang } = useContentLanguage();
  const { getActorById, actorPageSectionLabels } = useActorsApi();
  const similarSectionRef = useRef(null);
  const topRatedSectionRef = useRef(null);
  const moviesSectionRef = useRef(null);
  const moviesGridRef = useRef(null);
  const moviesItemRef = useRef(null);
  const moviesColCount = useVisibleCount(moviesGridRef, moviesItemRef, String(id || ''));
  const getMoviesLimit = useCallback(
    () => Math.min(40, Math.max(1, moviesColCount)),
    [moviesColCount]
  );
  const [selectedRatingType, setSelectedRatingType] = useState('rating');
  const [selectedRating, setSelectedRating] = useState(null);
  const [selectedCountry, setSelectedCountry] = useState(null);
  const [selectedGenres, setSelectedGenres] = useState([]);
  const [selectedAge, setSelectedAge] = useState(null);
  const [displaySubscribers, setDisplaySubscribers] = useState(0);

  const actorDetailQuery = useQuery({
    queryKey: ['actor-detail', String(id || '')],
    queryFn: ({ signal }) => fetchActorById(id, signal),
    enabled: Boolean(id),
    initialData: () => getActorById(id) || undefined,
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const actorSummaryQuery = useQuery({
    queryKey: ['actor-content-summary', String(id || '')],
    queryFn: ({ signal }) => fetchActorContentSummary(id, signal),
    enabled: Boolean(id),
    staleTime: 2 * 60_000,
    retry: 1,
  });

  const actor = actorDetailQuery.data || getActorById(id);
  const actorsLoading = actorDetailQuery.isPending && !actor;
  const summary = actorSummaryQuery.data || {
    hasSimilarActors: false,
    hasTopRatedMovies: false,
    hasMovies: false,
    totalMovies: 0,
  };
  const summaryPending = actorSummaryQuery.isPending;

  const similarSection = useActorLazySection({
    actorId: id,
    kind: 'similar',
    hasContent: Boolean(summary.hasSimilarActors),
    summaryPending,
    sectionRef: similarSectionRef,
    limit: 12,
  });
  const topRatedSection = useActorLazySection({
    actorId: id,
    kind: 'topRated',
    hasContent: Boolean(summary.hasTopRatedMovies),
    summaryPending,
    sectionRef: topRatedSectionRef,
    limit: 12,
  });
  const moviesSection = useActorLazySection({
    actorId: id,
    kind: 'movies',
    hasContent: Boolean(summary.hasMovies),
    summaryPending,
    sectionRef: moviesSectionRef,
    getLimit: getMoviesLimit,
    readyToFetch: moviesColCount > 0,
  });
  const { notifyNearEnd: notifyMoviesNearEnd } = useLoadMoreTrigger({
    enabled:
      moviesSection.visible &&
      moviesSection.hasMore &&
      !moviesSection.error &&
      !moviesSection.isFetchingNextPage &&
      !moviesSection.showSkeleton,
    onLoadMore: (slots) => moviesSection.fetchNextPage(Math.min(40, Math.max(1, slots))),
  });
  const profileImgSrc = actor?.image || '';
  const profileImg = useImageReady(profileImgSrc);
  const showProfileImgSkeleton = Boolean(actor) && profileImg.showSkeleton;

  useEffect(() => {
    setDisplaySubscribers(actor?.subscribers ?? 0);
  }, [actor?.id, actor?.subscribers]);

  const handleActorSubscribeChange = useCallback((isSubscribed) => {
    setDisplaySubscribers((actor?.subscribers ?? 0) + (isSubscribed ? 1 : 0));
  }, [actor?.id, actor?.subscribers]);

  useEffect(() => {
    setSelectedRatingType('rating');
    setSelectedRating(null);
    setSelectedCountry(null);
    setSelectedGenres([]);
    setSelectedAge(null);
  }, [id]);

  const actorMovies = moviesSection.items;
  const moviesLoading = moviesSection.showSkeleton;
  const totalMovieCount = summaryPending ? actorMovies.length : (summary.totalMovies ?? actorMovies.length);

  const filteredActorMovies = useMemo(() => {
    let list = actorMovies;
    if (selectedRating !== null) {
      list = list.filter((movie) => getRatingFilter(movie, selectedRatingType, selectedRating));
    }
    if (selectedCountry !== null) {
      list = list.filter((movie) => movie.filterCountry === selectedCountry);
    }
    if (selectedGenres.length > 0) {
      list = list.filter((movie) =>
        (movie.filterGenre || []).some((g) => selectedGenres.includes(g))
      );
    }
    if (selectedAge !== null) {
      list = list.filter((movie) => movie.ageRestriction === selectedAge);
    }
    return list;
  }, [actorMovies, selectedRating, selectedRatingType, selectedCountry, selectedGenres, selectedAge]);

  if (!actor) {
    if (actorsLoading) {
      return <ActorsPageProfileSkeleton />;
    }
    return (
      <div className="actors-page actors-page-error">
        <h2>{i18n.language === 'uz' ? 'Aktyor topilmadi' : 'Актер не найден'}</h2>
        <button onClick={() => navigate(-1)}>
          {i18n.language === 'uz' ? 'Orqaga' : 'Назад'}
        </button>
      </div>
    );
  }

  const actorName = actor.name[contentLang] || actor.name.uz || actor.name.ru;

  return (
    <div className="actors-page">
      <div className="actors-page-header">
        <div
          className={`actors-page-profile${actor.backgroundImg ? ' actors-page-profile--has-bg' : ''}`}
          style={
            actor.backgroundImg
              ? {
                  backgroundImage: `url(${actor.backgroundImg})`,
                }
              : undefined
          }
        >
          <div className="actors-page-mobile-top-actions">
            <button
              type="button"
              className="actors-page-mobile-action-btn"
              onClick={() => navigate(-1)}
              aria-label={i18n.language === 'uz' ? 'Orqaga' : 'Назад'}
            >
              <i className="fa-solid fa-angle-left" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="actors-page-mobile-action-btn"
              aria-label={i18n.language === 'uz' ? 'Menyu' : 'Меню'}
            >
              <i className="fa-solid fa-ellipsis-vertical" aria-hidden="true" />
            </button>
          </div>
          <div className="actors-page-hero-row">
            <div
              className={`actors-page-image${
                showProfileImgSkeleton ? ' actors-page-image--loading' : ''
              }`}
            >
              {showProfileImgSkeleton && (
                <SkeletonLoader
                  variant="actors-page-image"
                  className="actors-page-image-skeleton"
                />
              )}
              {profileImgSrc ? (
                <img
                  ref={profileImg.imgRef}
                  src={profileImgSrc}
                  alt={actorName}
                  className={
                    showProfileImgSkeleton ? 'actors-page-image-img--loading' : undefined
                  }
                  onLoad={profileImg.onLoad}
                  onError={profileImg.onError}
                />
              ) : null}
            </div>
            <div className="actors-page-info">
              <h1 className="actors-page-name">
                {actorName}
                <img src="/img/galichka2.png" alt="" className="actors-page-name-verified" />
              </h1>
              <div className="actors-page-subscribe">
                <div className="actors-page-stat-item actors-page-movies-title">
                  <span className="actors-page-stat-num">{totalMovieCount}</span>
                  <span className="actors-page-stat-label">
                    {i18n.language === 'uz' ? 'Video' : 'Видео'}
                  </span>
                </div>
                <span className="actors-page-stat-divider" aria-hidden="true" />
                <div className="actors-page-stat-item actors-page-subscribers-count">
                  <span className="actors-page-stat-num">{formatCount(displaySubscribers)}</span>
                  <span className="actors-page-stat-label">
                    {i18n.language === 'uz' ? 'Obunachi' : 'Подписчики'}
                  </span>
                </div>
                <div className="actors-page-follow-btn actors-page-follow-btn--desktop">
                  <FollowingButton
                    artistId={actor.id}
                    entityType="actor"
                    onSubscribeChange={handleActorSubscribeChange}
                  />
                </div>
              </div>
            </div>
          </div>
          <div className="actors-page-follow-btn actors-page-follow-btn--mobile">
            <FollowingButton
              artistId={actor.id}
              entityType="actor"
              onSubscribeChange={handleActorSubscribeChange}
            />
          </div>
        </div>
      </div>

      {actor && (
        <div className="actors-page-extras-wrap">
          <ActorAwardsSection
            awards={actor.awards}
            title={
              actorPageSectionLabels?.awards?.[contentLang] ||
              actorPageSectionLabels?.awards?.uz ||
              ''
            }
          />
          {(similarSection.showSkeleton || similarSection.items.length > 0) && (
            <SimilarActors
              sectionRef={similarSectionRef}
              currentActorId={actor.id}
              actorsGenre={actor.actorsGenre}
              items={similarSection.items}
              isLoading={similarSection.showSkeleton}
            />
          )}
          {(topRatedSection.showSkeleton || topRatedSection.items.length > 0) && (
            <ActorTopRatedKinolar
              sectionRef={topRatedSectionRef}
              actorId={actor.id}
              items={topRatedSection.items}
              isLoading={topRatedSection.showSkeleton}
            />
          )}
        </div>
      )}

      <div ref={moviesSectionRef} className="actors-page-movies">
        {(moviesLoading || actorMovies.length > 0) && (
          <>
            <Filters
              movies={actorMovies}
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
              isLoading={moviesLoading}
            />
            <Movies
              sectionType="all"
              limit={moviesLoading ? Math.max(1, moviesColCount || 1) : null}
              filteredMovies={filteredActorMovies}
              hideHeader
              isLoading={moviesLoading}
              showHorizontalScroll
              gridRef={moviesGridRef}
              itemRef={moviesItemRef}
              tailCount={moviesSection.hasMore && !moviesSection.error ? 2 : 0}
              onVisibleSlots={notifyMoviesNearEnd}
              scrollKey={String(id || '')}
            />
          </>
        )}
      </div>
    </div>
  );
};

export default ActorsPage;
