import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import UserAvatar from '../../UserAvatar/UserAvatar';
import { normalizeUsername } from '../../../store/slices/userUtils';
import './GroupChatInfoModal.css';

const MOBILE_QUERY = '(max-width: 768px)';
const CLOSE_MS = 380;

const initialsOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const GroupChatInfoModal = ({ group, lang, closing = false, onClose, onExited, onOpenMember }) => {
  const ru = lang === 'ru';
  const name = String(group?.name || '').trim();
  const username = normalizeUsername(group?.username);
  const description = String(group?.description || '').trim();
  const members = Array.isArray(group?.members) ? group.members : [];
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches);
  const [sheetOpen, setSheetOpen] = useState(false);
  const onCloseRef = useRef(onClose);
  const onExitedRef = useRef(onExited);
  onCloseRef.current = onClose;
  onExitedRef.current = onExited;

  useEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY);
    const apply = () => setMobile(media.matches);
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setSheetOpen(true));
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!closing) return undefined;
    const timer = window.setTimeout(() => onExitedRef.current?.(), CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [closing]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onCloseRef.current?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const opened = sheetOpen && !closing;
  const overlayClass = [
    'group-chat-info-overlay',
    opened ? 'is-open' : '',
    closing ? 'is-closing' : '',
    mobile ? '' : 'is-desktop',
  ].filter(Boolean).join(' ');
  const sheetClass = [
    'group-chat-info-sheet',
    mobile ? 'is-mobile' : 'is-desktop',
    opened ? 'is-open' : '',
    closing ? 'is-closing' : '',
  ].filter(Boolean).join(' ');

  return createPortal(
    <div
      className={overlayClass}
      onClick={(event) => {
        if (event.target === event.currentTarget) onCloseRef.current?.();
      }}
    >
      <section
        className={sheetClass}
        role="dialog"
        aria-modal="true"
        aria-labelledby="group-chat-info-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="group-chat-info-head">
          <button
            type="button"
            className="group-chat-info-back"
            onClick={() => onCloseRef.current?.()}
            aria-label={ru ? 'Назад' : 'Orqaga'}
          >
            ‹
          </button>
          <span className="group-chat-info-heading">
            <strong id="group-chat-info-title">{ru ? 'Группа' : 'Guruh'}</strong>
            <span>{name}</span>
          </span>
          {mobile ? null : (
            <button
              type="button"
              className="group-chat-info-x"
              onClick={() => onCloseRef.current?.()}
              aria-label={ru ? 'Закрыть' : 'Yopish'}
            >
              ×
            </button>
          )}
        </header>
        <div className="group-chat-info-body">
          <span className="group-chat-info-avatar" aria-hidden="true">
            <UserAvatar
              src={group?.avatar}
              className="group-chat-info-avatar-img"
              fallback={<span>{initialsOf(name)}</span>}
            />
          </span>
          <h2>{name}</h2>
          {username ? <p className="group-chat-info-user">@{username}</p> : null}
          {description ? <p className="group-chat-info-desc">{description}</p> : null}
          <p className="group-chat-info-count">
            {ru
              ? `${members.length} подписчиков`
              : `${members.length} obunachi`}
          </p>
          <div className="group-chat-info-members">
            {members.map((person) => {
              const id = String(person?.id || '').trim();
              const label = String(person?.name || '').trim() || (ru ? 'Участник' : 'A’zo');
              return (
                <button
                  key={id || label}
                  type="button"
                  className="group-chat-info-member"
                  onClick={() => {
                    if (!id) return;
                    onOpenMember?.(id);
                  }}
                >
                  <UserAvatar
                    src={person?.avatar}
                    className="group-chat-info-member-avatar"
                    fallback={<span>{initialsOf(label)}</span>}
                  />
                  <span className="group-chat-info-member-text">
                    <span className="group-chat-info-member-name">{label}</span>
                    {person?.username ? (
                      <span className="group-chat-info-member-user">@{normalizeUsername(person.username)}</span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>,
    document.body
  );
};

export default GroupChatInfoModal;
