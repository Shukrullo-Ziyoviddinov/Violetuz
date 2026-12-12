import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { fetchMyGroups, forgetMyGroupsCache, openGroupStream } from '../../api/groupsApi';
import UserAvatar from '../UserAvatar/UserAvatar';
import MessageInboxSkeleton from './MessageInboxSkeleton';
import './MessageInbox.css';

const FACE_COLORS = ['#7c3aed', '#0f766e', '#ea580c', '#db2777', '#64748b', '#2563eb'];
const UZ_DAYS = ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'];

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

const formatWhen = (value, lang) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const start = (day) => new Date(day.getFullYear(), day.getMonth(), day.getDate());
  const diff = Math.round((start(new Date()) - start(date)) / 86400000);
  if (diff <= 0) {
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
  }
  if (diff === 1) return lang === 'ru' ? 'Вчера' : 'Kecha';
  if (diff < 7) {
    if (lang === 'ru') return date.toLocaleDateString('ru-RU', { weekday: 'short' });
    return UZ_DAYS[date.getDay()];
  }
  return date.toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'uz-UZ', { day: 'numeric', month: 'short' });
};

const previewOf = (item) => {
  if (item?.sticker) return 'Stiker';
  if (item?.gif) return 'GIF';
  if (item?.animationId) return 'Emoji';
  if (item?.text) return String(item.text);
  if (item?.voice?.duration) return 'Ovozli xabar';
  if (item?.photos?.length) return 'Rasm';
  if (item?.clips?.length) return 'Video';
  if (item?.video?.url) return 'Video xabar';
  return '';
};

const MessageGroupList = ({ refresh = 0 }) => {
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const { isLoggedIn, authReady, profile } = useAuth();
  const meId = String(profile?.id || '').trim().toLowerCase();
  const lang = String(i18n.language || '').startsWith('ru') ? 'ru' : 'uz';
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetchMyGroups(true)
      .then((rows) => {
        if (!alive) return;
        setItems(rows);
      })
      .catch(() => {
        if (!alive) return;
        setItems([]);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [refresh]);

  useEffect(() => {
    if (!authReady || !isLoggedIn) return undefined;
    const close = openGroupStream({
      onItem: (item) => {
        const groupId = String(item?.groupId || '');
        if (!groupId) return;
        const preview = previewOf(item);
        const fromOther = Boolean(meId) && String(item.senderId || '').toLowerCase() !== meId;
        setItems((current) => {
          const index = current.findIndex((row) => String(row.id) === groupId);
          if (index < 0) return current;
          const prev = current[index];
          const next = {
            ...prev,
            text: preview || prev.text,
            lastAt: item.createdAt || prev.lastAt,
            unread: fromOther ? (Number(prev.unread) || 0) + 1 : Number(prev.unread) || 0,
          };
          return [next, ...current.filter((_, i) => i !== index)];
        });
      },
      onMembers: (item) => {
        const groupId = String(item?.groupId || '');
        if (!groupId) return;
        const removed = String(item.removedUserId || '').trim().toLowerCase();
        const added = Array.isArray(item.addedUserIds)
          ? item.addedUserIds.map((id) => String(id || '').trim().toLowerCase())
          : [];
        if (removed && meId && removed === meId) {
          forgetMyGroupsCache();
          setItems((current) => current.filter((row) => String(row.id) !== groupId));
          return;
        }
        if (added.length && meId && !added.includes(meId) && !removed) {
          return;
        }
        forgetMyGroupsCache();
        fetchMyGroups(true)
          .then((rows) => setItems(rows))
          .catch(() => {});
      },
      onDeleted: (item) => {
        const groupId = String(item?.groupId || '');
        if (!groupId) return;
        forgetMyGroupsCache();
        setItems((current) => current.filter((row) => String(row.id) !== groupId));
      },
      onGone: () => {
        fetchMyGroups(true)
          .then((rows) => setItems(rows))
          .catch(() => {});
      },
      onReconnect: () => {
        fetchMyGroups(true)
          .then((rows) => setItems(rows))
          .catch(() => {});
      },
    });
    return () => close();
  }, [authReady, isLoggedIn, meId]);

  if (loading && items.length === 0) return <MessageInboxSkeleton />;
  if (!items.length) return null;

  return (
    <ul className="message-inbox">
      {items.map((item) => {
        const unread = Number(item.unread) || 0;
        return (
          <li key={item.id}>
            <button
              type="button"
              className="message-inbox-card"
              onClick={() =>
                navigate(`/groups/${encodeURIComponent(item.id)}`, { state: { group: item } })
              }
            >
              <span className="message-inbox-avatar" style={{ background: colorFor(item.id) }}>
                <UserAvatar
                  src={item.avatar}
                  className="message-inbox-avatar-img"
                  fallback={<span>{initialsOf(item.name)}</span>}
                />
                {unread > 0 ? (
                  <span className="message-inbox-badge">{unread > 99 ? '99+' : unread}</span>
                ) : null}
              </span>
              <span className="message-inbox-copy">
                <span className="message-inbox-name">{item.name}</span>
                {item.text ? <span className="message-inbox-text">{item.text}</span> : null}
              </span>
              <span className="message-inbox-time">{formatWhen(item.lastAt || item.createdAt, lang)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
};

export default MessageGroupList;
