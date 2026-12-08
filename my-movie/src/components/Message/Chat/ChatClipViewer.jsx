import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import UserAvatar from '../../UserAvatar/UserAvatar';
import ScrollTouch from '../../ScrollTouch/ScrollTouch';
import ShareButton from '../../ShareButton/ShareButton';
import ChatPhotoViewMenu from './ChatPhotoViewMenu';
import ChatViewFly from './ChatViewFly';
import VoiceIcon from './Microphone/VoiceIcons';
import { useFollowingItems } from '../../../context/FollowingContext';
import { useModalHardwareBack } from '../../../useModalHardwareBack';
import { clipCards } from './ChatClipFan';
import './ChatPhotoViewer.css';
import './ChatClipViewer.css';

const SLIDE_GAP = 16;

const clipClock = (value) => {
  const total = Math.max(0, Math.floor(Number(value) || 0));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
};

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

const ChatClipViewer = ({
  clips,
  index,
  onIndex,
  mine,
  personName,
  avatar,
  sentAt,
  lang,
  onClose,
  selfId,
  onShareClips,
  onReply,
  onDelete,
  deleteOpen = false,
  onDeleteClose,
  messageId,
  origin = null,
  nested = false,
}) => {
  const onCloseRef = useRef(onClose);
  const onReplyRef = useRef(onReply);
  const onDeleteRef = useRef(onDelete);
  const onDeleteCloseRef = useRef(onDeleteClose);
  const onIndexRef = useRef(onIndex);
  const stripRef = useRef(null);
  const stageRef = useRef(null);
  const flyRef = useRef(null);
  const videosRef = useRef([]);
  const dragRef = useRef(null);
  const closingRef = useRef(false);
  const heroOnRef = useRef(false);
  const beginCloseRef = useRef(() => {});
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [ready, setReady] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [slideWidth, setSlideWidth] = useState(0);
  const [heroOn, setHeroOn] = useState(false);
  const [closing, setClosing] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [chromeOn, setChromeOn] = useState(true);
  const [now, setNow] = useState(0);
  const [length, setLength] = useState(0);
  onCloseRef.current = onClose;
  onReplyRef.current = onReply;
  onDeleteRef.current = onDelete;
  onDeleteCloseRef.current = onDeleteClose;
  onIndexRef.current = onIndex;
  heroOnRef.current = heroOn;
  const menuOpenRef = useRef(false);
  const deleteShownRef = useRef(false);
  menuOpenRef.current = menuOpen;
  deleteShownRef.current = deleteOpen;
  const { releaseHistory, abandonHistory } = useModalHardwareBack({
    historyKey: 'violetChatClipView',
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
  const shots = clipCards(clips);
  const active = Math.min(Math.max(0, Number(index) || 0), Math.max(0, shots.length - 1));
  const src = shots[active]?.poster || shots[active]?.url || '';
  const ru = lang === 'ru';
  const title = mine ? (ru ? 'Видео от вас' : 'Sizdan video') : (personName || '');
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
  const shareFiles = shots.filter((item) => {
    const url = String(item?.url || '').trim();
    const poster = String(item?.poster || '').trim();
    return url && !url.startsWith('blob:') && poster && !poster.startsWith('blob:');
  });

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

  const beginClose = (center = false) => {
    if (closingRef.current) {
      if (Date.now() - closingAtRef.current > 280) dismiss();
      return;
    }
    closingRef.current = true;
    closingAtRef.current = Date.now();
    videosRef.current.forEach((node) => node?.pause?.());
    setPlaying(false);
    setMenuOpen(false);
    setClosing(true);
    if (!flyRef.current) {
      finishClose();
      return;
    }
    if (center && flyRef.current.closeCenter) {
      abandonRef.current?.();
      flyRef.current.closeCenter(finishClose);
      return;
    }
    flyRef.current.close(finishClose);
  };
  beginCloseRef.current = beginClose;

  const close = () => {
    releaseRef.current();
    beginCloseRef.current?.();
  };

  const openReply = () => {
    if (onReplyRef.current?.() === false) return;
    setMenuOpen(false);
    beginClose(true);
  };

  const openDelete = () => {
    setMenuOpen(false);
    onDeleteRef.current?.();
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

  const pauseOthers = (keep) => {
    videosRef.current.forEach((node, shot) => {
      if (shot !== keep) node?.pause?.();
    });
  };

  const togglePlay = (event) => {
    event.stopPropagation();
    if (heroOnRef.current || closingRef.current) return;
    const node = videosRef.current[active];
    if (!node) return;
    if (node.paused) {
      pauseOthers(active);
      node.muted = false;
      const start = node.play();
      if (start && typeof start.catch === 'function') start.catch(() => {});
      setChromeOn(false);
      return;
    }
    node.pause();
    setChromeOn(true);
  };

  useEffect(() => {
    const node = videosRef.current[active];
    const known = Number(shots[active]?.duration) || 0;
    pauseOthers(active);
    if (!node) {
      setPlaying(false);
      setNow(0);
      setLength(known);
      return undefined;
    }
    const sync = () => {
      setPlaying(!node.paused);
      setNow(node.currentTime || 0);
      setLength(Number.isFinite(node.duration) && node.duration > 0 ? node.duration : known);
    };
    const onEnd = () => {
      setPlaying(false);
      setChromeOn(true);
      setNow(node.duration || node.currentTime || 0);
    };
    sync();
    node.addEventListener('timeupdate', sync);
    node.addEventListener('loadedmetadata', sync);
    node.addEventListener('play', sync);
    node.addEventListener('pause', sync);
    node.addEventListener('ended', onEnd);
    return () => {
      node.removeEventListener('timeupdate', sync);
      node.removeEventListener('loadedmetadata', sync);
      node.removeEventListener('play', sync);
      node.removeEventListener('pause', sync);
      node.removeEventListener('ended', onEnd);
    };
  }, [active, shots[active]?.url]);

  useEffect(() => {
    setChromeOn(true);
  }, [active]);

  const onPointerDown = (event) => {
    if (heroOnRef.current || closingRef.current) return;
    if (event.target?.closest?.('.chat-clip-view-toggle, .chat-clip-view-bar')) return;
    if (event.button != null && event.button !== 0) return;
    const stage = stageRef.current;
    if (!stage) return;
    if (event.pointerType === 'mouse') event.preventDefault();
    const swipe = shots.length > 1;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: 0,
      raw: 0,
      at: event.timeStamp,
      width: stage.clientWidth || 1,
      swipe,
    };
    if (swipe) {
      setDragging(true);
      setDragX(0);
    }
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const onPointerMove = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !drag.swipe) return;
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
    const shiftY = Math.abs(event.clientY - (drag.startY || event.clientY));
    const duration = Math.max(1, event.timeStamp - drag.at);
    const velocity = Math.abs(raw) / duration;
    const passed = drag.swipe && (Math.abs(raw) > drag.width * 0.18 || velocity > 0.3);
    setDragging(false);
    setDragX(0);
    if (!passed) {
      if (Math.abs(raw) < 12 && shiftY < 12) setChromeOn((open) => !open);
      return;
    }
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

  if (!shots.length) return null;

  const node = (
    <div className={`chat-photo-view is-clips${nested ? ' is-nested' : ''}${heroOn || closing ? ' is-hero' : ''}${closing ? ' is-closing' : ''} is-shown`} role="dialog" aria-modal="true" aria-label={title}>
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
          absoluteUrl={shareFiles.find((item) => /^https?:\/\//i.test(item.url))?.url || ''}
          dropdownInPortal
          people={sharePeople}
          onSendPeople={shareFiles.length && onShareClips ? (ids) => onShareClips(ids, shareFiles) : null}
        />
        <button
          type="button"
          className={`chat-photo-view-more${menuOpen ? ' is-open' : ''}`}
          aria-label={ru ? 'Ещё' : 'Yana'}
          aria-expanded={menuOpen}
          aria-controls="chat-clip-view-menu"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <i className="fa-solid fa-ellipsis-vertical" aria-hidden="true" />
        </button>
        <ChatPhotoViewMenu
          id="chat-clip-view-menu"
          open={menuOpen}
          lang={lang}
          imageUrl={shots[active]?.url || src}
          kind="video"
          onClose={() => setMenuOpen(false)}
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
          {shots.map((clip, shot) => (
            <div
              className="chat-photo-view-slide"
              key={shot}
              style={slideWidth ? { width: slideWidth, flexBasis: slideWidth } : undefined}
            >
              <div className={`chat-clip-view-film${chromeOn ? '' : ' is-chrome-off'}`}>
                <video
                  ref={(node) => { videosRef.current[shot] = node; }}
                  src={clip.url}
                  poster={clip.poster}
                  playsInline
                  preload={String(clip.url || '').startsWith('blob:') ? 'auto' : 'metadata'}
                  draggable={false}
                />
                {shot === active ? (
                  <>
                    <button
                      type="button"
                      className="chat-clip-view-toggle"
                      aria-label={playing ? (ru ? 'Пауза' : 'Pauza') : (ru ? 'Смотреть' : 'Ijro etish')}
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={togglePlay}
                    >
                      <VoiceIcon name={playing ? 'pause' : 'play'} size={26} />
                    </button>
                    <div className="chat-clip-view-bar">
                      <span>{clipClock(length || clip.duration)}</span>
                      <span className="chat-clip-view-track" aria-hidden="true">
                        <i style={{ width: `${Math.max(0, Math.min(100, ((now || 0) / Math.max(0.001, length || clip.duration || 1)) * 100))}%` }} />
                      </span>
                      <span>{clipClock(now)}</span>
                    </div>
                  </>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </div>
      {shots.length > 1 ? (
        <div className="chat-photo-view-thumbs">
          <ScrollTouch ref={stripRef} className="chat-photo-view-thumb-scroll">
            <div className="chat-photo-view-thumb-row">
              {shots.map((clip, shot) => (
                <button
                  key={`${shot}-${clip.poster}`}
                  type="button"
                  className={shot === active ? 'is-active' : ''}
                  aria-label={ru ? `Видео ${shot + 1}` : `Video ${shot + 1}`}
                  aria-current={shot === active ? 'true' : undefined}
                  onClick={() => onIndex?.(shot)}
                >
                  <img src={clip.poster} alt="" draggable={false} />
                </button>
              ))}
            </div>
          </ScrollTouch>
        </div>
      ) : null}
    </div>
  );
  return nested ? node : createPortal(node, document.body);
};

export default ChatClipViewer;
