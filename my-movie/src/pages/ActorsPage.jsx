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
import ScrollTouch from '../components/ScrollTouch/ScrollTouch';
import FollowingButton from '../Music/FollowingButton/FollowingButton';
import VideoModal from '../components/VideoModal/VideoModal';
import ShowMoreButton, { getDisplayItems } from '../components/ShowMoreButton/ShowMoreButton';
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
import { primeVideoDraphyThumb } from '../utils/primeVideoDraphyThumb';
import './ActorsPage.css';

const getRatingFilter = (movie, selectedRatingType, selectedRating) => {
  if (selectedRating === null) return true;
  const val = movie[selectedRatingType];
  return val != null && val !== '' && val !== 'none' && (val == selectedRating || Number(val) === Number(selectedRating));
};

const formatDate = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return isNaN(d.getTime()) ? dateStr : d.toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' });
};

const MetaIcon = ({ type }) => {
  const size = 16;
  if (type === 'birthDate') {
    return (
      <svg className="actors-page-meta-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
      </svg>
    );
  }
  if (type === 'country') {
    return (
      <svg className="actors-page-meta-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <line x1="2" y1="12" x2="22" y2="12" />
        <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
      </svg>
    );
  }
  if (type === 'city') {
    return (
      <svg className="actors-page-meta-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 21h18" />
        <path d="M5 21V7l7-4 7 4v14" />
        <path d="M9 21v-6h6v6" />
      </svg>
    );
  }
  return null;
};

