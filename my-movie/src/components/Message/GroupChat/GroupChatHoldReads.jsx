import React from 'react';
import UserAvatar from '../../UserAvatar/UserAvatar';
import ScrollTouch from '../../ScrollTouch/ScrollTouch';
import './GroupChatHoldReads.css';

const initialsOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return parts[0].slice(0, 1).toUpperCase();
};

const GroupChatHoldReads = ({ people = [], lang = 'uz' }) => {
  const list = (Array.isArray(people) ? people : []).filter((person) => person?.id);
  if (!list.length) return null;
  const ru = lang === 'ru';

  return (
    <div
      className="group-chat-hold-reads"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <p className="group-chat-hold-reads-label">{ru ? 'Прочитано' : 'O‘qildi'}</p>
      <ScrollTouch className="group-chat-hold-reads-scroll">
        <div className="group-chat-hold-reads-row">
          {list.map((person) => (
            <span key={person.id} className="group-chat-hold-reads-avatar" title={person.name || ''}>
              <UserAvatar
                src={person.avatar}
                className="group-chat-hold-reads-avatar-img"
                alt=""
                fallback={<span>{initialsOf(person.name)}</span>}
              />
            </span>
          ))}
        </div>
      </ScrollTouch>
    </div>
  );
};

export default GroupChatHoldReads;
