import React from 'react';
import { createPortal } from 'react-dom';
import UserAvatar from '../../UserAvatar/UserAvatar';
import { normalizeUsername } from '../../../store/slices/userUtils';
import './GroupChatInfoModal.css';

const initialsOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const GroupChatInfoModal = ({ group, lang, onClose, onOpenMember }) => {
  const ru = lang === 'ru';
  const name = String(group?.name || '').trim();
  const username = normalizeUsername(group?.username);
  const description = String(group?.description || '').trim();
  const members = Array.isArray(group?.members) ? group.members : [];

  return createPortal(
    <div className="group-chat-info" role="presentation" onClick={onClose}>
      <div
        className="group-chat-info-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="group-chat-info-title"
        onClick={(event) => event.stopPropagation()}
      >
        <span className="group-chat-info-avatar" aria-hidden="true">
          <UserAvatar
            src={group?.avatar}
            className="group-chat-info-avatar-img"
            fallback={<span>{initialsOf(name)}</span>}
          />
        </span>
        <h2 id="group-chat-info-title">{name}</h2>
        {username ? <p className="group-chat-info-user">@{username}</p> : null}
        {description ? <p className="group-chat-info-desc">{description}</p> : null}
        <p className="group-chat-info-count">
          {ru
            ? `${members.length} участников`
            : `${members.length} a’zo`}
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
        <button type="button" className="group-chat-info-close" onClick={onClose}>
          {ru ? 'Закрыть' : 'Yopish'}
        </button>
      </div>
    </div>,
    document.body
  );
};

export default GroupChatInfoModal;
