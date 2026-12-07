import React from 'react';
import UserAvatar from '../../UserAvatar/UserAvatar';
import './GroupChatThread.css';

const sameId = (left, right) =>
  String(left || '').trim().toLowerCase() === String(right || '').trim().toLowerCase();

const initialsOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return parts[0].slice(0, 1).toUpperCase();
};

const bodyOf = (item) => {
  const text = String(item?.text || '').trim();
  if (text) return text;
  if (item?.sticker) return 'Stiker';
  if (item?.gif) return 'GIF';
  if (item?.animationId) return 'Emoji';
  return '';
};

const GroupChatThread = ({ messages = [], members = [], selfId = '' }) => {
  const byId = new Map(
    (Array.isArray(members) ? members : []).map((person) => [String(person.id || ''), person])
  );

  return (
    <div className="group-chat-list">
      {messages.map((item) => {
        const mine = sameId(item.senderId, selfId);
        const sender = byId.get(String(item.senderId || '')) || {};
        const body = bodyOf(item);
        if (!body) return null;
        return (
          <article key={item.id} className={`group-msg${mine ? ' is-mine' : ''}`}>
            {mine ? null : (
              <span className="group-msg-avatar" aria-hidden="true">
                <UserAvatar
                  src={sender.avatar}
                  className="group-msg-avatar-img"
                  fallback={<span className="group-msg-avatar-fallback">{initialsOf(sender.name)}</span>}
                />
              </span>
            )}
            <div className="group-msg-block">{body}</div>
          </article>
        );
      })}
    </div>
  );
};

export default GroupChatThread;
