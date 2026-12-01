import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import UserAvatar from '../../UserAvatar/UserAvatar';
import ScrollTouch from '../../ScrollTouch/ScrollTouch';
import { useModalHardwareBack } from '../../../useModalHardwareBack';
import './ChatPhotoViewer.css';

const SLIDE_GAP = 16;

const initialsOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const ChatPhotoViewer = ({
  photos,
  index,
  onIndex,
  mine,
  personName,
  avatar,
  lang,
  onClose,
}) => {
  const onCloseRef = useRef(onClose);
  const onIndexRef = useRef(onIndex);
  const stripRef = useRef(null);
  const stageRef = useRef(null);
  const dragRef = useRef(null);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [ready, setReady] = useState(false);
  const [slideWidth, setSlideWidth] = useState(0);
  onCloseRef.current = onClose;
  onIndexRef.current = onIndex;
  const { releaseHistory } = useModalHardwareBack({
    historyKey: 'violetChatPhotoView',
    isOpen: true,
    onCloseFromHardware: () => onCloseRef.current?.(),
  });
  const releaseRef = useRef(releaseHistory);
  releaseRef.current = releaseHistory;
  const shots = (Array.isArray(photos) ? photos : []).filter(Boolean);
  const active = Math.min(Math.max(0, Number(index) || 0), Math.max(0, shots.length - 1));
  const src = shots[active] || '';
  const ru = lang === 'ru';
  const title = mine ? (ru ? 'Фото от вас' : 'Sizdan foto') : (personName || '');

  const close = () => {
    releaseRef.current();
    onCloseRef.current?.();
  };

  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    const measure = () => {
      setSlideWidth(stage.clientWidth || 0);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [shots.length]);

  const onPointerDown = (event) => {
    if (shots.length < 2) return;
    if (event.button != null && event.button !== 0) return;
    const stage = stageRef.current;
    if (!stage) return;
    if (event.pointerType === 'mouse') event.preventDefault();
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      x: 0,
      raw: 0,
      at: event.timeStamp,
      width: stage.clientWidth || 1,
    };
    setDragging(true);
    setDragX(0);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const onPointerMove = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const raw = event.clientX - drag.startX;
    const atStart = active === 0 && raw > 0;
    const atEnd = active === shots.length - 1 && raw < 0;
    const x = atStart || atEnd ? raw * 0.32 : raw;
    drag.raw = raw;
    drag.x = x;
    setDragX(x);
  };

  const onPointerUp = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    const raw = drag.raw;
    const duration = Math.max(1, event.timeStamp - drag.at);
    const velocity = Math.abs(raw) / duration;
    const passed = Math.abs(raw) > drag.width * 0.18 || velocity > 0.3;
    setDragging(false);
    setDragX(0);
    if (!passed) return;
    if (raw < 0 && active < shots.length - 1) onIndexRef.current?.(active + 1);
    else if (raw > 0 && active > 0) onIndexRef.current?.(active - 1);
  };

  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      releaseRef.current();
      onCloseRef.current?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const strip = stripRef.current;
    const node = strip?.querySelector('.is-active');
    if (!strip || !node) return;
    const stripBox = strip.getBoundingClientRect();
    const nodeBox = node.getBoundingClientRect();
    const delta = nodeBox.left - stripBox.left - (stripBox.width - nodeBox.width) / 2;
    strip.scrollLeft += delta;
  }, [active, shots.length]);

  if (!src) return null;

  return createPortal(
    <div className="chat-photo-view" role="dialog" aria-modal="true" aria-label={title}>
      <header className="chat-photo-view-bar">
        <button type="button" className="chat-photo-view-back" aria-label={ru ? 'Назад' : 'Orqaga'} onClick={close}>
          ‹
        </button>
        <span className="chat-photo-view-who">
          <span className="chat-photo-view-avatar" aria-hidden="true">
            <UserAvatar
              src={avatar}
              className="chat-photo-view-avatar-img"
              fallback={<span>{initialsOf(personName)}</span>}
            />
          </span>
          <span>{title}</span>
        </span>
      </header>
      <div
        className={`chat-photo-view-stage${shots.length > 1 ? ' is-swipe' : ''}${dragging ? ' is-dragging' : ''}`}
        ref={stageRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div
          className={`chat-photo-view-track${dragging ? ' is-dragging' : ''}${ready ? ' is-ready' : ''}`}
          style={{
            gap: SLIDE_GAP,
            transform: `translate3d(${-active * ((slideWidth || 0) + SLIDE_GAP) + dragX}px, 0, 0)`,
          }}
        >
          {shots.map((url, shot) => (
            <div
              className="chat-photo-view-slide"
              key={`${shot}-${url}`}
              style={slideWidth ? { width: slideWidth, flexBasis: slideWidth } : undefined}
            >
              <img src={url} alt="" draggable={false} />
            </div>
          ))}
        </div>
      </div>
      {shots.length > 1 ? (
        <ScrollTouch ref={stripRef} className="chat-photo-view-thumbs">
          <div className="chat-photo-view-thumb-row">
            {shots.map((url, shot) => (
              <button
                key={`${shot}-${url}`}
                type="button"
                className={shot === active ? 'is-active' : ''}
                aria-label={ru ? `Фото ${shot + 1}` : `Rasm ${shot + 1}`}
                aria-current={shot === active ? 'true' : undefined}
                onClick={() => onIndex?.(shot)}
              >
                <img src={url} alt="" draggable={false} />
              </button>
            ))}
          </div>
        </ScrollTouch>
      ) : null}
    </div>,
    document.body
  );
};

export default ChatPhotoViewer;
