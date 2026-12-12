import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModalHardwareBack } from '../../../useModalHardwareBack';
import './GroupChatGlobalModal.css';

const CLOSE_MS = 340;
const MOBILE_MAX = 768;

const isMobileViewport = () =>
  typeof window !== 'undefined' && window.innerWidth <= MOBILE_MAX;

const GroupChatGlobalModal = ({
  title = '',
  historyKey = 'violetGroupChatGlobal',
  labelledBy,
  closing: closingProp = false,
  onClose,
  onExited,
  bodyClassName = '',
  elevate = false,
  children,
}) => {
  const titleId = useId();
  const labelId = labelledBy || (title ? titleId : undefined);
  const [mobile, setMobile] = useState(() => isMobileViewport());
  const [sheetOpen, setSheetOpen] = useState(() => !isMobileViewport());
  const [exiting, setExiting] = useState(false);
  const [dragY, setDragY] = useState(0);
  const startYRef = useRef(0);
  const dragYRef = useRef(0);
  const closeTimerRef = useRef(null);
  const exitingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const onExitedRef = useRef(onExited);
  onCloseRef.current = onClose;
  onExitedRef.current = onExited;

  const finishClose = useCallback(() => {
    onCloseRef.current?.();
    onExitedRef.current?.();
  }, []);

  const beginClose = useCallback(() => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    setExiting(true);
    setSheetOpen(false);
    setDragY(0);
    dragYRef.current = 0;
    closeTimerRef.current = window.setTimeout(finishClose, CLOSE_MS);
  }, [finishClose]);

  const { releaseHistory } = useModalHardwareBack({
    historyKey,
    isOpen: true,
    onCloseFromHardware: beginClose,
  });

  const requestClose = useCallback(() => {
    if (exitingRef.current) return;
    releaseHistory();
    beginClose();
  }, [beginClose, releaseHistory]);

  useEffect(() => {
    const apply = () => setMobile(isMobileViewport());
    apply();
    window.addEventListener('resize', apply);
    return () => window.removeEventListener('resize', apply);
  }, []);

  useEffect(() => {
    if (!isMobileViewport()) {
      setSheetOpen(true);
      return undefined;
    }
    let inner = 0;
    const outer = window.requestAnimationFrame(() => {
      inner = window.requestAnimationFrame(() => setSheetOpen(true));
    });
    return () => {
      window.cancelAnimationFrame(outer);
      window.cancelAnimationFrame(inner);
    };
  }, []);

  useEffect(() => {
    if (!closingProp || exitingRef.current) return undefined;
    beginClose();
    return undefined;
  }, [beginClose, closingProp]);

  useEffect(
    () => () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    },
    []
  );

  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape' || exitingRef.current) return;
      event.stopImmediatePropagation();
      requestClose();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [requestClose]);

  const handleTouchStart = (event) => {
    if (exiting || !mobile) return;
    startYRef.current = event.touches[0].clientY;
    dragYRef.current = 0;
  };

  const handleTouchMove = (event) => {
    if (exiting || !mobile) return;
    const diff = event.touches[0].clientY - startYRef.current;
    if (diff > 0) {
      dragYRef.current = diff;
      setDragY(diff);
    }
  };

  const handleTouchEnd = () => {
    if (exiting || !mobile) return;
    if (dragYRef.current > 80) {
      requestClose();
      return;
    }
    dragYRef.current = 0;
    setDragY(0);
  };

  const overlayClass = [
    'group-chat-global-overlay',
    sheetOpen ? 'is-open' : '',
    exiting ? 'is-closing' : '',
    mobile ? 'is-mobile' : 'is-desktop',
    elevate ? 'is-elevate' : '',
  ].filter(Boolean).join(' ');

  const sheetClass = [
    'group-chat-global-sheet',
    sheetOpen ? 'is-open' : '',
    mobile && dragY > 0 && !exiting ? 'is-dragging' : '',
    exiting ? 'is-closing' : '',
    mobile ? 'is-mobile' : 'is-desktop',
    elevate ? 'is-elevate' : '',
  ].filter(Boolean).join(' ');

  return createPortal(
    <>
      <div
        className={overlayClass}
        onClick={(event) => {
          event.stopPropagation();
          requestClose();
        }}
        aria-hidden="true"
      />
      <section
        className={sheetClass}
        style={mobile ? { '--drag-y': `${dragY}px` } : undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelId}
        onClick={(event) => event.stopPropagation()}
      >
        {mobile ? (
          <div
            className="group-chat-global-top"
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            <div className="group-chat-global-handle" aria-hidden="true" />
            {title ? (
              <h2 id={labelId} className="group-chat-global-title">{title}</h2>
            ) : null}
          </div>
        ) : (
          <div className="group-chat-global-top is-desktop">
            {title ? (
              <h2 id={labelId} className="group-chat-global-title">{title}</h2>
            ) : <span />}
            <button
              type="button"
              className="group-chat-global-close"
              onClick={requestClose}
              aria-label="Yopish"
            >
              <i className="fa-solid fa-xmark" aria-hidden="true" />
            </button>
          </div>
        )}
        <div className={`group-chat-global-body${bodyClassName ? ` ${bodyClassName}` : ''}`}>{children}</div>
      </section>
    </>,
    document.body
  );
};

export default GroupChatGlobalModal;
