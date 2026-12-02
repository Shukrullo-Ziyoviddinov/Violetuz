import React, { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import UserAvatar from '../../UserAvatar/UserAvatar';
import ScrollTouch from '../../ScrollTouch/ScrollTouch';
import ShareButton from '../../ShareButton/ShareButton';
import ChatPhotoViewMenu from './ChatPhotoViewMenu';
import ChatViewFly from './ChatViewFly';
import { shatterElement } from './chatShatter';
import { useFollowingItems } from '../../../context/FollowingContext';
import { useModalHardwareBack } from '../../../useModalHardwareBack';
import './ChatPhotoViewer.css';

const SLIDE_GAP = 16;

const initialsOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const WEEK_UZ = ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'];
const WEEK_RU = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
const MONTH_UZ = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const MONTH_RU = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

const sentClock = (value, ru) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const clock = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  const day = date.getDate();
  const year = date.getFullYear();
  if (ru) return `${WEEK_RU[date.getDay()]}, ${day} ${MONTH_RU[date.getMonth()]} ${year}, ${clock}`;
  return `${WEEK_UZ[date.getDay()]}, ${day}-${MONTH_UZ[date.getMonth()]} ${year}, ${clock}`;
};

const ChatPhotoViewer = forwardRef(({
  photos,
  index,
  onIndex,
  mine,
  personName,
  avatar,
  sentAt,
  lang,
  onClose,
  selfId,
  remotePhotos,
  onSharePhotos,
  onMedia,
  onReply,
  onDelete,
  deleteOpen = false,
  onDeleteClose,
  messageId,
  origin = null,
}, ref) => {
  const onCloseRef = useRef(onClose);
  const onMediaRef = useRef(onMedia);
  const onReplyRef = useRef(onReply);
  const onDeleteRef = useRef(onDelete);
  const onDeleteCloseRef = useRef(onDeleteClose);
  const onIndexRef = useRef(onIndex);
  const stripRef = useRef(null);
  const stageRef = useRef(null);
  const flyRef = useRef(null);
  const dragRef = useRef(null);
  const closingRef = useRef(false);
  const shatteringRef = useRef(false);
  const heroOnRef = useRef(false);
  const beginCloseRef = useRef(() => {});
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [ready, setReady] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [shattering, setShattering] = useState(false);
  const [slideWidth, setSlideWidth] = useState(0);
  const shown = true;
  const [heroOn, setHeroOn] = useState(false);
  const [closing, setClosing] = useState(false);
  onCloseRef.current = onClose;
  onMediaRef.current = onMedia;
  onReplyRef.current = onReply;
  onDeleteRef.current = onDelete;
  onDeleteCloseRef.current = onDeleteClose;
  onIndexRef.current = onIndex;
  heroOnRef.current = heroOn;
  shatteringRef.current = shattering;
  const menuOpenRef = useRef(false);
  const deleteShownRef = useRef(false);
  menuOpenRef.current = menuOpen;
  deleteShownRef.current = deleteOpen;
  const { releaseHistory, abandonHistory } = useModalHardwareBack({
    historyKey: 'violetChatPhotoView',
    isOpen: true,
    hasNested: deleteOpen || menuOpen,
    onNestedBack: () => {
      if (deleteShownRef.current) onDeleteCloseRef.current?.();
      else setMenuOpen(false);
    },
    onCloseFromHardware: () => beginCloseRef.current?.(),
  });
  const releaseRef = useRef(releaseHistory);
  const abandonRef = useRef(abandonHistory);
  releaseRef.current = releaseHistory;
  abandonRef.current = abandonHistory;
  const shots = (Array.isArray(photos) ? photos : []).filter(Boolean);
  const active = Math.min(Math.max(0, Number(index) || 0), Math.max(0, shots.length - 1));
  const activeRef = useRef(active);
  activeRef.current = active;
  const src = shots[active] || '';
  const ru = lang === 'ru';
  const title = mine ? (ru ? 'Фото от вас' : 'Sizdan foto') : (personName || '');
  const sent = sentClock(sentAt, ru);
  const following = useFollowingItems();
  const sharePeople = useMemo(() => (
    (Array.isArray(following) ? following : [])
      .filter((row) => row?.type === 'user' && row.id != null && String(row.id) !== String(selfId || ''))
      .map((row) => {
        const snap = row.snapshot && typeof row.snapshot === 'object' ? row.snapshot : {};
        const name = String(snap.name || '').trim();
        if (!name) return null;
        return { id: String(row.id), name, avatar: String(snap.avatar || '').trim() };
      })
      .filter(Boolean)
  ), [following, selfId]);
  const shareFiles = (Array.isArray(remotePhotos) ? remotePhotos : [])
    .map((url) => String(url || '').trim())
    .filter((url) => url && !url.startsWith('blob:'));

  const finishedRef = useRef(false);
  const closingAtRef = useRef(0);

  const finishClose = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    flyRef.current?.release();
    onCloseRef.current?.();
  };

  const dismiss = () => {
    closingRef.current = true;
    flyRef.current?.cancel();
    releaseRef.current();
    finishClose();
  };

  const beginClose = () => {
    if (shatteringRef.current) return;
    if (closingRef.current) {
      if (Date.now() - closingAtRef.current > 280) dismiss();
      return;
    }
    closingRef.current = true;
    closingAtRef.current = Date.now();
    setMenuOpen(false);
    setClosing(true);
    if (!flyRef.current) {
      finishClose();
      return;
    }
    flyRef.current.close(finishClose);
  };
  beginCloseRef.current = beginClose;

  const close = () => {
    releaseRef.current();
    beginCloseRef.current?.();
  };

  const openMedia = () => {
    setMenuOpen(false);
    window.history.replaceState({ violetChatMedia: true }, '');
    abandonRef.current();
    dismiss();
  };

  const openReply = () => {
    if (onReplyRef.current?.() === false) return;
    setMenuOpen(false);
    dismiss();
  };

  const openDelete = () => {
    setMenuOpen(false);
    onDeleteRef.current?.();
  };

  useImperativeHandle(ref, () => ({
    shatter: () => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
      const img = stageRef.current?.querySelectorAll('.chat-photo-view-slide')[activeRef.current]?.querySelector('img');
      if (!img) return null;
      img.classList.add('is-photos');
      const layer = shatterElement(img, true);
      if (!layer) return null;
      layer.style.zIndex = '2400';
      setShattering(true);
      return layer;
    },
    close: () => dismiss(),
  }), []);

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
    if (heroOnRef.current || closingRef.current) return;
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

  useLayoutEffect(() => {
    flyRef.current?.open();
    return () => flyRef.current?.stopOpen();
  }, []);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      if (deleteOpen) {
        onDeleteCloseRef.current?.();
        return;
      }
      if (menuOpenRef.current) {
        setMenuOpen(false);
        return;
      }
      close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deleteOpen]);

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
    <div className={`chat-photo-view${shown ? ' is-shown' : ''}${heroOn || closing ? ' is-hero' : ''}${closing ? ' is-closing' : ''}${shattering ? ' is-shattering' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
      <ChatViewFly
        ref={flyRef}
        src={src}
        origin={origin}
        messageId={messageId}
        index={active}
        stageRef={stageRef}
        onFlying={setHeroOn}
      />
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
          <span>
            <span>{title}</span>
            {sent ? <span className="chat-photo-view-sent">{sent}</span> : null}
          </span>
        </span>
        <ShareButton
          className="chat-photo-view-share"
          icon="fa-share"
          movie={{ title }}
          absoluteUrl={shareFiles.find((url) => /^https?:\/\//i.test(url)) || ''}
          dropdownInPortal
          people={sharePeople}
          onSendPeople={shareFiles.length && onSharePhotos ? (ids) => onSharePhotos(ids, shareFiles) : null}
        />
        <button
          type="button"
          className={`chat-photo-view-more${menuOpen ? ' is-open' : ''}`}
          aria-label={ru ? 'Ещё' : 'Yana'}
          aria-expanded={menuOpen}
          aria-controls="chat-photo-view-menu"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <i className="fa-solid fa-ellipsis-vertical" aria-hidden="true" />
        </button>
        <ChatPhotoViewMenu
          id="chat-photo-view-menu"
          open={menuOpen}
          lang={lang}
          imageUrl={src}
          onClose={() => setMenuOpen(false)}
          onMedia={openMedia}
          onReply={openReply}
          onDelete={openDelete}
        />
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
        <div className="chat-photo-view-thumbs">
          <ScrollTouch ref={stripRef} className="chat-photo-view-thumb-scroll">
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
        </div>
      ) : null}
    </div>,
    document.body
  );
});

export default ChatPhotoViewer;
