import React, { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from 'react';

const HERO_MS = 340;
const HERO_EASE = 'cubic-bezier(0.22, 0.8, 0.24, 1)';
const SLIDE_AT = 0.34;
const FADE_MS = 420;
const OPEN_CLEAR = 'rgba(14, 11, 18, 0)';

const smoothstep = (value) => {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
};

const mediaTile = (id, index, origin) => {
  if (typeof CSS === 'undefined' || !CSS.escape) return null;
  const keyed = Array.isArray(origin?.mediaKeys) ? origin.mediaKeys[index] : '';
  if (keyed) {
    const tile = document.querySelector(`[data-media-photo="${CSS.escape(String(keyed))}"]`);
    if (tile) return tile;
  }
  const key = origin?.mediaKey;
  if (!key || String(origin?.mediaIndex) !== String(index)) return null;
  return document.querySelector(`[data-media-photo="${CSS.escape(String(key))}"]`);
};

const sourceShot = (id, index, origin) => {
  const tile = mediaTile(id, index, origin);
  if (tile) return tile;
  if (Array.isArray(origin?.mediaKeys) && origin.mediaKeys.length) return null;
  if (id == null || typeof CSS === 'undefined' || !CSS.escape) return null;
  const row = document.querySelector(`[data-message-id="${CSS.escape(String(id))}"]`);
  return row?.querySelector(`[data-clip-index="${index}"]`)
    || row?.querySelector(`[data-photo-index="${index}"]`)
    || null;
};

const clearLifted = () => {
  document.querySelectorAll('.chat-photo-shot.is-lifted, .chat-clip-shot.is-lifted, .chat-media-tile.is-lifted').forEach((node) => node.classList.remove('is-lifted'));
};

const frameOf = (shot) => {
  const media = shot?.querySelector('img, video');
  if (!media) return null;
  const tilt = parseFloat(shot.style.getPropertyValue('--tilt')) || 0;
  let box;
  if (tilt) {
    const shift = shot.style.getPropertyValue('--shift') || '0px';
    const previous = shot.style.transform;
    shot.style.transform = `translateX(calc(-50% + ${shift}))`;
    box = media.getBoundingClientRect();
    shot.style.transform = previous;
  } else {
    box = media.getBoundingClientRect();
  }
  if (box.width < 2 || box.height < 2) return null;
  const off = box.bottom < 0 || box.top > window.innerHeight || box.right < 0 || box.left > window.innerWidth;
  return {
    left: box.left,
    top: box.top,
    width: box.width,
    height: box.height,
    tilt,
    radius: parseFloat(window.getComputedStyle(media).borderRadius) || 18,
    off,
  };
};

const laneOf = () => {
  const header = document.querySelector('.chat-header');
  const pin = document.querySelector('.chat-pin');
  const composer = document.querySelector('.chat-composer-wrap');
  let top = 0;
  if (header) top = Math.max(top, header.getBoundingClientRect().bottom);
  if (pin) top = Math.max(top, pin.getBoundingClientRect().bottom);
  let bottom = window.innerHeight;
  if (composer) bottom = Math.min(bottom, composer.getBoundingClientRect().top);
  if (bottom - top < 40) return null;
  return { top, bottom };
};

const bottomOf = (rect) => (
  Number.isFinite(rect?.bottom) ? rect.bottom : (rect?.top || 0) + (rect?.height || 0)
);

const coversLane = (rect, lane) => Boolean(
  rect && lane && (rect.top < lane.top - 0.5 || bottomOf(rect) > lane.bottom + 0.5)
);

const laneInset = (lane) => {
  const top = Math.max(0, Math.floor(lane.top));
  const bottom = Math.max(0, Math.ceil(window.innerHeight - lane.bottom));
  return `inset(${top}px 0px ${bottom}px 0px)`;
};

const slideClear = (rect, lane) => {
  const gap = 8;
  const minTop = lane.top + gap;
  const maxBottom = lane.bottom - gap;
  const room = maxBottom - minTop;
  if (!rect || room < 48 || !rect.width || !rect.height) return rect;
  let width = rect.width;
  let height = rect.height;
  let left = rect.left;
  let top = rect.top;
  if (height > room) {
    const scale = room / height;
    width *= scale;
    height = room;
    left += (rect.width - width) / 2;
  }
  if (top < minTop) top = minTop;
  if (top + height > maxBottom) top = Math.max(minTop, maxBottom - height);
  return { ...rect, left, top, width, height };
};

const fittedBox = (img, stage) => {
  const host = stage.getBoundingClientRect();
  const padX = 12;
  const padTop = 8;
  const padBottom = 12;
  const maxW = Math.max(1, host.width - padX * 2);
  const maxH = Math.max(1, host.height - padTop - padBottom);
  const naturalW = img.naturalWidth || maxW;
  const naturalH = img.naturalHeight || maxH;
  const scale = Math.min(maxW / naturalW, maxH / naturalH);
  const width = naturalW * scale;
  const height = naturalH * scale;
  return {
    left: host.left + padX + (maxW - width) / 2,
    top: host.top + padTop + (maxH - height) / 2,
    width,
    height,
  };
};

const ChatViewFly = forwardRef(({
  src,
  origin = null,
  messageId,
  index,
  stageRef,
  onFlying,
}, ref) => {
  const heroRef = useRef(null);
  const clipRef = useRef(null);
  const motionRef = useRef(null);
  const clipAnimRef = useRef([]);
  const coverRef = useRef(0);
  const topVeilRef = useRef(null);
  const bottomVeilRef = useRef(null);
  const backupRef = useRef(0);
  const closingRef = useRef(false);
  const originRef = useRef(origin);
  const messageIdRef = useRef(messageId);
  const indexRef = useRef(index);
  const onFlyingRef = useRef(onFlying);
  originRef.current = origin;
  messageIdRef.current = messageId;
  indexRef.current = index;
  onFlyingRef.current = onFlying;

  const openCleanupRef = useRef(null);

  const shellOf = () => clipRef.current?.closest('.chat-photo-view') || null;

  const stopClipAnim = () => {
    clipAnimRef.current.forEach((anim) => anim.cancel());
    clipAnimRef.current = [];
  };

  const stopCover = () => {
    if (coverRef.current) cancelAnimationFrame(coverRef.current);
    coverRef.current = 0;
  };

  const placeVeils = (lane, opacity) => {
    const top = topVeilRef.current;
    const bottom = bottomVeilRef.current;
    const alpha = String(Math.min(1, Math.max(0, opacity)));
    if (top) {
      top.style.height = `${Math.max(0, lane.top)}px`;
      top.style.opacity = alpha;
    }
    if (bottom) {
      bottom.style.height = `${Math.max(0, window.innerHeight - lane.bottom)}px`;
      bottom.style.opacity = alpha;
    }
  };

  const hideVeils = () => {
    if (topVeilRef.current) topVeilRef.current.style.opacity = '0';
    if (bottomVeilRef.current) bottomVeilRef.current.style.opacity = '0';
  };

  const clearClip = () => {
    stopClipAnim();
    stopCover();
    const shell = shellOf();
    if (shell) {
      shell.style.clipPath = '';
      shell.style.backgroundColor = '';
      shell.style.transition = '';
    }
    if (clipRef.current) {
      clipRef.current.style.clipPath = '';
      clipRef.current.style.overflow = '';
    }
    hideVeils();
    shell?.querySelectorAll('.chat-photo-view-bar, .chat-photo-view-thumbs').forEach((node) => {
      node.style.opacity = '';
    });
  };

  const holdClip = (lane) => {
    const clip = clipRef.current;
    const shell = shellOf();
    if (!clip || !shell || !lane) return '';
    const edge = laneInset(lane);
    shell.style.clipPath = edge;
    clip.style.clipPath = edge;
    clip.style.overflow = 'hidden';
    return edge;
  };

  const threadLane = (shot) => {
    if (!shot?.closest?.('.chat-thread, .group-chat-thread')) return null;
    if (document.querySelector('.chat-media-overlay')) return null;
    return laneOf();
  };

  const release = () => {
    window.clearTimeout(backupRef.current);
    if (heroRef.current) heroRef.current.style.visibility = 'hidden';
    clearClip();
    clearLifted();
  };

  const playOpen = () => {
    const from = originRef.current;
    const hero = heroRef.current;
    const stage = stageRef?.current;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !from || !hero || !stage) {
      onFlyingRef.current?.(false);
      return () => {};
    }
    let cancelled = false;
    let backup = 0;
    const reveal = () => {
      if (cancelled || closingRef.current) return;
      hero.style.visibility = 'hidden';
      clearClip();
      onFlyingRef.current?.(false);
    };
    const run = () => {
      if (cancelled || closingRef.current) return;
      const end = fittedBox(hero, stage);
      if (!end.width || !end.height) {
        reveal();
        return;
      }
      const shot = sourceShot(messageIdRef.current, indexRef.current, originRef.current);
      const lane = threadLane(shot);
      const clipped = Boolean(lane && coversLane(from, lane));
      const shift = (box, tilt = 0) => {
        const dx = (box.left + box.width / 2) - (end.left + end.width / 2);
        const dy = (box.top + box.height / 2) - (end.top + end.height / 2);
        const sx = box.width / end.width;
        const sy = box.height / end.height;
        return `translate(${dx}px, ${dy}px) rotate(${tilt}deg) scale(${sx}, ${sy})`;
      };
      hero.style.visibility = 'visible';
      hero.style.zIndex = '4';
      hero.style.left = `${end.left}px`;
      hero.style.top = `${end.top}px`;
      hero.style.width = `${end.width}px`;
      hero.style.height = `${end.height}px`;
      hero.style.transformOrigin = 'center center';
      hero.style.borderRadius = '4px';
      onFlyingRef.current?.(true);
      const out = clipped ? slideClear(from, lane) : from;
      if (clipped) {
        holdClip(lane);
        const shell = shellOf();
        const clip = clipRef.current;
        const topFull = Math.max(0, Math.floor(lane.top));
        const bottomFull = Math.max(0, Math.ceil(window.innerHeight - lane.bottom));
        const started = performance.now();
        if (shell) {
          shell.style.transition = 'none';
          shell.style.backgroundColor = OPEN_CLEAR;
        }
        const paintCover = (now) => {
          if (cancelled || closingRef.current) return;
          const elapsed = now - started;
          const slideMs = SLIDE_AT * HERO_MS;
          const tone = smoothstep(Math.min(1, elapsed / HERO_MS));
          const fade = elapsed <= slideMs ? 0 : smoothstep((elapsed - slideMs) / (HERO_MS - slideMs));
          const edge = `inset(${topFull * (1 - fade)}px 0px ${bottomFull * (1 - fade)}px 0px)`;
          placeVeils(lane, fade);
          if (shell) {
            shell.style.backgroundColor = `rgba(14, 11, 18, ${tone})`;
            shell.style.clipPath = edge;
            shell.querySelectorAll('.chat-photo-view-bar, .chat-photo-view-thumbs').forEach((node) => {
              node.style.opacity = String(fade);
            });
          }
          if (clip) clip.style.clipPath = edge;
          if (elapsed < HERO_MS) coverRef.current = requestAnimationFrame(paintCover);
        };
        coverRef.current = requestAnimationFrame(paintCover);
      } else {
        clearClip();
      }
      const frames = clipped
        ? [
          { transform: shift(from, from.tilt || 0), offset: 0 },
          { transform: shift(out), offset: SLIDE_AT, easing: HERO_EASE },
          { transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)', offset: 1, easing: HERO_EASE },
        ]
        : [
          { transform: shift(from, from.tilt || 0) },
          { transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)' },
        ];
      const motion = hero.animate(frames, { duration: HERO_MS, easing: clipped ? 'linear' : HERO_EASE, fill: 'forwards' });
      motionRef.current = motion;
      motion.onfinish = reveal;
    };
    backup = window.setTimeout(reveal, HERO_MS + 160);
    if (hero.complete) run();
    else {
      hero.addEventListener('load', run, { once: true });
      hero.addEventListener('error', reveal, { once: true });
    }
    return () => {
      cancelled = true;
      window.clearTimeout(backup);
      if (!closingRef.current) {
        motionRef.current?.cancel();
        clearClip();
      }
      hero.removeEventListener('load', run);
      hero.removeEventListener('error', reveal);
    };
  };

  useImperativeHandle(ref, () => ({
    open: () => {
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
      stopClipAnim();
      stopCover();
      const shell = shellOf();
      if (shell) {
        shell.style.backgroundColor = '';
        shell.style.transition = '';
      }
      const hero = heroRef.current;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const slide = stageRef?.current?.querySelectorAll('.chat-photo-view-slide')[indexRef.current];
      const media = slide?.querySelector('img, video');
      const back = frameOf(sourceShot(messageIdRef.current, indexRef.current, originRef.current));
      const mediaBox = media?.getBoundingClientRect();
      const from = mediaBox && mediaBox.width >= 2 && mediaBox.height >= 2
        ? mediaBox
        : (hero ? hero.getBoundingClientRect() : null);
      const backup = window.setTimeout(() => onDone?.(), HERO_MS + 120);
      backupRef.current = backup;
      if (reduce || !hero || !from || from.width < 2 || from.height < 2) {
        window.clearTimeout(backup);
        onDone?.();
        return;
      }
      motionRef.current?.cancel();
      stopClipAnim();
      const shot = sourceShot(messageIdRef.current, indexRef.current, originRef.current);
      const lane = threadLane(shot);
      const end = back && !back.off ? back : null;
      if (lane && end && coversLane(end, lane)) {
        holdClip(lane);
        placeVeils(lane, 1);
        const revealed = performance.now();
        const fadeChrome = (now) => {
          const fade = smoothstep(Math.min(1, (now - revealed) / HERO_MS));
          placeVeils(lane, 1 - fade);
          if (fade < 1) coverRef.current = requestAnimationFrame(fadeChrome);
          else hideVeils();
        };
        coverRef.current = requestAnimationFrame(fadeChrome);
      } else clearClip();
      hero.style.visibility = 'visible';
      hero.style.zIndex = '4';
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
      const motion = hero.animate([
        { transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)', opacity: 1 },
        end
          ? { transform: `translate(${dx}px, ${dy}px) rotate(${end.tilt || 0}deg) scale(${sx}, ${sy})`, opacity: 1 }
          : { transform: 'translate(0px, 24px) rotate(0deg) scale(0.84, 0.84)', opacity: 0 },
      ], { duration: HERO_MS, easing: HERO_EASE, fill: 'forwards' });
      motionRef.current = motion;
      motion.onfinish = () => {
        window.clearTimeout(backup);
        onDone?.();
      };
    },
    closeCenter: (onDone) => {
      closingRef.current = true;
      stopClipAnim();
      stopCover();
      clearClip();
      const shell = shellOf();
      if (shell) {
        shell.style.backgroundColor = 'transparent';
        shell.style.transition = `background ${FADE_MS}ms ${HERO_EASE}`;
      }
      const hero = heroRef.current;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const slide = stageRef?.current?.querySelectorAll('.chat-photo-view-slide')[indexRef.current];
      const media = slide?.querySelector('img, video');
      const mediaBox = media?.getBoundingClientRect();
      const from = mediaBox && mediaBox.width >= 2 && mediaBox.height >= 2
        ? mediaBox
        : (hero ? hero.getBoundingClientRect() : null);
      const backup = window.setTimeout(() => onDone?.(), FADE_MS + 80);
      backupRef.current = backup;
      if (reduce || !hero || !from || from.width < 2 || from.height < 2) {
        window.clearTimeout(backup);
        onDone?.();
        return;
      }
      motionRef.current?.cancel();
      hero.style.visibility = 'visible';
      hero.style.zIndex = '4';
      hero.style.left = `${from.left}px`;
      hero.style.top = `${from.top}px`;
      hero.style.width = `${from.width}px`;
      hero.style.height = `${from.height}px`;
      hero.style.transformOrigin = 'center center';
      hero.style.transform = 'none';
      onFlyingRef.current?.(true);
      const motion = hero.animate([
        { transform: 'scale(1)', opacity: 1 },
        { transform: 'scale(0.86)', opacity: 0 },
      ], { duration: FADE_MS, easing: HERO_EASE, fill: 'forwards' });
      motionRef.current = motion;
      motion.onfinish = () => {
        window.clearTimeout(backup);
        onDone?.();
      };
    },
  }), [stageRef]);

  useLayoutEffect(() => {
    clearLifted();
    sourceShot(messageId, index, origin)?.classList.add('is-lifted');
    return () => clearLifted();
  }, [messageId, index, origin]);

  return (
    <>
      <div ref={clipRef} className="chat-view-fly">
        <img ref={heroRef} className="chat-photo-view-hero" src={src} alt="" />
      </div>
      <div ref={topVeilRef} className="chat-view-veil is-top" />
      <div ref={bottomVeilRef} className="chat-view-veil is-bottom" />
    </>
  );
});

export default ChatViewFly;
