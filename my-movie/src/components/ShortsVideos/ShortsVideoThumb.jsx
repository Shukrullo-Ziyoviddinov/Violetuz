import React, { useEffect, useRef, useState } from 'react';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';
import { useSectionInView } from '../../paged-list/useSectionInView';

const VIDEO_READY_TIMEOUT_MS = 20000;
const STILL_CACHE_PREFIX = 'vp:short-still:v4:';
const STILL_FRAME_CACHE = new Map();
const MAX_STILL_CONCURRENT = 4;
let activeStillLoads = 0;
const pendingStillQueue = [];
let stillLoadingSuspended = false;
const stillSuspendListeners = new Set();

const drainStillQueue = () => {
  while (!stillLoadingSuspended && activeStillLoads < MAX_STILL_CONCURRENT && pendingStillQueue.length) {
    const next = pendingStillQueue.shift();
    if (next) {
      activeStillLoads += 1;
      next();
    }
  }
};

/**
 * Shorts modal ochilganda orqa fondagi grid/home preview MP4 yuklanishlarini
 * darhol to‘xtatadi (Chrome cache lock va tarmoq bo‘g‘ilishini yo‘qotadi).
 */
export const setShortsStillLoadingSuspended = (suspended) => {
  const next = Boolean(suspended);
  if (stillLoadingSuspended === next) return;
  stillLoadingSuspended = next;
  if (!next) {
    drainStillQueue();
  }
  stillSuspendListeners.forEach((listener) => {
    try {
      listener(next);
    } catch {
      /* ignore */
    }
  });
};

const abortVideoElement = (el) => {
  if (!el) return;
  try {
    el.pause();
  } catch {
    /* ignore in jsdom */
  }
  try {
    if (el.hasAttribute('src')) el.removeAttribute('src');
    if (typeof el.load === 'function') el.load();
  } catch {
    /* ignore in jsdom */
  }
};

const acquireStillSlot = (onGrant) => {
  if (!stillLoadingSuspended && activeStillLoads < MAX_STILL_CONCURRENT) {
    activeStillLoads += 1;
    onGrant();
    return () => {
      activeStillLoads = Math.max(0, activeStillLoads - 1);
      drainStillQueue();
    };
  }
  let granted = false;
  const entry = () => {
    granted = true;
    onGrant();
  };
  pendingStillQueue.push(entry);
  return () => {
    if (!granted) {
      const idx = pendingStillQueue.indexOf(entry);
      if (idx >= 0) pendingStillQueue.splice(idx, 1);
      return;
    }
    activeStillLoads = Math.max(0, activeStillLoads - 1);
    drainStillQueue();
  };
};

const readCachedStillFrame = (src) => {
  if (!src) return null;
  if (STILL_FRAME_CACHE.has(src)) return STILL_FRAME_CACHE.get(src);
  try {
    const stored = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(`${STILL_CACHE_PREFIX}${src}`) : null;
    if (stored) {
      STILL_FRAME_CACHE.set(src, stored);
      return stored;
    }
  } catch {
    /* ignore storage errors */
  }
  return null;
};

const captureStillFrame = (el, src) => {
  if (!el || !src || !el.videoWidth || !el.videoHeight) return null;
  if (STILL_FRAME_CACHE.has(src)) return STILL_FRAME_CACHE.get(src);
  try {
    const maxW = 320;
    const scale = el.videoWidth > maxW ? maxW / el.videoWidth : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(el.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(el.videoHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
    // Qora (fade-in) kadrni keshlamaslik
    const sample = ctx.getImageData(0, 0, Math.min(16, canvas.width), Math.min(16, canvas.height)).data;
    let sum = 0;
    for (let i = 0; i < sample.length; i += 4) {
      sum += sample[i] + sample[i + 1] + sample[i + 2];
    }
    const avg = sum / ((sample.length / 4) * 3);
    if (avg < 8) return null;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    if (!dataUrl || dataUrl.length < 64) return null;
    STILL_FRAME_CACHE.set(src, dataUrl);
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(`${STILL_CACHE_PREFIX}${src}`, dataUrl);
      }
    } catch {
      /* ignore quota errors */
    }
    return dataUrl;
  } catch {
    /* cross-origin video without CORS */
    return null;
  }
};

