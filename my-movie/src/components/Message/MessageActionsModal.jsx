import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { drainModalHistory, skipModalHistoryBack, useModalHardwareBack } from '../../useModalHardwareBack';
import { GroupAddMembers, GroupCreateForm } from './GroupChat/GroupChat';
import GroupChatOwnedGroupsModal from './GroupChat/GroupChatOwnedGroupsModal';
import './MessageActionsModal.css';

const MOBILE_QUERY = '(max-width: 768px)';
const OPEN_MS = 20;
const DESKTOP_CLOSE_MS = 280;
const MOBILE_CLOSE_MS = 320;

const MessageActionsModal = ({ onClose, onCreated }) => {
  const { i18n } = useTranslation();
  const navigate = useNavigate();
  const ru = String(i18n.language || '').startsWith('ru');
  const title = ru ? 'Ваши действия' : 'Amallaringgiz';
  const createGroup = ru ? 'Создать группу' : 'Guruh yaratish';
  const ownedGroups = ru ? 'Ваши существующие группы' : 'Sizning mavjud guruhlaringgiz';
  const addMembers = ru ? 'Добавить участников' : 'A‘zo qo‘shish';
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
  const [ownedOpen, setOwnedOpen] = useState(false);
  const createFormRef = useRef(null);

  onCloseRef.current = onClose;
  mobileRef.current = mobile;
  const viewRef = useRef(view);
  viewRef.current = view;
  const ownedOpenRef = useRef(ownedOpen);
  ownedOpenRef.current = ownedOpen;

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

  const goCreate = useCallback(() => {
    setAnimDir('back');
    setView('create');
  }, []);

  const openCreate = () => {
    setAnimDir('forward');
    setView('create');
  };

  const openMembers = () => {
    setAnimDir('forward');
    setView('members');
  };

  const { releaseHistory, abandonHistory } = useModalHardwareBack({
    historyKey: 'violetMessageActions',
    isOpen: !exiting,
    onCloseFromHardware: beginClose,
  });

  const {
    releaseHistory: releaseCreateHistory,
    abandonHistory: abandonCreateHistory,
  } = useModalHardwareBack({
    historyKey: 'violetGroupCreate',
    isOpen: (view === 'create' || view === 'members') && !exiting,
    onCloseFromHardware: goMain,
  });

  const {
    releaseHistory: releaseMembersHistory,
    abandonHistory: abandonMembersHistory,
  } = useModalHardwareBack({
    historyKey: 'violetGroupMembers',
    isOpen: view === 'members' && !exiting,
    onCloseFromHardware: goCreate,
  });

  const requestClose = () => {
    if (closingRef.current) return;
    if (viewRef.current === 'members') abandonMembersHistory();
    if (viewRef.current === 'create' || viewRef.current === 'members') abandonCreateHistory();
    if (ownedOpenRef.current) setOwnedOpen(false);
    releaseHistory();
    beginClose();
  };

  const leaveForGroup = (path, row) => {
    if (closingRef.current) return;
    if (viewRef.current === 'members') abandonMembersHistory();
    if (viewRef.current === 'create' || viewRef.current === 'members') abandonCreateHistory();
    setOwnedOpen(false);
    abandonHistory();
    beginClose();
    drainModalHistory(
      ['violetOwnedGroups', 'violetMessageActions', 'violetGroupCreate', 'violetGroupMembers'],
      () => navigate(path, { state: { group: row } })
    );
  };

  const onBack = () => {
    if (view === 'members') {
      releaseMembersHistory();
      goCreate();
      return;
    }
    if (view === 'create') {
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
      if (ownedOpenRef.current) return;
      if (viewRef.current === 'members') {
        releaseMembersHistory();
        goCreate();
        return;
      }
      if (viewRef.current === 'create') {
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
  }, [goCreate, goMain, releaseCreateHistory, releaseMembersHistory]);

  const overlayClass = [
    'message-actions-overlay',
    ready && !exiting ? 'is-open' : '',
    exiting ? 'is-closing' : '',
  ].filter(Boolean).join(' ');

  const sheetClass = [
    'message-actions-sheet',
    ready && !exiting ? 'is-open' : '',
    exiting ? 'is-closing' : '',
    view === 'create' || view === 'members' ? 'is-create' : '',
  ].filter(Boolean).join(' ');

  const headerTitle = view === 'members' ? addMembers : view === 'create' ? createGroup : title;

  return createPortal(
    <>
    <div className={overlayClass} onClick={requestClose} role="presentation">
      <div
        className={sheetClass}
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
            {headerTitle}
          </h2>
        </div>
        <div className="message-actions-body">
          {view === 'main' ? (
            <div
              key="main"
              className={`message-actions-panel message-actions-panel--${animDir}`}
            >
              <div className="message-actions-list">
                <button type="button" className="message-actions-row" onClick={openCreate}>
                  <span className="message-actions-row-icon" aria-hidden="true">
                    <i className="fa-solid fa-user-group" />
                  </span>
                  <span className="message-actions-row-label">{createGroup}</span>
                </button>
                <button type="button" className="message-actions-row" onClick={() => setOwnedOpen(true)}>
                  <span className="message-actions-row-icon" aria-hidden="true">
                    <i className="fa-solid fa-layer-group" />
                  </span>
                  <span className="message-actions-row-label">{ownedGroups}</span>
                </button>
              </div>
            </div>
          ) : null}

          {view === 'create' || view === 'members' ? (
            <div
              className={`message-actions-panel${
                view === 'create' ? ` message-actions-panel--${animDir}` : ''
              }`}
              hidden={view !== 'create'}
            >
              <GroupCreateForm ref={createFormRef} onNext={openMembers} />
            </div>
          ) : null}

          {view === 'members' ? (
            <div
              key="members"
              className={`message-actions-panel message-actions-panel--${animDir}`}
            >
              <GroupAddMembers
                getDraft={() => createFormRef.current?.getDraft?.()}
                onCreated={() => {
                  onCreated?.();
                  requestClose();
                }}
              />
            </div>
          ) : null}
        </div>
      </div>
    </div>
    {ownedOpen ? (
      <GroupChatOwnedGroupsModal
        lang={ru ? 'ru' : 'uz'}
        onClose={() => setOwnedOpen(false)}
        onCreate={() => {
          setOwnedOpen(false);
          skipModalHistoryBack(() => {
            if (closingRef.current) return;
            openCreate();
          });
        }}
        onPick={(row) => {
          const id = String(row?.id || '').trim();
          if (!id) return;
          leaveForGroup(`/groups/${encodeURIComponent(id)}`, row);
        }}
      />
    ) : null}
    </>,
    document.body
  );
};

export default MessageActionsModal;
