import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useActorsApi } from '../../context/ActorsApiContext';
import { useMusicApi } from '../../context/MusicApiContext';
import { useWishlist } from '../../context/WishlistContext';
import { useContentLanguage } from '../../context/ContentLanguageContext';
import { useMoviesApi } from '../../context/MoviesApiContext';
import { fetchMovieCastCounts, fetchMovieMediaWindow } from '../../api/moviesApi';
import { useHomeResourceRequest, useHomeResources } from '../../context/HomeResourcesContext';
import DeferredHomeBlock from '../../pages/DeferredHomeBlock';
import { useSectionInView } from '../../paged-list/useSectionInView';
import WatchModal from './WatchModal';
import { useMiniVideoDetailPage } from '../../MiniVideo/MiniVideoPlaybackContext';
import MovieComments from './MovieComments';
import SimilarMovies from './SimilarMovies';
import MovieSoundtracks from './MovieSoundtracks';
import MovieSoundtrackClips from './MovieSoundtrackClips';
import MovieDetailForYou from './MovieDetailForYou';
import MovieDetailEpisodes from './MovieDetailEpisodes';
import MovieDetailMediaRow from './MovieDetailMediaRow';
import { MovieDetailRows } from './MovieDetailRows';
import ScrollTouch from '../ScrollTouch/ScrollTouch';
import ChanelDetailProfile from '../Chanel/ChanelDetailProfile';
import ImgModal from '../ImgModal/ImgModal';
import VideoModal from '../VideoModal/VideoModal';
import ShareButton from '../ShareButton/ShareButton';
import LikeButton from '../../Music/LikeButton/LikeButton';
import Repost from '../Repost/Repost';
import ViewCount from '../ViewCount/ViewCount';
import MovieDetailMoreModal from './MovieDetailMoreModal';
import MovieDetailActionsModal from './MovieDetailActionsModal';
import { formatActionCount } from '../../utils/utils';
import RatingModal from '../Rating/RatingModal';
import { formatMovieRating } from '../Rating/CalculateRating';
import {
  fetchMyMovieRating,
  submitMovieRatingRequest,
} from '../../api/ratingApi';
import { useAuth } from '../../context/AuthContext';
import { requestOpenAuthModal } from '../../authModalBridge';
import { useQuery } from '@tanstack/react-query';
import '../Rating/CalculateRating.css';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';
import { useImageReady } from '../../utils/useImageReady';
import { normalizeImagePath } from '../../utils/utils';
import { useModalHardwareBack } from '../../useModalHardwareBack';
import './MovieDetail.css';

/** Faqat film actors[] dagi real item — data/rasm kelguncha shu blok ichida loader */
const MovieDetailActorItem = ({
  actor,
  contentLang,
  videoCountLabel,
  onOpen,
}) => {
  const resolved = actor.resolved !== false;
  const name =
    actor.name?.[contentLang] || actor.name?.uz || actor.name?.ru || '';
  const imgSrc = resolved
    ? normalizeImagePath(actor.image || '/img/movie1.jpg')
    : '';
  const img = useImageReady(imgSrc);
  const showSkeleton = !resolved || img.showSkeleton;

  return (
    <div
      className={`movie-detail-actor-item${showSkeleton ? ' movie-detail-actor-item--loading' : ''}`}
      onClick={() => !showSkeleton && resolved && onOpen?.(actor.route)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (showSkeleton || !resolved) return;
        if (e.key === 'Enter') onOpen?.(actor.route);
      }}
      aria-busy={showSkeleton || undefined}
    >
      <div
        className={`movie-detail-actor-image${
          showSkeleton ? ' movie-detail-actor-image--loading' : ''
        }`}
      >
        {showSkeleton && (
          <SkeletonLoader
            variant="movie-detail-actor-img"
            className="movie-detail-actor-image-skeleton"
          />
        )}
        {imgSrc ? (
          <img
            ref={img.imgRef}
            src={imgSrc}
            alt={name}
            className={showSkeleton ? 'movie-detail-actor-img--loading' : undefined}
            onLoad={img.onLoad}
            onError={img.onError}
          />
        ) : null}
      </div>
      <div className="movie-detail-actor-info">
        <span
          className={`movie-detail-actor-name${
            showSkeleton ? ' movie-detail-actor-name--loading' : ''
          }`}
        >
          {showSkeleton ? (
            <SkeletonLoader
              variant="movie-detail-actor-name"
              className="movie-detail-actor-name-skeleton"
            />
          ) : (
            <>
              {name}
              <img
                src="/img/galichka2.png"
                alt=""
                className="movie-detail-actor-name-verified"
              />
            </>
          )}
        </span>
        <span
          className={`actors-page-movies-title${
            showSkeleton ? ' actors-page-movies-title--loading' : ''
          }`}
        >
          {showSkeleton ? (
            <SkeletonLoader
              variant="movie-detail-actor-movies"
              className="movie-detail-actor-movies-title-skeleton"
            />
          ) : (
            videoCountLabel
          )}
        </span>
        {!showSkeleton && (
          <p className="movie-detail-actor-desc">
            {actor.info?.[contentLang] ||
              actor.info?.uz ||
              actor.info?.ru ||
              ''}
          </p>
        )}
      </div>
    </div>
  );
};

const ACTORS_SECTION_SKELETON_COUNT = 6;

const MovieDetailActorSkeletonItem = () => (
  <div
    className="movie-detail-actor-item movie-detail-actor-item--loading movie-detail-actor-item--skeleton"
    aria-hidden="true"
  >
    <div className="movie-detail-actor-image movie-detail-actor-image--loading">
      <SkeletonLoader
        variant="movie-detail-actor-img"
        className="movie-detail-actor-image-skeleton"
      />
    </div>
    <div className="movie-detail-actor-info">
      <span className="movie-detail-actor-name movie-detail-actor-name--loading">
        <SkeletonLoader
          variant="movie-detail-actor-name"
          className="movie-detail-actor-name-skeleton"
        />
      </span>
      <span className="actors-page-movies-title actors-page-movies-title--loading">
        <SkeletonLoader
          variant="movie-detail-actor-movies"
          className="movie-detail-actor-movies-title-skeleton"
        />
      </span>
    </div>
  </div>
);

/** Refresh / birinchi yuklash — title + actor itemlar yo‘qolmasin */
const MovieDetailActorsSkeleton = ({ count = ACTORS_SECTION_SKELETON_COUNT }) => (
  <div className="movie-detail-actors movie-detail-actors--skeleton" aria-busy="true">
    <SkeletonLoader
      variant="movie-detail-actors-title"
      className="movie-detail-actors-title-skeleton"
    />
    <div className="movie-detail-actors-scroll">
      <div className="movie-detail-actors-scroll-inner">
        <div className="movie-detail-actors-grid">
          {Array.from({ length: count }, (_, i) => (
            <MovieDetailActorSkeletonItem key={`actor-section-sk-${i}`} />
          ))}
        </div>
      </div>
    </div>
  </div>
);

/** Epizodda shu til videosi bormi */
const episodeHasLang = (ep, lang) => {
  const src = ep?.[lang];
  return typeof src === 'string' && src.trim() !== '' && src !== 'none';
};

const seasonEpisodeCount = (season, lang) =>
  season?.episodeCounts?.[lang] ?? (season?.episodes || []).filter((ep) => episodeHasLang(ep, lang)).length;

/** Mavsumda shu til videosi bormi */
const seasonHasLang = (season, lang) => seasonEpisodeCount(season, lang) > 0;

// Metadata preload asks the browser to limit idle preview buffering.
// A small seek asks the browser for a single frame when metadata alone has no frame.
function requestInitialPreviewFrame(video) {
  if (!video?.paused || video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) return;
  if (!Number.isFinite(video.duration) || video.duration <= 0) return;
  try {
    video.currentTime = Math.min(0.05, video.duration / 2);
  } catch {
    // Playback remains available when the media server cannot seek.
  }
}

const mediaCount = (movie, kind) => movie?.mediaCounts?.[kind] ??
  (Array.isArray(movie?.[kind]) ? movie[kind].filter((item) =>
    Boolean(typeof item === 'string' ? item : item?.src)).length : 0);

const clipTitleForLanguage = (clip, lang) => {
  const title = clip?.title;
  return title && typeof title === 'object' ? title[lang] || title.uz || title.ru || '' : String(title || '');
};

function findMediaSelectionIndex(items, selected) {
  if (!selected) return -1;
  const matches = (item) => item.src === selected.src &&
    JSON.stringify(item.title ?? '') === JSON.stringify(selected.title ?? '');
  const exact = items.findIndex((item) => item.index === selected.index && matches(item));
  if (exact >= 0) return exact;
  const sameMedia = items.findIndex(matches);
  return sameMedia >= 0 ? sameMedia : items.findIndex((item) => item.src === selected.src);
}

function useMovieMediaGallery(movieId, kind, selection, total) {
  const enabled = Boolean(movieId && selection && (selection.total ?? total) > 1);
  const query = useQuery({
    queryKey: ['movie-media-gallery', movieId, kind, selection?.version],
    enabled,
    staleTime: (query) => query.state.data?.version === selection?.version ? Infinity : 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: (count, error) => count < 1 && error.status !== 409,
    queryFn: async ({ signal }) => {
      try {
        return await fetchMovieMediaWindow(movieId, kind, { gallery: true, version: selection.version, signal });
      } catch (error) {
        if (error.status !== 409 || signal.aborted) throw error;
        return fetchMovieMediaWindow(movieId, kind, { gallery: true, signal });
      }
    },
  });
  const items = query.data?.items ?? [];
  const index = findMediaSelectionIndex(items, selection?.item);
  return {
    items: index >= 0 ? items : selection ? [selection.item] : [],
    currentIndex: Math.max(0, index),
    loading: enabled && query.isFetching,
    error: enabled && query.isError,
    removed: enabled && query.isSuccess && index < 0,
    retry: query.refetch,
  };
}

function mediaGalleryStatus(gallery, t) {
  if (gallery.loading) return <span role="status">{t('trailerFeed.loading', 'Yuklanmoqda…')}</span>;
  if (gallery.error) return (
    <span role="alert">
      {t('detail.mediaLoadError', 'Lavhalarni yuklab bo‘lmadi.')} <button type="button" onClick={() => gallery.retry()}>{t('trailerFeed.refresh', 'Yangilash')}</button>
    </span>
  );
  if (gallery.removed) return <span role="status">{t('detail.mediaChanged', 'Lavhalar ro‘yxati yangilandi.')}</span>;
  return null;
}

