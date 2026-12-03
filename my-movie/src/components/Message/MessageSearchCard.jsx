import React from 'react';
import UserAvatar from '../UserAvatar/UserAvatar';
import './MessageSearchCard.css';

const FACE_COLORS = ['#7c3aed', '#0f766e', '#ea580c', '#db2777', '#64748b', '#2563eb'];

const colorFor = (id) => {
  const raw = String(id || '');
  let sum = 0;
  for (let i = 0; i < raw.length; i += 1) sum += raw.charCodeAt(i);
  return FACE_COLORS[sum % FACE_COLORS.length];
};

const initialsOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const typeLabel = (kind, ru) => {
  if (kind === 'actor') return ru ? 'Актёр' : 'Aktyor';
  if (kind === 'artist') return ru ? 'Артист' : 'Artist';
  if (kind === 'channel') return ru ? 'Канал' : 'Kanal';
  return '';
};

const MessageSearchCard = ({ item, lang = 'uz', onOpen, onRemove }) => {
  const ru = lang === 'ru';
  const name = String(item?.name || '').trim();
  const kind = String(item?.kind || '');
  const username = String(item?.username || '').trim().replace(/^@+/, '');
  const sub = kind === 'user'
    ? (username ? `@${username}` : '')
    : typeLabel(kind, ru);
  const verifiedSrc = kind === 'actor' ? '/img/galichka2.png' : kind === 'artist' ? '/img/galichka.png' : '';

  return (
    <div className="message-search-card">
      <button type="button" className="message-search-card-main" onClick={onOpen}>
        <span className="message-search-card-avatar" style={{ background: colorFor(item?.id) }}>
          <UserAvatar
            src={item?.avatar}
            className="message-search-card-avatar-img"
            fallback={<span>{initialsOf(name)}</span>}
          />
        </span>
        <span className="message-search-card-copy">
          <span className="message-search-card-name-row">
            <span className="message-search-card-name">{name}</span>
            {verifiedSrc ? (
              <img src={verifiedSrc} alt="" className="message-search-card-verified" aria-hidden="true" />
            ) : null}
          </span>
          {sub ? <span className="message-search-card-sub">{sub}</span> : null}
        </span>
      </button>
      {onRemove ? (
        <button
          type="button"
          className="message-search-card-remove"
          aria-label={ru ? 'Удалить' : 'O‘chirish'}
          onClick={() => onRemove(item)}
        >
          ×
        </button>
      ) : null}
    </div>
  );
};

export default MessageSearchCard;
