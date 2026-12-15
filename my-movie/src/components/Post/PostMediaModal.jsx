import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModalHardwareBack } from '../../useModalHardwareBack';
import ScrollTouch from '../ScrollTouch/ScrollTouch';
import VideoPlayerControls from '../VideoPlayerControls/VideoPlayerControls';
import PostActions from './PostActions';
import PostMediaFly from './PostMediaFly';
import PostText from './PostText';
import './PostMediaModal.css';

const MOBILE_BREAKPOINT = 768;
const CLOSE_MS = 340;
const CHROME_MS = 280;
const SLIDE_GAP = 16;
const SWIPE_SKIP = 'button, input, .trailer-modal-bottom-controls, .trailer-modal-progress-container, .trailer-modal-control-btn, .watch-settings-modal';

const isVideoItem = (item) => item?.type === 'video';

const thumbSrc = (item) => {
  if (!item) return '';
  if (isVideoItem(item)) return item.thumbnail || '';
  return item.url || '';
};

const PostMediaModal = ({
  open,
  media = [],
  index = 0,
  onIndexChange,
  onClose,
  post,
  channel,
  lang,
  commentsCount = 0,
  views = 0,
  onOpenComments,
  origin = null,
}) => {
  const items = Array.isArray(media) ? media.filter((item) => item?.url) : [];
  const [isMobileView, setIsMobileView] = useState(
    () => typeof window !== 'undefined' && window.innerWidth <= MOBILE_BREAKPOINT
  );
  const [sheetOpen, setSheetOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const closingRef = useRef(false);
  const closeTimerRef = useRef(null);
  const releaseRef = useRef(() => {});
  const stageRef = useRef(null);
  const dragRef = useRef(null);
  const skipClickRef = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [dragX, setDragX] = useState(0);
  const [slideWidth, setSlideWidth] = useState(0);
  const [trackReady, setTrackReady] = useState(false);
  const [heroOn, setHeroOn] = useState(() => Boolean(origin));
  const [chromeOn, setChromeOn] = useState(false);
  const flyRef = useRef(null);

  const total = items.length;
  const safeIndex = total ? Math.min(Math.max(0, Number(index) || 0), total - 1) : 0;
  const current = items[safeIndex] || null;

  useEffect(() => {
    const check = () => setIsMobileView(window.innerWidth <= MOBILE_BREAKPOINT);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const finishClose = useCallback(() => {
    if (!closingRef.current) return;
    closingRef.current = false;
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setSheetOpen(false);
    setIsClosing(false);
    setHeroOn(false);
    setChromeOn(false);
    flyRef.current?.release();
    onClose?.();
  }, [onClose]);

  const closeModal = useCallback((fromHardware = false) => {
    if (closingRef.current) return;
    if (!fromHardware) releaseRef.current();
    closingRef.current = true;
    setChromeOn(false);
    const beginFly = () => {
      setSheetOpen(false);
      setIsClosing(true);
      setHeroOn(true);
      if (flyRef.current?.close) {
        flyRef.current.close(finishClose);
        return;
      }
      closeTimerRef.current = window.setTimeout(finishClose, CLOSE_MS);
    };
    const wait = isVideoItem(items[safeIndex]) && chromeOn ? CHROME_MS : 0;
    if (wait) {
      closeTimerRef.current = window.setTimeout(beginFly, wait);
      return;
    }
    beginFly();
  }, [finishClose, items, safeIndex, chromeOn]);

  const { releaseHistory } = useModalHardwareBack({
    historyKey: 'violetPostMediaModal',
    isOpen: open,
    onCloseFromHardware: () => closeModal(true),
  });
  releaseRef.current = releaseHistory;

  useEffect(() => {
    if (!open) {
      setSheetOpen(false);
      setIsClosing(false);
      closingRef.current = false;
      setTrackReady(false);
      setSlideWidth(0);
      setDragging(false);
      setDragX(0);
      setChromeOn(false);
      return undefined;
    }
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    closingRef.current = false;
    setIsClosing(false);
    const id = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setSheetOpen(true));
    });
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  const openedFlyRef = useRef(false);
  useLayoutEffect(() => {
    if (!open) {
      openedFlyRef.current = false;
      flyRef.current?.stopOpen();
      return undefined;
    }
    if (!slideWidth || openedFlyRef.current) return undefined;
    openedFlyRef.current = true;
    flyRef.current?.open();
    return undefined;
  }, [open, slideWidth]);

  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev || '';
    };
  }, [open]);

  useEffect(() => () => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
  }, []);

  const goTo = useCallback((next) => {
    if (!total) return;
    const clamped = Math.min(Math.max(0, next), total - 1);
    onIndexChange?.(clamped);
  }, [onIndexChange, total]);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!open || !stage) return undefined;
    const measure = () => setSlideWidth(stage.clientWidth || 0);
    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(stage);
    const id = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setTrackReady(true));
    });
    return () => {
      observer?.disconnect();
      window.cancelAnimationFrame(id);
    };
  }, [open, total]);

  const onPointerDown = (event) => {
    if (closingRef.current || total < 2) return;
    if (event.button != null && event.button !== 0) return;
    if (event.target?.closest?.(SWIPE_SKIP)) return;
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
    skipClickRef.current = false;
    setDragging(true);
    setDragX(0);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const onPointerMove = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const raw = event.clientX - drag.startX;
    const atStart = safeIndex === 0 && raw > 0;
    const atEnd = safeIndex === total - 1 && raw < 0;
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
    skipClickRef.current = true;
    if (raw < 0 && safeIndex < total - 1) onIndexChange?.(safeIndex + 1);
    else if (raw > 0 && safeIndex > 0) onIndexChange?.(safeIndex - 1);
  };

  useEffect(() => {
    if (!open || total < 2) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') closeModal();
      if (event.key === 'ArrowLeft') goTo(safeIndex - 1);
      if (event.key === 'ArrowRight') goTo(safeIndex + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, total, safeIndex, goTo, closeModal]);

  const downloadCurrent = () => {
    if (!current?.url) return;
    const link = document.createElement('a');
    link.href = current.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.download = '';
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  if (!open || !current) return null;

  const overlayClass = [
    'post-media-modal-overlay',
    isMobileView ? 'post-media-modal-overlay--mobile' : 'post-media-modal-overlay--desktop',
    open && !isClosing ? 'post-media-modal-overlay--open' : '',
    isClosing ? 'post-media-modal-overlay--closing' : '',
  ].filter(Boolean).join(' ');

  const sheetClass = [
    'post-media-modal',
    isMobileView ? 'post-media-modal--mobile' : 'post-media-modal--desktop',
    sheetOpen && !isClosing ? 'post-media-modal--open' : '',
    isClosing ? 'post-media-modal--closing' : '',
    heroOn ? 'is-flying' : '',
    chromeOn ? 'is-chrome-on' : '',
  ].filter(Boolean).join(' ');

  const flySrc = current
    ? (isVideoItem(current) ? (current.thumbnail || current.url) : current.url)
    : '';

  return createPortal(
    <div
      className={overlayClass}
      onClick={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget) closeModal();
      }}
    >
      <PostMediaFly
        ref={flyRef}
        src={flySrc}
        origin={origin}
        postId={post?.id}
        index={safeIndex}
        stageRef={stageRef}
        onFlying={(flying) => {
          setHeroOn(flying);
          if (flying || closingRef.current) {
            setChromeOn(false);
            return;
          }
          window.requestAnimationFrame(() => setChromeOn(true));
        }}
      />
      <div className={sheetClass} onClick={(event) => event.stopPropagation()}>
        <header className="post-media-modal-top">
          <button type="button" className="post-media-modal-icon" onClick={() => closeModal()} aria-label="Close">
            <i className="fa-solid fa-xmark" />
          </button>
          <span className="post-media-modal-count">{safeIndex + 1} / {total}</span>
          <button type="button" className="post-media-modal-icon" onClick={downloadCurrent} aria-label="Download">
            <i className="fa-solid fa-download" />
          </button>
          <button type="button" className="post-media-modal-icon" aria-label="More">
            <i className="fa-solid fa-ellipsis-vertical" />
          </button>
        </header>

        <div
          ref={stageRef}
          className={`post-media-modal-stage${total > 1 ? ' is-swipe' : ''}${dragging ? ' is-dragging' : ''}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onClickCapture={(event) => {
            if (!skipClickRef.current) return;
            skipClickRef.current = false;
            event.preventDefault();
            event.stopPropagation();
          }}
        >
          <div
            className={`post-media-modal-track${dragging ? ' is-dragging' : ''}${trackReady ? ' is-ready' : ''}`}
            style={{
              gap: SLIDE_GAP,
              transform: `translate3d(${-safeIndex * ((slideWidth || 0) + SLIDE_GAP) + dragX}px, 0, 0)`,
            }}
          >
            {items.map((item, i) => {
              const video = isVideoItem(item);
              const active = i === safeIndex;
              return (
                <div
                  key={`${item.type}-${item.url}-${i}`}
                  className="post-media-modal-slide"
                  style={slideWidth ? { width: slideWidth, flexBasis: slideWidth } : undefined}
                >
                  {video && active ? (
                    <VideoPlayerControls
                      src={item.url}
                      poster={item.thumbnail || ''}
                      autoPlay={!heroOn && !isClosing}
                      objectFit="contain"
                      className="post-media-modal-player"
                      resetKey={`${item.url}-${i}`}
                    />
                  ) : video ? (
                    item.thumbnail ? (
                      <img className="post-media-modal-image" src={item.thumbnail} alt="" draggable={false} />
                    ) : (
                      <video className="post-media-modal-image" src={item.url} muted playsInline preload="metadata" draggable={false} />
                    )
                  ) : item.url ? (
                    <img className="post-media-modal-image" src={item.url} alt="" draggable={false} />
                  ) : (
                    <span className="post-media-modal-fallback" aria-hidden="true">
                      <i className="fa-regular fa-image" />
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          {total > 1 && !isVideoItem(current) ? (
            <div className="post-media-modal-dots" aria-hidden="true">
              {items.map((item, i) => (
                <span key={`${item.url}-${i}`} className={i === safeIndex ? 'is-active' : ''} />
              ))}
            </div>
          ) : null}
        </div>

        <div className="post-media-modal-meta">
          <PostText text={post?.text} hasMedia lines={1} />
          <PostActions
            layout="viewer"
            postId={post?.id}
            channelId={channel?.id}
            shareTitle={post?.text}
            likes={post?.likes}
            dislikes={post?.dislikes}
            viewerReaction={post?.viewerReaction}
            commentsCount={commentsCount}
            views={views}
            lang={lang}
            onOpenComments={onOpenComments}
          />
          {total > 1 ? (
            <ScrollTouch className="post-media-modal-thumbs">
              <div className="post-media-modal-thumbs-row">
                {items.map((item, i) => {
                  const preview = thumbSrc(item);
                  const video = isVideoItem(item);
                  return (
                    <button
                      key={`${item.type}-${item.url}-${i}`}
                      type="button"
                      className={`post-media-modal-thumb${i === safeIndex ? ' is-active' : ''}${video ? ' is-video' : ''}`}
                      onClick={() => goTo(i)}
                      aria-label={`Media ${i + 1}`}
                      aria-current={i === safeIndex}
                    >
                      {preview ? (
                        <img src={preview} alt="" />
                      ) : video ? (
                        <video src={item.url} muted playsInline preload="metadata" />
                      ) : (
                        <i className="fa-regular fa-image" />
                      )}
                      {video ? (
                        <span className="post-media-modal-thumb-play" aria-hidden="true">
                          <i className="fa-solid fa-play" />
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </ScrollTouch>
          ) : null}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default PostMediaModal;
