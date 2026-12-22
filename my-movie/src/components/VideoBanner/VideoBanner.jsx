import React, { useMemo, useRef, useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useContentLanguage } from '../../context/ContentLanguageContext';
import HorizontalScroll from '../HorizontalScroll/HorizontalScroll';
import { useMoviesApi } from '../../context/MoviesApiContext';
import { useHomeMovieCards } from '../../hooks/useHomeMovieCards';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { normalizeImagePath } from '../../utils/utils';
import { matchId } from '../../utils/musicDataUtils';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';
import VideoLoader from '../VideoLoader/VideoLoader';
import { useImageReady, useImagesReadyMap } from '../../utils/useImageReady';
import { formatMovieRating } from '../Rating/CalculateRating';
import './VideoBanner.css';

const RATING_IMGS = {
  netflix: '/img/netflix.jpg',
  imdb: '/img/imdb.jpg',
  kinopoisk: '/img/kinopoisk.jpg',
  vl: '/img/photo_2026-02-16_20-30-31_preview_rev_1.png',
};

const RATING_SKELETON_COUNT = 4;

/** Bitta banner kartochkasi — video + title/name/rating to‘liq tayyor bo‘lguncha skeleton */
const VideoBannerCard = ({
  banner,
  movie,
  contentLang,
  moviesLoading,
  unmuted,
  onToggleMute,
  onEnded,
  onOpen,
  cardRef,
  videoRef,
  deferMedia = false,
  isCurrent = false,
}) => {
  const videoElRef = useRef(null);
  const cardNode = useRef(null);
  const visible = useSectionInView(cardNode);
  const canPreload = !deferMedia || visible || isCurrent;
  const isMovie = banner.type === 'movie';
  const videoSrc = normalizeImagePath(banner.video || '');
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [inViewport, setInViewport] = useState(false);
  const [videoEl, setVideoEl] = useState(null);

  const bannerTitleRaw =
    typeof banner.titleImage === 'string'
      ? banner.titleImage
      : banner.titleImage?.[contentLang] ||
        banner.titleImage?.uz ||
        banner.titleImage?.ru ||
        '';

  const movieTitleRaw = movie
    ? movie.titleImg?.[contentLang] || movie.titleImg?.uz || movie.titleImg?.ru || ''
    : '';

  /* Movie: titleImg film DB dan (refId); ixtiyoriy banner.titleImage fallback */
  const titleImgSrcRaw = isMovie ? movieTitleRaw || bannerTitleRaw : bannerTitleRaw;
  const nameImgSrcRaw = !isMovie && banner.nameImg ? banner.nameImg : '';
  const titleImgSrc = titleImgSrcRaw ? normalizeImagePath(titleImgSrcRaw) : '';
  const nameImgSrc = nameImgSrcRaw ? normalizeImagePath(nameImgSrcRaw) : '';

  const titleImg = useImageReady(titleImgSrc);
  const nameImg = useImageReady(nameImgSrc);

  const ratings =
    isMovie && movie
      ? {
          rating: movie.rating,
          ratingImdb: movie.ratingImdb,
          ratingKinopoisk: movie.ratingKinopoisk,
          ratingNetflix: movie.ratingNetflix,
        }
      : null;

  const ratingEntries = useMemo(() => {
    if (!ratings) return [];
    const list = [];
    if (ratings.ratingNetflix != null) {
      list.push({
        key: 'netflix',
        src: normalizeImagePath(RATING_IMGS.netflix),
        value: formatMovieRating(ratings.ratingNetflix),
        alt: 'Netflix',
      });
    }
    if (ratings.ratingImdb != null) {
      list.push({
        key: 'imdb',
        src: normalizeImagePath(RATING_IMGS.imdb),
        value: formatMovieRating(ratings.ratingImdb),
        alt: 'IMDb',
      });
    }
    if (ratings.ratingKinopoisk != null) {
      list.push({
        key: 'kinopoisk',
        src: normalizeImagePath(RATING_IMGS.kinopoisk),
        value: formatMovieRating(ratings.ratingKinopoisk),
        alt: 'Kinopoisk',
      });
    }
    if (ratings.rating != null) {
      list.push({
        key: 'vl',
        src: normalizeImagePath(RATING_IMGS.vl),
        value: formatMovieRating(ratings.rating),
        alt: 'Vl',
        vl: true,
      });
    }
    return list;
  }, [ratings]);

  const { readyMap: ratingLogosReady, markReady: markRatingReady } =
    useImagesReadyMap(ratingEntries);

  useEffect(() => {
    setVideoReady(false);
    setVideoFailed(false);
  }, [videoSrc, banner.id]);

  useEffect(() => {
    const node = cardNode.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setInViewport(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        setInViewport(entries.some((e) => e.isIntersecting));
      },
      { threshold: 0.25 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [banner.id]);

  const attemptPlay = useCallback(() => {
    const el = videoElRef.current;
    if (!el || !videoSrc || videoFailed) return;
    el.muted = !unmuted;
    const p = el.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        if (!el) return;
        el.muted = true;
        el.play().catch(() => {});
      });
    }
  }, [videoSrc, videoFailed, unmuted]);

  useEffect(() => {
    const el = videoElRef.current;
    if (!el) return;
    el.muted = !unmuted;
    if (inViewport && canPreload && videoSrc && !videoFailed) {
      attemptPlay();
    } else {
      el.pause();
      if (!inViewport) {
        try {
          el.currentTime = 0;
        } catch {
          /* ignore */
        }
      }
    }
  }, [inViewport, canPreload, videoSrc, videoFailed, unmuted, attemptPlay]);

  useEffect(() => {
    if (!canPreload || !videoSrc || videoReady || videoFailed) return undefined;

    const check = () => {
      const el = videoElRef.current;
      if (el && el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        setVideoReady(true);
        setVideoFailed(false);
      }
    };

    check();
    const intervalId = window.setInterval(check, 200);
    return () => {
      window.clearInterval(intervalId);
    };
  }, [canPreload, videoSrc, videoReady, videoFailed]);

  const markVideoReady = (e) => {
    const el = e?.currentTarget || videoElRef.current;
    if (el && el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      setVideoReady(true);
      setVideoFailed(false);
    }
    if (inViewport && canPreload) {
      attemptPlay();
    }
  };

  /* Video yo‘q yoki hali tayyor emas — wrap ichida loader */
  const showVideoSkeleton = !videoFailed && (!videoSrc || !videoReady);

  /* Film banner: titleImg movie DB dan (refId) — film/rasm tayyor bo‘lguncha skeleton */
  const awaitingMovieFromDb = isMovie && moviesLoading;

  /* Music: title/name src yo‘q bo‘lsa ham loader qoladi; movie: DB/rasm kutadi */
  const showTitleSkeleton = isMovie
    ? awaitingMovieFromDb || titleImg.showSkeleton
    : !titleImgSrc || titleImg.showSkeleton;
  const showNameSkeleton = !isMovie && (!nameImgSrc || nameImg.showSkeleton);

  const showTitleWrap = isMovie
    ? awaitingMovieFromDb || Boolean(titleImgSrc) || showTitleSkeleton
    : true;
  const showNameWrap = !isMovie;

  const ratingsPending =
    awaitingMovieFromDb ||
    (ratingEntries.length > 0 &&
      ratingEntries.some((r) => !ratingLogosReady[r.key]));

  const showContentSkeleton =
    showVideoSkeleton ||
    awaitingMovieFromDb ||
    showTitleSkeleton ||
    showNameSkeleton ||
    (isMovie && ratingsPending);

  const setVideoNode = useCallback(
    (el) => {
      videoElRef.current = el;
      setVideoEl(el);
      if (typeof videoRef === 'function') videoRef(el);
      else if (videoRef) videoRef.current = el;
    },
    [videoRef]
  );

  return (
    <div
      ref={(node) => {
        cardNode.current = node;
        cardRef?.(node);
      }}
      data-banner-id={banner.id}
      className={`video-banner-card${showContentSkeleton || showVideoSkeleton ? ' video-banner-card--loading' : ''}`}
      onClick={() => banner.refId != null && onOpen?.(banner)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget || banner.refId == null) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen?.(banner);
        }
      }}
      aria-busy={showVideoSkeleton || showContentSkeleton || undefined}
    >
      <div className="video-banner-video-wrap">
        {showVideoSkeleton && (
          <SkeletonLoader
            variant="video-banner-video"
            className="video-banner-video-skeleton"
          />
        )}
        {!videoFailed && videoSrc && (
          <video
            ref={setVideoNode}
            key={videoSrc}
            className={`video-banner-video${showVideoSkeleton ? ' video-banner-video--loading' : ''}`}
            src={canPreload ? videoSrc : undefined}
            muted={!unmuted}
            playsInline
            preload={canPreload && isCurrent ? 'auto' : canPreload ? 'metadata' : 'none'}
            autoPlay={false}
            onLoadedData={markVideoReady}
            onCanPlay={markVideoReady}
            onPlaying={markVideoReady}
            onError={() => {
              setVideoFailed(true);
              setVideoReady(false);
            }}
            onEnded={() => onEnded?.(banner.id)}
          />
        )}
        <div className="video-banner-overlay" />
        {!showVideoSkeleton && !videoFailed && <VideoLoader video={videoEl} />}
        {!showVideoSkeleton && (
          <button
            type="button"
            className="video-banner-sound-btn"
            onClick={(e) => onToggleMute?.(e, banner.id)}
            aria-label={unmuted ? "Ovozni o'chirish" : 'Ovozni yoqish'}
          >
            {unmuted ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <line x1="16" y1="9" x2="22" y2="15" />
                <line x1="22" y1="9" x2="16" y2="15" />
              </svg>
            )}
          </button>
        )}
      </div>

      <div className="video-banner-content">
        {isMovie ? (
          <>
            {showTitleWrap && (
              <div
                className={`video-banner-title-img-wrap${showTitleSkeleton ? ' video-banner-title-img-wrap--loading' : ''}`}
                aria-busy={showTitleSkeleton || undefined}
              >
                {showTitleSkeleton && (
                  <SkeletonLoader
                    variant="video-banner-title"
                    className="video-banner-title-img-skeleton"
                  />
                )}
                {titleImgSrc && (
                  <img
                    ref={titleImg.imgRef}
                    src={titleImgSrc}
                    alt=""
                    className={`video-banner-title-img${
                      showTitleSkeleton ? ' video-banner-img--loading' : ''
                    }`}
                    onLoad={titleImg.onLoad}
                    onError={titleImg.onError}
                  />
                )}
              </div>
            )}
            {(ratingEntries.length > 0 || awaitingMovieFromDb) && (
              <div className="video-banner-ratings">
                {showTitleSkeleton || ratingsPending || awaitingMovieFromDb
                  ? Array.from({ length: RATING_SKELETON_COUNT }, (_, i) => (
                      <SkeletonLoader
                        key={`vb-rating-${banner.id}-${i}`}
                        variant="video-banner-rating"
                        className="video-banner-rating-item-skeleton"
                      />
                    ))
                  : ratingEntries.map((r) => (
                      <span
                        key={r.key}
                        className={`video-banner-rating-item${r.vl ? ' video-banner-rating-vl' : ''}`}
                      >
                        <img
                          src={r.src}
                          alt={r.alt}
                          onLoad={() => markRatingReady(r.key)}
                          onError={() => markRatingReady(r.key)}
                        />
                        <span>{r.value}</span>
                      </span>
                    ))}
              </div>
            )}
          </>
        ) : (
          <>
            {showTitleWrap && (
              <div
                className={`video-banner-title-img-wrap${showTitleSkeleton ? ' video-banner-title-img-wrap--loading' : ''}`}
                aria-busy={showTitleSkeleton || undefined}
              >
                {showTitleSkeleton && (
                  <SkeletonLoader
                    variant="video-banner-title"
                    className="video-banner-title-img-skeleton"
                  />
                )}
                {titleImgSrc && (
                  <img
                    ref={titleImg.imgRef}
                    src={titleImgSrc}
                    alt=""
                    className={`video-banner-title-img${
                      showTitleSkeleton ? ' video-banner-img--loading' : ''
                    }`}
                    onLoad={titleImg.onLoad}
                    onError={titleImg.onError}
                  />
                )}
              </div>
            )}
            {showNameWrap && (
              <div
                className={`video-banner-name-img-wrap${showNameSkeleton ? ' video-banner-name-img-wrap--loading' : ''}`}
                aria-busy={showNameSkeleton || undefined}
              >
                {showNameSkeleton && (
                  <SkeletonLoader
                    variant="video-banner-name"
                    className="video-banner-name-img-skeleton"
                  />
                )}
                {nameImgSrc && (
                  <img
                    ref={nameImg.imgRef}
                    src={nameImgSrc}
                    alt=""
                    className={`video-banner-name-img${
                      showNameSkeleton ? ' video-banner-img--loading' : ''
                    }`}
                    onLoad={nameImg.onLoad}
                    onError={nameImg.onError}
                  />
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

const VideoBanner = ({ typeFilter }) => {
  const navigate = useNavigate();
  const { contentLang } = useContentLanguage();
  const {
    allMovies,
    getVideoBannersByType,
    videoBannersLoading,
    moviesLoading,
  } = useMoviesApi();
  const videoRefs = useRef({});
  const cardRefs = useRef({});
  const scrollToIndexRef = useRef(null);
  const [unmutedIds, setUnmutedIds] = useState({});
  const [currentIndex, setCurrentIndex] = useState(0);

  const filteredBanners = useMemo(
    () => getVideoBannersByType(typeFilter),
    [getVideoBannersByType, typeFilter]
  );
  const homeCards = useHomeMovieCards(filteredBanners.filter(({ type }) => type === 'movie').map(({ refId }) => refId));
  const bannerMovies = homeCards.movies ?? allMovies;
  const bannerMoviesLoading = homeCards.movies ? homeCards.loading : moviesLoading;

  const showSectionSkeleton =
    filteredBanners.length === 0 &&
    (typeFilter === 'music'
      ? videoBannersLoading
      : videoBannersLoading || bannerMoviesLoading);

  const getNavigatePath = (banner) => {
    if (banner.type === 'movie') return `/movie/${banner.refId}`;
    if (banner.type === 'music') return `/music/video/${banner.refId}`;
    return null;
  };

  const handleBannerClick = (banner) => {
    const path = getNavigatePath(banner);
    if (path) navigate(path);
  };

  useEffect(() => {
    const entries = Object.entries(cardRefs.current).filter(([, el]) => el);
    if (entries.length === 0) return;

    const observer = new IntersectionObserver(
      (observationEntries) => {
        observationEntries.forEach((entry) => {
          const bannerId = Number(entry.target.dataset.bannerId);
          const video = videoRefs.current[bannerId];
          if (!video) return;
          if (entry.isIntersecting) {
            video.play().catch(() => {});
          } else {
            video.pause();
            video.currentTime = 0;
          }
        });
      },
      { threshold: 0.3, rootMargin: '0px' }
    );

    entries.forEach(([, el]) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [filteredBanners, showSectionSkeleton]);

  const toggleMute = (e, bannerId) => {
    e.stopPropagation();
    setUnmutedIds((prev) => ({ ...prev, [bannerId]: !prev[bannerId] }));
  };

  const handleVideoEnded = (bannerId) => {
    const idx = filteredBanners.findIndex((b) => b.id === bannerId);
    if (idx < 0) return;
    const nextIdx = idx + 1;
    const scrollFn = scrollToIndexRef.current;
    if (scrollFn) {
      if (nextIdx < filteredBanners.length) scrollFn(nextIdx);
      else scrollFn(0);
    }
  };

  const isMusicFilter = typeFilter === 'music';

  const renderSkeletonCard = (key) => (
    <div key={key} className="video-banner-card video-banner-card--skeleton" aria-hidden="true">
      <div className="video-banner-video-wrap">
        <SkeletonLoader
          variant="video-banner-video"
          className="video-banner-video-skeleton"
        />
      </div>
      <div className="video-banner-content">
        <div
          className="video-banner-title-img-wrap video-banner-title-img-wrap--loading"
          aria-busy="true"
        >
          <SkeletonLoader
            variant="video-banner-title"
            className="video-banner-title-img-skeleton"
          />
        </div>
        {isMusicFilter ? (
          <div
            className="video-banner-name-img-wrap video-banner-name-img-wrap--loading"
            aria-busy="true"
          >
            <SkeletonLoader
              variant="video-banner-name"
              className="video-banner-name-img-skeleton"
            />
          </div>
        ) : (
          <div className="video-banner-ratings">
            {Array.from({ length: RATING_SKELETON_COUNT }, (_, i) => (
              <SkeletonLoader
                key={`vb-rating-sk-${i}`}
                variant="video-banner-rating"
                className="video-banner-rating-item-skeleton"
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="video-banner" aria-busy={showSectionSkeleton || undefined}>
      <div className="video-banner-container">
        <HorizontalScroll
          scrollAmount={400}
          alwaysShowButtons={!showSectionSkeleton}
          scrollToIndexRef={scrollToIndexRef}
          onScrollIndexChange={setCurrentIndex}
        >
          {showSectionSkeleton
            ? renderSkeletonCard('video-banner-section-skeleton')
            : filteredBanners.map((banner, index) => {
                const isMovie = banner.type === 'movie';
                const movie = isMovie
                  ? (Array.isArray(bannerMovies) ? bannerMovies : []).find((m) =>
                      matchId(m.id, banner.refId)
                    )
                  : null;

                return (
                  <VideoBannerCard
                    key={banner.id}
                    banner={banner}
                    movie={movie}
                    contentLang={contentLang}
                    moviesLoading={bannerMoviesLoading}
                    deferMedia={Boolean(homeCards.movies)}
                    isCurrent={index === currentIndex}
                    unmuted={Boolean(unmutedIds[banner.id])}
                    onToggleMute={toggleMute}
                    onEnded={handleVideoEnded}
                    onOpen={handleBannerClick}
                    cardRef={(el) => {
                      cardRefs.current[banner.id] = el;
                    }}
                    videoRef={(el) => {
                      videoRefs.current[banner.id] = el;
                    }}
                  />
                );
              })}
        </HorizontalScroll>
        {showSectionSkeleton ? (
          <span className="video-banner-counter video-banner-counter--skeleton">
            <SkeletonLoader
              variant="video-banner-counter"
              className="video-banner-counter-skeleton"
            />
          </span>
        ) : (
          filteredBanners.length > 1 && (
            <span className="video-banner-counter">
              {Math.min(currentIndex + 1, filteredBanners.length)}/{filteredBanners.length}
            </span>
          )
        )}
      </div>
    </div>
  );
};

export default VideoBanner;