/** Refresh / birinchi yuklash — profile bloklari yo‘qolmasin, px real bilan bir xil */
const ActorsPageProfileSkeleton = () => (
  <div className="actors-page actors-page--skeleton" aria-busy="true">
    <div className="actors-page-header">
      <div className="actors-page-profile actors-page-profile--has-bg actors-page-profile--skeleton">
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
          <div className="actors-page-meta">
            <div className="actors-page-meta-row">
              {[0, 1, 2].map((i) => (
                <span
                  key={`meta-sk-${i}`}
                  className="actors-page-meta-item actors-page-meta-item--skeleton"
                  aria-hidden="true"
                >
                  <SkeletonLoader
                    variant="actors-page-meta-item"
                    className="actors-page-meta-item-skeleton"
                  />
                </span>
              ))}
            </div>
            <div className="actors-page-meta-genres">
              <span
                className="actors-page-meta-genres-label actors-page-meta-genres-label--skeleton"
                aria-hidden="true"
              >
                <SkeletonLoader
                  variant="actors-page-meta-genres-label"
                  className="actors-page-meta-genres-label-skeleton"
                />
              </span>
              <div className="actors-page-meta-genres-list">
                {[0, 1, 2].map((i) => (
                  <span
                    key={`genre-sk-${i}`}
                    className="actors-page-meta-genre-pill actors-page-meta-genre-pill--skeleton"
                    aria-hidden="true"
                  >
                    <SkeletonLoader
                      variant="actors-page-meta-genre-pill"
                      className="actors-page-meta-genre-pill-skeleton"
                    />
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="actors-page-subscribe">
            <span
              className="actors-page-subscribers-count actors-page-subscribers-count--skeleton"
              aria-hidden="true"
            >
              <SkeletonLoader
                variant="actors-page-subscribers-count"
                className="actors-page-subscribers-count-skeleton"
              />
            </span>
            <span
              className="actors-page-movies-title actors-page-movies-title--skeleton"
              aria-hidden="true"
            >
              <SkeletonLoader
                variant="actors-page-movies-title"
                className="actors-page-movies-title-skeleton"
              />
            </span>
            <div className="actors-page-follow-btn--desktop">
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
      <div className="actors-page-follow-btn--mobile">
        <span className="following-btn following-btn--skeleton" aria-hidden="true">
          <SkeletonLoader
            variant="actors-page-following-btn"
            className="actors-page-following-btn-skeleton"
          />
        </span>
      </div>
    </div>

      <div className="actors-page-media-wrap actors-page-media-wrap--skeleton" aria-hidden="true">
        <div className="actors-page-media-row">
          <div className="actors-page-video-draphy-block actors-page-video-draphy-block--skeleton">
            <div className="actors-page-video-draphy-head">
              <div className="actors-page-media-heading actors-page-section-heading actors-page-media-heading--skeleton actors-page-video-draphy-heading--skeleton">
                <SkeletonLoader
                  variant="actors-page-video-draphy-heading"
                  className="actors-page-video-draphy-heading-skeleton"
                />
              </div>
            </div>
            <div className="actors-page-video-draphy-list">
              {Array.from({ length: 3 }, (_, i) => (
                <div
                  key={`vd-sk-${i}`}
                  className="actors-page-video-draphy-item actors-page-video-draphy-item--modal-trigger actors-page-video-draphy-item--skeleton"
                >
                  <div className="actors-page-video-draphy-video-wrap actors-page-video-draphy-video-wrap--skeleton">
                    <SkeletonLoader
                      variant="actors-page-video-draphy-thumb"
                      className="actors-page-video-draphy-thumb-skeleton"
                    />
                  </div>
                  <div className="actors-page-video-draphy-info">
                    <div className="actors-page-video-draphy-title actors-page-video-draphy-title--skeleton">
                      <SkeletonLoader
                        variant="actors-page-video-draphy-title"
                        className="actors-page-video-draphy-title-skeleton"
                      />
                    </div>
                    <div className="actors-page-video-draphy-duration actors-page-video-draphy-duration--skeleton">
                      <SkeletonLoader
                        variant="actors-page-video-draphy-duration"
                        className="actors-page-video-draphy-duration-skeleton"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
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

const SectionIconVideo = () => (
  <svg
    className="actors-page-section-heading-svg"
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <rect x="2" y="7" width="15" height="10" rx="2" ry="2" />
    <polygon points="23 7 16 12 23 17 23 7" />
  </svg>
);

const formatVideoDuration = (sec) => {
  if (!Number.isFinite(sec) || sec <= 0) return '';
  const s = Math.floor(sec % 60);
  const m = Math.floor(sec / 60) % 60;
  const h = Math.floor(sec / 3600);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
};

const markDraphyThumbError = () => {
  /* video yuklanmasa — noop */
};

const ActorVideoDraphyItem = ({ item, openInModal, onOpenVideo }) => {
  const thumbSrc = String(item.thumbImg || item.poster || '').trim();
  const hasThumbImg = Boolean(thumbSrc);
  const presetDuration = Number(item.duration);
  const [durationSec, setDurationSec] = useState(
    Number.isFinite(presetDuration) && presetDuration > 0 ? presetDuration : null
  );
  const [mediaReady, setMediaReady] = useState(false);
  const { contentLang } = useContentLanguage();
  const thumbImgReady = useImageReady(thumbSrc);
  const title = item.title?.[contentLang] || item.title?.uz || item.title?.ru || '';
  const showSkeleton = hasThumbImg
    ? thumbImgReady.showSkeleton
    : Boolean(item.src) && !mediaReady;

  useEffect(() => {
    setMediaReady(false);
    setDurationSec(
      Number.isFinite(presetDuration) && presetDuration > 0 ? presetDuration : null
    );
  }, [item.src, thumbSrc, presetDuration]);

  useEffect(() => {
    if (hasThumbImg || !item.src || mediaReady) return undefined;
    const soft = window.setTimeout(() => setMediaReady(true), 12000);
    return () => window.clearTimeout(soft);
  }, [hasThumbImg, item.src, mediaReady]);

  const handleLoadedMetadata = (e) => {
    const el = e.target;
    setDurationSec(el.duration);
    if (openInModal) {
      primeVideoDraphyThumb(el);
    }
    if (el.readyState >= 2) {
      setMediaReady(true);
    }
  };

  const handleFrameReady = (e) => {
    const el = e.target;
    if (el.readyState >= 2) {
      setMediaReady(true);
    }
  };

  const openModal = () => {
    if (showSkeleton) return;
    onOpenVideo?.({
      src: item.src,
      title,
      id: item.id,
      like: item.like,
      dislike: item.dislike,
    });
  };

  const videoWrap = (
    <div
      className={`actors-page-video-draphy-video-wrap${
        showSkeleton ? ' actors-page-video-draphy-video-wrap--loading' : ''
      }`}
    >
      {showSkeleton && (
        <SkeletonLoader
          variant="actors-page-video-draphy-thumb"
          className="actors-page-video-draphy-thumb-skeleton"
        />
      )}
      {hasThumbImg ? (
        !thumbImgReady.failed && (
          <img
            ref={thumbImgReady.imgRef}
            src={thumbSrc}
            alt={title}
            className={`actors-page-video-draphy-video${
              showSkeleton ? ' actors-page-video-draphy-video--loading' : ''
            }`}
            onLoad={thumbImgReady.onLoad}
            onError={thumbImgReady.onError}
          />
        )
      ) : item.src ? (
        <video
          className={`actors-page-video-draphy-video${
            showSkeleton ? ' actors-page-video-draphy-video--loading' : ''
          }`}
          src={item.src}
          muted={openInModal || undefined}
          controls={!openInModal || undefined}
          playsInline
          preload="metadata"
          onLoadedMetadata={handleLoadedMetadata}
          onLoadedData={handleFrameReady}
          onSeeked={handleFrameReady}
          onCanPlay={handleFrameReady}
          onError={() => {
            markDraphyThumbError();
            setMediaReady(true);
          }}
        />
      ) : null}
    </div>
  );

  const infoBlock = (
    <div className="actors-page-video-draphy-info">
      {showSkeleton ? (
        <>
          <div className="actors-page-video-draphy-title actors-page-video-draphy-title--skeleton">
            <SkeletonLoader
              variant="actors-page-video-draphy-title"
              className="actors-page-video-draphy-title-skeleton"
            />
          </div>
          <div className="actors-page-video-draphy-duration actors-page-video-draphy-duration--skeleton">
            <SkeletonLoader
              variant="actors-page-video-draphy-duration"
              className="actors-page-video-draphy-duration-skeleton"
            />
          </div>
        </>
      ) : (
        <>
          <div className="actors-page-video-draphy-title">{title}</div>
          {Number.isFinite(durationSec) && (
            <div className="actors-page-video-draphy-duration">
              {formatVideoDuration(durationSec)}
            </div>
          )}
        </>
      )}
    </div>
  );

  if (openInModal) {
    return (
      <div
        className={`actors-page-video-draphy-item actors-page-video-draphy-item--modal-trigger${
          showSkeleton ? ' actors-page-video-draphy-item--loading' : ''
        }`}
        role="button"
        tabIndex={0}
        aria-busy={showSkeleton || undefined}
        onClick={openModal}
        onKeyDown={(e) => {
          if (showSkeleton) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openModal();
          }
        }}
      >
        {videoWrap}
        {infoBlock}
      </div>
    );
  }

  return (
    <div
      className={`actors-page-video-draphy-item${
        showSkeleton ? ' actors-page-video-draphy-item--loading' : ''
      }`}
      aria-busy={showSkeleton || undefined}
    >
      {videoWrap}
      {infoBlock}
    </div>
  );
};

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
  const [videoModal, setVideoModal] = useState(null);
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
    setVideoModal(null);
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

  const videoDraphy = actor?.videoDraphy || [];

  const videoModalPlaylist = useMemo(
    () =>
      (actor?.videoDraphy || []).map((v) => ({
        src: v.src,
        title: v.title?.[contentLang] || v.title?.uz || v.title?.ru || '',
        id: v.id,
        like: v.like,
        dislike: v.dislike,
      })),
    [actor?.videoDraphy, contentLang]
  );

  const showMediaRow = videoDraphy.length > 0;

  const VIDEO_DRAPHY_SPLIT_MAX = 3;
  const videoDraphyTruncated = videoDraphy.length > VIDEO_DRAPHY_SPLIT_MAX;
  const videoDraphyListForPage = useMemo(() => {
    if (!videoDraphyTruncated) return videoDraphy;
    return getDisplayItems(videoDraphy, VIDEO_DRAPHY_SPLIT_MAX);
  }, [videoDraphy, videoDraphyTruncated]);

  const showVideoDraphyMoreButton = videoDraphyTruncated;
  const videoDraphyOpenInModal = true;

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
  const actorCountry = actor.country?.[contentLang] || actor.country?.uz || actor.country?.ru || '';
  const actorCity = actor.city?.[contentLang] || actor.city?.uz || actor.city?.ru || '';
  const actorGenres = actor.genres?.[contentLang] || actor.genres?.uz || actor.genres?.ru || [];

  return (
    <div className="actors-page">
      <div className="actors-page-header">
        <div
          className={`actors-page-profile${actor.backgroundImg ? ' actors-page-profile--has-bg' : ''}`}
          style={actor.backgroundImg ? { backgroundImage: `linear-gradient(rgba(0,0,0,0.5), rgba(0,0,0,0.5)), url(${actor.backgroundImg})` } : undefined}
        >
            <>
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
                <div className="actors-page-meta">
                  <ScrollTouch className="actors-page-meta-row">
                    {actor.birthDate && (
                      <span className="actors-page-meta-item">
                        <MetaIcon type="birthDate" />
                        {formatDate(actor.birthDate)}
                      </span>
                    )}
                    {actorCountry && (
                      <span className="actors-page-meta-item">
                        <MetaIcon type="country" />
                        {actorCountry}
                      </span>
                    )}
                    {actorCity && (
                      <span className="actors-page-meta-item">
                        <MetaIcon type="city" />
                        {actorCity}
                      </span>
                    )}
                  </ScrollTouch>
                  {actorGenres?.length > 0 && (
                    <ScrollTouch className="actors-page-meta-genres">
                      <strong className="actors-page-meta-genres-label">{i18n.language === 'uz' ? 'Janrlar' : 'Жанры'}:</strong>
                      <div className="actors-page-meta-genres-list">
                        {actorGenres.map((genre, idx) => (
                          <span key={idx} className="actors-page-meta-genre-pill">{genre}</span>
                        ))}
                      </div>
                    </ScrollTouch>
                  )}
                </div>
                <div className="actors-page-subscribe">
                  <span className="actors-page-subscribers-count">
                    {formatCount(displaySubscribers)} {i18n.language === 'uz' ? 'obunachi' : 'подписчиков'}
                  </span>
                  <span className="actors-page-movies-title">
                    {totalMovieCount} {i18n.language === 'uz' ? 'ta video' : 'видео'}
                  </span>
                  <div className="actors-page-follow-btn--desktop">
                    <FollowingButton
                      artistId={actor.id}
                      entityType="actor"
                      onSubscribeChange={handleActorSubscribeChange}
                    />
                  </div>
                </div>
              </div>
            </>
        </div>
        <div className="actors-page-follow-btn--mobile">
            <FollowingButton
              artistId={actor.id}
              entityType="actor"
              onSubscribeChange={handleActorSubscribeChange}
            />
          </div>
      </div>

      {showMediaRow && (
        <div className="actors-page-media-wrap">
          <div className="actors-page-media-row">
            {videoDraphy.length > 0 && (
              <div className="actors-page-video-draphy-block">
                <div className="actors-page-video-draphy-head">
                  <h3 className="actors-page-media-heading actors-page-section-heading">
                    <span className="actors-page-section-heading-icon" aria-hidden>
                      <SectionIconVideo />
                    </span>
                    <span className="actors-page-section-heading-text">
                      {i18n.language === 'uz' ? 'Videografiya' : 'Видеография'}
                    </span>
                  </h3>
                  {showVideoDraphyMoreButton && (
                    <ShowMoreButton
                      className="actors-page-video-draphy-more-btn"
                      onClick={() => {
                        const first = videoModalPlaylist[0];
                        if (first) setVideoModal(first);
                      }}
                    />
                  )}
                </div>
                <div className="actors-page-video-draphy-list">
                  {videoDraphyListForPage.map((v, idx) => (
                    <ActorVideoDraphyItem
                      key={v.id != null ? `vd-${v.id}` : `${v.src}-${idx}`}
                      item={v}
                      openInModal={videoDraphyOpenInModal}
                      onOpenVideo={setVideoModal}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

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

      <VideoModal
        isOpen={!!videoModal}
        onClose={() => setVideoModal(null)}
        src={videoModal?.src}
        title={videoModal?.title}
        videoId={videoModal?.id}
        videoLike={videoModal?.like}
        videoDislike={videoModal?.dislike}
        relatedVideos={videoModalPlaylist}
        onSelectVideo={setVideoModal}
        relatedVideosLabel={i18n.language === 'uz' ? 'Boshqa videolar' : 'Другие видео'}
      />
    </div>
  );
};

export default ActorsPage;
