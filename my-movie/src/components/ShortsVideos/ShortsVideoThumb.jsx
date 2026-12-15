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
  muted = true,
  onClick,
  onMouseEnter,
  onMouseLeave,
  children,
}) => {
  const videoRef = useRef(null);
  const thumbRef = useRef(null);
  const autoPlay = Boolean(playWhenVisible && !still);
  const sectionVisible = useSectionInView(thumbRef);
  const [autoVisible, setAutoVisible] = useState(false);
  const [pageVisible, setPageVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState === 'visible'
  );
  const visible = autoPlay ? autoVisible : sectionVisible;
  const [keepVideo, setKeepVideo] = useState(false);
  const canPreload = autoPlay ? visible || keepVideo : !deferMedia || visible;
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
        setAutoVisible(Boolean(entry?.isIntersecting && entry.intersectionRatio >= 0.35));
      },
      { threshold: [0, 0.25, 0.35, 0.5, 0.75, 1] }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [autoPlay, videoSrc]);

  useEffect(() => {
    if (autoPlay && visible) setKeepVideo(true);
  }, [autoPlay, visible]);

  useEffect(() => {
    if (!autoPlay) return undefined;
    const sync = () => setPageVisible(document.visibilityState === 'visible');
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [autoPlay]);

  const shouldPlay = Boolean(autoPlay && visible && pageVisible && videoSrc && !failed);

  useEffect(() => {
    const el = videoRef.current;
    if (!autoPlay || !el) return undefined;
    el.muted = muted;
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
      restartIfDone();
      const attempt = el.play();
      if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {});
    };
    play();
    const onEnded = () => {
      el.currentTime = 0;
      play();
    };
    el.addEventListener('ended', onEnded);
    return () => el.removeEventListener('ended', onEnded);
  }, [autoPlay, shouldPlay, muted, videoSrc, failed, ready]);

  useEffect(() => {
    if (!canPreload || !videoSrc || ready || failed) return undefined;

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
  }, [canPreload, videoSrc, ready, failed]);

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
      : 0;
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
          src={videoSrc}
          muted={muted}
          loop={!still && !autoPlay}
          playsInline
          preload={canPreload ? 'auto' : 'none'}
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
