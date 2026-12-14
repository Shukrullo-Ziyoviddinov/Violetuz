import React, { useEffect, useLayoutEffect, useRef } from 'react';
import './MessageCarousel.css';

const LOCK = 4;
const COMMIT = 0.3;
const FLICK = 0.32;
const FLICK_PX = 28;
const FLICK_MS = 280;
const EDGE = 0.28;
const EASE = 'transform 0.38s cubic-bezier(0.22, 0.8, 0.24, 1)';

const pointOf = (event) => {
  const touch = event.touches?.[0] || event.changedTouches?.[0];
  if (touch) return { x: touch.clientX, y: touch.clientY };
  return { x: event.clientX, y: event.clientY };
};

const MessageCarousel = ({
  index = 0,
  count = 1,
  onIndexChange,
  onDrag,
  children,
}) => {
  const viewRef = useRef(null);
  const trackRef = useRef(null);
  const indexRef = useRef(index);
  const dragRef = useRef(null);
  const ignoreClickRef = useRef(false);
  const countRef = useRef(count);
  const onDragRef = useRef(onDrag);
  const onIndexRef = useRef(onIndexChange);
  indexRef.current = index;
  countRef.current = Math.max(1, count);
  onDragRef.current = onDrag;
  onIndexRef.current = onIndexChange;

  const paneWidth = () => Math.max(1, viewRef.current?.clientWidth || 1);
  const lastIndex = () => Math.max(0, countRef.current - 1);
  const restX = (at) => -at * paneWidth();
  const minX = () => -lastIndex() * paneWidth();

  const sizePages = () => {
    const w = paneWidth();
    const track = trackRef.current;
    if (!track) return w;
    const n = countRef.current;
    track.style.width = `${n * w}px`;
    Array.from(track.children).forEach((page) => {
      page.style.flex = `0 0 ${w}px`;
      page.style.width = `${w}px`;
      page.style.minWidth = `${w}px`;
      page.style.maxWidth = `${w}px`;
    });
    return w;
  };

  const revealPages = (at, neighbors) => {
    const track = trackRef.current;
    if (!track) return;
    Array.from(track.children).forEach((page, i) => {
      const show = i === at || (neighbors && Math.abs(i - at) === 1);
      page.style.visibility = show ? 'visible' : 'hidden';
      page.setAttribute('aria-hidden', show ? 'false' : 'true');
    });
  };

  const restTrack = (at) => {
    const track = trackRef.current;
    if (!track) return;
    const w = sizePages();
    track.style.transition = 'none';
    track.style.transform = 'none';
    track.style.marginLeft = `${-at * w}px`;
  };

  const paintX = (x, animate) => {
    const track = trackRef.current;
    if (!track) return;
    sizePages();
    track.style.marginLeft = '0';
    track.style.transition = animate ? EASE : 'none';
    track.style.transform = `translate3d(${x}px, 0, 0)`;
  };

  const rubberX = (x) => {
    const min = minX();
    const max = 0;
    if (x > max) return max + (x - max) * EDGE;
    if (x < min) return min + (x - min) * EDGE;
    return x;
  };

  const shiftOf = (x) => (-x / paneWidth()) - indexRef.current;

  useLayoutEffect(() => {
    if (dragRef.current) return;
    revealPages(index, false);
    restTrack(index);
  }, [index]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return undefined;
    const onResize = () => {
      if (dragRef.current) return;
      restTrack(indexRef.current);
    };
    const observer = new ResizeObserver(onResize);
    observer.observe(view);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return undefined;

    const unbindMove = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('touchend', onUp);
      window.removeEventListener('touchcancel', onUp);
    };

    const stopDrag = () => {
      dragRef.current = null;
      unbindMove();
    };

    const finish = (next) => {
      const from = indexRef.current;
      const at = Math.max(0, Math.min(lastIndex(), next));
      stopDrag();
      onDragRef.current?.(0, false);
      revealPages(at, false);
      paintX(restX(at), true);
      const track = trackRef.current;
      const done = () => {
        track?.removeEventListener('transitionend', done);
        if (dragRef.current) return;
        restTrack(at);
      };
      track?.addEventListener('transitionend', done);
      window.setTimeout(done, 420);
      if (at !== from) onIndexRef.current?.(at);
    };

    const bindMove = () => {
      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('touchmove', onTouchMove, { passive: false });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('touchend', onUp);
      window.addEventListener('touchcancel', onUp);
    };

    const follow = (event) => {
      const drag = dragRef.current;
      if (!drag) return false;
      const point = pointOf(event);
      const rawX = point.x - drag.startX;
      const rawY = point.y - drag.startY;
      if (!drag.axis) {
        if (Math.abs(rawX) < LOCK && Math.abs(rawY) < LOCK) return false;
        drag.axis = Math.abs(rawX) >= Math.abs(rawY) ? 'x' : 'y';
        if (drag.axis === 'x') {
          revealPages(indexRef.current, true);
          onDragRef.current?.(0, true);
        }
      }
      if (drag.axis !== 'x') return false;
      const now = event.timeStamp || performance.now();
      const dt = now - drag.lastT;
      if (dt > 0 && dt < 80) drag.velocity = (point.x - drag.lastX) / dt;
      else if (dt >= 80) drag.velocity = 0;
      drag.lastX = point.x;
      drag.lastT = now;
      const x = rubberX(drag.origin + rawX);
      drag.x = x;
      paintX(x, false);
      onDragRef.current?.(shiftOf(x), true);
      return true;
    };

    const onMove = (event) => {
      if (follow(event)) event.preventDefault();
    };

    const onTouchMove = (event) => {
      if (follow(event)) event.preventDefault();
    };

    const onDown = (event) => {
      if (event.type === 'pointerdown' && event.pointerType !== 'mouse') return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (event.target?.closest?.('a, input, textarea, select, button.message-icon-btn')) return;
      if (dragRef.current) stopDrag();
      const point = pointOf(event);
      const track = trackRef.current;
      const origin = restX(indexRef.current);
      paintX(origin, false);
      dragRef.current = {
        startX: point.x,
        startY: point.y,
        startT: event.timeStamp || performance.now(),
        lastX: point.x,
        lastT: event.timeStamp || performance.now(),
        origin,
        x: origin,
        axis: '',
        velocity: 0,
      };
      bindMove();
    };

    const onUp = (event) => {
      const drag = dragRef.current;
      if (!drag) return;
      if (event.touches && event.touches.length > 0) return;
      follow(event);
      const point = pointOf(event);
      const rawX = point.x - drag.startX;
      const rawY = point.y - drag.startY;
      const life = Math.max(1, (event.timeStamp || performance.now()) - drag.startT);
      if (drag.axis !== 'x') {
        const vx = rawX / life;
        const flickish = Math.abs(rawX) >= Math.abs(rawY)
          && (Math.abs(rawX) >= FLICK_PX || Math.abs(vx) >= FLICK);
        if (!flickish) {
          stopDrag();
          return;
        }
        drag.axis = 'x';
        drag.x = rubberX(drag.origin + rawX);
        drag.velocity = vx;
      }
      const from = indexRef.current;
      const moved = drag.x - restX(from);
      const ratio = moved / paneWidth();
      const dir = moved > 0 ? -1 : moved < 0 ? 1 : 0;
      const flickDir = drag.velocity > 0 ? -1 : drag.velocity < 0 ? 1 : 0;
      const far = Math.abs(ratio) >= COMMIT;
      const flick = Math.abs(drag.velocity) >= FLICK && flickDir === dir;
      const quick = life <= FLICK_MS && Math.abs(moved) >= FLICK_PX;
      const go = dir && (far || flick || quick);
      ignoreClickRef.current = Math.abs(moved) > LOCK;
      finish(from + (go ? dir : 0));
    };

    const onClick = (event) => {
      if (!ignoreClickRef.current) return;
      event.preventDefault();
      event.stopPropagation();
      ignoreClickRef.current = false;
    };

    view.addEventListener('pointerdown', onDown);
    view.addEventListener('touchstart', onDown, { passive: true });
    view.addEventListener('click', onClick, true);
    return () => {
      stopDrag();
      view.removeEventListener('pointerdown', onDown);
      view.removeEventListener('touchstart', onDown);
      view.removeEventListener('click', onClick, true);
    };
  }, []);

  const pages = React.Children.toArray(children);

  return (
    <div className="message-carousel" ref={viewRef}>
      <div className="message-carousel-track" ref={trackRef}>
        {pages.map((page, i) => (
          <div
            key={page?.key || i}
            className="message-carousel-page"
            aria-hidden={i !== index}
          >
            {page}
          </div>
        ))}
      </div>
    </div>
  );
};

export default MessageCarousel;
