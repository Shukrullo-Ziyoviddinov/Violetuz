import React, { useEffect, useLayoutEffect, useRef } from 'react';
import './MessageCarousel.css';

const LOCK = 4;
const COMMIT = 0.3;
const FLICK = 0.32;
const FLICK_PX = 28;
const FLICK_MS = 280;
const EDGE = 0.28;
const GAP = 24;
const EASE = 'transform 0.5s cubic-bezier(0.22, 1, 0.36, 1)';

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
  const settleRef = useRef(0);
  const settlingRef = useRef(false);
  const shownRef = useRef(index);
  indexRef.current = index;
  countRef.current = Math.max(1, count);
  onDragRef.current = onDrag;
  onIndexRef.current = onIndexChange;

  const paneWidth = () => Math.max(1, viewRef.current?.clientWidth || 1);
  const strideOf = (w) => w + GAP;
  const lastIndex = () => Math.max(0, countRef.current - 1);

  const pagesOf = () => Array.from(trackRef.current?.children || []);

  const showPages = (at, swipe) => {
    pagesOf().forEach((page, i) => {
      const on = swipe ? Math.abs(i - at) <= 1 : i === at;
      page.style.display = on ? 'block' : 'none';
      page.setAttribute('aria-hidden', on ? 'false' : 'true');
    });
  };

  const sizeOn = () => {
    const w = paneWidth();
    const track = trackRef.current;
    if (!track) return { w, n: 1 };
    const on = pagesOf().filter((page) => page.style.display !== 'none');
    const n = Math.max(1, on.length);
    track.style.columnGap = `${GAP}px`;
    track.style.width = `${n * w + Math.max(0, n - 1) * GAP}px`;
    on.forEach((page) => {
      page.style.flex = `0 0 ${w}px`;
      page.style.width = `${w}px`;
      page.style.minWidth = `${w}px`;
      page.style.maxWidth = `${w}px`;
    });
    return { w, n };
  };

  const originOf = (at, w) => (at > 0 ? -strideOf(w) : 0);

  const paint = (x, animate) => {
    const track = trackRef.current;
    if (!track) return;
    sizeOn();
    if (animate) {
      const now = track.style.transform || 'translate3d(0px, 0, 0)';
      track.style.transition = 'none';
      track.style.transform = now;
      void track.offsetWidth;
      track.style.transition = EASE;
    } else {
      track.style.transition = 'none';
    }
    track.style.transform = `translate3d(${x}px, 0, 0)`;
  };

  const rest = (at) => {
    const track = trackRef.current;
    if (!track) return;
    showPages(at, false);
    sizeOn();
    track.style.transition = 'none';
    track.style.transform = 'none';
    shownRef.current = at;
  };

  const showRange = (from, to) => {
    const lo = Math.min(from, to);
    const hi = Math.max(from, to);
    pagesOf().forEach((page, i) => {
      const on = i >= lo && i <= hi;
      page.style.display = on ? 'block' : 'none';
      page.setAttribute('aria-hidden', on ? 'false' : 'true');
    });
  };

  const animateTo = (from, to) => {
    const track = trackRef.current;
    if (!track) return;
    if (from === to) {
      settlingRef.current = false;
      rest(to);
      return;
    }
    settlingRef.current = true;
    const token = ++settleRef.current;
    const w = paneWidth();
    const stride = strideOf(w);
    const lo = Math.min(from, to);
    const start = -(from - lo) * stride;
    const dest = -(to - lo) * stride;
    showRange(from, to);
    sizeOn();
    track.style.transition = 'none';
    track.style.transform = `translate3d(${start}px, 0, 0)`;
    void track.offsetWidth;
    track.style.transition = EASE;
    track.style.transform = `translate3d(${dest}px, 0, 0)`;
    const done = () => {
      if (token !== settleRef.current) return;
      settlingRef.current = false;
      rest(to);
    };
    const onEnd = (event) => {
      if (event.target !== track || (event.propertyName && event.propertyName !== 'transform')) return;
      track.removeEventListener('transitionend', onEnd);
      done();
    };
    track.addEventListener('transitionend', onEnd);
    window.setTimeout(done, 560);
  };

  const rubber = (at, x, w) => {
    const origin = originOf(at, w);
    const min = at < lastIndex() ? origin - strideOf(w) : origin;
    const max = 0;
    if (x > max) return max + (x - max) * EDGE;
    if (x < min) return min + (x - min) * EDGE;
    return x;
  };

  useLayoutEffect(() => {
    if (dragRef.current) return;
    const from = shownRef.current;
    const to = index;
    if (settlingRef.current) return;
    if (from === to) {
      rest(to);
      return;
    }
    animateTo(from, to);
  }, [index]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return undefined;
    const onResize = () => {
      if (dragRef.current || settlingRef.current) return;
      rest(indexRef.current);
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

    const finish = (next, fromX) => {
      const from = indexRef.current;
      const at = Math.max(0, Math.min(lastIndex(), next));
      const w = paneWidth();
      const origin = originOf(from, w);
      const dest = origin + (at - from) * -strideOf(w);
      const start = Number.isFinite(fromX) ? fromX : origin;
      stopDrag();
      settlingRef.current = true;
      showPages(from, true);
      const track = trackRef.current;
      if (track) {
        sizeOn();
        track.style.transition = 'none';
        track.style.transform = `translate3d(${start}px, 0, 0)`;
        void track.offsetWidth;
        track.style.transition = EASE;
        track.style.transform = `translate3d(${dest}px, 0, 0)`;
      }
      onDragRef.current?.(0, false);
      const token = ++settleRef.current;
      const done = () => {
        if (token !== settleRef.current) return;
        settlingRef.current = false;
        rest(at);
      };
      const onEnd = (event) => {
        if (event.target !== track || (event.propertyName && event.propertyName !== 'transform')) return;
        track.removeEventListener('transitionend', onEnd);
        done();
      };
      track?.addEventListener('transitionend', onEnd);
      window.setTimeout(done, 560);
      if (at !== from) onIndexRef.current?.(at);
    };

    const bindMove = () => {
      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('touchmove', onTouchMove, { passive: false });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('touchend', onUp);
      window.addEventListener('touchcancel', onUp);
    };

    const beginSwipe = (at) => {
      const w = paneWidth();
      showPages(at, true);
      const origin = originOf(at, w);
      paint(origin, false);
      return origin;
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
          drag.origin = beginSwipe(indexRef.current);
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
      const w = paneWidth();
      const x = rubber(indexRef.current, drag.origin + rawX, w);
      drag.x = x;
      paint(x, false);
      onDragRef.current?.((drag.origin - x) / strideOf(w), true);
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
      settleRef.current += 1;
      const point = pointOf(event);
      const at = indexRef.current;
      rest(at);
      const origin = originOf(at, paneWidth());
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
          rest(indexRef.current);
          return;
        }
        drag.origin = beginSwipe(indexRef.current);
        drag.axis = 'x';
        drag.x = rubber(indexRef.current, drag.origin + rawX, paneWidth());
        drag.velocity = vx;
      }
      const from = indexRef.current;
      const w = paneWidth();
      const moved = drag.x - drag.origin;
      const ratio = moved / strideOf(w);
      const dir = moved > 0 ? -1 : moved < 0 ? 1 : 0;
      const flickDir = drag.velocity > 0 ? -1 : drag.velocity < 0 ? 1 : 0;
      const far = Math.abs(ratio) >= COMMIT;
      const flick = Math.abs(drag.velocity) >= FLICK && flickDir === dir;
      const quick = life <= FLICK_MS && Math.abs(moved) >= FLICK_PX;
      const go = dir && (far || flick || quick);
      ignoreClickRef.current = Math.abs(moved) > LOCK;
      finish(from + (go ? dir : 0), drag.x);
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