/** Season episode thumb — global qisim + video daqiqasi (metadata) */
const SeasonEpisodeThumb = ({ videoSrc, episodeNumber, lang = 'uz', onOpen, nodeRef }) => {
  const videoRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [durationMin, setDurationMin] = useState(null);

  useEffect(() => {
    setReady(false);
    setFailed(false);
    setDurationMin(null);
  }, [videoSrc]);

  useEffect(() => {
    if (!videoSrc || ready || failed) return undefined;
    const check = () => {
      const el = videoRef.current;
      if (!el) return;
      if (Number.isFinite(el.duration) && el.duration > 0) {
        setDurationMin(Math.max(1, Math.round(el.duration / 60)));
      }
      if (el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        setReady(true);
      }
    };
    check();
    const intervalId = window.setInterval(check, 200);
    const timeoutId = window.setTimeout(() => {
      const el = videoRef.current;
      if (el && el.readyState >= HTMLMediaElement.HAVE_METADATA) {
        if (Number.isFinite(el.duration) && el.duration > 0) {
          setDurationMin(Math.max(1, Math.round(el.duration / 60)));
        }
        setReady(true);
      } else {
        setFailed(true);
      }
    }, 20000);
    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(timeoutId);
    };
  }, [videoSrc, ready, failed]);

  const syncDuration = (el) => {
    if (el && Number.isFinite(el.duration) && el.duration > 0) {
      setDurationMin(Math.max(1, Math.round(el.duration / 60)));
    }
  };

  const markReady = (e) => {
    const el = e?.currentTarget || videoRef.current;
    syncDuration(el);
    if (el && el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      setReady(true);
      setFailed(false);
    }
  };

  const markFailed = () => {
    setFailed(true);
    setReady(false);
  };

  const showSkeleton = Boolean(videoSrc) && !ready && !failed;
  const showDurationSkeleton = Boolean(videoSrc) && !ready && !failed && durationMin == null;
  const partLabel =
    lang === 'ru' ? `${episodeNumber} серия` : `${episodeNumber} qisim`;
  const durationLabel =
    durationMin != null
      ? lang === 'ru'
        ? `${durationMin} мин`
        : `${durationMin} daqiqa`
      : '';

  return (
    <div
      ref={nodeRef}
      className={`movie-detail-episode-item${showSkeleton ? ' movie-detail-episode-item--loading' : ''}`}
      onClick={() => onOpen?.(videoSrc)}
      onMouseEnter={(e) => {
        const v = e.currentTarget.querySelector('video');
        if (v) v.play().catch(() => {});
      }}
      onMouseLeave={(e) => {
        const v = e.currentTarget.querySelector('video');
        if (v) {
          v.pause();
          if (v.readyState >= HTMLMediaElement.HAVE_METADATA) v.currentTime = 0;
        }
      }}
      aria-busy={showSkeleton || undefined}
    >
      {showSkeleton && (
        <SkeletonLoader
          variant="movie-detail-episode"
          className="movie-detail-episode-skeleton"
        />
      )}
      {!failed && (
        <video
          ref={videoRef}
          key={videoSrc}
          src={videoSrc}
          preload="metadata"
          muted
          loop
          playsInline
          className={`movie-detail-episode-video${showSkeleton ? ' movie-detail-episode-video--loading' : ''}`}
          onLoadedData={markReady}
          onLoadedMetadata={(e) => {
            syncDuration(e.currentTarget);
            requestInitialPreviewFrame(e.currentTarget);
            markReady(e);
          }}
          onCanPlay={markReady}
          onError={markFailed}
        />
      )}
      {showSkeleton ? (
        <SkeletonLoader
          variant="movie-detail-episode-part"
          className="movie-detail-episode-part-skeleton"
        />
      ) : (
        <span className="movie-detail-episode-part">{partLabel}</span>
      )}
      {showDurationSkeleton ? (
        <SkeletonLoader
          variant="movie-detail-episode-duration"
          className="movie-detail-episode-duration-skeleton"
        />
      ) : durationMin != null ? (
        <span className="movie-detail-episode-duration">{durationLabel}</span>
      ) : null}
    </div>
  );
};

/** Clip thumb — skeleton until preview video is ready from server */
const MovieDetailClipThumb = ({ clip, onOpen, nodeRef }) => {
  const videoRef = useRef(null);
  const videoSrc = clip?.src ? encodeURI(clip.src) : '';
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setReady(false);
    setFailed(false);
  }, [videoSrc]);

  useEffect(() => {
    if (!videoSrc || ready || failed) return undefined;
    const check = () => {
      const el = videoRef.current;
      if (el && el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        setReady(true);
      }
    };
    check();
    const intervalId = window.setInterval(check, 200);
    const timeoutId = window.setTimeout(() => {
      const el = videoRef.current;
      if (el && el.readyState >= HTMLMediaElement.HAVE_METADATA) {
        setReady(true);
      } else {
        setFailed(true);
      }
    }, 20000);
    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(timeoutId);
    };
  }, [videoSrc, ready, failed]);

  const markReady = (e) => {
    const el = e?.currentTarget || videoRef.current;
    if (el && el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      setReady(true);
      setFailed(false);
    }
  };

  const markFailed = () => {
    setFailed(true);
    setReady(false);
  };

  const showSkeleton = Boolean(videoSrc) && !ready && !failed;

  return (
    <div
      ref={nodeRef}
      className={`movie-detail-clip-item${showSkeleton ? ' movie-detail-clip-item--loading' : ''}`}
      role="button"
      tabIndex={0}
      onClick={() => onOpen?.(clip)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen?.(clip);
        }
      }}
      onMouseEnter={(e) => {
        const v = e.currentTarget.querySelector('video');
        if (v) v.play().catch(() => {});
      }}
      onMouseLeave={(e) => {
        const v = e.currentTarget.querySelector('video');
        if (v) {
          v.pause();
          if (v.readyState >= HTMLMediaElement.HAVE_METADATA) v.currentTime = 0;
        }
      }}
      aria-busy={showSkeleton || undefined}
    >
      <div className="movie-detail-clip-media">
        {showSkeleton && (
          <SkeletonLoader
            variant="movie-detail-clip-media"
            className="movie-detail-clip-media-skeleton"
          />
        )}
        {!failed && videoSrc && (
          <video
            ref={videoRef}
            key={videoSrc}
            src={videoSrc}
            preload="metadata"
            muted
            loop
            playsInline
            className={`movie-detail-clip-video${showSkeleton ? ' movie-detail-clip-video--loading' : ''}`}
            onLoadedData={markReady}
            onLoadedMetadata={(e) => {
              requestInitialPreviewFrame(e.currentTarget);
              markReady(e);
            }}
            onCanPlay={markReady}
            onError={markFailed}
          />
        )}
        {ready && <span className="movie-detail-clip-play" aria-hidden />}
      </div>
      {showSkeleton ? (
        <div className="movie-detail-clip-info movie-detail-clip-info--skeleton">
          <SkeletonLoader
            variant="movie-detail-clip-title"
            className="movie-detail-clip-title-skeleton"
          />
          <SkeletonLoader
            variant="movie-detail-clip-title"
            className="movie-detail-clip-title-skeleton movie-detail-clip-title-skeleton--short"
          />
        </div>
      ) : clip.title ? (
        <div className="movie-detail-clip-info">
          <span className="movie-detail-clip-title">{clip.title}</span>
        </div>
      ) : null}
    </div>
  );
};

/** Scene still thumb — skeleton until image loads; size matches .movie-detail-scene-item */
const MovieDetailSceneThumb = ({ src, index, onOpen, nodeRef }) => {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setReady(false);
    setFailed(false);
  }, [src]);

  const showSkeleton = Boolean(src) && !ready && !failed;

  return (
    <button
      ref={nodeRef}
      type="button"
      className={`movie-detail-scene-item${showSkeleton ? ' movie-detail-scene-item--loading' : ''}`}
      onClick={() => onOpen?.(index)}
      aria-busy={showSkeleton || undefined}
    >
      {showSkeleton && (
        <SkeletonLoader
          variant="movie-detail-scene"
          className="movie-detail-scene-skeleton"
        />
      )}
      {!failed && src && (
        <img
          src={encodeURI(src)}
          alt=""
          className={`movie-detail-scene-img${showSkeleton ? ' movie-detail-scene-img--loading' : ''}`}
          draggable={false}
          onLoad={() => {
            setReady(true);
            setFailed(false);
          }}
          onError={() => {
            setFailed(true);
            setReady(false);
          }}
        />
      )}
    </button>
  );
};

/** Film haqida preview — descriptionImg faqat shu blokda (modalda yo‘q) */
const MovieDetailDescriptionImg = ({ src }) => {
  const sectionRef = useRef(null);
  const visible = useSectionInView(sectionRef);
  const [activated, setActivated] = useState(false);
  useEffect(() => {
    if (visible) setActivated(true);
  }, [visible]);
  const imgSrc = activated ? normalizeImagePath(src) : '';
  const img = useImageReady(imgSrc);
  const showSkeleton = !activated || img.showSkeleton;

  return (
    <div
      ref={sectionRef}
      className={`movie-detail-description-img-wrap${
        showSkeleton ? ' movie-detail-description-img-wrap--loading' : ''
      }`}
      aria-busy={showSkeleton || undefined}
    >
      {showSkeleton && (
        <SkeletonLoader
          variant="movie-detail-desc-img"
          className="movie-detail-description-img-skeleton"
        />
      )}
      {imgSrc && (
        <img
          ref={img.imgRef}
          src={imgSrc}
          alt=""
          className="movie-detail-description-img"
          onLoad={img.onLoad}
          onError={img.onError}
        />
      )}
    </div>
  );
};

const PLAYBACK_RESOURCES = ['ads'];
const CAST_RESOURCES = ['actors', 'artists', 'movieCastCounts'];

const MovieDetail = () => {
  const { id } = useParams();
  return (
    <MovieDetailRows key={id}>
      <MovieDetailContent id={id} />
    </MovieDetailRows>
  );
};

