import React, { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from 'react';

const HERO_MS = 340;
const HERO_EASE = 'cubic-bezier(0.22, 0.8, 0.24, 1)';

const tileOf = (postId, index) => {
  if (postId == null || typeof CSS === 'undefined' || !CSS.escape) return null;
  return document.querySelector(`[data-post-media="${CSS.escape(`${postId}:${index}`)}"]`);
};

const gridOf = (postId) => {
  if (postId == null || typeof CSS === 'undefined' || !CSS.escape) return null;
  return document.querySelector(`[data-post-media-grid="${CSS.escape(String(postId))}"]`);
};

const clearLifted = () => {
  document.querySelectorAll('.channel-post-tile.is-lifted').forEach((node) => {
    node.classList.remove('is-lifted');
  });
};

const frameOf = (node) => {
  const media = node?.querySelector?.('img, video') || node;
  if (!media || typeof media.getBoundingClientRect !== 'function') return null;
  const box = media.getBoundingClientRect();
  if (box.width < 2 || box.height < 2) return null;
  const off = box.bottom < 0 || box.top > window.innerHeight || box.right < 0 || box.left > window.innerWidth;
  const radius = parseFloat(window.getComputedStyle(media).borderRadius) || 12;
  return {
    left: box.left,
    top: box.top,
    width: box.width,
    height: box.height,
    radius,
    off,
  };
};

const fittedBox = (hero, stage) => {
  const host = stage.getBoundingClientRect();
  const maxW = Math.max(1, host.width);
  const maxH = Math.max(1, host.height);
  const naturalW = hero.naturalWidth || hero.videoWidth || maxW;
  const naturalH = hero.naturalHeight || hero.videoHeight || maxH;
  const scale = Math.min(maxW / naturalW, maxH / naturalH, 1);
  const width = Math.max(1, naturalW * scale);
  const height = Math.max(1, naturalH * scale);
  return {
    left: host.left + (maxW - width) / 2,
    top: host.top + (maxH - height) / 2,
    width,
    height,
  };
};

const shiftOf = (from, end, tilt = 0) => {
  const dx = (from.left + from.width / 2) - (end.left + end.width / 2);
  const dy = (from.top + from.height / 2) - (end.top + end.height / 2);
  const sx = from.width / end.width;
  const sy = from.height / end.height;
  return `translate(${dx}px, ${dy}px) rotate(${tilt}deg) scale(${sx}, ${sy})`;
};

const PostMediaFly = forwardRef(({
  src,
  origin = null,
  postId,
  index,
  stageRef,
  onFlying,
}, ref) => {
  const heroRef = useRef(null);
  const motionRef = useRef(null);
  const backupRef = useRef(0);
  const closingRef = useRef(false);
  const originRef = useRef(origin);
  const postIdRef = useRef(postId);
  const indexRef = useRef(index);
  const onFlyingRef = useRef(onFlying);
  const openCleanupRef = useRef(null);
  originRef.current = origin;
  postIdRef.current = postId;
  indexRef.current = index;
  onFlyingRef.current = onFlying;

  const release = () => {
    window.clearTimeout(backupRef.current);
    if (heroRef.current) heroRef.current.style.visibility = 'hidden';
    clearLifted();
  };

  const playOpen = () => {
    const from = originRef.current && originRef.current.width >= 2
      ? originRef.current
      : frameOf(tileOf(postIdRef.current, indexRef.current));
    const hero = heroRef.current;
    const stage = stageRef?.current;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !from || from.width < 2 || !hero || !stage) {
      onFlyingRef.current?.(false);
      return () => {};
    }
    let cancelled = false;
    const reveal = () => {
      if (cancelled || closingRef.current) return;
      hero.style.visibility = 'hidden';
      onFlyingRef.current?.(false);
    };
    const run = () => {
      if (cancelled || closingRef.current) return;
      const end = fittedBox(hero, stage);
      if (!end.width || !end.height) {
        reveal();
        return;
      }
      hero.style.visibility = 'visible';
      hero.style.left = `${end.left}px`;
      hero.style.top = `${end.top}px`;
      hero.style.width = `${end.width}px`;
      hero.style.height = `${end.height}px`;
      hero.style.borderRadius = '4px';
      hero.style.transformOrigin = 'center center';
      onFlyingRef.current?.(true);
      const motion = hero.animate(
        [
          { transform: shiftOf(from, end, from.tilt || 0), borderRadius: `${from.radius || 12}px` },
          { transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)', borderRadius: '4px' },
        ],
        { duration: HERO_MS, easing: HERO_EASE, fill: 'forwards' }
      );
      motionRef.current = motion;
      motion.onfinish = reveal;
    };
    const backup = window.setTimeout(reveal, HERO_MS + 160);
    backupRef.current = backup;
    if (hero.complete || hero.readyState >= 2) run();
    else {
      hero.addEventListener('load', run, { once: true });
      hero.addEventListener('loadeddata', run, { once: true });
      hero.addEventListener('error', reveal, { once: true });
    }
    return () => {
      cancelled = true;
      window.clearTimeout(backup);
      if (!closingRef.current) motionRef.current?.cancel();
      hero.removeEventListener('load', run);
      hero.removeEventListener('loadeddata', run);
      hero.removeEventListener('error', reveal);
    };
  };

  useImperativeHandle(ref, () => ({
    open: () => {
      closingRef.current = false;
      openCleanupRef.current?.();
      openCleanupRef.current = playOpen();
    },
    stopOpen: () => {
      openCleanupRef.current?.();
      openCleanupRef.current = null;
    },
    cancel: () => {
      closingRef.current = true;
      openCleanupRef.current?.();
      openCleanupRef.current = null;
      motionRef.current?.cancel();
      window.clearTimeout(backupRef.current);
    },
    release,
    close: (onDone) => {
      closingRef.current = true;
      openCleanupRef.current?.();
      openCleanupRef.current = null;
      const hero = heroRef.current;
      const stage = stageRef?.current;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const slide = stage?.querySelectorAll('.post-media-modal-slide')[indexRef.current];
      const media = slide?.querySelector('.trailer-modal-video, img, video') || hero;
      const fitted = media && stage && (media.naturalWidth || media.videoWidth)
        ? fittedBox(media, stage)
        : null;
      const mediaBox = media?.getBoundingClientRect?.();
      const from = (fitted && fitted.width >= 2)
        ? fitted
        : (mediaBox && mediaBox.width >= 2
          ? mediaBox
          : (hero ? hero.getBoundingClientRect() : null));
      const tile = tileOf(postIdRef.current, indexRef.current);
      const back = frameOf(tile) || frameOf(gridOf(postIdRef.current));
      const end = back && !back.off ? back : null;
      if (reduce || !hero || !from || from.width < 2) {
        onDone?.();
        return;
      }
      motionRef.current?.cancel();
      hero.style.visibility = 'visible';
      hero.style.left = `${from.left}px`;
      hero.style.top = `${from.top}px`;
      hero.style.width = `${from.width}px`;
      hero.style.height = `${from.height}px`;
      hero.style.transformOrigin = 'center center';
      hero.style.transform = 'none';
      onFlyingRef.current?.(true);
      const dx = end ? (end.left + end.width / 2) - (from.left + from.width / 2) : 0;
      const dy = end ? (end.top + end.height / 2) - (from.top + from.height / 2) : 0;
      const sx = end ? end.width / from.width : 0.84;
      const sy = end ? end.height / from.height : 0.84;
      const motion = hero.animate(
        [
          { transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)', opacity: 1, borderRadius: '4px' },
          end
            ? {
              transform: `translate(${dx}px, ${dy}px) rotate(${end.tilt || 0}deg) scale(${sx}, ${sy})`,
              opacity: 1,
              borderRadius: `${end.radius || 12}px`,
            }
            : { transform: 'translate(0px, 24px) rotate(0deg) scale(0.84, 0.84)', opacity: 0 },
        ],
        { duration: HERO_MS, easing: HERO_EASE, fill: 'forwards' }
      );
      motionRef.current = motion;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        window.clearTimeout(backupRef.current);
        onDone?.();
      };
      backupRef.current = window.setTimeout(finish, HERO_MS + 120);
      motion.onfinish = finish;
    },
  }), [stageRef]);

  useLayoutEffect(() => {
    clearLifted();
    tileOf(postId, index)?.classList.add('is-lifted');
    return () => clearLifted();
  }, [postId, index]);

  return (
    <div className="post-media-fly" aria-hidden="true">
      <img ref={heroRef} className="post-media-fly-hero" src={src || ''} alt="" />
    </div>
  );
});

export default PostMediaFly;
