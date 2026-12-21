import React, { useEffect, useRef, useState } from 'react';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';
import { useSectionInView } from '../../paged-list/useSectionInView';

const VIDEO_READY_TIMEOUT_MS = 20000;

/**
 * Shorts grid/home thumb — skeleton until preview video has real frames
 * (API JSON yetarli emas; .shorts-video-thumb-shield ostida ham loader ko‘rinadi).
 */
const ShortsVideoThumb = ({
  videoSrc = '',
  className = 'shorts-video-thumb',
  still = false,
  loading = false,
  deferMedia = false,
  playWhenVisible = false,
  playbackActive = true,
  onIntersectRatio,
  muted = true,
  onClick,
  onMouseEnter,
  onMouseLeave,
  children,
}) => {
  const videoRef = useRef(null);
  const thumbRef = useRef(null);
  const onRatioRef = useRef(onIntersectRatio);
  onRatioRef.current = onIntersectRatio;
  const autoPlay = Boolean(playWhenVisible && !still);
  const sectionVisible = useSectionInView(thumbRef);
  const [autoVisible, setAutoVisible] = useState(false);
  const [pageVisible, setPageVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState === 'visible'
  );
  const visible = autoPlay ? autoVisible : sectionVisible;
  const [activatedSrc, setActivatedSrc] = useState(null);
  const sourceActivated = Boolean(videoSrc && activatedSrc === videoSrc);
  const canPreload = autoPlay ? visible || sourceActivated : !deferMedia || visible || sourceActivated;
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setReady(false);
    setFailed(false);
  }, [videoSrc]);

  useEffect(() => {
    if (!autoPlay) return undefined;
    const node = thumbRef.current;
    if (!node) {
      setAutoVisible(false);
      return undefined;
    }
    if (typeof IntersectionObserver === 'undefined') {
      setAutoVisible(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        const ratio = entry?.isIntersecting ? entry.intersectionRatio || 0 : 0;
        setAutoVisible(ratio >= 0.18);
        onRatioRef.current?.(ratio);
      },
      {
        root: null,
        rootMargin: '48px 0px',
        threshold: [0, 0.05, 0.1, 0.18, 0.25, 0.35, 0.5, 0.65, 0.8, 1],
      }
    );
    observer.observe(node);
    return () => {
      onRatioRef.current?.(0);
      observer.disconnect();
    };
  }, [autoPlay, videoSrc]);

  useEffect(() => {
    if ((autoPlay || deferMedia) && visible && videoSrc) setActivatedSrc(videoSrc);
  }, [autoPlay, deferMedia, visible, videoSrc]);

  useEffect(() => {
    if (!autoPlay) return undefined;
    const sync = () => setPageVisible(document.visibilityState === 'visible');
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [autoPlay]);

  const shouldPlay = Boolean(
    autoPlay && playbackActive && visible && pageVisible && videoSrc && !failed
  );

  useEffect(() => {
    const el = videoRef.current;
    if (!autoPlay || !el) return undefined;
    if (!shouldPlay) {
      el.pause();
      return undefined;
    }
    const restartIfDone = () => {
      if (
        el.ended ||
        (Number.isFinite(el.duration) && el.duration > 0 && el.currentTime >= el.duration - 0.08)
      ) {
        el.currentTime = 0;
      }
    };
    const play = () => {
      if (!el || el.readyState < HTMLMediaElement.HAVE_METADATA) return;
      restartIfDone();
      el.muted = muted;
      const attempt = el.play();
      if (!attempt || typeof attempt.catch !== 'function') return;
      attempt.catch(() => {
        if (muted || !el) return;
        el.muted = true;
        const fallback = el.play();
        if (fallback && typeof fallback.then === 'function') {
          fallback
            .then(() => {
              el.muted = muted;
            })
            .catch(() => {});
        }
      });
    };
    play();
    const retryId = window.setInterval(() => {
      if (el.paused) play();
    }, 280);
    const onEnded = () => {
      el.currentTime = 0;
      play();
    };
    el.addEventListener('ended', onEnded);
    el.addEventListener('canplay', play);
    return () => {
      window.clearInterval(retryId);
      el.removeEventListener('ended', onEnded);
      el.removeEventListener('canplay', play);
    };
  }, [autoPlay, shouldPlay, muted, videoSrc, failed, ready, canPreload]);

  useEffect(() => {
    if (!canPreload || (deferMedia && !visible) || !videoSrc || ready || failed) return undefined;

    const check = () => {
      const el = videoRef.current;
      if (el && el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        setReady(true);
        setFailed(false);
      }
    };

    check();
    const intervalId = window.setInterval(check, 200);
    const timeoutId = window.setTimeout(() => {
      const el = videoRef.current;
      if (el && el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        setReady(true);
      } else {
        setFailed(true);
      }
    }, VIDEO_READY_TIMEOUT_MS);

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(timeoutId);
    };
  }, [canPreload, deferMedia, visible, videoSrc, ready, failed]);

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

  const holdStillFrame = (el) => {
    if (!still || !el) return;
    el.pause();
    if (el.dataset.stillHeld === '1') {
      setReady(true);
      setFailed(false);
      return;
    }
    const duration = el.duration;
    const target = Number.isFinite(duration) && duration > 0.4
      ? Math.min(0.5, duration * 0.03)
      : 0.1;
    const finish = () => {
      el.pause();
      if (el.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
      el.dataset.stillHeld = '1';
      setReady(true);
      setFailed(false);
    };
    if (target > 0.05 && el.currentTime < 0.05) {
      const onSeeked = () => {
        el.removeEventListener('seeked', onSeeked);
        finish();
      };
      el.addEventListener('seeked', onSeeked);
      try {
        el.currentTime = target;
        return;
      } catch {
        el.removeEventListener('seeked', onSeeked);
      }
    }
    finish();
  };

  const showSkeleton = loading || (Boolean(videoSrc) && !ready && !failed);

  return (
    <div
      ref={deferMedia || autoPlay ? thumbRef : undefined}
      className={`${className}${showSkeleton ? ' shorts-video-thumb--loading' : ''}`}
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      aria-busy={showSkeleton || undefined}
    >
      <div className="shorts-video-thumb-shield" aria-hidden="true">
      {showSkeleton && (
        <SkeletonLoader
          variant="shorts-thumb"
          className="shorts-video-thumb-skeleton"
        />
      )}
      </div>
      {!failed && videoSrc && (!autoPlay || canPreload) && (
        <video
          ref={videoRef}
          key={videoSrc}
          src={canPreload ? videoSrc : undefined}
          muted={muted}
          loop={!still && !autoPlay}
          playsInline
          preload={canPreload && (!deferMedia || visible) ? (still ? 'metadata' : 'auto') : 'none'}
          className={`shorts-video-preview${showSkeleton ? ' shorts-video-loading' : ''}`}
          onLoadedData={still ? (e) => holdStillFrame(e.currentTarget) : markReady}
          onLoadedMetadata={still ? (e) => holdStillFrame(e.currentTarget) : markReady}
          onCanPlay={still ? (e) => holdStillFrame(e.currentTarget) : markReady}
          onPlay={still ? (e) => e.currentTarget.pause() : undefined}
          onError={markFailed}
        />
      )}
      {canPreload ? children : null}
    </div>
  );
};

export default ShortsVideoThumb;
