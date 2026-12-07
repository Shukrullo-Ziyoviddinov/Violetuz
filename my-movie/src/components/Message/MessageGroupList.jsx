import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchMyGroups } from '../../api/groupsApi';
import UserAvatar from '../UserAvatar/UserAvatar';
import MessageInboxSkeleton from './MessageInboxSkeleton';
import './MessageInbox.css';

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

const MessageGroupList = ({ refresh = 0 }) => {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetchMyGroups()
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

  if (loading && items.length === 0) return <MessageInboxSkeleton withText={false} />;
  if (!items.length) return null;

  return (
    <ul className="message-inbox">
      {items.map((item) => (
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

export default MessageGroupList;
