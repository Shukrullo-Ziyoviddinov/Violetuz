import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useWishlist } from '../../context/WishlistContext';
import { useModalHardwareBack } from '../../useModalHardwareBack';
import ShareButton from '../ShareButton/ShareButton';
import { getPostSharePath } from './postFormat';
import './PostMenu.css';

const MOBILE_BREAKPOINT = 768;
const DRAG_THRESHOLD = 8;
const SHEET_COMMIT = 0.2;
const CLOSE_MS = 320;

const ShareIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <line x1="22" y1="2" x2="11" y2="13" />
    <polygon points="22 2 15 22 11 13 2 9 22 2" />
  </svg>
);

const SaveIcon = ({ filled }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
  </svg>
);

const ReportIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
    <line x1="4" y1="22" x2="4" y2="15" />
  </svg>
);

const PostMenu = ({
  postId,
  channelId,
  shareTitle,
  buttonClassName = '',
  icon = 'ellipsis',
}) => {
  const { t } = useTranslation();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const saved = postId != null && isInWishlist(postId, 'post');
  const sharePath = getPostSharePath(channelId, postId);
  const shareRef = useRef(null);
  const wrapRef = useRef(null);
  const dropdownRef = useRef(null);
  const sheetRef = useRef(null);
  const [deskPos, setDeskPos] = useState(null);
  const [open, setOpen] = useState(false);
  const [isMobileView, setIsMobileView] = useState(
    () => typeof window !== 'undefined' && window.innerWidth <= MOBILE_BREAKPOINT
  );
  const [sheetOpen, setSheetOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [translateY, setTranslateY] = useState(0);
  const closingRef = useRef(false);
  const closeTimerRef = useRef(null);
  const touchStartRef = useRef(null);
  const touchPointRef = useRef(null);
  const draggingRef = useRef(false);
  const releaseRef = useRef(() => {});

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
    setOpen(false);
    setSheetOpen(false);
    setIsClosing(false);
    setIsDragging(false);
    setTranslateY(0);
    closingRef.current = false;
    draggingRef.current = false;
  }, []);

  const closeMenu = useCallback((fromHardware = false) => {
    if (!open || closingRef.current) return;
    const mobile = window.innerWidth <= MOBILE_BREAKPOINT;
    if (!fromHardware) releaseRef.current();
    if (!mobile) {
      finishClose();
      return;
    }
    closingRef.current = true;
    draggingRef.current = false;
    setIsDragging(false);
    const h = sheetRef.current?.offsetHeight || Math.round(window.innerHeight * 0.35);
    setTranslateY(h + 24);
    setSheetOpen(false);
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(finishClose, CLOSE_MS);
  }, [open, finishClose]);

  const { releaseHistory } = useModalHardwareBack({
    historyKey: 'violetPostMenu',
    isOpen: open && isMobileView,
    onCloseFromHardware: () => closeMenu(true),
  });
  releaseRef.current = releaseHistory;

  useEffect(() => {
    if (!open) {
      setSheetOpen(false);
      setIsClosing(false);
      setTranslateY(0);
      closingRef.current = false;
      return undefined;
    }
    if (!isMobileView) return undefined;
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    closingRef.current = false;
    setIsClosing(false);
    setTranslateY(0);
    const id = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setSheetOpen(true));
    });
    return () => window.cancelAnimationFrame(id);
  }, [open, isMobileView]);

  useEffect(() => {
    if (!open || isMobileView) return undefined;
    const box = wrapRef.current?.getBoundingClientRect();
    if (box) {
      setDeskPos({
        top: box.bottom + 6,
        right: Math.max(8, window.innerWidth - box.right),
      });
    }
    const onDoc = (event) => {
      if (wrapRef.current?.contains(event.target)) return;
      if (dropdownRef.current?.contains(event.target)) return;
      closeMenu();
    };
    const onKey = (event) => {
      if (event.key === 'Escape') closeMenu();
    };
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, isMobileView, closeMenu]);

  useEffect(() => {
    if (!open || !isMobileView) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev || '';
    };
  }, [open, isMobileView]);

  useEffect(() => () => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
  }, []);

  const handleTouchStart = (event) => {
    if (!isMobileView || closingRef.current) return;
    const y = event.touches[0].clientY;
    touchStartRef.current = y;
    touchPointRef.current = y;
  };

  const handleTouchMove = useCallback((event) => {
    if (!isMobileView || closingRef.current || touchStartRef.current == null) return;
    const currentY = event.touches[0].clientY;
    const delta = currentY - touchStartRef.current;
    touchPointRef.current = currentY;
    if (Math.abs(delta) <= DRAG_THRESHOLD) return;
    if (delta < 0) return;
    event.preventDefault();
    draggingRef.current = true;
    setIsDragging(true);
    setTranslateY(delta);
  }, [isMobileView]);

  const handleTouchEnd = () => {
    if (!isMobileView || closingRef.current || touchStartRef.current == null) return;
    const endY = touchPointRef.current ?? touchStartRef.current;
    const delta = endY - touchStartRef.current;
    touchStartRef.current = null;
    touchPointRef.current = null;
    draggingRef.current = false;
    const height = sheetRef.current?.offsetHeight || window.innerHeight;
    if (delta >= height * SHEET_COMMIT) {
      closeMenu();
      return;
    }
    setIsDragging(false);
    setTranslateY(0);
  };

  useEffect(() => {
    const el = sheetRef.current;
    if (!el || !open || !isMobileView) return undefined;
    el.addEventListener('touchmove', handleTouchMove, { passive: false });
    return () => el.removeEventListener('touchmove', handleTouchMove);
  }, [open, isMobileView, handleTouchMove]);

  const openShare = () => {
    if (isMobileView) releaseRef.current();
    finishClose();
    window.requestAnimationFrame(() => shareRef.current?.open());
  };

  const savePost = () => {
    if (postId == null) return;
    toggleWishlist(postId, 'post');
    closeMenu();
  };

  const items = (
    <div className="post-menu-list" role="menu">
      {sharePath ? (
        <button type="button" className="post-menu-item" role="menuitem" onClick={openShare}>
          <ShareIcon />
          <span>{t('channel.share', 'Ulashish')}</span>
        </button>
      ) : null}
      <button type="button" className={`post-menu-item${saved ? ' is-saved' : ''}`} role="menuitem" onClick={savePost}>
        <SaveIcon filled={saved} />
        <span>{saved ? t('channel.saved', 'Saqlangan') : t('channel.save', 'Postni saqlash')}</span>
      </button>
      <button type="button" className="post-menu-item is-danger" role="menuitem">
        <ReportIcon />
        <span>{t('channel.report', 'Shikoyat qilish')}</span>
      </button>
    </div>
  );

  const overlayClass = [
    'post-menu-overlay',
    sheetOpen && !isClosing ? 'post-menu-overlay--open' : '',
    isClosing ? 'post-menu-overlay--closing' : '',
  ].filter(Boolean).join(' ');

  const sheetClass = [
    'post-menu-sheet',
    'post-menu-sheet--mobile',
    sheetOpen && !isClosing ? 'post-menu-sheet--open' : '',
    isDragging ? 'post-menu-sheet--dragging' : '',
    isClosing ? 'post-menu-sheet--closing' : '',
  ].filter(Boolean).join(' ');

  return (
    <div className="channel-post-menu-wrap" ref={wrapRef}>
      <button
        type="button"
        className={['channel-post-menu', buttonClassName].filter(Boolean).join(' ')}
        aria-label={t('channel.moreMenu', 'Post menyusi')}
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          if (open) closeMenu();
          else setOpen(true);
        }}
      >
        <i className={`fa-solid fa-${icon === 'ellipsis-vertical' ? 'ellipsis-vertical' : 'ellipsis'}`} aria-hidden="true" />
      </button>
      {open && !isMobileView
        ? createPortal(
          <div
            ref={dropdownRef}
            className="post-menu-dropdown post-menu-dropdown--portal"
            role="presentation"
            style={deskPos ? { top: deskPos.top, right: deskPos.right } : undefined}
          >
            {items}
          </div>,
          document.body
        )
        : null}
      {open && isMobileView
        ? createPortal(
          <div
            className={overlayClass}
            onClick={(event) => {
              event.stopPropagation();
              if (event.target === event.currentTarget) closeMenu();
            }}
          >
            <div
              ref={sheetRef}
              className={sheetClass}
              onClick={(event) => event.stopPropagation()}
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              onTouchCancel={handleTouchEnd}
              style={translateY ? { transform: `translateY(${translateY}px)` } : undefined}
            >
              <div className="post-menu-handle" aria-hidden="true" />
              {items}
            </div>
          </div>,
          document.body
        )
        : null}
      {sharePath ? (
        <ShareButton
          ref={shareRef}
          hideTrigger
          movie={{ id: postId, title: shareTitle || '' }}
          contentKind={postId != null ? 'post' : ''}
          sharePath={sharePath}
          icon="send"
          dropdownInPortal
        />
      ) : null}
    </div>
  );
};

export default PostMenu;
