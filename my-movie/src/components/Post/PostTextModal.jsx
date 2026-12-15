import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModalHardwareBack } from '../../useModalHardwareBack';
import './PostTextModal.css';

const MOBILE_BREAKPOINT = 768;
const DRAG_THRESHOLD = 8;
const SHEET_COMMIT = 0.2;
const CLOSE_MS = 320;

const PostTextModal = ({ open, text, onClose }) => {
  const body = String(text || '').trim();
  const [isMobileView, setIsMobileView] = useState(
    () => typeof window !== 'undefined' && window.innerWidth <= MOBILE_BREAKPOINT
  );
  const [sheetOpen, setSheetOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [translateY, setTranslateY] = useState(0);
  const sheetRef = useRef(null);
  const bodyRef = useRef(null);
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
    setSheetOpen(false);
    setIsClosing(false);
    setIsDragging(false);
    setTranslateY(0);
    closingRef.current = false;
    draggingRef.current = false;
    onClose?.();
  }, [onClose]);

  const closeModal = useCallback((fromHardware = false) => {
    if (closingRef.current) return;
    const mobile = window.innerWidth <= MOBILE_BREAKPOINT;
    if (!fromHardware) releaseRef.current();
    if (!mobile) {
      closingRef.current = true;
      setIsClosing(true);
      closeTimerRef.current = window.setTimeout(finishClose, 220);
      return;
    }
    closingRef.current = true;
    draggingRef.current = false;
    setIsDragging(false);
    const h = sheetRef.current?.offsetHeight || Math.round(window.innerHeight * 0.4);
    setTranslateY(h + 24);
    setSheetOpen(false);
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(finishClose, CLOSE_MS);
  }, [finishClose]);

  const { releaseHistory } = useModalHardwareBack({
    historyKey: 'violetPostTextModal',
    isOpen: open && isMobileView,
    onCloseFromHardware: () => closeModal(true),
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

  const handleTouchStart = (event) => {
    if (!isMobileView || closingRef.current) return;
    const inBody = event.target.closest?.('.post-text-modal-body');
    if (inBody && bodyRef.current?.scrollTop > 0) return;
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
      closeModal();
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

  if (!open || !body) return null;

  const overlayClass = [
    'post-text-modal-overlay',
    isMobileView ? '' : 'post-text-modal-overlay--desktop',
    sheetOpen && !isClosing ? 'post-text-modal-overlay--open' : '',
    isClosing ? 'post-text-modal-overlay--closing' : '',
  ].filter(Boolean).join(' ');

  const sheetClass = [
    'post-text-modal-sheet',
    isMobileView ? 'post-text-modal-sheet--mobile' : 'post-text-modal-sheet--desktop',
    isMobileView && sheetOpen && !isClosing ? 'post-text-modal-sheet--open' : '',
    isDragging ? 'post-text-modal-sheet--dragging' : '',
    isClosing ? 'post-text-modal-sheet--closing' : '',
  ].filter(Boolean).join(' ');

  return createPortal(
    <div
      className={overlayClass}
      onClick={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget) closeModal();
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
        {isMobileView ? <div className="post-text-modal-handle" aria-hidden="true" /> : null}
        <div className="post-text-modal-body" ref={bodyRef}>
          <p className="post-text-modal-copy">{body}</p>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default PostTextModal;
