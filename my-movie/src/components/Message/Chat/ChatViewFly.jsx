import React, { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from 'react';

const HERO_MS = 340;
const HERO_EASE = 'cubic-bezier(0.22, 0.8, 0.24, 1)';

const mediaTile = (id, index, origin) => {
  if (typeof CSS === 'undefined' || !CSS.escape) return null;
  const keyed = Array.isArray(origin?.mediaKeys) ? origin.mediaKeys[index] : '';
  if (keyed) {
    const tile = document.querySelector(`[data-media-photo="${CSS.escape(String(keyed))}"]`);
    if (tile) return tile;
  }
  if (id != null) {
    const tile = document.querySelector(`[data-media-photo="${CSS.escape(`${id}:${index}`)}"]`);
    if (tile) return tile;
  }
  const key = origin?.mediaKey;
  if (!key || String(origin?.mediaIndex) !== String(index)) return null;
  return document.querySelector(`[data-media-photo="${CSS.escape(String(key))}"]`);
};

const sourceShot = (id, index, origin) => {
  const tile = mediaTile(id, index, origin);
  if (tile) return tile;
  if (id == null || typeof CSS === 'undefined' || !CSS.escape) return null;
  const row = document.querySelector(`[data-message-id="${CSS.escape(String(id))}"]`);
  return row?.querySelector(`[data-photo-index="${index}"]`) || null;
};

const clearLifted = () => {
  document.querySelectorAll('.chat-photo-shot.is-lifted, .chat-media-tile.is-lifted').forEach((node) => node.classList.remove('is-lifted'));
};

const frameOf = (shot) => {
  const img = shot?.querySelector('img');
  if (!img) return null;
  const tilt = parseFloat(shot.style.getPropertyValue('--tilt')) || 0;
  let box;
  if (tilt) {
    const shift = shot.style.getPropertyValue('--shift') || '0px';
    const previous = shot.style.transform;
    shot.style.transform = `translateX(calc(-50% + ${shift}))`;
    box = img.getBoundingClientRect();
    shot.style.transform = previous;
  } else {
    box = img.getBoundingClientRect();
  }
  if (box.width < 2 || box.height < 2) return null;
  const off = box.bottom < 0 || box.top > window.innerHeight || box.right < 0 || box.left > window.innerWidth;
  return {
    left: box.left,
    top: box.top,
    width: box.width,
    height: box.height,
    tilt,
    radius: parseFloat(window.getComputedStyle(img).borderRadius) || 18,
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

const coversLane = (rect, lane) => Boolean(
  rect && lane && (rect.top < lane.top - 0.5 || rect.bottom > lane.bottom + 0.5)
);

const laneInset = (lane) => `inset(${Math.max(0, lane.top)}px 0px ${Math.max(0, window.innerHeight - lane.bottom)}px 0px)`;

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
  const clipMotionRef = useRef(null);
  const backupRef = useRef(0);
  const closingRef = useRef(false);
  const originRef = useRef(origin);
  const messageIdRef = useRef(messageId);
  const indexRef = useRef(index);
  const onFlyingRef = useRef(onFlying);
  messageIdRef.current = messageId;
  indexRef.current = index;
  onFlyingRef.current = onFlying;

  const openCleanupRef = useRef(null);

  const shellOf = () => clipRef.current?.closest('.chat-photo-view') || null;

  const clearClip = () => {
    clipMotionRef.current?.cancel();
    clipMotionRef.current = null;
    const shell = shellOf();
    if (shell) shell.style.clipPath = '';
    if (clipRef.current) {
      clipRef.current.style.clipPath = '';
      clipRef.current.style.transform = '';
    }
  };

  const flyClip = (shot, towardLane) => {
    const clip = clipRef.current;
    const shell = shellOf();
    const lane = shot?.closest('.chat-thread') ? laneOf() : null;
    const frame = frameOf(shot);
    if (!clip || !shell || !lane || !coversLane(frame, lane)) {
      clearClip();
      return;
    }
    const edge = laneInset(lane);
    const open = 'inset(0px 0px 0px 0px)';
    const from = towardLane ? open : edge;
    const to = towardLane ? edge : open;
    clipMotionRef.current?.cancel();
    shell.style.clipPath = from;
    clip.style.clipPath = from;
    clip.style.transform = 'translateZ(0)';
    const motion = shell.animate(
      [{ clipPath: from }, { clipPath: to }],
      { duration: HERO_MS, easing: HERO_EASE, fill: 'forwards' }
    );
    clip.animate(
      [{ clipPath: from }, { clipPath: to }],
      { duration: HERO_MS, easing: HERO_EASE, fill: 'forwards' }
    );
    clipMotionRef.current = motion;
  };

  const release = () => {
    window.clearTimeout(backupRef.current);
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
      const dx = (from.left + from.width / 2) - (end.left + end.width / 2);
      const dy = (from.top + from.height / 2) - (end.top + end.height / 2);
      const sx = from.width / end.width;
      const sy = from.height / end.height;
      hero.style.visibility = 'visible';
      hero.style.zIndex = '4';
      hero.style.left = `${end.left}px`;
      hero.style.top = `${end.top}px`;
      hero.style.width = `${end.width}px`;
      hero.style.height = `${end.height}px`;
      hero.style.transformOrigin = 'center center';
      hero.style.borderRadius = '4px';
      onFlyingRef.current?.(true);
      flyClip(sourceShot(messageIdRef.current, indexRef.current, originRef.current), false);
      const motion = hero.animate([
        { transform: `translate(${dx}px, ${dy}px) rotate(${from.tilt || 0}deg) scale(${sx}, ${sy})` },
        { transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)' },
      ], { duration: HERO_MS, easing: HERO_EASE, fill: 'forwards' });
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
      const hero = heroRef.current;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const slideImg = stageRef?.current?.querySelectorAll('.chat-photo-view-slide')[indexRef.current]?.querySelector('img');
      const back = frameOf(sourceShot(messageIdRef.current, indexRef.current, originRef.current));
      const from = slideImg?.getBoundingClientRect();
      const backup = window.setTimeout(() => onDone?.(), HERO_MS + 120);
      backupRef.current = backup;
      if (reduce || !hero || !from || from.width < 2 || from.height < 2) {
        window.clearTimeout(backup);
        onDone?.();
        return;
      }
      motionRef.current?.cancel();
      const end = back && !back.off ? back : null;
      hero.style.visibility = 'visible';
      hero.style.zIndex = '4';
      hero.style.left = `${from.left}px`;
      hero.style.top = `${from.top}px`;
      hero.style.width = `${from.width}px`;
      hero.style.height = `${from.height}px`;
      hero.style.transformOrigin = 'center center';
      hero.style.transform = 'none';
      onFlyingRef.current?.(true);
      flyClip(sourceShot(messageIdRef.current, indexRef.current, originRef.current), true);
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
  }), [stageRef]);

  useLayoutEffect(() => {
    clearLifted();
    sourceShot(messageId, index, originRef.current)?.classList.add('is-lifted');
    return () => clearLifted();
  }, [messageId, index]);

  return (
    <div ref={clipRef} className="chat-view-fly">
      <img ref={heroRef} className="chat-photo-view-hero" src={src} alt="" />
    </div>
  );
});

export default ChatViewFly;
