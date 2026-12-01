import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ChatPhotoFan from './ChatPhotoFan';
import './ChatPhotoPick.css';

const MOBILE_QUERY = '(max-width: 768px)';
const CLOSE_MS = 320;

const ChatPhotoPick = ({ lang, files = [], closing = false, onClose, onExited, onSend }) => {
  const ru = lang === 'ru';
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches);
  const [sheetOpen, setSheetOpen] = useState(false);
  const onCloseRef = useRef(onClose);
  const onExitedRef = useRef(onExited);
  onCloseRef.current = onClose;
  onExitedRef.current = onExited;

  const photos = useMemo(() => (Array.isArray(files) ? files : []).map((file) => URL.createObjectURL(file)), [files]);

  useEffect(() => () => {
    photos.forEach((url) => URL.revokeObjectURL(url));
  }, [photos]);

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
    const timer = window.setTimeout(() => onExitedRef.current?.(), CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [closing]);

  const opened = sheetOpen && !closing;
  const sheetClass = [
    'chat-photo-sheet',
    mobile ? 'chat-photo-sheet--mobile' : 'chat-photo-sheet--desktop',
    opened ? 'is-open' : '',
    closing ? 'is-closing' : '',
  ].filter(Boolean).join(' ');

  return createPortal(
    <div
      className={`chat-photo-overlay${opened ? ' is-open' : ''}${closing ? ' is-closing' : ''}${mobile ? '' : ' chat-photo-overlay--desktop'}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) onCloseRef.current?.();
      }}
    >
      <section
        className={sheetClass}
        role="dialog"
        aria-modal="true"
        aria-label={ru ? 'Отправить фото' : 'Rasm yuborish'}
        onClick={(event) => event.stopPropagation()}
      >
        {mobile ? <div className="chat-photo-handle" aria-hidden="true" /> : (
          <button type="button" className="chat-photo-x" onClick={() => onCloseRef.current?.()} aria-label={ru ? 'Закрыть' : 'Yopish'}>
            ×
          </button>
        )}
        <div className="chat-photo-stage">
          <ChatPhotoFan photos={photos} />
        </div>
        <button type="button" className="chat-photo-send" onClick={() => onSend?.()}>
          {ru ? 'Отправить' : 'Yuborish'}
        </button>
      </section>
    </div>,
    document.body
  );
};

export default ChatPhotoPick;
