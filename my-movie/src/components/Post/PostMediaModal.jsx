import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModalHardwareBack } from '../../useModalHardwareBack';
import ScrollTouch from '../ScrollTouch/ScrollTouch';
import VideoPlayerControls from '../VideoPlayerControls/VideoPlayerControls';
import PostActions from './PostActions';
import PostText from './PostText';
import './PostMediaModal.css';

const MOBILE_BREAKPOINT = 768;
const CLOSE_MS = 280;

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
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setSheetOpen(false);
    setIsClosing(false);
    closingRef.current = false;
    onClose?.();
  }, [onClose]);

  const closeModal = useCallback((fromHardware = false) => {
    if (closingRef.current) return;
    if (!fromHardware) releaseRef.current();
    closingRef.current = true;
    setSheetOpen(false);
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(finishClose, CLOSE_MS);
  }, [finishClose]);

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
    const wrapped = ((next % total) + total) % total;
    onIndexChange?.(wrapped);
  }, [onIndexChange, total]);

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
    sheetOpen && !isClosing ? 'post-media-modal-overlay--open' : '',
    isClosing ? 'post-media-modal-overlay--closing' : '',
  ].filter(Boolean).join(' ');

  const sheetClass = [
    'post-media-modal',
    isMobileView ? 'post-media-modal--mobile' : 'post-media-modal--desktop',
    sheetOpen && !isClosing ? 'post-media-modal--open' : '',
    isClosing ? 'post-media-modal--closing' : '',
  ].filter(Boolean).join(' ');

  return createPortal(
    <div
      className={overlayClass}
      onClick={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget) closeModal();
      }}
    >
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

        <div className="post-media-modal-stage">
          {isVideoItem(current) ? (
            <VideoPlayerControls
              key={`${current.url}-${safeIndex}`}
              src={current.url}
              poster={current.thumbnail || ''}
              autoPlay
              objectFit="contain"
              className="post-media-modal-player"
              resetKey={`${current.url}-${safeIndex}`}
            />
          ) : current.url ? (
            <img className="post-media-modal-image" src={current.url} alt="" />
          ) : (
            <span className="post-media-modal-fallback" aria-hidden="true">
              <i className="fa-regular fa-image" />
            </span>
          )}

          {total > 1 && !isVideoItem(current) ? (
            <>
              <button
                type="button"
                className="post-media-modal-nav post-media-modal-nav--prev"
                onClick={() => goTo(safeIndex - 1)}
                aria-label="Previous"
              >
                <i className="fa-solid fa-chevron-left" />
              </button>
              <button
                type="button"
                className="post-media-modal-nav post-media-modal-nav--next"
                onClick={() => goTo(safeIndex + 1)}
                aria-label="Next"
              >
                <i className="fa-solid fa-chevron-right" />
              </button>
              <div className="post-media-modal-dots" aria-hidden="true">
                {items.map((item, i) => (
                  <span key={`${item.url}-${i}`} className={i === safeIndex ? 'is-active' : ''} />
                ))}
              </div>
            </>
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
