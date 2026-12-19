import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import MusicVideoPlayer from '../../Music/MusicVideoPlayer/MusicVideoPlayer';
import VideoPlayerControls from '../VideoPlayerControls/VideoPlayerControls';
import LikeButton from '../../Music/LikeButton/LikeButton';
import ShareButton from '../../components/ShareButton/ShareButton';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';
import '../../pages/ActorsPage.css';
import './VideoModal.css';
import { primeVideoDraphyThumb } from '../../utils/primeVideoDraphyThumb';
import { useModalHardwareBack } from '../../useModalHardwareBack';
import { useSectionInView } from '../../paged-list/useSectionInView';

const MOBILE_MAX = 759;
const DRAG_CLOSE_PX = 96;
/** Sheet yopilish animatsiyasi — CSS transition bilan mos */
const SHEET_EXIT_MS = 310;
const RELATED_PREVIEW_TIMEOUT_MS = 10_000;

const getIsMobileViewport = () =>
  typeof window !== 'undefined' && window.matchMedia(`(max-width: ${MOBILE_MAX}px)`).matches;

/** Related list thumb — skeleton until preview video is ready (not main .video-modal-body) */
const VideoModalRelatedItem = ({ item, isActive, onSelect, deferPreview }) => {
  const itemRef = useRef(null);
  const visible = useSectionInView(itemRef);
  const [previewRequested, setPreviewRequested] = useState(false);
  const loadPreview = !deferPreview || visible || previewRequested;
  const videoRef = useRef(null);
  const videoSrc = item?.src || '';
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (visible) setPreviewRequested(true);
  }, [visible]);

  useEffect(() => {
    setReady(false);
    setFailed(false);
  }, [videoSrc]);

  useEffect(() => {
    if (!loadPreview || !videoSrc || ready || failed) return undefined;
    const check = () => {
      const el = videoRef.current;
      if (el && el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        setReady(true);
        primeVideoDraphyThumb(el);
      }
    };
    check();
    const intervalId = window.setInterval(check, 200);
    const timeoutId = window.setTimeout(() => {
      const el = videoRef.current;
      if (el && el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        setReady(true);
        primeVideoDraphyThumb(el);
      } else {
        setFailed(true);
      }
    }, RELATED_PREVIEW_TIMEOUT_MS);
    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(timeoutId);
    };
  }, [videoSrc, ready, failed, loadPreview]);

  const markReady = (e) => {
    const el = e?.currentTarget || videoRef.current;
    if (el && el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      setReady(true);
      setFailed(false);
      primeVideoDraphyThumb(el);
    }
  };

  const markFailed = () => {
    setFailed(true);
    setReady(false);
  };

  const showSkeleton = Boolean(videoSrc) && !ready && !failed;

  return (
    <div
      ref={deferPreview ? itemRef : undefined}
      role="button"
      tabIndex={0}
      aria-current={isActive ? 'true' : undefined}
      aria-busy={showSkeleton || undefined}
      className={`actors-page-video-draphy-item actors-page-video-draphy-item--modal-trigger${
        isActive ? ' video-modal-related-item--active' : ''
      }${showSkeleton ? ' video-modal-related-item--loading' : ''}`}
      onClick={() => onSelect?.(item)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect?.(item);
        }
      }}
    >
      <div className="actors-page-video-draphy-video-wrap">
        {showSkeleton && (
          <SkeletonLoader
            variant="video-modal-related-thumb"
            className="video-modal-related-thumb-skeleton"
          />
        )}
        {failed && (
          <span className="video-modal-related-preview-fallback" aria-hidden="true">▶</span>
        )}
        {loadPreview && !failed && videoSrc && (
          <video
            ref={videoRef}
            key={videoSrc}
            className={`actors-page-video-draphy-video${
              showSkeleton ? ' actors-page-video-draphy-video--loading' : ''
            }`}
            src={videoSrc}
            muted
            playsInline
            preload={deferPreview ? 'metadata' : 'auto'}
            onLoadedMetadata={(event) => {
              if (deferPreview) primeVideoDraphyThumb(event.currentTarget);
              markReady(event);
            }}
            onLoadedData={markReady}
            onCanPlay={markReady}
            onError={markFailed}
          />
        )}
      </div>
      <div className="actors-page-video-draphy-info">
        {showSkeleton ? (
          <SkeletonLoader
            variant="video-modal-related-title"
            className="actors-page-video-draphy-title-skeleton"
          />
        ) : item.title ? (
          <div className="actors-page-video-draphy-title">{item.title}</div>
        ) : null}
      </div>
    </div>
  );
};

