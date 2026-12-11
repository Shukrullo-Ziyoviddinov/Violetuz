import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import HorizontalScroll from '../HorizontalScroll/HorizontalScroll';
import { useActorsApi } from '../../context/ActorsApiContext';
import { useHomeResourceRequest, useHomeResources } from '../../context/HomeResourcesContext';
import { useHomeActorCards } from '../../hooks/useHomeActorCards';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';
import { useRecommendedActorsRanking } from '../../hooks/useRecommendedActorsRanking';
import { useTrendingActorsRanking } from '../../hooks/useTrendingActorsRanking';
import { useAppSelector } from '../../store/hooks';
import { selectAuthReady } from '../../store/slices/userSlice';
import RecommendedActorCard from './RecommendedActorCard';
import './RecommendedActors.css';

const RECOMMENDED_ACTORS_SKELETON_COUNT = 8;
const ACTOR_FALLBACK = ['actors'];

const uniqueActorsById = (list) => {
  const seen = new Set();
  return list.filter((a) => {
    if (seen.has(a.id)) return false;
    seen.add(a.id);
    return true;
  });
};

/**
 * Merge personal + trending into one ordered list:
 * personal first (ranked), then trending (no duplicates).
 */
const mergeActorsByPersonalAndTrending = (catalogActors, ranked, trending) => {
  const unique = uniqueActorsById(catalogActors);
  const byId = new Map(unique.map((a) => [String(a.id), a]));

  const ordered = [];
  const seen = new Set();

  const pushId = (actorId) => {
    const id = String(actorId ?? '');
    if (!id || seen.has(id)) return;
    const actor = byId.get(id);
    if (!actor) return;
    seen.add(id);
    ordered.push(actor);
  };

  const rankedList = Array.isArray(ranked) ? ranked : [];
  const trendingList = Array.isArray(trending) ? trending : [];

  for (const row of rankedList) pushId(row?.actorId);
  for (const row of trendingList) pushId(row?.actorId);

  return ordered.length ? ordered : unique;
};

const RecommendedActors = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const lang = i18n.language === 'ru' ? 'ru' : 'uz';
  const { allActors: catalog, actorsLoading } = useActorsApi();
  const authReady = useAppSelector(selectAuthReady);
  const { ranked, loading: rankingLoading } = useRecommendedActorsRanking();
  const { trending, loading: trendingLoading } = useTrendingActorsRanking();
  const waitingPersonalized = !authReady || rankingLoading;
  const rankingReady = !waitingPersonalized && !trendingLoading;
  const home = useHomeResources()?.home === true;
  const cards = useHomeActorCards([...(ranked ?? []), ...(trending ?? [])], rankingReady);
  const useFallback = home && rankingReady && !cards.loading && !cards.actors.length;
  useHomeResourceRequest(useFallback ? ACTOR_FALLBACK : null);
  const allActors = cards.actors && !useFallback ? cards.actors : catalog;

  const displayActors = useMemo(
    () => mergeActorsByPersonalAndTrending(allActors, ranked, trending),
    [allActors, ranked, trending]
  );
  // Login + guest: shaxsiy ranking kelguncha skeleton (trending flash yo‘q)
  // Merge tartibi o‘zgarmaydi: shaxsiy → trending
  const waitingActors = home && !useFallback ? cards.loading : actorsLoading;
  const showSectionSkeleton = waitingActors || trendingLoading || waitingPersonalized;
  const showTitleSkeleton = waitingActors && allActors.length === 0;

  const handleActorClick = (actorId) => {
    navigate(`/actor/${actorId}`);
  };

  const skeletonItems = useMemo(
    () =>
      Array.from({ length: RECOMMENDED_ACTORS_SKELETON_COUNT }, (_, index) => (
        <div
          key={`recommended-actor-skeleton-${index}`}
          className="recommended-actors-item recommended-actors-item--skeleton"
          aria-hidden="true"
        >
          <div className="recommended-actors-img-wrap">
            <SkeletonLoader
              variant="recommended-actor-img"
              className="recommended-actors-img-skeleton"
            />
          </div>
          <div className="recommended-actors-name recommended-actors-name--skeleton">
            <SkeletonLoader
              variant="recommended-actor-name"
              className="recommended-actors-name-skeleton"
            />
          </div>
          <div className="recommended-actors-follow">
            <SkeletonLoader
              variant="recommended-actor-follow"
              className="recommended-actors-follow-skeleton following-btn"
            />
          </div>
        </div>
      )),
    []
  );

  return (
    <div
      className="recommended-actors"
      aria-busy={showSectionSkeleton || showTitleSkeleton || undefined}
    >
      <div className="recommended-actors-container">
        <div className="recommended-actors-header">
          {showTitleSkeleton ? (
            <SkeletonLoader
              variant="recommended-actors-title"
              className="recommended-actors-title-skeleton"
            />
          ) : (
            <h2 className="recommended-actors-title">
              {t('movies.tavsiyaEtilganAktyorlar', 'Tavsiya etilgan aktiyorlar')}
            </h2>
          )}
        </div>
        <div className="recommended-actors-content">
          <HorizontalScroll scrollAmount={140}>
            {showSectionSkeleton
              ? skeletonItems
              : displayActors.map((actor) => (
                  <RecommendedActorCard
                    key={actor.id}
                    actor={actor}
                    lang={lang}
                    onOpen={handleActorClick}
                    t={t}
                  />
                ))}
          </HorizontalScroll>
        </div>
      </div>
    </div>
  );
};

export default RecommendedActors;
