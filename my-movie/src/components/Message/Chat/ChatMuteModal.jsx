import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './ChatMuteModal.css';

const MOBILE_QUERY = '(max-width: 768px)';
const DRAG_THRESHOLD = 8;
const CLOSE_MS = 320;

const clockOf = (date) => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

const sameDay = (left, right) => left.getFullYear() === right.getFullYear()
  && left.getMonth() === right.getMonth()
  && left.getDate() === right.getDate();

const untilLabel = (hours, ru) => {
  const end = new Date(Date.now() + hours * 60 * 60 * 1000);
  const time = clockOf(end);
  const today = sameDay(end, new Date());
  if (ru) return today ? `До ${time} сегодня` : `До ${time} завтра`;
  return today ? `Bugun ${time} gacha` : `Ertaga ${time} gacha`;
};

const ChatMuteModal = ({ lang, peerName = '', closing = false, onClose, onExited }) => {
  const ru = lang === 'ru';
  const name = peerName || (ru ? 'Собеседник' : 'Suhbatdosh');
  const [duration, setDuration] = useState('8h');
  const [roomInvites, setRoomInvites] = useState(true);
  const [showText, setShowText] = useState(false);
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

  const options = [
    { id: '1h', label: ru ? '1 час' : '1 soat' },
    { id: '8h', label: ru ? '8 часов' : '8 soat', hint: untilLabel(8, ru) },
    { id: '1w', label: ru ? '1 неделя' : '1 hafta' },
    { id: 'forever', label: ru ? 'Всегда' : 'Doimiy', hint: ru ? 'Пока сами не включите' : 'O‘zingiz yoqquncha' },
  ];

  const opened = sheetOpen && !closing;
  const sheetClass = [
    'chat-mute-sheet',
    mobile ? 'chat-mute-sheet--mobile' : 'chat-mute-sheet--desktop',
    opened ? 'is-open' : '',
    dragging ? 'is-dragging' : '',
    closing ? 'is-closing' : '',
  ].filter(Boolean).join(' ');

  return createPortal(
    <div
      className={`chat-mute-overlay${opened ? ' is-open' : ''}${closing ? ' is-closing' : ''}${mobile ? '' : ' chat-mute-overlay--desktop'}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) onCloseRef.current?.();
      }}
    >
      <section
        ref={sheetRef}
        className={sheetClass}
        role="dialog"
        aria-modal="true"
        aria-labelledby="chat-mute-title"
        onClick={(event) => event.stopPropagation()}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        style={mobile && dragging && dragY > 0 ? { transform: `translateY(${dragY}px)` } : undefined}
      >
        {mobile ? <div className="chat-mute-handle" aria-hidden="true" /> : (
          <button type="button" className="chat-mute-close" onClick={() => onCloseRef.current?.()} aria-label={ru ? 'Закрыть' : 'Yopish'}>
            ×
          </button>
        )}
        <h2 id="chat-mute-title" className="chat-mute-title">{ru ? 'Отключить звук' : 'Ovozsiz qilish'}</h2>
        <p className="chat-mute-lead">
          {ru ? `${name} не будет присылать уведомления` : `${name} xabarlari bildirishnoma chiqarmaydi`}
        </p>
        <div className="chat-mute-options" role="radiogroup" aria-label={ru ? 'Срок' : 'Muddat'}>
          {options.map((item) => {
            const on = duration === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={on}
                className="chat-mute-option"
                onClick={() => {
                  if (skipClickRef.current) {
                    skipClickRef.current = false;
                    return;
                  }
                  setDuration(item.id);
                }}
              >
                <span className="chat-mute-copy">
                  <strong>{item.label}</strong>
                  {item.hint ? <span>{item.hint}</span> : null}
                </span>
                <span className={`chat-mute-radio${on ? ' is-on' : ''}`} aria-hidden="true" />
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className="chat-mute-row"
          onClick={() => {
            if (skipClickRef.current) {
              skipClickRef.current = false;
              return;
            }
            setRoomInvites((value) => !value);
          }}
        >
          <span className="chat-mute-copy">
            <strong>{ru ? 'Приглашения в комнату' : 'Xona takliflari kelsin'}</strong>
            <span>{ru ? 'Приглашения смотреть вместе останутся со звуком' : 'Birga ko‘rish takliflari ovozsiz bo‘lmaydi'}</span>
          </span>
          <span className={`chat-mute-switch${roomInvites ? ' is-on' : ''}`} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="chat-mute-row"
          onClick={() => {
            if (skipClickRef.current) {
              skipClickRef.current = false;
              return;
            }
            setShowText((value) => !value);
          }}
        >
          <span className="chat-mute-copy">
            <strong>{ru ? 'Показывать текст сообщения' : 'Xabar matnini ko‘rsatish'}</strong>
            <span>{ru ? 'В уведомлении не будет текста' : 'Bildirishnoma ichida matn bo‘lmaydi'}</span>
          </span>
          <span className={`chat-mute-switch${showText ? ' is-on' : ''}`} aria-hidden="true" />
        </button>
        <button type="button" className="chat-mute-save" onClick={() => onCloseRef.current?.()}>
          {ru ? 'Отключить звук' : 'Ovozsiz qilish'}
        </button>
      </section>
    </div>,
    document.body
  );
};

export default ChatMuteModal;