const VideoModal = ({
  isOpen,
  onClose,
  src,
  title = '',
  poster,
  videoId,
  videoLike,
  videoDislike,
  relatedVideos = [],
  onSelectVideo,
  relatedVideosLabel = 'Boshqa videolar',
  galleryStatus,
  deferRelatedPreviews = false,
}) => {
  const videoRef = useRef(null);
  const dragStartY = useRef(0);
  const exitTimerRef = useRef(null);
  const exitingRef = useRef(false);
  const [dragY, setDragY] = useState(0);
  const [isMobile, setIsMobile] = useState(getIsMobileViewport);
  /** Mobil sheet: pastdan chiqish — birinchi freym 100%, keyin active */
  const [sheetEntered, setSheetEntered] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const [titleReady, setTitleReady] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${MOBILE_MAX}px)`);
    const onChange = () => setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  /* Modal ochiq: sahifa scroll yo‘q; yopilganda avvalgi scroll tiklanadi (mobil barqaror) */
  useEffect(() => {
    if (!isOpen || !src) return;

    const scrollY = window.scrollY;
    const prev = {
      overflow: document.body.style.overflow,
      position: document.body.style.position,
      top: document.body.style.top,
      left: document.body.style.left,
      right: document.body.style.right,
      width: document.body.style.width,
    };

    document.body.style.overflow = 'hidden';
    document.body.style.position = 'fixed';
    document.body.style.top = `-${scrollY}px`;
    document.body.style.left = '0';
    document.body.style.right = '0';
    document.body.style.width = '100%';

    return () => {
      document.body.style.overflow = prev.overflow;
      document.body.style.position = prev.position;
      document.body.style.top = prev.top;
      document.body.style.left = prev.left;
      document.body.style.right = prev.right;
      document.body.style.width = prev.width;
      window.scrollTo(0, scrollY);
    };
  }, [isOpen, src]);

  useEffect(() => {
    const v = videoRef.current;
    if (!isOpen || !src) {
      if (v) {
        v.pause();
        v.currentTime = 0;
      }
      return;
    }
    if (v) {
      v.play().catch(() => {});
    }
  }, [isOpen, src]);

  useEffect(() => {
    if (!isOpen) setDragY(0);
  }, [isOpen]);

  useEffect(() => {
    if (isExiting) setDragY(0);
  }, [isExiting]);

  useEffect(() => {
    /* Sarlavha o‘zgarganda qisqa skeleton; asosiy .video-modal-body ga tegilmaydi */
    setTitleReady(false);
    if (!title) return undefined;
    const id = window.requestAnimationFrame(() => {
      setTitleReady(true);
    });
    return () => window.cancelAnimationFrame(id);
  }, [title, src, videoId]);

  useLayoutEffect(() => {
    if (!isOpen || !src || !isMobile) {
      setSheetEntered(false);
      setIsExiting(false);
      return;
    }
    /* Ikki rAF: avval translateY(100%) chiziladi, keyin pastdan yuqoriga ochiladi */
    setSheetEntered(false);
    setIsExiting(false);
    exitingRef.current = false;
    let id2 = 0;
    const id1 = requestAnimationFrame(() => {
      id2 = requestAnimationFrame(() => {
        setSheetEntered(true);
      });
    });
    return () => {
      cancelAnimationFrame(id1);
      cancelAnimationFrame(id2);
    };
  }, [isOpen, src, isMobile]);

  useEffect(() => () => {
    if (exitTimerRef.current) {
      clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  }, []);

  const beginClose = useCallback(() => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    const v = videoRef.current;
    if (v) {
      v.pause();
      v.currentTime = 0;
    }
    if (getIsMobileViewport()) {
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
      setIsExiting(true);
      exitTimerRef.current = setTimeout(() => {
        exitTimerRef.current = null;
        exitingRef.current = false;
        setIsExiting(false);
        onClose?.();
      }, SHEET_EXIT_MS);
    } else {
      exitingRef.current = false;
      onClose?.();
    }
  }, [onClose]);

  const { releaseHistory } = useModalHardwareBack({
    historyKey: 'violetVideoModal',
    isOpen: Boolean(isOpen && src) && !isExiting,
    onCloseFromHardware: beginClose,
  });

  const handleClose = useCallback(() => {
    if (exitingRef.current) return;
    releaseHistory();
    beginClose();
  }, [beginClose, releaseHistory]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') handleClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, handleClose]);

  const onDragTouchStart = (e) => {
    if (!isMobile) return;
    dragStartY.current = e.touches[0].clientY;
  };

  const onDragTouchMove = (e) => {
    if (!isMobile) return;
    const y = e.touches[0].clientY;
    const diff = y - dragStartY.current;
    if (diff > 0) setDragY(diff);
  };

  const onDragTouchEnd = () => {
    if (!isMobile) return;
    if (dragY > DRAG_CLOSE_PX) {
      handleClose();
    }
    setDragY(0);
  };

  if (!isOpen || !src) return null;

  /** Inline transform faqat tortishda — aks holda CSS sheet animatsiyasi ishlaydi */
  const sheetStyle =
    isMobile && dragY > 0 ? { transform: `translate3d(0, ${dragY}px, 0)` } : undefined;
  const showRelatedList = relatedVideos.length > 1 && onSelectVideo;

  const isSameRelatedItem = (item) => {
    if (item?.id != null && videoId != null) {
      return String(item.id) === String(videoId);
    }
    return item?.src === src;
  };

  const showFooter = Boolean(title) || videoId != null || !titleReady;
  const showTitleSkeleton = Boolean(title) && !titleReady;

  const footerBlock =
    showFooter ? (
      <div className="video-modal-footer">
        {showTitleSkeleton ? (
          <SkeletonLoader
            variant="video-modal-title"
            className="video-modal-title-skeleton"
          />
        ) : title ? (
          <h2 className="video-modal-title">{title}</h2>
        ) : null}
        {videoId != null && (
          <div className="video-modal-footer-actions">
            <LikeButton
              key={String(videoId)}
              contentId={String(videoId)}
              persistKey={`video_${videoId}`}
              initialLikeCount={Number(videoLike) || 0}
              initialDislikeCount={Number(videoDislike) || 0}
              className="video-modal-like-btn"
              likeMeta={{
                category: 'clip',
                title: title || '',
                image: poster || '',
                route: `/music/video/${videoId}`,
              }}
            />
            <ShareButton movie={{ title: title || '' }} dropdownInPortal />
          </div>
        )}
      </div>
    ) : null;

  const relatedBlock = showRelatedList ? (
      <div className={`video-modal-related${isMobile ? '' : ' video-modal-related--desktop-scroll'}`}>
        <h3 className="actors-page-media-heading video-modal-related-heading">{relatedVideosLabel}</h3>
        <div className="actors-page-media-row actors-page-media-row--split video-modal-related-row">
          <div className="actors-page-video-draphy-block video-modal-related-draphy-block">
            <div className="actors-page-video-draphy-list">
              {relatedVideos.map((item, idx) => (
                <VideoModalRelatedItem
                  key={item.id != null ? `rv-${item.id}` : `${item.src}-${idx}`}
                  item={item}
                  isActive={isSameRelatedItem(item)}
                  onSelect={onSelectVideo}
                  deferPreview={deferRelatedPreviews}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    ) : galleryStatus ? (
      <div className="video-modal-related">{galleryStatus}</div>
    ) : null;

  return createPortal(
    <>
      <div
        className={`video-modal-overlay${isExiting ? ' video-modal-overlay--closing' : ''}`}
        onClick={handleClose}
        role="presentation"
      />
      <div
        className={`video-modal ${isMobile ? 'video-modal--sheet' : 'video-modal--desktop'}${
          isMobile && sheetEntered && !isExiting ? ' video-modal--sheet-active' : ''
        }${isMobile && isExiting ? ' video-modal--sheet-exiting' : ''}${
          isMobile && dragY > 0 ? ' video-modal--dragging' : ''
        }`}
        style={sheetStyle}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title || 'Video'}
      >
        {isMobile ? (
          <header
            className="video-modal-sheet-header"
            onTouchStart={onDragTouchStart}
            onTouchMove={onDragTouchMove}
            onTouchEnd={onDragTouchEnd}
          >
            <div className="video-modal-drag-handle" aria-hidden />
            <div className="video-modal-toolbar video-modal-toolbar--sheet">
              <button
                type="button"
                className="video-modal-close"
                onClick={handleClose}
                onTouchStart={(e) => e.stopPropagation()}
                aria-label="Close"
              >
                ×
              </button>
            </div>
          </header>
        ) : (
          <div className="video-modal-toolbar">
            <button
              type="button"
              className="video-modal-close"
              onClick={handleClose}
              onTouchStart={(e) => e.stopPropagation()}
              aria-label="Close"
            >
              ×
            </button>
          </div>
        )}
        {isMobile ? (
          <>
            <div className="video-modal-content-wrap">
              <div className="video-modal-primary">
                {/* Asosiy player — skeleton berilmaydi (body) */}
                <div className="video-modal-body">
                  <div
                    key={videoId != null ? `play-${videoId}` : src}
                    className="video-modal-music-shell video-modal-music-shell--sheet"
                  >
                    <MusicVideoPlayer ref={videoRef} src={src} poster={poster} autoPlay />
                  </div>
                </div>
              </div>
            </div>
            <div className="video-modal-sheet-scroll">
              {footerBlock}
              {relatedBlock}
            </div>
          </>
        ) : (
          <div className="video-modal-content-wrap video-modal-content-wrap--desktop">
            <div className="video-modal-primary">
              {/* Desktop asosiy player — skeleton berilmaydi (.video-modal-body) */}
              <div className="video-modal-body">
                <div
                  key={videoId != null ? `play-${videoId}` : src}
                  className="video-modal-music-shell video-modal-music-shell--desktop"
                >
                  <VideoPlayerControls
                    src={src}
                    poster={poster}
                    autoPlay
                    resetKey={videoId != null ? String(videoId) : src}
                    videoElementRef={videoRef}
                    className="video-modal-desktop-player"
                  />
                </div>
              </div>
              {footerBlock}
            </div>
            {relatedBlock}
          </div>
        )}
      </div>
    </>,
    document.body
  );
};

export default VideoModal;
