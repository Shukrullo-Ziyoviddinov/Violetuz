import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import UserAvatar from '../../UserAvatar/UserAvatar';
import ScrollTouch from '../../ScrollTouch/ScrollTouch';
import { useModalHardwareBack } from '../../../useModalHardwareBack';
import './ChatPhotoViewer.css';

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
  const stripRef = useRef(null);
  onCloseRef.current = onClose;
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
      <div className="chat-photo-view-stage">
        <img src={src} alt="" draggable={false} />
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