const MovieDetailContent = ({ id }) => {
  useMiniVideoDetailPage();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const { isLoggedIn } = useAuth();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const [selectedVideoUrl, setSelectedVideoUrl] = useState(null);
  const [seasonsLang, setSeasonsLang] = useState(i18n.language === 'uz' ? 'uz' : 'ru');
  const { contentLang } = useContentLanguage();
  const [selectedSeason, setSelectedSeason] = useState(null);
  const [showDescriptionModal, setShowDescriptionModal] = useState(false);
  const [showMoreModal, setShowMoreModal] = useState(false);
  const [showActionsModal, setShowActionsModal] = useState(false);
  const [descSheetOpen, setDescSheetOpen] = useState(false);
  const [descClosing, setDescClosing] = useState(false);
  const [modalTranslateY, setModalTranslateY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const modalRef = React.useRef(null);
  const modalContentRef = React.useRef(null);
  const commentsModalRef = useRef(null);
  const commentsSectionRef = useRef(null);
  const commentsVisible = useSectionInView(commentsSectionRef);
  const [commentsRequested, setCommentsRequested] = useState(false);
  useEffect(() => {
    if (commentsVisible) setCommentsRequested(true);
  }, [commentsVisible]);
  const [commentsCount, setCommentsCount] = useState(0);
  const [sceneSelection, setSceneSelection] = useState(null);
  const [clipSelection, setClipSelection] = useState(null);
  const [showRatingModal, setShowRatingModal] = useState(false);
  const [movieRatingValue, setMovieRatingValue] = useState(0);
  const [userLastVote, setUserLastVote] = useState(null);
  const [ratingLogosReady, setRatingLogosReady] = useState({});
  const { fetchMovieByIdRemote } = useMoviesApi();
  const { allActors, actorsLoading } = useActorsApi();
  const { getArtistById, artistsLoading: musicApiLoading } = useMusicApi();
  const modalHeaderRef = React.useRef(null);
  const isDraggingRef = React.useRef(false);
  const modalStartYRef = React.useRef(0);
  const descClosingRef = React.useRef(false);
  const descCloseTimerRef = React.useRef(null);
  const DESC_CLOSE_MS = 320;

  const movieId = Number(id);
  const validMovieId = /^\d+$/.test(id) && Number.isSafeInteger(movieId) && movieId > 0;

  const movieQuery = useQuery({
    queryKey: ['movie-detail', movieId],
    queryFn: ({ signal }) => fetchMovieByIdRemote(movieId, signal, { view: 'detail' }),
    enabled: validMovieId,
    staleTime: 5 * 60_000,
    retry: (failureCount, error) => error.status !== 404 && failureCount < 1,
  });
  const movie = movieQuery.data;
  const sceneCount = mediaCount(movie, 'scenes');
  const clipCount = mediaCount(movie, 'clips');
  const sceneGallery = useMovieMediaGallery(movie?.id, 'scenes', sceneSelection, sceneCount);
  const clipGallery = useMovieMediaGallery(movie?.id, 'clips', clipSelection, clipCount);
  const activeClip = clipGallery.items[clipGallery.currentIndex];
  const resources = useHomeResources();
  const castCountsQuery = useQuery({
    queryKey: ['movie-cast-counts', movieId],
    queryFn: ({ signal }) => fetchMovieCastCounts(movieId, signal),
    enabled: Boolean(movie && resources?.keys.includes('movieCastCounts')),
    staleTime: 5 * 60_000,
  });
  useHomeResourceRequest(validMovieId ? PLAYBACK_RESOURCES : null);
  const movieLikeCount = movie?.like;
  const movieDislikeCount = movie?.dislike;
  useEffect(() => {
    setRatingLogosReady({});
  }, [movie?.id]);

  useEffect(() => {
    document.body.classList.add('movie-detail-page-active');
    return () => document.body.classList.remove('movie-detail-page-active');
  }, []);

  // Rating logolari — keshda onLoad kelmasa ham
  useEffect(() => {
    if (!movie) return undefined;
    const logos = [
      movie.category !== 'anonslar' && movie.rating != null && movie.rating !== '' && movie.rating !== 'none'
        ? { key: 'vl', src: '/img/vlplay_preview_rev_1.png' }
        : null,
      movie.ratingImdb != null && movie.ratingImdb !== '' && movie.ratingImdb !== 'none'
        ? { key: 'imdb', src: '/img/imdbnew.png' }
        : null,
      movie.ratingKinopoisk != null && movie.ratingKinopoisk !== '' && movie.ratingKinopoisk !== 'none'
        ? { key: 'kp', src: '/img/kinopoisk.jpg' }
        : null,
      movie.ratingNetflix != null && movie.ratingNetflix !== '' && movie.ratingNetflix !== 'none'
        ? { key: 'netflix', src: '/img/nettttflixxx.webp' }
        : null,
    ].filter(Boolean);

    const cleanups = logos.map(({ key, src }) => {
      const img = new Image();
      const done = () =>
        setRatingLogosReady((p) => (p[key] ? p : { ...p, [key]: true }));
      img.onload = done;
      img.onerror = done;
      img.src = src;
      if (img.complete) done();
      const soft = window.setTimeout(done, 12000);
      return () => {
        img.onload = null;
        img.onerror = null;
        window.clearTimeout(soft);
      };
    });

    return () => cleanups.forEach((fn) => fn());
  }, [movie?.id, movie?.rating, movie?.ratingImdb, movie?.ratingKinopoisk, movie?.ratingNetflix, movie?.category]);

  useEffect(() => {
    setCommentsCount(0);
  }, [movie?.id]);

  useEffect(() => {
    setSceneSelection(null);
    setClipSelection(null);
  }, [movie?.id]);

  useEffect(() => {
    if (!movie) return;
    setMovieRatingValue(Number(movie.rating) || 0);
    setUserLastVote(null);

    if (!isLoggedIn || movie.id == null) return undefined;

    let cancelled = false;
    (async () => {
      try {
        const data = await fetchMyMovieRating(movie.id);
        if (cancelled) return;
        const vote = data?.item?.value;
        setUserLastVote(
          Number.isFinite(Number(vote)) && vote >= 1 && vote <= 10
            ? Math.floor(Number(vote))
            : null
        );
      } catch {
        if (!cancelled) setUserLastVote(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [movie, isLoggedIn]);

  const movieCast = useMemo(() => {
    if (!Array.isArray(movie?.actors)) return [];

    const castPending = actorsLoading || musicApiLoading;

    return movie.actors
      .map((castId, index) => {
        const normalizedId =
          typeof castId === 'number' ? castId : parseInt(castId, 10);
        const actor = Number.isNaN(normalizedId)
          ? undefined
          : allActors.find((item) => item.id === normalizedId);

        if (actor) {
          return {
            key: `actor-${actor.id}`,
            id: actor.id,
            image: actor.image,
            name: actor.name || {},
            info: actor.info || {},
            route: `/actor/${actor.id}`,
            rawId: castId,
            resolved: true,
          };
        }

        const artist = getArtistById(castId);
        if (artist) {
          return {
            key: `artist-${artist.id}`,
            id: artist.id,
            image: artist.img || artist.imgArtist || '/img/movie1.jpg',
            name: { uz: artist.name, ru: artist.name },
            info: {
              uz: artist.description || '',
              ru: artist.description || '',
            },
            route: `/music/artist/${artist.id}`,
            rawId: castId,
            resolved: true,
          };
        }

        /* Film actors[] da ID bor — API hali kelmagan: real slot + loader */
        if (castPending) {
          return {
            key: `pending-${String(castId)}-${index}`,
            id: castId,
            image: '',
            name: {},
            info: {},
            route: '#',
            rawId: castId,
            resolved: false,
          };
        }

        return null;
      })
      .filter(Boolean);
  }, [movie?.actors, allActors, getArtistById, actorsLoading, musicApiLoading]);

  const actorsSectionPending = movieCast.some((a) => a.resolved === false);

  useEffect(() => {
    if (!movie?.seasons?.length) {
      setSelectedSeason(null);
      return;
    }
    const seasonsForLang = movie.seasons.filter((s) => seasonHasLang(s, seasonsLang));
    const pool = seasonsForLang.length ? seasonsForLang : movie.seasons;
    if (selectedSeason === null) {
      setSelectedSeason(pool[0]?.seasonNumber ?? null);
      return;
    }
    const existsForLang = seasonsForLang.some((s) => s.seasonNumber === selectedSeason);
    if (!existsForLang) {
      setSelectedSeason(pool[0]?.seasonNumber ?? null);
    }
  }, [movie, selectedSeason, seasonsLang]);

  useEffect(() => {
    if (!movie?.seasons?.length) return;
    const hasUz = movie.seasons.some((s) => seasonHasLang(s, 'uz'));
    const hasRu = movie.seasons.some((s) => seasonHasLang(s, 'ru'));
    if (seasonsLang === 'ru' && !hasRu && hasUz) setSeasonsLang('uz');
    else if (seasonsLang === 'uz' && !hasUz && hasRu) setSeasonsLang('ru');
  }, [movie, seasonsLang]);

  const finishDescriptionClose = useCallback(() => {
    if (descCloseTimerRef.current) {
      window.clearTimeout(descCloseTimerRef.current);
      descCloseTimerRef.current = null;
    }
    setShowDescriptionModal(false);
    setDescSheetOpen(false);
    setDescClosing(false);
    setIsDragging(false);
    setModalTranslateY(0);
    isDraggingRef.current = false;
    descClosingRef.current = false;
  }, []);

  const beginDescriptionClose = useCallback(() => {
    if (descClosingRef.current) return;
    if (typeof window !== 'undefined' && window.innerWidth > 768) {
      setShowDescriptionModal(false);
      return;
    }
    descClosingRef.current = true;
    setIsDragging(false);
    isDraggingRef.current = false;
    const h = modalContentRef.current?.offsetHeight || Math.round(window.innerHeight * 0.5);
    setModalTranslateY((prev) => (prev > 0 ? Math.max(prev, h + 24) : h + 24));
    setDescSheetOpen(false);
    setDescClosing(true);
    descCloseTimerRef.current = window.setTimeout(finishDescriptionClose, DESC_CLOSE_MS);
  }, [finishDescriptionClose]);

  const { releaseHistory: releaseDescriptionHistory } = useModalHardwareBack({
    historyKey: 'violetMovieDescription',
    isOpen: showDescriptionModal && !descClosing,
    onCloseFromHardware: beginDescriptionClose,
  });

  const closeDescriptionModal = useCallback(() => {
    if (descClosingRef.current) return;
    releaseDescriptionHistory();
    beginDescriptionClose();
  }, [beginDescriptionClose, releaseDescriptionHistory]);

  useEffect(() => {
    if (!showDescriptionModal) {
      setDescSheetOpen(false);
      setDescClosing(false);
      return undefined;
    }
    if (typeof window !== 'undefined' && window.innerWidth > 768) {
      setDescSheetOpen(true);
      return undefined;
    }
    if (descCloseTimerRef.current) {
      window.clearTimeout(descCloseTimerRef.current);
      descCloseTimerRef.current = null;
    }
    descClosingRef.current = false;
    setDescClosing(false);
    setModalTranslateY(0);
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => setDescSheetOpen(true));
    });
    return () => cancelAnimationFrame(id);
  }, [showDescriptionModal]);

  useEffect(() => () => {
    if (descCloseTimerRef.current) window.clearTimeout(descCloseTimerRef.current);
  }, []);

  useEffect(() => {
    if (showDescriptionModal) {
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = '';
      };
    }
    document.body.style.overflow = '';
  }, [showDescriptionModal]);

  // SEO: title (movies.js), description, og:image, JSON-LD — Google uchun kuchaytirilgan
  useEffect(() => {
    if (!movie) return;
    const lang = contentLang;
    // movies.js title.uz / title.ru — to'g'ri ishlatiladi
    const pageTitle = movie.title?.[lang] || movie.title?.uz || movie.title?.ru || '';
    const pageDesc = getDescriptionText();
    const imgUrl = movie.titleImg?.[lang] || movie.titleImg?.uz || movie.titleImg?.ru
      || movie.homeImg?.[lang] || movie.homeImg?.uz || movie.homeImg?.ru;
    const fullImgUrl = imgUrl ? `${window.location.origin}${imgUrl}` : '';
    const canonicalUrl = `${window.location.origin}/movie/${movie.id}`;
    const genres = movie.genre?.[lang] || movie.genre?.uz || movie.genre?.ru || [];
    const keywords = Array.isArray(genres) ? genres.join(', ') : (genres || '');

    const setMeta = (name, content, isProperty = false) => {
      const attr = isProperty ? 'property' : 'name';
      let el = document.querySelector(`meta[${attr}="${name}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, name);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content || '');
    };

    const setLink = (rel, href) => {
      let el = document.querySelector(`link[rel="${rel}"]`);
      if (!el) {
        el = document.createElement('link');
        el.setAttribute('rel', rel);
        document.head.appendChild(el);
      }
      el.setAttribute('href', href);
    };

    // Title — movies.js title.uz / title.ru
    document.title = pageTitle ? `${pageTitle} | Violet Movie - Filmlar onlayn` : 'Violet Movie - Filmlar onlayn';
    setMeta('description', pageDesc?.substring(0, 160) || '');
    setMeta('keywords', `${pageTitle}, ${keywords}, film, kino, online, Violet Movie`.trim());

    // Open Graph
    setMeta('og:title', pageTitle ? `${pageTitle} | Violet Movie` : 'Violet Movie', true);
    setMeta('og:description', pageDesc?.substring(0, 160) || '', true);
    setMeta('og:image', fullImgUrl, true);
    setMeta('og:url', canonicalUrl, true);
    setMeta('og:type', 'video.movie', true);
    setMeta('og:site_name', 'Violet Movie', true);
    setMeta('og:locale', lang === 'ru' ? 'ru_RU' : 'uz_UZ', true);
    setMeta('og:locale:alternate', lang === 'ru' ? 'uz_UZ' : 'ru_RU', true);

    // Twitter Card
    setMeta('twitter:card', 'summary_large_image');
    setMeta('twitter:title', pageTitle ? `${pageTitle} | Violet Movie` : 'Violet Movie');
    setMeta('twitter:description', pageDesc?.substring(0, 160) || '');
    setMeta('twitter:image', fullImgUrl);

    // Canonical URL
    setLink('canonical', canonicalUrl);

    // JSON-LD — Google rich results (rejting, yil, aktyorlar)
    const descData = movie.description?.[lang] || movie.description?.uz || movie.description?.ru;
    const year = (typeof descData === 'object' && descData?.year) || movie.specs?.year;
    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'Movie',
      name: pageTitle,
      description: pageDesc?.substring(0, 200) || '',
      image: fullImgUrl,
      datePublished: year ? `${year}-01-01` : undefined,
      ...(movie.ratingImdb && { aggregateRating: { '@type': 'AggregateRating', ratingValue: movie.ratingImdb, bestRating: 10, worstRating: 0 } }),
      ...(Array.isArray(genres) && genres.length && { genre: genres })
    };
    let scriptEl = document.getElementById('movie-json-ld');
    if (scriptEl) scriptEl.remove();
    scriptEl = document.createElement('script');
    scriptEl.id = 'movie-json-ld';
    scriptEl.type = 'application/ld+json';
    scriptEl.textContent = JSON.stringify(jsonLd);
    document.head.appendChild(scriptEl);

    return () => {
      document.title = 'Violet Movie - Filmlar onlayn';
      document.getElementById('movie-json-ld')?.remove();
    };
  }, [movie, contentLang]);

  // Mobile modal touchmove — passive: false (preventDefault uchun)
  const handleModalTouchMove = (e) => {
    if (window.innerWidth <= 768 && isDraggingRef.current && !descClosingRef.current) {
      e.preventDefault();
      e.stopPropagation();
      const currentY = e.touches[0].clientY;
      const deltaY = currentY - modalStartYRef.current;
      if (deltaY > 0) {
        setModalTranslateY(deltaY);
      } else {
        setModalTranslateY(0);
      }
    }
  };

  useEffect(() => {
    if (!showDescriptionModal || !modalHeaderRef.current) return;
    const el = modalHeaderRef.current;
    const handler = handleModalTouchMove;
    el.addEventListener('touchmove', handler, { passive: false });
    return () => el.removeEventListener('touchmove', handler);
  }, [showDescriptionModal]);

  const detailRef = useRef(null);
  const sheetRef = useRef(null);
  const pinRef = useRef(null);
  const sheetDragRef = useRef({
    active: false,
    mode: null,
    startY: 0,
    startX: 0,
    canDrag: false,
    locked: false,
    rawDy: 0,
    lastY: 0,
    lastT: 0,
    velocity: 0,
  });
  const isImmersiveRef = useRef(false);
  const sheetSettlingRef = useRef(null);
  const settleTimerRef = useRef(null);
  const [isImmersive, setIsImmersive] = useState(false);
  const [sheetDragProgress, setSheetDragProgress] = useState(0);
  const [isSheetDragging, setIsSheetDragging] = useState(false);
  const [sheetGesture, setSheetGesture] = useState(null);
  const [sheetSettling, setSheetSettling] = useState(null);
  const [sheetSnap, setSheetSnap] = useState(false);

  const emptySheetDrag = () => ({
    active: false,
    mode: null,
    startY: 0,
    startX: 0,
    canDrag: false,
    locked: false,
    rawDy: 0,
    lastY: 0,
    lastT: 0,
    velocity: 0,
  });

  const isDetailMobile = () =>
    typeof window !== 'undefined' && window.innerWidth <= 900;

  const sheetThreshold = () =>
    (typeof window !== 'undefined' ? window.innerHeight : 800) * 0.35;

  const setSheetProgress = (progress) => {
    setSheetDragProgress(Math.max(0, Math.min(1, progress)));
  };

  const clearSettleTimer = () => {
    if (settleTimerRef.current) {
      clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  };

  const resetSheetVisual = () => {
    setSheetProgress(0);
    setIsSheetDragging(false);
    setSheetGesture(null);
    setSheetSettling(null);
    sheetSettlingRef.current = null;
    sheetDragRef.current = emptySheetDrag();
  };

  const snapThenClearMotion = (apply) => {
    setSheetSnap(true);
    apply();
    requestAnimationFrame(() => {
      requestAnimationFrame(() => setSheetSnap(false));
    });
  };

  const animateCommitExpand = () => {
    if (sheetSettlingRef.current === 'expand') return;
    clearSettleTimer();
    setIsSheetDragging(false);
    setSheetGesture('expand');
    setSheetSettling('expand');
    sheetSettlingRef.current = 'expand';
    requestAnimationFrame(() => setSheetProgress(1));
    settleTimerRef.current = setTimeout(() => {
      sheetSettlingRef.current = null;
      snapThenClearMotion(() => {
        isImmersiveRef.current = true;
        setIsImmersive(true);
        setSheetSettling(null);
        setSheetGesture(null);
        setSheetProgress(0);
      });
    }, 420);
  };

  const animateCommitCollapse = () => {
    if (sheetSettlingRef.current === 'collapse') return;
    clearSettleTimer();
    setIsSheetDragging(false);
    setSheetGesture('collapse');
    setSheetSettling('collapse');
    sheetSettlingRef.current = 'collapse';
    requestAnimationFrame(() => setSheetProgress(1));
    settleTimerRef.current = setTimeout(() => {
      sheetSettlingRef.current = null;
      snapThenClearMotion(() => {
        isImmersiveRef.current = false;
        setIsImmersive(false);
        setSheetSettling(null);
        setSheetGesture(null);
        setSheetProgress(0);
      });
    }, 420);
  };

  const updateSheetVelocity = (clientY) => {
    const now = performance.now();
    const prev = sheetDragRef.current;
    const dt = Math.max(now - (prev.lastT || now), 1);
    const vy = (clientY - (prev.lastY || clientY)) / dt;
    sheetDragRef.current.lastY = clientY;
    sheetDragRef.current.lastT = now;
    sheetDragRef.current.velocity = prev.velocity * 0.65 + vy * 0.35;
  };

  const shouldCommitSheet = (rawAbs, velocitySigned, direction) => {
    const threshold = sheetThreshold();
    if (rawAbs >= threshold) return true;
    const flingOk = direction === 'expand' ? velocitySigned >= 0.72 : velocitySigned <= -0.72;
    return flingOk && rawAbs >= threshold * 0.18;
  };

  const handleSheetTouchStart = (e) => {
    if (!isDetailMobile() || isImmersiveRef.current || sheetSettlingRef.current) return;
    const scrollEl = sheetRef.current;
    if (!scrollEl || scrollEl.scrollTop > 2) return;
    const touch = e.touches[0];
    if (!touch) return;
    const now = performance.now();
    sheetDragRef.current = {
      active: true,
      mode: 'expand',
      startY: touch.clientY,
      startX: touch.clientX,
      canDrag: true,
      locked: false,
      rawDy: 0,
      lastY: touch.clientY,
      lastT: now,
      velocity: 0,
    };
  };

  const handleSheetTouchMove = (e) => {
    const drag = sheetDragRef.current;
    if (
      !drag.active ||
      drag.mode !== 'expand' ||
      !drag.canDrag ||
      isImmersiveRef.current ||
      sheetSettlingRef.current
    ) {
      return;
    }
    const touch = e.touches[0];
    if (!touch) return;
    const rawDy = touch.clientY - drag.startY;
    const dx = Math.abs(touch.clientX - drag.startX);

    if (rawDy < -18 && !drag.locked) {
      sheetDragRef.current.canDrag = false;
      resetSheetVisual();
      return;
    }
    if (rawDy <= 0) return;
    if (!drag.locked) {
      if (rawDy < 18 || rawDy < dx * 1.15) return;
      sheetDragRef.current.locked = true;
      setSheetGesture('expand');
      setIsSheetDragging(true);
    }
    if (e.cancelable) e.preventDefault();
    updateSheetVelocity(touch.clientY);
    sheetDragRef.current.rawDy = rawDy;
    setSheetProgress(Math.min(rawDy / (sheetThreshold() * 1.25), 1));
  };

  const handleSheetTouchEnd = () => {
    const drag = sheetDragRef.current;
    if (!drag.active || drag.mode !== 'expand') return;
    const rawDy = drag.rawDy;
    const velocity = drag.velocity;
    const wasLocked = drag.locked;
    sheetDragRef.current = emptySheetDrag();
    setIsSheetDragging(false);
    if (wasLocked && shouldCommitSheet(rawDy, velocity, 'expand')) {
      animateCommitExpand();
    } else {
      setSheetGesture(null);
      requestAnimationFrame(() => setSheetProgress(0));
    }
  };

  const isCollapseIgnoreTarget = (target) => {
    if (!(target instanceof Element)) return false;
    return Boolean(
      target.closest('.watch-modal-control-btn') ||
        target.closest('.watch-modal-bottom-controls') ||
        target.closest('.watch-modal-progress-container') ||
        target.closest('input') ||
        target.closest('button')
    );
  };

  const handleCollapseTouchStart = (e) => {
    if (!isDetailMobile() || !isImmersiveRef.current || sheetSettlingRef.current) return;
    if (isCollapseIgnoreTarget(e.target)) return;
    const touch = e.touches[0];
    if (!touch) return;
    const now = performance.now();
    sheetDragRef.current = {
      active: true,
      mode: 'collapse',
      startY: touch.clientY,
      startX: touch.clientX,
      canDrag: true,
      locked: false,
      rawDy: 0,
      lastY: touch.clientY,
      lastT: now,
      velocity: 0,
    };
  };

  const handleCollapseTouchMove = (e) => {
    const drag = sheetDragRef.current;
    if (
      !drag.active ||
      drag.mode !== 'collapse' ||
      !drag.canDrag ||
      !isImmersiveRef.current ||
      sheetSettlingRef.current
    ) {
      return;
    }
    const touch = e.touches[0];
    if (!touch) return;
    const rawDy = touch.clientY - drag.startY;
    const upDy = -rawDy;
    const dx = Math.abs(touch.clientX - drag.startX);
    if (rawDy > 18 && !drag.locked) {
      sheetDragRef.current.canDrag = false;
      resetSheetVisual();
      return;
    }
    if (upDy <= 0) return;
    if (!drag.locked) {
      if (upDy < 18 || upDy < dx * 1.15) return;
      sheetDragRef.current.locked = true;
      setSheetGesture('collapse');
      setIsSheetDragging(true);
    }
    if (e.cancelable) e.preventDefault();
    updateSheetVelocity(touch.clientY);
    sheetDragRef.current.rawDy = rawDy;
    setSheetProgress(Math.min(upDy / (sheetThreshold() * 1.25), 1));
  };

  const handleCollapseTouchEnd = () => {
    const drag = sheetDragRef.current;
    if (!drag.active || drag.mode !== 'collapse') return;
    const upDy = Math.max(-drag.rawDy, 0);
    const velocity = drag.velocity;
    const wasLocked = drag.locked;
    const progressSnapshot = Math.min(upDy / (sheetThreshold() * 1.25), 1);
    sheetDragRef.current = emptySheetDrag();
    setIsSheetDragging(false);
    if (wasLocked && shouldCommitSheet(upDy, velocity, 'collapse')) {
      animateCommitCollapse();
    } else if (wasLocked && progressSnapshot > 0.02) {
      requestAnimationFrame(() => {
        setSheetProgress(0);
        requestAnimationFrame(() => setSheetGesture(null));
      });
    } else {
      setSheetGesture(null);
      setSheetProgress(0);
    }
  };

  const sheetHandlersRef = useRef({
    onExpandMove: handleSheetTouchMove,
    onCollapseMove: handleCollapseTouchMove,
  });
  sheetHandlersRef.current.onExpandMove = handleSheetTouchMove;
  sheetHandlersRef.current.onCollapseMove = handleCollapseTouchMove;

  useEffect(() => {
    if (sheetRef.current) sheetRef.current.scrollTop = 0;
    isImmersiveRef.current = false;
    setIsImmersive(false);
    resetSheetVisual();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(
    () => () => {
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
    },
    []
  );

  useEffect(() => {
    const root = detailRef.current;
    if (!root) return undefined;
    const syncStage = () => {
      if (window.innerWidth > 900) {
        root.style.removeProperty('--movie-detail-stage');
        return;
      }
      const height = root.getBoundingClientRect().height;
      if (height > 0) root.style.setProperty('--movie-detail-stage', `${Math.round(height)}px`);
    };
    syncStage();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(syncStage);
    observer?.observe(root);
    window.addEventListener('resize', syncStage);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', syncStage);
    };
  }, [movie?.id]);

  useEffect(() => {
    const scrollEl = sheetRef.current;
    const pinEl = pinRef.current;
    if (!scrollEl && !pinEl) return undefined;
    const onScrollMove = (e) => sheetHandlersRef.current.onExpandMove(e);
    const onPinMove = (e) => sheetHandlersRef.current.onCollapseMove(e);
    scrollEl?.addEventListener('touchmove', onScrollMove, { passive: false });
    pinEl?.addEventListener('touchmove', onPinMove, { passive: false });
    return () => {
      scrollEl?.removeEventListener('touchmove', onScrollMove);
      pinEl?.removeEventListener('touchmove', onPinMove);
    };
  }, [movie?.id]);

  if (!movie) {
    if (validMovieId && movieQuery.isPending) {
      return (
        <>
        <div className="movie-detail movie-detail--loading" aria-busy="true">
          <div className="movie-detail-bg-block">
            <div className="movie-detail-container">
              <div className="movie-detail-content">
                <div className="movie-detail-image-block">
                  <div className="movie-detail-image">
                    <div className="video-player-controls trailer-modal-video-wrapper">
                      <div className="trailer-modal-media-slot" />
                    </div>
                  </div>
                </div>
                <div className="movie-detail-info-block">
                  <div className="movie-detail-info">
                    <div className="view-count-heading">
                      <h1 className="movie-detail-title">
                        <SkeletonLoader variant="movie-detail-page-title" />
                      </h1>
                      <div className="movie-detail-views-row">
                        <SkeletonLoader variant="view-count-text" />
                      </div>
                    </div>
                    <div className="movie-detail-meta-row">
                      <div className="movie-detail-meta-left">
                        <div className="movie-detail-rating movie-detail-rating--skeleton" aria-hidden="true">
                          {Array.from({ length: 4 }, (_, i) => (
                            <div
                              key={`rating-sk-${i}`}
                              className="movie-detail-rating-item movie-detail-rating-item--skeleton"
                            >
                              <SkeletonLoader variant="movie-detail-meta-rating" />
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="movie-detail-meta-right movie-detail-actions movie-detail-actions--skeleton" aria-hidden="true">
                        <SkeletonLoader variant="movie-detail-meta-action" className="movie-detail-meta-action--comment" />
                        <SkeletonLoader variant="movie-detail-meta-action" className="movie-detail-meta-action--rate" />
                        <SkeletonLoader variant="movie-detail-meta-action" className="movie-detail-action-btn-wishlist movie-detail-meta-action--save" />
                        <SkeletonLoader variant="movie-detail-meta-action" className="repost-btn movie-detail-action-btn movie-detail-meta-action--repost" />
                        <SkeletonLoader variant="movie-detail-meta-action" className="movie-detail-meta-action--share" />
                        <SkeletonLoader variant="movie-detail-meta-action" className="movie-detail-actions-more-btn movie-detail-meta-action--more" />
                      </div>
                    </div>
                    <div className="movie-detail-description movie-detail-description--skeleton movie-detail-description--has-img" aria-hidden="true">
                      <div className="movie-detail-description-img-wrap">
                        <SkeletonLoader
                          variant="movie-detail-desc-img"
                          className="movie-detail-description-img-skeleton"
                        />
                      </div>
                      <div className="movie-detail-description-inner">
                        <div className="movie-detail-description-content">
                          <div className="movie-detail-description-header">
                            <SkeletonLoader
                              variant="movie-detail-desc-title"
                              className="movie-detail-description-header-skeleton"
                            />
                          </div>
                          <div className="movie-detail-description-text">
                            <SkeletonLoader
                              variant="movie-detail-desc-preview"
                              className="movie-detail-description-preview-skeleton"
                            />
                            <SkeletonLoader
                              variant="movie-detail-desc-preview"
                              className="movie-detail-description-preview-skeleton movie-detail-description-preview-skeleton--short"
                            />
                            <SkeletonLoader
                              variant="movie-detail-desc-more"
                              className="movie-detail-description-more-btn-skeleton"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="movie-detail-seasons movie-detail-seasons--skeleton" aria-hidden="true">
                      <div className="movie-detail-seasons-header">
                        <div className="movie-detail-seasons-tabs">
                          <SkeletonLoader
                            variant="movie-detail-seasons-tab"
                            className="movie-detail-seasons-tab-skeleton"
                          />
                          <SkeletonLoader
                            variant="movie-detail-seasons-tab"
                            className="movie-detail-seasons-tab-skeleton"
                          />
                        </div>
                        <div className="movie-detail-season-buttons">
                          <div className="movie-detail-season-buttons-scroll">
                            {Array.from({ length: 4 }, (_, i) => (
                              <SkeletonLoader
                                key={`season-btn-sk-${i}`}
                                variant="movie-detail-season-btn"
                                className={`movie-detail-season-btn-skeleton${i === 0 ? ' movie-detail-season-btn-skeleton--active' : ''}`}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                      <div className="movie-detail-season-block">
                        <div className="movie-detail-episodes-scroll">
                          {Array.from({ length: 5 }, (_, i) => (
                            <div
                              key={`episode-sk-${i}`}
                              className="movie-detail-episode-item movie-detail-episode-item--skeleton"
                            >
                              <SkeletonLoader
                                variant="movie-detail-episode"
                                className="movie-detail-episode-skeleton"
                              />
                              <SkeletonLoader
                                variant="movie-detail-episode-part"
                                className="movie-detail-episode-part-skeleton"
                              />
                              <SkeletonLoader
                                variant="movie-detail-episode-duration"
                                className="movie-detail-episode-duration-skeleton"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                    <MovieDetailActorsSkeleton />
                    <div className="movie-detail-scenes movie-detail-scenes--skeleton" aria-hidden="true">
                      <SkeletonLoader
                        variant="movie-detail-section-title"
                        className="movie-detail-section-title-skeleton"
                      />
                      <div className="movie-detail-scenes-scroll">
                        {Array.from({ length: 5 }, (_, i) => (
                          <div
                            key={`scene-sk-${i}`}
                            className="movie-detail-scene-item movie-detail-scene-item--skeleton"
                          >
                            <SkeletonLoader
                              variant="movie-detail-scene"
                              className="movie-detail-scene-skeleton"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="movie-detail-clips movie-detail-clips--skeleton" aria-hidden="true">
                      <SkeletonLoader
                        variant="movie-detail-section-title"
                        className="movie-detail-section-title-skeleton"
                      />
                      <div className="movie-detail-clips-scroll">
                        {Array.from({ length: 4 }, (_, i) => (
                          <div
                            key={`clip-sk-${i}`}
                            className="movie-detail-clip-item movie-detail-clip-item--skeleton"
                          >
                            <div className="movie-detail-clip-media">
                              <SkeletonLoader
                                variant="movie-detail-clip-media"
                                className="movie-detail-clip-media-skeleton"
                              />
                            </div>
                            <div className="movie-detail-clip-info movie-detail-clip-info--skeleton">
                              <SkeletonLoader
                                variant="movie-detail-clip-title"
                                className="movie-detail-clip-title-skeleton"
                              />
                              <SkeletonLoader
                                variant="movie-detail-clip-title"
                                className="movie-detail-clip-title-skeleton movie-detail-clip-title-skeleton--short"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
                <MovieDetailForYou />
              </div>
            </div>
          </div>
        </div>
        <div className="movie-detail-container movie-detail-similar-wrapper">
          <SimilarMovies currentMovie={null} />
          <MovieSoundtracks pending title="Saundtrek" />
          <MovieSoundtrackClips pending title="Saundtrek videolar" />
        </div>
      </>
      );
    }
    return (
      <div className="movie-detail-error">
        <h2>{movieQuery.isError && movieQuery.error.status !== 404
          ? 'Unable to load movie'
          : 'Movie not found'}</h2>
        {movieQuery.isError && movieQuery.error.status !== 404 && (
          <button type="button" onClick={() => movieQuery.refetch()}>Retry</button>
        )}
        <button onClick={() => navigate('/')}>Go Home</button>
      </div>
    );
  }

  const getMovieTitle = () => {
    const lang = contentLang;
    if (movie.title && typeof movie.title === 'object') {
      return movie.title[lang] || movie.title.uz || movie.title.ru;
    }
    return movie.title || '';
  };

  const getMovieGenres = () => {
    const lang = contentLang;
    if (movie.genre && typeof movie.genre === 'object') {
      return Array.isArray(movie.genre[lang]) ? movie.genre[lang] : (movie.genre[lang] ? [movie.genre[lang]] : movie.genre.uz || movie.genre.ru || []);
    }
    return Array.isArray(movie.genre) ? movie.genre : [movie.genre || ''];
  };

  const getMovieDescription = () => {
    const lang = contentLang;
    if (movie.description && typeof movie.description === 'object') {
      // Check if it's the new format with text, year, etc.
      if (movie.description[lang] && typeof movie.description[lang] === 'object' && movie.description[lang].text) {
        return movie.description[lang];
      }
      if (movie.description.uz && typeof movie.description.uz === 'object' && movie.description.uz.text) {
        return movie.description.uz;
      }
      if (movie.description.ru && typeof movie.description.ru === 'object' && movie.description.ru.text) {
        return movie.description.ru;
      }
      // Old format - just string
      return movie.description[lang] || movie.description.uz || movie.description.ru;
    }
    return movie.description || '';
  };

  const getDescriptionText = () => {
    const desc = getMovieDescription();
    if (typeof desc === 'object' && desc.text) {
      return desc.text;
    }
    return desc || '';
  };

  const getDescriptionData = () => {
    const desc = getMovieDescription();
    if (typeof desc === 'object' && desc.text) {
      return desc;
    }
    return null;
  };

  const getDescriptionImg = () => {
    const desc = getMovieDescription();
    if (typeof desc === 'object' && desc.descriptionImg) {
      const src = String(desc.descriptionImg).trim();
      return src && src !== 'none' ? src : '';
    }
    return '';
  };

  // Mobile swipe handlers for modal
  const handleModalHeaderTouchStart = (e) => {
    if (window.innerWidth <= 768 && !descClosingRef.current) {
      e.stopPropagation();
      const touchY = e.touches[0].clientY;
      modalStartYRef.current = touchY;
      isDraggingRef.current = true;
      setIsDragging(true);
    }
  };

  const handleModalTouchEnd = (e) => {
    if (window.innerWidth <= 768 && isDragging && !descClosingRef.current) {
      e.stopPropagation();
      const threshold = window.innerHeight * 0.1;
      if (modalTranslateY > threshold) {
        closeDescriptionModal();
        return;
      }
      isDraggingRef.current = false;
      setIsDragging(false);
      setModalTranslateY(0);
    }
  };

  const descriptionText = getDescriptionText();
  const descriptionData = getDescriptionData();
  const descriptionImg = getDescriptionImg();
  const isNewFormat = descriptionData !== null;
  const ratingDisplayValue = formatMovieRating(movieRatingValue ?? movie?.rating);
  const rateLabel = userLastVote
    ? (i18n.language === 'uz' ? `Baho: ${userLastVote}` : `Оценка: ${userLastVote}`)
    : (i18n.language === 'uz' ? 'Baholash' : 'Оценить');

  return (
    <div
      ref={detailRef}
      className={[
        'movie-detail',
        isImmersive ? 'movie-detail--immersive' : '',
        isSheetDragging ? 'movie-detail--sheet-dragging' : '',
        sheetGesture === 'collapse' || sheetSettling === 'collapse' ? 'movie-detail--collapsing' : '',
        sheetSettling === 'expand' ? 'movie-detail--expanding' : '',
        sheetSnap ? 'movie-detail--snap' : '',
      ].filter(Boolean).join(' ')}
      style={isDetailMobile() ? { '--movie-detail-sheet-progress': sheetDragProgress } : undefined}
    >
      <div className="movie-detail-bg-block">
        <div className="movie-detail-container">
          <div className="movie-detail-content">
          <div
            className="movie-detail-image-block"
            ref={pinRef}
            onTouchStart={handleCollapseTouchStart}
            onTouchEnd={handleCollapseTouchEnd}
            onTouchCancel={handleCollapseTouchEnd}
          >
            <div className="movie-detail-image">
              <WatchModal movie={movie} videoUrl={selectedVideoUrl} />
            </div>
          </div>
          <div
            className="movie-detail-sheet"
            ref={sheetRef}
            onTouchStart={handleSheetTouchStart}
            onTouchEnd={handleSheetTouchEnd}
            onTouchCancel={handleSheetTouchEnd}
          >
          <div className="movie-detail-info-block">
            <div className="movie-detail-info">
              <div className="view-count-heading">
                <h1 className="movie-detail-title">{getMovieTitle()}</h1>
                <div className="movie-detail-views-row">
                  <ViewCount
                    itemId={movie.id}
                    type="movie"
                    record={false}
                    variant="text"
                    className="view-count-text triller-view-count"
                  />
                  <button
                    type="button"
                    className="movie-detail-more-btn"
                    onClick={() => setShowMoreModal(true)}
                  >
                    {i18n.language === 'uz' ? 'Yana....' : 'Ещё....'}
                  </button>
                </div>
              </div>

              <ScrollTouch className="movie-detail-meta-row">
                <div className="movie-detail-meta-left">
                  <div className="movie-detail-meta-likes">
                  <LikeButton
                    key={movie.id}
                    variant="movieDetail"
                    contentId={String(movie.id)}
                    persistKey={`movie_${movie.id}`}
                    likeMeta={{
                      category: movie.type || 'movie',
                      title: getMovieTitle(),
                      image: movie.homeImg?.[contentLang] || movie.homeImg?.uz || movie.homeImg?.ru || '',
                      route: `/movie/${movie.id}`,
                    }}
                    initialLikeCount={movieLikeCount}
                    initialDislikeCount={movieDislikeCount}
                    countFormatter={formatActionCount}
                  />
                  </div>
                  <div className="movie-detail-rating">
                {movie.category !== 'anonslar' && movie.rating != null && movie.rating !== '' && movie.rating !== 'none' && (
                  <div
                    className={`movie-detail-rating-item${!ratingLogosReady.vl ? ' movie-detail-rating-item--loading' : ''}`}
                    aria-busy={!ratingLogosReady.vl || undefined}
                  >
                    {!ratingLogosReady.vl && (
                      <SkeletonLoader
                        variant="movie-detail-rating"
                        className="movie-detail-rating-item-skeleton"
                      />
                    )}
                    <img
                      src="/img/vlplay_preview_rev_1.png"
                      alt="Rating"
                      className={`movie-detail-rating-logo${!ratingLogosReady.vl ? ' movie-detail-rating-logo--loading' : ''}`}
                      onLoad={() =>
                        setRatingLogosReady((p) => (p.vl ? p : { ...p, vl: true }))
                      }
                      onError={() =>
                        setRatingLogosReady((p) => (p.vl ? p : { ...p, vl: true }))
                      }
                    />
                    {ratingLogosReady.vl && (
                      <span className="movie-detail-rating-value rating-value-display">
                        {ratingDisplayValue}
                      </span>
                    )}
                  </div>
                )}
                {movie.ratingImdb != null && movie.ratingImdb !== '' && movie.ratingImdb !== 'none' && (
                  <div
                    className={`movie-detail-rating-item${!ratingLogosReady.imdb ? ' movie-detail-rating-item--loading' : ''}`}
                    aria-busy={!ratingLogosReady.imdb || undefined}
                  >
                    {!ratingLogosReady.imdb && (
                      <SkeletonLoader
                        variant="movie-detail-rating"
                        className="movie-detail-rating-item-skeleton"
                      />
                    )}
                    <img
                      src="/img/imdbnew.png"
                      alt="IMDb"
                      className={`movie-detail-rating-logo${!ratingLogosReady.imdb ? ' movie-detail-rating-logo--loading' : ''}`}
                      onLoad={() =>
                        setRatingLogosReady((p) => (p.imdb ? p : { ...p, imdb: true }))
                      }
                      onError={() =>
                        setRatingLogosReady((p) => (p.imdb ? p : { ...p, imdb: true }))
                      }
                    />
                    {ratingLogosReady.imdb && (
                      <span className="movie-detail-rating-value">{movie.ratingImdb}</span>
                    )}
                  </div>
                )}
                {movie.ratingKinopoisk != null && movie.ratingKinopoisk !== '' && movie.ratingKinopoisk !== 'none' && (
                  <div
                    className={`movie-detail-rating-item${!ratingLogosReady.kp ? ' movie-detail-rating-item--loading' : ''}`}
                    aria-busy={!ratingLogosReady.kp || undefined}
                  >
                    {!ratingLogosReady.kp && (
                      <SkeletonLoader
                        variant="movie-detail-rating"
                        className="movie-detail-rating-item-skeleton"
                      />
                    )}
                    <img
                      src="/img/kinopoisk.jpg"
                      alt="Kinopoisk"
                      className={`movie-detail-rating-logo${!ratingLogosReady.kp ? ' movie-detail-rating-logo--loading' : ''}`}
                      onLoad={() =>
                        setRatingLogosReady((p) => (p.kp ? p : { ...p, kp: true }))
                      }
                      onError={() =>
                        setRatingLogosReady((p) => (p.kp ? p : { ...p, kp: true }))
                      }
                    />
                    {ratingLogosReady.kp && (
                      <span className="movie-detail-rating-value">{movie.ratingKinopoisk}</span>
                    )}
                  </div>
                )}
                {movie.ratingNetflix != null && movie.ratingNetflix !== '' && movie.ratingNetflix !== 'none' && (
                  <div
                    className={`movie-detail-rating-item${!ratingLogosReady.netflix ? ' movie-detail-rating-item--loading' : ''}`}
                    aria-busy={!ratingLogosReady.netflix || undefined}
                  >
                    {!ratingLogosReady.netflix && (
                      <SkeletonLoader
                        variant="movie-detail-rating"
                        className="movie-detail-rating-item-skeleton"
                      />
                    )}
                    <img
                      src="/img/nettttflixxx.webp"
                      alt="Netflix"
                      className={`movie-detail-rating-logo${!ratingLogosReady.netflix ? ' movie-detail-rating-logo--loading' : ''}`}
                      onLoad={() =>
                        setRatingLogosReady((p) =>
                          p.netflix ? p : { ...p, netflix: true }
                        )
                      }
                      onError={() =>
                        setRatingLogosReady((p) =>
                          p.netflix ? p : { ...p, netflix: true }
                        )
                      }
                    />
                    {ratingLogosReady.netflix && (
                      <span className="movie-detail-rating-value">{movie.ratingNetflix}</span>
                    )}
                  </div>
                )}
                  </div>
                </div>
                <div className="movie-detail-meta-right movie-detail-actions">
                  <button
                    className="movie-detail-action-btn movie-detail-action-btn-comment"
                    onClick={() => {
                      setCommentsRequested(true);
                      commentsModalRef.current?.openModal();
                    }}
                    aria-label={i18n.language === 'uz' ? 'Izohlar' : 'Комментарии'}
                  >
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                    </svg>
                    <span className="movie-detail-action-count">{formatActionCount(commentsCount)}</span>
                  </button>
                  <button
                    className="movie-detail-action-btn movie-detail-action-btn-rate"
                    onClick={() => {
                      if (!isLoggedIn) {
                        requestOpenAuthModal('register');
                        return;
                      }
                      setShowRatingModal(true);
                    }}
                    aria-label={i18n.language === 'uz' ? 'Baholash' : 'Оценить'}
                  >
                    <span className="movie-detail-rate-icon">★</span>
                    <span className="movie-detail-rate-label">{rateLabel}</span>
                  </button>
                  <button
                    className={`movie-detail-action-btn movie-detail-action-btn-wishlist ${isInWishlist(movie.id, 'movie') ? 'active' : ''}`}
                    onClick={() => toggleWishlist(movie.id, 'movie')}
                    aria-label={i18n.language === 'uz' ? 'Saqlash' : 'Сохранить'}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill={isInWishlist(movie.id, 'movie') ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
                    </svg>
                    <span>{i18n.language === 'uz' ? 'Saqlash' : 'Сохранить'}</span>
                  </button>
                  <Repost
                    className="movie-detail-action-btn"
                    label={i18n.language === 'uz' ? 'Repost' : 'Репост'}
                    ariaLabel={i18n.language === 'uz' ? 'Repost' : 'Репост'}
                    item={{
                      id: movie.id,
                      type: 'movie',
                      title: getMovieTitle(),
                      image: movie.homeImg?.[contentLang] || movie.homeImg?.uz || movie.homeImg?.ru || '/img/movie1.jpg',
                      route: `/movie/${movie.id}`,
                    }}
                  />
                  <ShareButton
                    movie={movie}
                    contentKind="movie"
                    icon="send"
                    dropdownInPortal
                    label={i18n.language === 'uz' ? 'Ulashish' : 'Поделиться'}
                    className="movie-detail-share-wrapper"
                    buttonClassName="movie-detail-action-btn movie-detail-action-btn-share"
                  />
                  <button
                    type="button"
                    className="movie-detail-action-btn movie-detail-actions-more-btn"
                    onClick={() => setShowActionsModal(true)}
                    aria-label={i18n.language === 'uz' ? 'Yana' : 'Ещё'}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <circle cx="5" cy="12" r="1.8" />
                      <circle cx="12" cy="12" r="1.8" />
                      <circle cx="19" cy="12" r="1.8" />
                    </svg>
                  </button>
                </div>
              </ScrollTouch>

              {movie.channelId ? <ChanelDetailProfile channelId={movie.channelId} /> : null}

              <div
                className={`movie-detail-description${
                  descriptionImg ? ' movie-detail-description--has-img' : ''
                }`}
              >
                {descriptionImg ? (
                  <MovieDetailDescriptionImg src={descriptionImg} />
                ) : null}
                <div className="movie-detail-description-inner">
                  <div className="movie-detail-description-content">
                    <div className="movie-detail-description-header">
                      <h3>
                        {i18n.language === 'uz' ? 'Film haqida qisqacha' : 'Кратко о фильме'}
                      </h3>
                    </div>

                    <div className="movie-detail-description-text">
                      {descriptionText ? (
                        <>
                          <p className="movie-detail-description-preview">
                            {descriptionText.length > 150
                              ? `${descriptionText.substring(0, 150)}...`
                              : descriptionText}
                          </p>
                          <button
                            className="movie-detail-description-more-btn"
                            onClick={() => setShowDescriptionModal(true)}
                          >
                            {i18n.language === 'uz' ? 'Batafsil' : 'Подробнее'}
                          </button>
                        </>
                      ) : (
                        <div className="movie-detail-description-text--skeleton" aria-busy="true">
                          <SkeletonLoader
                            variant="movie-detail-desc-preview"
                            className="movie-detail-description-preview-skeleton"
                          />
                          <SkeletonLoader
                            variant="movie-detail-desc-preview"
                            className="movie-detail-description-preview-skeleton movie-detail-description-preview-skeleton--short"
                          />
                          <SkeletonLoader
                            variant="movie-detail-desc-more"
                            className="movie-detail-description-more-btn-skeleton"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {movie?.seasons?.length > 0 && (() => {
                const hasUzEpisodes = movie.seasons.some((s) => seasonHasLang(s, 'uz'));
                const hasRuEpisodes = movie.seasons.some((s) => seasonHasLang(s, 'ru'));
                const seasonsForLang = movie.seasons.filter((s) =>
                  seasonHasLang(s, seasonsLang)
                );
                const showSeasonsChromeSkeleton = selectedSeason == null;
                return (
                <div className="movie-detail-seasons">
                  <div className="movie-detail-seasons-header">
                    <div className="movie-detail-seasons-tabs">
                      {showSeasonsChromeSkeleton ? (
                        <>
                          <SkeletonLoader
                            variant="movie-detail-seasons-tab"
                            className="movie-detail-seasons-tab-skeleton"
                          />
                          <SkeletonLoader
                            variant="movie-detail-seasons-tab"
                            className="movie-detail-seasons-tab-skeleton"
                          />
                        </>
                      ) : (
                        <>
                          {hasUzEpisodes && (
                            <button
                              className={`movie-detail-seasons-tab ${seasonsLang === 'uz' ? 'active' : ''}`}
                              onClick={() => setSeasonsLang('uz')}
                            >
                              UZ
                            </button>
                          )}
                          {hasRuEpisodes && (
                            <button
                              className={`movie-detail-seasons-tab ${seasonsLang === 'ru' ? 'active' : ''}`}
                              onClick={() => setSeasonsLang('ru')}
                            >
                              RU
                            </button>
                          )}
                        </>
                      )}
                    </div>
                    <div className="movie-detail-season-buttons">
                      <ScrollTouch key={`${seasonsLang}-${i18n.language}`} className="movie-detail-season-buttons-scroll">
                        {showSeasonsChromeSkeleton
                          ? Array.from({ length: Math.max(seasonsForLang.length || movie.seasons.length, 2) }, (_, i) => (
                              <SkeletonLoader
                                key={`season-btn-live-sk-${i}`}
                                variant="movie-detail-season-btn"
                                className={`movie-detail-season-btn-skeleton${i === 0 ? ' movie-detail-season-btn-skeleton--active' : ''}`}
                              />
                            ))
                          : seasonsForLang.map((season) => (
                              <button
                                key={`${seasonsLang}-${season.seasonNumber}-${i18n.language}`}
                                className={`movie-detail-season-btn ${selectedSeason === season.seasonNumber ? 'active' : ''}`}
                                onClick={() => setSelectedSeason(season.seasonNumber)}
                              >
                                {season.title
                                  ? season.title[i18n.language] || season.title.uz || season.title.ru
                                  : i18n.language === 'uz'
                                    ? `Mavsum ${season.seasonNumber}`
                                    : `Сезон ${season.seasonNumber}`}
                              </button>
                            ))}
                      </ScrollTouch>
                    </div>
                  </div>
                  <div className="movie-detail-season-block">
                    {showSeasonsChromeSkeleton ? (
                      <div className="movie-detail-episodes-scroll">
                        {Array.from({ length: 5 }, (_, i) => (
                          <div
                            key={`episode-wait-sk-${i}`}
                            className="movie-detail-episode-item movie-detail-episode-item--skeleton"
                          >
                            <SkeletonLoader
                              variant="movie-detail-episode"
                              className="movie-detail-episode-skeleton"
                            />
                            <SkeletonLoader
                              variant="movie-detail-episode-part"
                              className="movie-detail-episode-part-skeleton"
                            />
                            <SkeletonLoader
                              variant="movie-detail-episode-duration"
                              className="movie-detail-episode-duration-skeleton"
                            />
                          </div>
                        ))}
                      </div>
                    ) : (
                      seasonsForLang
                        .filter((s) => s.seasonNumber === selectedSeason)
                        .map((season) => (
                          <MovieDetailEpisodes
                            key={`${movie.id}:${seasonsLang}:${season.seasonNumber}:${seasonEpisodeCount(season, seasonsLang)}`}
                            movieId={movie.id}
                            seasonNumber={season.seasonNumber}
                            videoLang={seasonsLang}
                            labelLang={i18n.language === 'ru' ? 'ru' : 'uz'}
                            total={seasonEpisodeCount(season, seasonsLang)}
                            EpisodeThumb={SeasonEpisodeThumb}
                            onOpen={setSelectedVideoUrl}
                          />
                        ))
                    )}
                  </div>
                </div>
                );
              })()}

              {movieCast.length > 0 && (
                <DeferredHomeBlock resources={CAST_RESOURCES} placeholder={<MovieDetailActorsSkeleton />}>
                  <div
                    className={`movie-detail-actors${
                      actorsSectionPending ? ' movie-detail-actors--loading' : ''
                    }`}
                    aria-busy={actorsSectionPending || undefined}
                  >
                    {actorsSectionPending ? (
                      <SkeletonLoader
                        variant="movie-detail-actors-title"
                        className="movie-detail-actors-title-skeleton"
                      />
                    ) : (
                      <h3 className="movie-detail-actors-title">
                        {i18n.language === 'uz' ? 'Aktyorlar' : 'Актеры'}
                      </h3>
                    )}
                    <div className="movie-detail-actors-scroll">
                      <ScrollTouch className="movie-detail-actors-scroll-inner">
                        <div className="movie-detail-actors-grid">
                          {movieCast.map((actor) => {
                            const videoCount = castCountsQuery.data?.get(String(actor.rawId));
                            const videoCountLabel = videoCount == null ? '' : `${videoCount} ${
                              i18n.language === 'uz' ? 'ta video' : 'видео'
                            }`;

                            return (
                              <MovieDetailActorItem
                                key={actor.key}
                                actor={actor}
                                contentLang={contentLang}
                                videoCountLabel={videoCountLabel}
                                onOpen={(route) => navigate(route)}
                              />
                            );
                          })}
                        </div>
                      </ScrollTouch>
                    </div>
                  </div>
                </DeferredHomeBlock>
              )}

              {sceneCount > 0 && (
                <div className="movie-detail-scenes">
                  <h3 className="movie-detail-section-title">
                    {i18n.language === 'uz' ? 'Lavhalar' : 'Кадры'}
                  </h3>
                  <MovieDetailMediaRow key={`${movie.id}:scenes:${sceneCount}`} movieId={movie.id} kind="scenes" total={sceneCount}
                    renderCard={(item, nodeRef, version, total) => (
                      <MovieDetailSceneThumb
                        key={item.index}
                        nodeRef={nodeRef}
                        src={item.src}
                        index={item.index}
                        onOpen={() => setSceneSelection({ item, version, total })}
                      />
                    )}
                  />
                </div>
              )}

              {clipCount > 0 && (
                <div className="movie-detail-clips">
                  <h3 className="movie-detail-section-title">
                    {i18n.language === 'uz' ? 'Video lavhalar' : 'Видео кадры'}
                  </h3>
                  <MovieDetailMediaRow key={`${movie.id}:clips:${clipCount}`} movieId={movie.id} kind="clips" total={clipCount}
                    renderCard={(item, nodeRef, version, total) => (
                      <MovieDetailClipThumb
                        key={item.index}
                        nodeRef={nodeRef}
                        clip={{ ...item, title: clipTitleForLanguage(item, i18n.language) }}
                        onOpen={() => setClipSelection({ item, version, total })}
                      />
                    )}
                  />
                </div>
              )}

              <div ref={commentsSectionRef}>
              <MovieComments
                ref={commentsModalRef}
                loadPreview={commentsRequested}
                movieId={movie.id}
                targetType="movie"
                previewLimit={4}
                mobileSheetUi
                onCountChange={setCommentsCount}
              />
              </div>
            </div>
          </div>
          <div className="movie-detail-container movie-detail-similar-wrapper">
            <DeferredHomeBlock placeholder={<SimilarMovies currentMovie={null} />}>
              <SimilarMovies currentMovie={movie} />
            </DeferredHomeBlock>
            <MovieSoundtracks movie={movie} />
            <MovieSoundtrackClips movie={movie} title="Saundtrek videolar" />
          </div>
          <DeferredHomeBlock className="movie-detail-for-you-region" placeholder={<MovieDetailForYou />}>
            <MovieDetailForYou movieId={movie.id} />
          </DeferredHomeBlock>
          </div>
        </div>
      </div>
      </div>

      <ImgModal
        isOpen={Boolean(sceneSelection)}
        onClose={() => setSceneSelection(null)}
        images={sceneGallery.items.map((item) => encodeURI(item.src))}
        currentIndex={sceneGallery.currentIndex}
        galleryStatus={mediaGalleryStatus(sceneGallery, t)}
        onIndexChange={(index) => {
          const item = sceneGallery.items[index];
          if (item) setSceneSelection((current) => current && { ...current, item });
        }}
      />

      <VideoModal
        deferRelatedPreviews
        isOpen={Boolean(clipSelection)}
        onClose={() => setClipSelection(null)}
        src={activeClip?.src ? encodeURI(activeClip.src) : undefined}
        title={clipTitleForLanguage(activeClip, i18n.language)}
        relatedVideos={
          clipGallery.items.length > 1
            ? clipGallery.items.map((c) => ({
                id: c.index,
                src: encodeURI(c.src),
                title: clipTitleForLanguage(c, i18n.language),
              }))
            : []
        }
        galleryStatus={mediaGalleryStatus(clipGallery, t)}
        onSelectVideo={clipGallery.items.length > 1 ? (selected) => {
          const item = clipGallery.items.find((entry) => entry.index === selected.id);
          if (item) setClipSelection((current) => current && { ...current, item });
        } : undefined}
        relatedVideosLabel={i18n.language === 'uz' ? 'Boshqa videolar' : 'Другие видео'}
      />

      <RatingModal
        isOpen={showRatingModal}
        onClose={() => setShowRatingModal(false)}
        movieTitle={getMovieTitle()}
        language={i18n.language === 'uz' ? 'uz' : 'ru'}
        initialRating={userLastVote}
        onSubmit={async (value) => {
          if (!movie?.id) {
            throw new Error(
              i18n.language === 'uz' ? 'Kino topilmadi' : 'Фильм не найден'
            );
          }
          const data = await submitMovieRatingRequest({
            movieId: movie.id,
            value,
          });
          if (data?.movieRating != null) {
            setMovieRatingValue(Number(data.movieRating) || 0);
            movie.rating = Number(data.movieRating) || 0;
          }
          setUserLastVote(
            data?.userVote != null ? Math.floor(Number(data.userVote)) : value
          );
        }}
      />

      <MovieDetailMoreModal
        open={showMoreModal}
        onClose={() => setShowMoreModal(false)}
        title={getMovieTitle()}
        movie={movie}
      >
        {movie.specs ? (
          <div className="movie-detail-specs">
            <ScrollTouch className="movie-detail-specs-container">
              <div
                className="movie-detail-spec-item"
                title={t('detail.duration')}
                aria-label={`${t('detail.duration')}: ${movie.specs.duration} min`}
              >
                <span className="movie-detail-spec-icon" aria-hidden="true">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                </span>
                <span className="movie-detail-spec-value">{movie.specs.duration} min</span>
              </div>
              <div
                className="movie-detail-spec-item"
                title={t('detail.ageRating')}
                aria-label={`${t('detail.ageRating')}: ${movie.specs.ageRating}`}
              >
                <span className="movie-detail-spec-icon" aria-hidden="true">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  </svg>
                </span>
                <span className="movie-detail-spec-value">{movie.specs.ageRating}</span>
              </div>
              <div
                className="movie-detail-spec-item"
                title={t('detail.year')}
                aria-label={`${t('detail.year')}: ${movie.specs.year}`}
              >
                <span className="movie-detail-spec-icon" aria-hidden="true">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                  </svg>
                </span>
                <span className="movie-detail-spec-value">{movie.specs.year}</span>
              </div>
              {movie.specs.countries && movie.specs.countries.length > 0 && (
                <div
                  className="movie-detail-spec-item"
                  title={t('detail.countries')}
                  aria-label={`${t('detail.countries')}: ${movie.specs.countries.join(', ')}`}
                >
                  <span className="movie-detail-spec-icon" aria-hidden="true">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10" />
                      <line x1="2" y1="12" x2="22" y2="12" />
                      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                    </svg>
                  </span>
                  <span className="movie-detail-spec-value">{movie.specs.countries.join(', ')}</span>
                </div>
              )}
              {movie.specs.languages && movie.specs.languages.length > 0 && (
                <div
                  className="movie-detail-spec-item"
                  title={t('detail.languages')}
                  aria-label={`${t('detail.languages')}: ${movie.specs.languages.join(', ')}`}
                >
                  <span className="movie-detail-spec-icon" aria-hidden="true">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m5 8 6 6" />
                      <path d="m4 14 6-6 2-3" />
                      <path d="M2 5h12" />
                      <path d="M7 2h1" />
                      <path d="m22 22-5-10-5 10" />
                      <path d="M14 18h6" />
                    </svg>
                  </span>
                  <span className="movie-detail-spec-value">{movie.specs.languages.join(', ')}</span>
                </div>
              )}
            </ScrollTouch>
          </div>
        ) : null}
        {getMovieGenres().filter(Boolean).length > 0 ? (
          <div className="movie-detail-genre">
            <div className="movie-detail-genres">
              {getMovieGenres().filter(Boolean).map((genre, index) => (
                <span key={index} className="movie-detail-genre-badge">
                  {genre}
                </span>
              ))}
            </div>
          </div>
        ) : null}
        <div className="movie-detail-buttons">
          <button
            type="button"
            className="movie-detail-btn movie-detail-btn-secondary"
            onClick={() => navigate(`/movie/${movie.id}/trailer`)}
          >
            <svg
              className="movie-detail-btn-icon"
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3.5" y="10" width="17" height="10" rx="1.6" />
              <path d="M3.5 10 6 4.2h2.2L6.3 10" />
              <path d="M8.2 4.2h2.2l1.2 5.8" />
              <path d="M12.2 4.2h2.2l1.5 5.8" />
              <path d="M16.2 4.2H18.5L20.5 10" />
              <path d="M10.2 13.2v5.2l4.5-2.6-4.5-2.6z" fill="currentColor" stroke="none" />
            </svg>
            <span>{t('detail.trailer')}</span>
          </button>
        </div>
      </MovieDetailMoreModal>

      <MovieDetailActionsModal
        open={showActionsModal}
        onClose={() => setShowActionsModal(false)}
        saved={isInWishlist(movie.id, 'movie')}
        onSave={() => toggleWishlist(movie.id, 'movie')}
        saveLabel={i18n.language === 'uz' ? 'Saqlash' : 'Сохранить'}
        repostLabel={i18n.language === 'uz' ? 'Repost' : 'Репост'}
        repostItem={{
          id: movie.id,
          type: 'movie',
          title: getMovieTitle(),
          image: movie.homeImg?.[contentLang] || movie.homeImg?.uz || movie.homeImg?.ru || '/img/movie1.jpg',
          route: `/movie/${movie.id}`,
        }}
      />

      {showDescriptionModal && (
        <div
          className={[
            'movie-detail-description-modal',
            isDragging ? 'dragging' : '',
            descSheetOpen && !descClosing ? 'movie-detail-description-modal--open' : '',
            descClosing ? 'movie-detail-description-modal--closing' : '',
          ].filter(Boolean).join(' ')}
          ref={modalRef}
        >
          <div
            className="movie-detail-description-modal-overlay"
            onClick={closeDescriptionModal}
          ></div>
          <div
            ref={modalContentRef}
            className={[
              'movie-detail-description-modal-content',
              descSheetOpen && !descClosing ? 'movie-detail-description-modal-content--open' : '',
              descClosing ? 'movie-detail-description-modal-content--closing' : '',
            ].filter(Boolean).join(' ')}
            style={modalTranslateY ? { transform: `translateY(${modalTranslateY}px)` } : undefined}
          >
            <div
              ref={modalHeaderRef}
              className="movie-detail-description-modal-header"
              onTouchStart={handleModalHeaderTouchStart}
              onTouchEnd={handleModalTouchEnd}
            >
              {!descriptionText && !descriptionData ? (
                <SkeletonLoader
                  variant="movie-detail-desc-modal-title"
                  className="movie-detail-description-modal-header-skeleton"
                />
              ) : (
                <h3>
                  {i18n.language === 'uz' ? 'Film haqida qisqacha' : 'Кратко о фильме'}
                </h3>
              )}
              <button
                className="movie-detail-description-modal-close"
                onClick={closeDescriptionModal}
                aria-label="Close"
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M19 12H5M12 19l-7-7 7-7"/>
                </svg>
              </button>
            </div>
            <div className="movie-detail-description-modal-body">
              {!descriptionText && !descriptionData ? (
                <div className="movie-detail-description-modal-body--skeleton" aria-busy="true">
                  <div className="movie-detail-description-modal-text">
                    <SkeletonLoader
                      variant="movie-detail-desc-preview"
                      className="movie-detail-description-modal-text-skeleton"
                    />
                    <SkeletonLoader
                      variant="movie-detail-desc-preview"
                      className="movie-detail-description-modal-text-skeleton"
                    />
                    <SkeletonLoader
                      variant="movie-detail-desc-preview"
                      className="movie-detail-description-modal-text-skeleton movie-detail-description-preview-skeleton--short"
                    />
                  </div>
                  <div className="movie-detail-description-modal-info movie-detail-description-modal-info--skeleton">
                    {Array.from({ length: 5 }, (_, i) => (
                      <div
                        key={`desc-info-sk-${i}`}
                        className="movie-detail-description-info-item movie-detail-description-info-item--skeleton"
                      >
                        <SkeletonLoader
                          variant="movie-detail-desc-info"
                          className="movie-detail-description-info-item-skeleton"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ) : isNewFormat ? (
                <>
                  <div className="movie-detail-description-modal-text">
                    {descriptionText ? (
                      <p>{descriptionText}</p>
                    ) : (
                      <>
                        <SkeletonLoader
                          variant="movie-detail-desc-preview"
                          className="movie-detail-description-modal-text-skeleton"
                        />
                        <SkeletonLoader
                          variant="movie-detail-desc-preview"
                          className="movie-detail-description-modal-text-skeleton movie-detail-description-preview-skeleton--short"
                        />
                      </>
                    )}
                  </div>
                  <div className="movie-detail-description-modal-info">
                    {descriptionData ? (
                      <>
                        <div className="movie-detail-description-info-item">
                          <span className="movie-detail-description-label">
                            {i18n.language === 'uz' ? 'Yil' : 'Год'}
                          </span>
                          <span className="movie-detail-description-value">{descriptionData.year || '-'}</span>
                        </div>
                        <div className="movie-detail-description-info-item">
                          <span className="movie-detail-description-label">
                            {i18n.language === 'uz' ? 'Davlat' : 'Страна'}
                          </span>
                          <span className="movie-detail-description-value">{descriptionData.country || '-'}</span>
                        </div>
                        <div className="movie-detail-description-info-item">
                          <span className="movie-detail-description-label">
                            {t('detail.duration')}
                          </span>
                          <span className="movie-detail-description-value">
                            {descriptionData.duration ? `${descriptionData.duration} min` : '-'}
                          </span>
                        </div>
                        <div className="movie-detail-description-info-item">
                          <span className="movie-detail-description-label">
                            {i18n.language === 'uz' ? 'Janr' : 'Жанр'}
                          </span>
                          <span className="movie-detail-description-value">
                            {descriptionData.genre && Array.isArray(descriptionData.genre)
                              ? descriptionData.genre.join(', ')
                              : descriptionData.genre || '-'}
                          </span>
                        </div>
                        <div className="movie-detail-description-info-item">
                          <span className="movie-detail-description-label">
                            {i18n.language === 'uz' ? 'Rejissor' : 'Режиссер'}
                          </span>
                          <span className="movie-detail-description-value">{descriptionData.director || '-'}</span>
                        </div>
                      </>
                    ) : (
                      Array.from({ length: 5 }, (_, i) => (
                        <div
                          key={`desc-info-sk-modal-${i}`}
                          className="movie-detail-description-info-item movie-detail-description-info-item--skeleton"
                        >
                          <SkeletonLoader
                            variant="movie-detail-desc-info"
                            className="movie-detail-description-info-item-skeleton"
                          />
                        </div>
                      ))
                    )}
                  </div>
                </>
              ) : (
                <div className="movie-detail-description-modal-text">
                  {descriptionText ? (
                    <p>{descriptionText}</p>
                  ) : (
                    <>
                      <SkeletonLoader
                        variant="movie-detail-desc-preview"
                        className="movie-detail-description-modal-text-skeleton"
                      />
                      <SkeletonLoader
                        variant="movie-detail-desc-preview"
                        className="movie-detail-description-modal-text-skeleton"
                      />
                      <SkeletonLoader
                        variant="movie-detail-desc-preview"
                        className="movie-detail-description-modal-text-skeleton movie-detail-description-preview-skeleton--short"
                      />
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MovieDetail;
