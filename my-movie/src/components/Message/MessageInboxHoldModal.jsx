import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModalHardwareBack } from '../../useModalHardwareBack';
import UserAvatar from '../UserAvatar/UserAvatar';
import './MessageInboxHoldModal.css';

const FACE_COLORS = ['#7c3aed', '#0f766e', '#ea580c', '#db2777', '#64748b', '#2563eb'];

const colorFor = (id) => {
  const raw = String(id || '');
  let sum = 0;
  for (let i = 0; i < raw.length; i += 1) sum += raw.charCodeAt(i);
  return FACE_COLORS[sum % FACE_COLORS.length];
};

const initialsOf = (name, firstOnly = false) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (firstOnly) return parts[0][0].toUpperCase();
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const CLOSE_MS = 280;

const Icon = ({ children }) => (
  <svg className="message-inbox-hold-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

const ROWS = (ru, pinned) => [
  {
    id: 'pin',
    label: pinned ? (ru ? 'Открепить' : 'Yechib olish') : (ru ? 'Закрепить' : 'Qadash'),
    icon: (
      <>
        <path d="M9 4.2h6l-.8 5.2 2.6 2.4H7.2L9.8 9.4 9 4.2Z" strokeLinejoin="round" />
        <path d="M12 11.8V20" />
      </>
    ),
  },
  {
    id: 'notify',
    label: ru ? 'Уведомления' : 'Bildirishnoma',
    icon: (
      <>
        <path d="M6 16V11a6 6 0 1 1 12 0v5l1.4 2H4.6L6 16Z" />
        <path d="M10 19a2 2 0 0 0 4 0" />
      </>
    ),
  },
  {
    id: 'delete',
    label: ru ? 'Удалить' : 'O‘chirish',
    danger: true,
    icon: (
      <>
        <path d="M4.5 7h15" />
        <path d="M9 7V5.2h6V7" />
        <path d="m7 7 .8 12h8.4L17 7" />
        <path d="M10 11v5M14 11v5" />
      </>
    ),
  },
];

const MessageInboxHoldModal = ({ lang, peer = null, pinned = false, onClose, onSelect }) => {
  const ru = lang === 'ru';
  const name = String(peer?.name || '').trim();
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const closeTimerRef = useRef(0);
  const onCloseRef = useRef(onClose);
  const onSelectRef = useRef(onSelect);
  onCloseRef.current = onClose;
  onSelectRef.current = onSelect;

  const finish = () => {
    onCloseRef.current?.();
  };

  const requestClose = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    setOpen(false);
    closeTimerRef.current = window.setTimeout(finish, CLOSE_MS);
  };

  const { releaseAll, abandonHistory } = useModalHardwareBack({
    historyKey: 'violetInboxHold',
    isOpen: true,
    onCloseFromHardware: requestClose,
  });

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setOpen(true));
    });
    return () => {
      window.cancelAnimationFrame(id);
      window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  const closeFromUi = () => {
    requestClose();
    releaseAll();
  };

  return createPortal(
    <div
      className={`message-inbox-hold-overlay${open ? ' is-open' : ''}${closing ? ' is-closing' : ''}`}
      onClick={closeFromUi}
    >
      <div
        className={`message-inbox-hold-cluster${open ? ' is-open' : ''}${closing ? ' is-closing' : ''}`}
        onClick={(event) => event.stopPropagation()}
      >
        {pinned ? (
          <span className="message-inbox-hold-mark" aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 4.2h6l-.8 5.2 2.6 2.4H7.2L9.8 9.4 9 4.2Z" />
              <path d="M12 11.8V20" />
            </svg>
          </span>
        ) : null}
        <div
          className="message-inbox-hold-sheet"
          role="menu"
          aria-label={name || (ru ? 'Действия чата' : 'Chat amallari')}
        >
        {peer ? (
          <div className="message-inbox-hold-head">
            <span className={`message-inbox-hold-avatar${peer?.hideAvatar ? ' is-blocked-face' : ''}`} style={{ background: colorFor(peer?.id) }}>
              <UserAvatar
                src={peer?.hideAvatar ? '' : peer?.avatar}
                className="message-inbox-hold-avatar-img"
                fallback={<span>{initialsOf(name, peer?.hideAvatar === true)}</span>}
              />
            </span>
            <span className="message-inbox-hold-name">{name}</span>
          </div>
        ) : null}
        {ROWS(ru, pinned).map((row) => (
          <button
            key={row.id}
            type="button"
            role="menuitem"
            className={`message-inbox-hold-item${row.danger ? ' is-danger' : ''}`}
            onClick={() => {
              abandonHistory();
              onSelectRef.current?.(row.id);
            }}
          >
            <Icon>{row.icon}</Icon>
            <span>{row.label}</span>
          </button>
        ))}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default MessageInboxHoldModal;
