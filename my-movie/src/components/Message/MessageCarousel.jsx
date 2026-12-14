import React, { useEffect, useLayoutEffect, useRef } from 'react';
import './MessageCarousel.css';

const LOCK = 8;
const COMMIT = 0.3;
const FLICK = 0.38;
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
  const onDragRef = useRef(onDrag);
  const onIndexRef = useRef(onIndexChange);
  indexRef.current = index;
  countRef.current = Math.max(1, count);
  onDragRef.current = onDrag;
  onIndexRef.current = onIndexChange;

  const paneWidth = () => Math.max(1, viewRef.current?.clientWidth || 1);

  const lastIndex = () => Math.max(0, countRef.current - 1);

  const minX = () => -lastIndex() * paneWidth();

  const readX = () => {
    const track = trackRef.current;
    if (!track) return 0;
    const raw = window.getComputedStyle(track).transform;
    if (!raw || raw === 'none') return -(indexRef.current * paneWidth());
    try {
      return new DOMMatrixReadOnly(raw).m41;
    } catch {
      return -(indexRef.current * paneWidth());
    }
  };

  const paintX = (x, animate) => {
    const track = trackRef.current;
    if (!track) return;
    track.style.transition = animate ? EASE : 'none';
    track.style.transform = `translate3d(${x}px, 0, 0)`;
  };

  const restX = (at) => -at * paneWidth();

  const rubberX = (x) => {
    const min = minX();
    const max = 0;
    if (x > max) return max + (x - max) * EDGE;
    if (x < min) return min + (x - min) * EDGE;
    return x;
  };

  const shiftOf = (x) => {
    const width = paneWidth();
    return (-x / width) - indexRef.current;
  };

  useLayoutEffect(() => {
    if (dragRef.current) return;
    paintX(restX(index), true);
  }, [index]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return undefined;
    const onResize = () => {
      if (dragRef.current) return;
      paintX(restX(indexRef.current), false);
    };
    const observer = new ResizeObserver(onResize);
    observer.observe(view);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return undefined;

    const stopDrag = () => {
      const drag = dragRef.current;
      if (!drag) return;
      dragRef.current = null;
      view.classList.remove('is-dragging');
      if (view.hasPointerCapture?.(drag.id)) {
        try {
          view.releasePointerCapture(drag.id);
        } catch {
          /* capture yo‘q */
        }
      }
    };

    const finish = (next) => {
      const from = indexRef.current;
      const at = Math.max(0, Math.min(lastIndex(), next));
      stopDrag();
      onDragRef.current?.(0, false);
      if (at !== from) onIndexRef.current?.(at);
      else paintX(restX(from), true);
    };

    const onDown = (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (event.target?.closest?.('a, input, textarea, select, button.message-icon-btn')) return;
      const track = trackRef.current;
      if (track) track.style.transition = 'none';
      const origin = readX();
      paintX(origin, false);
      dragRef.current = {
        id: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        origin,
        x: origin,
        axis: '',
        lastX: event.clientX,
        lastT: event.timeStamp,
        velocity: 0,
      };
    };

    const onMove = (event) => {
      const drag = dragRef.current;
      if (!drag || drag.id !== event.pointerId) return;
      const rawX = event.clientX - drag.startX;
      const rawY = event.clientY - drag.startY;
      if (!drag.axis) {
        if (Math.abs(rawX) < LOCK && Math.abs(rawY) < LOCK) return;
        drag.axis = Math.abs(rawX) >= Math.abs(rawY) ? 'x' : 'y';
        if (drag.axis === 'x') {
          view.classList.add('is-dragging');
          try {
            view.setPointerCapture(event.pointerId);
          } catch {
            /* davom */
          }
          onDragRef.current?.(0, true);
        }
      }
      if (drag.axis !== 'x') return;
      event.preventDefault();
      const dt = event.timeStamp - drag.lastT;
      if (dt > 0 && dt < 64) {
        drag.velocity = (event.clientX - drag.lastX) / dt;
      } else if (dt >= 64) {
        drag.velocity = 0;
      }
      drag.lastX = event.clientX;
      drag.lastT = event.timeStamp;
      const x = rubberX(drag.origin + rawX);
      drag.x = x;
      paintX(x, false);
      onDragRef.current?.(shiftOf(x), true);
    };

    const onUp = (event) => {
      const drag = dragRef.current;
      if (!drag || drag.id !== event.pointerId) return;
      if (drag.axis !== 'x') {
        stopDrag();
        return;
      }
      const width = paneWidth();
      const x = drag.x;
      const from = indexRef.current;
      const moved = x - restX(from);
      const ratio = moved / width;
      const flick = Math.abs(drag.velocity) >= FLICK;
      const far = Math.abs(ratio) >= COMMIT;
      const dir = moved > 0 ? -1 : moved < 0 ? 1 : 0;
      const flickDir = drag.velocity > 0 ? -1 : drag.velocity < 0 ? 1 : 0;
      const go = (far && dir) || (flick && flickDir === dir && dir);
      ignoreClickRef.current = Math.abs(moved) > LOCK;
      finish(from + (go ? dir : 0));
    };

    const onLost = (event) => {
      const drag = dragRef.current;
      if (!drag || drag.id !== event.pointerId) return;
      if (drag.axis === 'x') onUp(event);
      else stopDrag();
    };

    const onTouchMove = (event) => {
      if (dragRef.current?.axis === 'x') event.preventDefault();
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
    view.addEventListener('lostpointercapture', onLost);
    view.addEventListener('touchmove', onTouchMove, { passive: false });
    view.addEventListener('click', onClick, true);
    return () => {
      view.removeEventListener('pointerdown', onDown);
      view.removeEventListener('pointermove', onMove);
      view.removeEventListener('pointerup', onUp);
      view.removeEventListener('pointercancel', onUp);
      view.removeEventListener('lostpointercapture', onLost);
      view.removeEventListener('touchmove', onTouchMove);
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
