import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useFollowingItems, useFollowingStatus } from '../../context/FollowingContext';
import UserAvatar from '../UserAvatar/UserAvatar';
import MessageInboxSkeleton from './MessageInboxSkeleton';
import './MessageInbox.css';

const FACE_COLORS = ['#7c3aed', '#0f766e', '#ea580c', '#db2777', '#64748b', '#2563eb'];

const PATHS = {
  channel: (id) => `/channel/${encodeURIComponent(id)}`,
  actor: (id) => `/actor/${encodeURIComponent(id)}`,
  artist: (id) => `/music/artist/${encodeURIComponent(id)}`,
};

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

const nameOf = (snap, type, lang) => {
  if (type === 'actor') {
    const nameObj = snap.name && typeof snap.name === 'object' ? snap.name : null;
    return String(
      (lang === 'ru' ? nameObj?.ru : nameObj?.uz) ||
        nameObj?.uz ||
        nameObj?.ru ||
        (typeof snap.name === 'string' ? snap.name : '') ||
        ''
    ).trim();
  }
  return String(snap.name || '').trim();
};

const avatarOf = (snap, type) => {
  if (type === 'actor') return String(snap.image || '').trim();
  if (type === 'artist') return String(snap.imgArtist || snap.img || '').trim();
  return String(snap.avatar || '').trim();
};

const rowsOf = (following, type, lang) => {
  const seen = new Set();
  const rows = [];
  for (const row of Array.isArray(following) ? following : []) {
    if (!row || row.type !== type || row.id == null || row.id === '') continue;
    const id = String(row.id);
    if (seen.has(id)) continue;
    seen.add(id);
    const snap = row.snapshot && typeof row.snapshot === 'object' ? row.snapshot : {};
    rows.push({
      id,
      name: nameOf(snap, type, lang),
      avatar: avatarOf(snap, type),
    });
  }
  return rows;
};

const MessageFollowList = ({ type }) => {
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const lang = String(i18n.language || '').startsWith('ru') ? 'ru' : 'uz';
  const following = useFollowingItems();
  const status = useFollowingStatus();
  const items = useMemo(() => rowsOf(following, type, lang), [following, type, lang]);
  const toPath = PATHS[type];
  const showSkeleton = status === 'loading' && items.length === 0;

  if (!toPath) return null;
  if (!showSkeleton && items.length === 0) return null;
  if (showSkeleton) return <MessageInboxSkeleton withText={false} />;

  return (
    <ul className="message-inbox">
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            className="message-inbox-card"
            onClick={() => navigate(toPath(item.id))}
          >
            <span className="message-inbox-avatar" style={{ background: colorFor(item.id) }}>
              <UserAvatar
                src={item.avatar}
                className="message-inbox-avatar-img"
                fallback={<span>{initialsOf(item.name)}</span>}
              />
            </span>
            <span className="message-inbox-copy">
              <span className="message-inbox-name">{item.name}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
};

export default MessageFollowList;
