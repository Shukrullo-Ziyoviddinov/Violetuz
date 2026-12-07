import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useModalHardwareBack } from '../../useModalHardwareBack';
import { GroupCreateForm } from './GroupChat/GroupChat';
import './MessageActionsModal.css';

const MOBILE_QUERY = '(max-width: 768px)';
const OPEN_MS = 20;
const DESKTOP_CLOSE_MS = 280;
const MOBILE_CLOSE_MS = 320;

const MessageActionsModal = ({ onClose }) => {
  const { i18n } = useTranslation();
  const ru = String(i18n.language || '').startsWith('ru');
  const title = ru ? 'Ваши действия' : 'Amallaringgiz';
  const createGroup = ru ? 'Создать группу' : 'Guruh yaratish';
  const backLabel = ru ? 'Назад' : 'Orqaga';

  const closingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const mobileRef = useRef(
    typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches
  );
  const [mobile, setMobile] = useState(mobileRef.current);
  const [ready, setReady] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [view, setView] = useState('main');
  const [animDir, setAnimDir] = useState('forward');

  onCloseRef.current = onClose;
  mobileRef.current = mobile;
  const viewRef = useRef(view);
  viewRef.current = view;

  const finishClose = () => {
    closingRef.current = false;
    onCloseRef.current?.();
  };

  const beginClose = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    setExiting(true);
  };

  const goMain = useCallback(() => {
    setAnimDir('back');
    setView('main');
  }, []);

  const openCreate = () => {
    setAnimDir('forward');
    setView('create');
  };

  const { releaseHistory } = useModalHardwareBack({
    historyKey: 'violetMessageActions',
    isOpen: !exiting,
    onCloseFromHardware: beginClose,
  });

  const { releaseHistory: releaseCreateHistory, abandonHistory: abandonCreateHistory } =
    useModalHardwareBack({
      historyKey: 'violetGroupCreate',
      isOpen: view === 'create' && !exiting,
      onCloseFromHardware: goMain,
    });

  const requestClose = () => {
    if (closingRef.current) return;
    if (viewRef.current === 'create') abandonCreateHistory();
    releaseHistory();
    beginClose();
  };

  const onBack = () => {
    if (view !== 'main') {
      releaseCreateHistory();
      goMain();
      return;
    }
    requestClose();
  };

  useEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY);
    const sync = () => {
      const next = media.matches;
      mobileRef.current = next;
      setMobile(next);
    };
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => setReady(true), OPEN_MS);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!exiting) return undefined;
    const ms = mobileRef.current ? MOBILE_CLOSE_MS : DESKTOP_CLOSE_MS;
    const id = window.setTimeout(finishClose, ms);
    return () => window.clearTimeout(id);
  }, [exiting]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      if (viewRef.current !== 'main') {
        releaseCreateHistory();
        goMain();
        return;
      }
      requestClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const overlayClass = [
    'message-actions-overlay',
    ready && !exiting ? 'is-open' : '',
    exiting ? 'is-closing' : '',
  ].filter(Boolean).join(' ');

  const sheetClass = [
    'message-actions-sheet',
    ready && !exiting ? 'is-open' : '',
    exiting ? 'is-closing' : '',
  ].filter(Boolean).join(' ');

  return createPortal(
    <div className={overlayClass} onClick={requestClose} role="presentation">
      <div
        className={`${sheetClass}${view === 'create' ? ' is-create' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="message-actions-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="message-actions-header">
          <button
            type="button"
            className="message-actions-back"
            aria-label={backLabel}
            onClick={onBack}
          >
            ‹
          </button>
          <h2 id="message-actions-title" className="message-actions-title">
            {view === 'create' ? createGroup : title}
          </h2>
        </div>
        <div className="message-actions-body">
          <div
            key={view}
            className={`message-actions-panel message-actions-panel--${animDir}`}
          >
            {view === 'main' ? (
              <div className="message-actions-list">
                <button type="button" className="message-actions-row" onClick={openCreate}>
                  <span className="message-actions-row-icon" aria-hidden="true">
                    <i className="fa-solid fa-user-group" />
                  </span>
                  <span className="message-actions-row-label">{createGroup}</span>
                </button>
              </div>
            ) : (
              <GroupCreateForm onCreated={requestClose} />
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default MessageActionsModal;
