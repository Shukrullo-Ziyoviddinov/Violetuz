import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './ChatGalleryModal.css';

const MOBILE_QUERY = '(max-width: 768px)';
const DRAG_THRESHOLD = 8;
const CLOSE_MS = 320;

const rowsOf = (files) => (Array.isArray(files) ? files : []).map((file, index) => ({
  id: `${file.name}:${file.size}:${file.lastModified}:${index}`,
  url: URL.createObjectURL(file),
  video: String(file.type || '').startsWith('video/'),
}));

const ChatGalleryModal = ({ lang, closing = false, onClose, onExited }) => {
  const ru = lang === 'ru';
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dragY, setDragY] = useState(0);
  const sheetRef = useRef(null);
  const dragRef = useRef(null);
  const skipClickRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const onExitedRef = useRef(onExited);
  onCloseRef.current = onClose;
  onExitedRef.current = onExited;

  const [items, setItems] = useState([]);
  const urlsRef = useRef([]);

  useEffect(() => () => {
    urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const addFiles = (list) => {
    const rows = rowsOf(list);
    if (!rows.length) return;
    urlsRef.current.push(...rows.map((item) => item.url));
    setItems((current) => [...current, ...rows]);
  };

  useEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY);
    const apply = () => setMobile(media.matches);
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setSheetOpen(true));
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!closing) return undefined;
    setDragging(false);
    setDragY(0);
    const timer = window.setTimeout(() => onExitedRef.current?.(), CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [closing]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onCloseRef.current?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const onTouchMove = useCallback((event) => {
    const drag = dragRef.current;
    if (!drag || closing) return;
    const diff = event.touches[0].clientY - drag.y;
    if (diff <= DRAG_THRESHOLD) return;
    event.preventDefault();
    drag.moved = true;
    drag.current = diff;
    setDragging(true);
    setDragY(diff);
  }, [closing]);

  useEffect(() => {
    const node = sheetRef.current;
    if (!node || !mobile) return undefined;
    node.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => node.removeEventListener('touchmove', onTouchMove);
  }, [mobile, onTouchMove]);

  const onTouchStart = (event) => {
    if (!mobile || closing) return;
    if (event.target.closest('.chat-gallery-grid')) return;
    const y = event.touches[0].clientY;
    dragRef.current = { y, current: 0, moved: false };
  };

  const onTouchEnd = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || !mobile || closing) return;
    if (!drag.moved) {
      setDragging(false);
      setDragY(0);
      return;
    }
    skipClickRef.current = true;
    const height = sheetRef.current?.offsetHeight || 320;
    if (drag.current > height * 0.35) {
      onCloseRef.current?.();
      return;
    }
    setDragging(false);
    setDragY(0);
  };

  const opened = sheetOpen && !closing;
  const sheetClass = [
    'chat-gallery-sheet',
    mobile ? 'chat-gallery-sheet--mobile' : 'chat-gallery-sheet--desktop',
    opened ? 'is-open' : '',
    dragging ? 'is-dragging' : '',
    closing ? 'is-closing' : '',
  ].filter(Boolean).join(' ');

  return createPortal(
    <div
      className={`chat-gallery-overlay${opened ? ' is-open' : ''}${closing ? ' is-closing' : ''}${mobile ? '' : ' chat-gallery-overlay--desktop'}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) onCloseRef.current?.();
      }}
    >
      <section
        ref={sheetRef}
        className={sheetClass}
        role="dialog"
        aria-modal="true"
        aria-labelledby="chat-gallery-title"
        onClick={(event) => event.stopPropagation()}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        style={mobile && dragging && dragY > 0 ? { transform: `translateY(${dragY}px)` } : undefined}
      >
        {mobile ? <div className="chat-gallery-handle" aria-hidden="true" /> : (
          <button type="button" className="chat-gallery-close" onClick={() => onCloseRef.current?.()} aria-label={ru ? 'Закрыть' : 'Yopish'}>
            ×
          </button>
        )}
        <div className="chat-gallery-head">
          <h2 id="chat-gallery-title" className="chat-gallery-title">{ru ? 'Галерея' : 'Galereya'}</h2>
          <label className="chat-gallery-pick">
            {ru ? 'Из памяти' : 'Xotiradan'}
            <input
              type="file"
              accept="image/*,video/*"
              multiple
              onChange={(event) => {
                addFiles(Array.from(event.target.files || []));
                event.target.value = '';
              }}
            />
          </label>
        </div>
        {items.length ? (
          <div className="chat-gallery-grid">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`chat-gallery-tile${item.video ? ' is-video' : ''}`}
                onClick={() => {
                  if (skipClickRef.current) skipClickRef.current = false;
                }}
              >
                {item.video ? (
                  <video src={item.url} muted playsInline preload="metadata" />
                ) : (
                  <img src={item.url} alt="" />
                )}
                {item.video ? <span className="chat-gallery-play" aria-hidden="true" /> : null}
              </button>
            ))}
          </div>
        ) : (
          <div className="chat-gallery-empty">
            <p>{ru ? 'Выберите фото и видео из памяти устройства' : 'Qurilma xotirasidan rasm va videoni shu yerga chiqaring'}</p>
          </div>
        )}
      </section>
    </div>,
    document.body
  );
};

export default ChatGalleryModal;