/**
 * Shorts grid/home thumb — skeleton until preview video has real frames
 * (API JSON yetarli emas; .shorts-video-thumb-shield ostida ham loader ko‘rinadi).
 */
const ShortsVideoThumb = ({
  videoSrc = '',
  thumbImg = '',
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
  const imgRef = useRef(null);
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
  const cachedStill = still && !thumbImg ? readCachedStillFrame(videoSrc) : null;
  const [thumbImgFailed, setThumbImgFailed] = useState(false);
  const usePosterImg = Boolean(still && thumbImg && !thumbImgFailed);
  const [stillFrameUrl, setStillFrameUrl] = useState(cachedStill);
  const [ready, setReady] = useState(Boolean(cachedStill));
  const [failed, setFailed] = useState(false);
  const [stillSuspended, setStillSuspended] = useState(() => stillLoadingSuspended);
  const [stillSlotGranted, setStillSlotGranted] = useState(!still || usePosterImg || Boolean(cachedStill));

  useEffect(() => {
    if (!still) return undefined;
    const onSuspendChange = (next) => setStillSuspended(next);
    stillSuspendListeners.add(onSuspendChange);
    setStillSuspended(stillLoadingSuspended);
    return () => {
      stillSuspendListeners.delete(onSuspendChange);
    };
  }, [still]);

  // Modal ochilganda yoki sahifadan chiqib ketilganda faol still <video> so‘rovini 0 ms da abort qilish
  useEffect(() => {
    if (!still || !stillSuspended || stillFrameUrl || usePosterImg) return;
    if (videoRef.current) {
      abortVideoElement(videoRef.current);
    }
    setStillSlotGranted(false);
  }, [still, stillSuspended, stillFrameUrl, usePosterImg]);

  useEffect(() => () => {
    if (still && videoRef.current) {
      abortVideoElement(videoRef.current);
    }
  }, [still]);

  useEffect(() => {
    const nextCached = still && !thumbImg ? readCachedStillFrame(videoSrc) : null;
    setThumbImgFailed(false);
    setStillFrameUrl(nextCached);
    setReady(Boolean(nextCached));
    setFailed(false);
    setStillSlotGranted(!still || Boolean(thumbImg) || Boolean(nextCached));
  }, [videoSrc, thumbImg, still]);

  useEffect(() => {
    if (!still || stillSuspended || usePosterImg || stillFrameUrl || ready || failed || !canPreload || (deferMedia && !visible)) {
      return undefined;
    }
    let active = true;
    const release = acquireStillSlot(() => {
      if (active) setStillSlotGranted(true);
    });
    return () => {
      active = false;
      release();
    };
  }, [still, stillSuspended, usePosterImg, stillFrameUrl, ready, failed, canPreload, deferMedia, visible]);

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
    if (usePosterImg || !canPreload || (deferMedia && !visible) || !videoSrc || ready || failed || stillFrameUrl || (still && !stillSlotGranted)) return undefined;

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

  useEffect(() => {
    if (!usePosterImg || !canPreload) return;
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setReady(true);
      setFailed(false);
    }
  }, [usePosterImg, canPreload, thumbImg]);

  const markReady = (e) => {
    const el = e?.currentTarget || videoRef.current;
    if (!el) return;
    if (el.tagName === 'IMG' || el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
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
    if (el.dataset.stillHeld === '1' || el.dataset.stillSeeking === '1') {
      if (el.dataset.stillHeld === '1') {
        setReady(true);
        setFailed(false);
      }
      return;
    }
    if (el.readyState < HTMLMediaElement.HAVE_METADATA) return;

    const finish = () => {
      el.pause();
      if (el.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
      el.dataset.stillHeld = '1';
      el.dataset.stillSeeking = '0';
      const captured = captureStillFrame(el, videoSrc);
      if (captured) setStillFrameUrl(captured);
      setReady(true);
      setFailed(false);
    };

    if (el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      const capturedNow = captureStillFrame(el, videoSrc);
      if (capturedNow) {
        el.dataset.stillHeld = '1';
        el.dataset.stillSeeking = '0';
        setStillFrameUrl(capturedNow);
        setReady(true);
        setFailed(false);
        return;
      }
    }

    // metadata kelishi bilan (to'liq 10MB .mp4 yuklanishini kutmasdan) yoki 0s qora kadr bo'lsa
    // 1.2s / 2.5s ga HTTP Range seek qilib yorug' kadrni olamiz
    const duration = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 4;
    const seekCandidates = [
      Math.min(1.2, Math.max(0.4, duration * 0.15)),
      Math.min(2.5, Math.max(0.8, duration * 0.35)),
    ];
    let attempt = 0;

    const tryNextSeek = () => {
      if (attempt >= seekCandidates.length) {
        if (el.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
          el.dataset.stillSeeking = '0';
          el.preload = 'auto';
          return;
        }
        finish();
        return;
      }
      const target = seekCandidates[attempt++];
      if (el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && el.currentTime >= target - 0.05) {
        tryNextSeek();
        return;
      }
      el.dataset.stillSeeking = '1';
      let seekWatchdog = 0;
      const onSeeked = () => {
        window.clearTimeout(seekWatchdog);
        el.removeEventListener('seeked', onSeeked);
        const captured = captureStillFrame(el, videoSrc);
        if (captured) {
          el.dataset.stillHeld = '1';
          el.dataset.stillSeeking = '0';
          setStillFrameUrl(captured);
          setReady(true);
          setFailed(false);
          return;
        }
        tryNextSeek();
      };
      seekWatchdog = window.setTimeout(() => {
        el.removeEventListener('seeked', onSeeked);
        if (el.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
          el.dataset.stillSeeking = '0';
          el.preload = 'auto';
        } else {
          tryNextSeek();
        }
      }, 2500);
      el.addEventListener('seeked', onSeeked);
      try {
        el.currentTime = target;
      } catch {
        window.clearTimeout(seekWatchdog);
        el.removeEventListener('seeked', onSeeked);
        if (el.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
          el.dataset.stillSeeking = '0';
          el.preload = 'auto';
        } else {
          finish();
        }
      }
    };

    tryNextSeek();
  };

  const showSkeleton = loading || ((Boolean(videoSrc) || usePosterImg) && !ready && !failed);
  const allowVideoMount = !usePosterImg && !failed && videoSrc && (!autoPlay || canPreload) && (!still || (stillSlotGranted && !stillSuspended));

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
      {usePosterImg ? (
        <img
          ref={imgRef}
          src={canPreload ? thumbImg : undefined}
          alt=""
          className={`shorts-video-preview${showSkeleton ? ' shorts-video-loading' : ''}`}
          loading={deferMedia && !visible ? 'lazy' : 'eager'}
          decoding="async"
          draggable={false}
          onLoad={markReady}
          onError={() => {
            setThumbImgFailed(true);
            setReady(false);
          }}
        />
      ) : still && stillFrameUrl ? (
        <img
          src={stillFrameUrl}
          alt=""
          className="shorts-video-preview"
          decoding="async"
          draggable={false}
        />
      ) : allowVideoMount ? (
        <video
          ref={videoRef}
          key={videoSrc}
          src={canPreload ? videoSrc : undefined}
          muted={muted}
          loop={!still && !autoPlay}
          playsInline
          preload={canPreload && (!deferMedia || visible) ? (still ? 'metadata' : 'auto') : 'none'}
          className={`shorts-video-preview${showSkeleton ? ' shorts-video-loading' : ''}`}
          onLoadedMetadata={still ? (e) => holdStillFrame(e.currentTarget) : undefined}
          onLoadedData={still ? (e) => holdStillFrame(e.currentTarget) : markReady}
          onCanPlay={still ? (e) => holdStillFrame(e.currentTarget) : markReady}
          onPlay={still ? (e) => e.currentTarget.pause() : undefined}
          onError={markFailed}
        />
      ) : null}
      {canPreload ? children : null}
    </div>
  );
};

export default ShortsVideoThumb;
