import React from 'react';
import UserAvatar from '../../UserAvatar/UserAvatar';

const sameId = (left, right) =>
  String(left || '').trim().toLowerCase() === String(right || '').trim().toLowerCase();

const initialsOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const ChatReactionChips = ({
  reactions = [],
  messageId = '',
  selfId = '',
  lang = 'uz',
  pop = null,
  personOf,
  onClear,
}) => {
  const list = (Array.isArray(reactions) ? reactions : [])
    .filter((reaction) => reaction?.emoji)
    .sort((left, right) => new Date(left.at || 0) - new Date(right.at || 0));
  if (!list.length) return null;

  return (
    <span className="chat-reacts">
      {list.map((reaction) => {
        const self = sameId(reaction.userId, selfId);
        const person = personOf?.(reaction.userId, self) || { name: '', avatar: '' };
        const popping = pop
          && pop.id === String(messageId)
          && sameId(pop.userKey, reaction.userId)
          && pop.emoji === reaction.emoji;
        const body = (
          <>
            <span className="chat-react-avatar">
              <UserAvatar
                src={person.avatar}
                className="chat-react-avatar-img"
                alt=""
                fallback={<span>{initialsOf(person.name)}</span>}
              />
            </span>
            <span
              key={popping ? pop.token : 'emoji'}
              className={`chat-react-emoji${popping ? ' is-pop' : ''}`}
            >
              {reaction.emoji}
            </span>
          </>
        );
        if (!self) {
          return (
            <span key={reaction.userId} className="chat-react is-peer">
              {body}
            </span>
          );
        }
        return (
          <button
            key={reaction.userId}
            type="button"
            className="chat-react is-self"
            aria-label={lang === 'ru' ? 'Убрать реакцию' : 'Reaksiyani olish'}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              onClear?.();
            }}
          >
            {body}
          </button>
        );
      })}
    </span>
  );
};

export default ChatReactionChips;
