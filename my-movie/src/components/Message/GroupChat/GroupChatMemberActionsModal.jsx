import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import UserAvatar from '../../UserAvatar/UserAvatar';
import { normalizeUsername } from '../../../store/slices/userUtils';
import { useModalHardwareBack } from '../../../useModalHardwareBack';
import { groupMemberPowers } from './groupChatPowers';
import './GroupChatMemberActionsModal.css';

const CLOSE_MS = 340;
const MOBILE_MAX = 768;

const isMobileViewport = () =>
  typeof window !== 'undefined' && window.innerWidth <= MOBILE_MAX;

const initialsOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const ACTION_ROWS = [
  { id: 'profile', power: 'viewProfile', icon: 'fa-solid fa-user', uz: 'Profilni ko‘rish', ru: 'Смотреть профиль' },
  { id: 'message', power: 'message', icon: 'fa-solid fa-comment', uz: 'Xabar yozish', ru: 'Написать' },
  {
    id: 'admin',
    power: 'promoteAdmin',
    managePower: 'manageAdmin',
    icon: 'fa-solid fa-crown',
    uz: 'Admin qilish',
    ru: 'Сделать админом',
    manageUz: 'Adminni boshqarish',
    manageRu: 'Управлять админом',
    subUz: 'Huquqlarni o‘zingiz tanlaysiz',
    subRu: 'Права выбираете сами',
  },
  {
    id: 'restrict',
    power: 'restrict',
    icon: 'fa-solid fa-bell-slash',
    uz: 'Yozishni cheklash',
    ru: 'Запретить писать',
    subUz: '1 soat · 1 kun · doimiy',
    subRu: '1 час · 1 день · навсегда',
  },
  { id: 'kick', power: 'kick', icon: 'fa-solid fa-right-from-bracket', uz: 'Guruhdan chiqarish', ru: 'Исключить из группы', danger: true },
  { id: 'block', power: 'block', icon: 'fa-solid fa-ban', uz: 'Bloklash', ru: 'Заблокировать', danger: true },
];

const GroupChatMemberActionsModal = ({
  lang,
  person,
  group,
  meId = '',
  ownerId = '',
  adminIds = [],
  online = false,
  closing: closingProp = false,
  onClose,
  onExited,
  onSelect,
}) => {
  const ru = lang === 'ru';
  const powers = groupMemberPowers({
    meId,
    targetId: person?.id,
    ownerId,
    adminIds,
    group,
  });
  const rows = ACTION_ROWS.filter((row) => (
    powers[row.power] === true || (row.managePower && powers[row.managePower] === true)
  ));
  const name = String(person?.name || '').trim() || (ru ? 'Участник' : 'A’zo');
  const username = normalizeUsername(person?.username);
  const blocked = person?.blockedMe === true;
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
    historyKey: 'violetGroupChatMemberActions',
    isOpen: true,
    onCloseFromHardware: beginClose,
  });

  const requestClose = useCallback(() => {
    if (exitingRef.current) return;
    releaseHistory();
    beginClose();
  }, [beginClose, releaseHistory]);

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
    if (exiting) return;
    startYRef.current = event.touches[0].clientY;
    dragYRef.current = 0;
  };

  const handleTouchMove = (event) => {
    if (exiting || !isMobileViewport()) return;
    const diff = event.touches[0].clientY - startYRef.current;
    if (diff > 0) {
      dragYRef.current = diff;
      setDragY(diff);
    }
  };

  const handleTouchEnd = () => {
    if (exiting) return;
    if (dragYRef.current > 80) {
      requestClose();
      return;
    }
    dragYRef.current = 0;
    setDragY(0);
  };

  const overlayClass = [
    'group-chat-member-actions-overlay',
    sheetOpen ? 'is-open' : '',
    exiting ? 'is-closing' : '',
  ].filter(Boolean).join(' ');

  const sheetClass = [
    'group-chat-member-actions-sheet',
    sheetOpen ? 'is-open' : '',
    dragY > 0 && !exiting ? 'is-dragging' : '',
    exiting ? 'is-closing' : '',
  ].filter(Boolean).join(' ');

  return createPortal(
    <>
      <div className={overlayClass} onClick={requestClose} aria-hidden="true" />
      <section
        className={sheetClass}
        style={{ '--drag-y': `${dragY}px` }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="group-chat-member-actions-name"
        onClick={(event) => event.stopPropagation()}
      >
        <div
          className="group-chat-member-actions-top"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <div className="group-chat-member-actions-handle" aria-hidden="true" />
          <div className="group-chat-member-actions-person">
            <span className="group-chat-member-actions-avatar">
              <UserAvatar
                src={person?.avatar}
                className="group-chat-member-actions-avatar-img"
                fallback={<span>{initialsOf(name)}</span>}
              />
              {blocked ? (
                <span className="group-chat-member-actions-dot is-blocked" />
              ) : online ? (
                <span className="group-chat-member-actions-dot" />
              ) : null}
            </span>
            <span className="group-chat-member-actions-copy">
              <span id="group-chat-member-actions-name" className="group-chat-member-actions-name">{name}</span>
              {username ? (
                <span className="group-chat-member-actions-user">@{username}</span>
              ) : null}
            </span>
          </div>
        </div>
        <div className="group-chat-member-actions-list">
          {rows.map((row) => {
            const managing = row.managePower && powers[row.managePower] === true;
            const label = managing
              ? (ru ? row.manageRu : row.manageUz)
              : (ru ? row.ru : row.uz);
            return (
            <button
              key={row.id}
              type="button"
              className={`group-chat-member-actions-row${row.danger ? ' is-danger' : ''}${row.id === 'profile' || row.id === 'message' || row.id === 'admin' || row.id === 'restrict' || row.id === 'kick' || row.id === 'block' ? ' is-live' : ''}`}
              onClick={() => {
                if (row.id !== 'profile' && row.id !== 'message' && row.id !== 'admin' && row.id !== 'restrict' && row.id !== 'kick' && row.id !== 'block') return;
                onSelect?.(row.id);
                requestClose();
              }}
            >
              <i className={row.icon} aria-hidden="true" />
              <span className="group-chat-member-actions-row-text">
                <span>{label}</span>
                {row.subUz ? (
                  <span className="group-chat-member-actions-sub">{ru ? row.subRu : row.subUz}</span>
                ) : null}
              </span>
            </button>
            );
          })}
        </div>
      </section>
    </>,
    document.body
  );
};

export default GroupChatMemberActionsModal;
