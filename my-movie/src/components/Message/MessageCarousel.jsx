import React, { useEffect, useLayoutEffect, useRef } from 'react';
import './MessageCarousel.css';

const LOCK = 10;
const COMMIT = 0.3;
const FLICK = 0.45;
const EDGE = 0.28;
const EASE = 'transform 0.38s cubic-bezier(0.22, 0.8, 0.24, 1)';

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
  indexRef.current = index;
  countRef.current = Math.max(1, count);

  const paneWidth = () => Math.max(1, viewRef.current?.clientWidth || 1);

  const paint = (at, dx, animate) => {
    const track = trackRef.current;
    if (!track) return;
    const x = -(at * paneWidth()) + dx;
    track.style.transition = animate ? EASE : 'none';
    track.style.transform = `translate3d(${x}px, 0, 0)`;
  };

  useLayoutEffect(() => {
    paint(index, 0, !dragRef.current);
  }, [index]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return undefined;
    const onResize = () => {
      if (!dragRef.current) paint(indexRef.current, 0, false);
    };
    const observer = new ResizeObserver(onResize);
    observer.observe(view);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return undefined;

    const last = () => countRef.current - 1;

    const finish = (next) => {
      const from = indexRef.current;
      const at = Math.max(0, Math.min(last(), next));
      dragRef.current = null;
      onDrag?.(0, false);
      if (at !== from) onIndexChange?.(at);
      else paint(from, 0, true);
    };

    const onDown = (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (event.target?.closest?.('a, input, textarea, select, button.message-icon-btn')) return;
      dragRef.current = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        dx: 0,
        axis: '',
        lastX: event.clientX,
        lastT: event.timeStamp,
        velocity: 0,
      };
    };

    const onMove = (event) => {
      const drag = dragRef.current;
      if (!drag || drag.id !== event.pointerId) return;
      const rawX = event.clientX - drag.x;
      const rawY = event.clientY - drag.y;
      if (!drag.axis) {
        if (Math.abs(rawX) < LOCK && Math.abs(rawY) < LOCK) return;
        drag.axis = Math.abs(rawX) > Math.abs(rawY) ? 'x' : 'y';
        if (drag.axis === 'x') {
          view.style.touchAction = 'none';
          view.setPointerCapture?.(event.pointerId);
          onDrag?.(0, true);
        }
      }
      if (drag.axis !== 'x') return;
      event.preventDefault();
      const dt = event.timeStamp - drag.lastT;
      if (dt > 0 && dt < 80) {
        drag.velocity = (event.clientX - drag.lastX) / dt;
      }
      drag.lastX = event.clientX;
      drag.lastT = event.timeStamp;
      const at = indexRef.current;
      const edge = (at <= 0 && rawX > 0) || (at >= last() && rawX < 0);
      const dx = edge ? rawX * EDGE : rawX;
      drag.dx = dx;
      paint(at, dx, false);
      onDrag?.(-dx / paneWidth(), true);
    };

    const onUp = (event) => {
      const drag = dragRef.current;
      if (!drag || drag.id !== event.pointerId) return;
      view.style.touchAction = '';
      if (view.hasPointerCapture?.(event.pointerId)) {
        view.releasePointerCapture(event.pointerId);
      }
      if (drag.axis !== 'x') {
        dragRef.current = null;
        return;
      }
      const width = paneWidth();
      const ratio = drag.dx / width;
      const flick = Math.abs(drag.velocity) >= FLICK;
      const far = Math.abs(ratio) >= COMMIT;
      const dir = drag.dx < 0 ? 1 : drag.dx > 0 ? -1 : 0;
      const flickDir = drag.velocity < 0 ? 1 : drag.velocity > 0 ? -1 : 0;
      const go = (far && dir) || (flick && flickDir === dir && dir);
      ignoreClickRef.current = Math.abs(drag.dx) > LOCK;
      finish(indexRef.current + (go ? dir : 0));
    };

    const onClick = (event) => {
      if (!ignoreClickRef.current) return;
      event.preventDefault();
      event.stopPropagation();
      ignoreClickRef.current = false;
    };

    view.addEventListener('pointerdown', onDown);
    view.addEventListener('pointermove', onMove, { passive: false });
    view.addEventListener('pointerup', onUp);
    view.addEventListener('pointercancel', onUp);
    view.addEventListener('click', onClick, true);
    return () => {
      view.removeEventListener('pointerdown', onDown);
      view.removeEventListener('pointermove', onMove);
      view.removeEventListener('pointerup', onUp);
      view.removeEventListener('pointercancel', onUp);
      view.removeEventListener('click', onClick, true);
    };
  }, [onDrag, onIndexChange]);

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
