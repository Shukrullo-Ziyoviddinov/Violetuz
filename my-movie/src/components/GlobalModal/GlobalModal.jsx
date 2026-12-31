import React, { useEffect, useLayoutEffect, useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModalHardwareBack } from '../../useModalHardwareBack';
import './GlobalModal.css';

const MOBILE_BREAKPOINT = 500;

const CloseIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

function isMobileViewport() {
  if (typeof window === 'undefined') return false;
  return window.innerWidth <= MOBILE_BREAKPOINT;
}

const GlobalModal = ({
  isOpen,
  onClose,
  title = '',
  children,
}) => {
  const overlayRef = useRef(null);
  const exitingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [isExiting, setIsExiting] = useState(false);
  const [slideReady, setSlideReady] = useState(false);
  /** Har safar ochilganda panel DOM yangilanishi — animatsiya takrorlanadi */
  const [panelKey, setPanelKey] = useState(0);

  const finishClose = useCallback(() => {
    if (isMobileViewport()) {
      setIsExiting(true);
      setTimeout(() => {
        setIsExiting(false);
        exitingRef.current = false;
        onCloseRef.current?.();
      }, 320);
    } else {
      exitingRef.current = false;
      onCloseRef.current?.();
    }
  }, []);

  const { releaseHistory } = useModalHardwareBack({
    historyKey: 'violetGlobalModal',
    isOpen: Boolean(isOpen) && !isExiting,
    onCloseFromHardware: () => {
      if (exitingRef.current) return;
      exitingRef.current = true;
      finishClose();
    },
  });

  const handleClose = useCallback(() => {
    if (!isOpen || exitingRef.current) return;
    exitingRef.current = true;
    releaseHistory();
    finishClose();
  }, [isOpen, releaseHistory, finishClose]);

  /* Yopilganda / ochilishdan oldin: surilish holatini nolga — qayta ochilganda yana yondan suriladi */
  useLayoutEffect(() => {
    if (!isOpen) {
      exitingRef.current = false;
      setSlideReady(false);
      setIsExiting(false);
      return;
    }
    setIsExiting(false);
    setSlideReady(false);
    setPanelKey((k) => k + 1);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const mobile = isMobileViewport();

    const scrollY = window.scrollY;
    document.body.style.overflow = 'hidden';
    if (mobile) {
      document.body.style.position = 'fixed';
      document.body.style.top = `-${scrollY}px`;
      document.body.style.left = '0';
      document.body.style.right = '0';
    }

    const t = setTimeout(() => setSlideReady(true), 20);

    const onKey = (e) => {
      if (e.key === 'Escape') handleClose();
    };
    document.addEventListener('keydown', onKey);

    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      document.body.style.position = '';
      document.body.style.top = '';
      document.body.style.left = '';
      document.body.style.right = '';
      window.scrollTo(0, scrollY);
    };
  }, [isOpen, handleClose]);

  const handleOverlayClick = (e) => {
    if (e.target === overlayRef.current) handleClose();
  };

  const wrapOverlay = (dialogNode) => {
    const mobile = isMobileViewport();
    const overlayClass = `global-modal-overlay${isExiting ? ' global-modal-overlay--closing' : ''}${mobile ? ' global-modal-overlay--mobile' : ''}`;

    return (
      <div
        ref={overlayRef}
        className={overlayClass}
        onClick={handleOverlayClick}
        role="presentation"
      >
        {mobile ? (
          <div
            key={panelKey}
            className={`global-modal-panel${slideReady && !isExiting ? ' global-modal-panel--open' : ''}${isExiting ? ' global-modal-panel--closing' : ''}`}
            onClick={(e) => e.stopPropagation()}
          >
            {dialogNode}
          </div>
        ) : (
          dialogNode
        )}
      </div>
    );
  };

  if (!isOpen || children == null) return null;

  const dialog = (
    <div
      className="global-modal-dialog"
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Modal'}
      onClick={(e) => e.stopPropagation()}
    >
      <header className="global-modal-header">
        {title ? <h2 className="global-modal-title">{title}</h2> : <span className="global-modal-title" />}
        <button
          type="button"
          className="global-modal-close"
          onClick={handleClose}
          aria-label="Yopish"
        >
          <CloseIcon />
        </button>
      </header>
      <div className="global-modal-body global-modal-body--custom">{children}</div>
    </div>
  );

  return createPortal(wrapOverlay(dialog), document.body);
};

export default GlobalModal;
