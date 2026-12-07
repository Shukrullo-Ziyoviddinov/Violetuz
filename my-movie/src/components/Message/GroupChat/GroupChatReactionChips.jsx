import React from 'react';
import { reactionTypesOf, sameId } from './groupChatReactions';
import './GroupChatReactionChips.css';

const MAX_TYPES = 3;

const GroupChatReactionChips = ({
  reactions = [],
  messageId = '',
  selfId = '',
  lang = 'uz',
  pop = null,
  onToggle,
  onMore,
}) => {
  const types = reactionTypesOf(reactions);
  if (!types.length) return null;
  const shown = types.slice(0, MAX_TYPES);
  const extra = types.length - shown.length;
  const mine = (Array.isArray(reactions) ? reactions : [])
    .find((row) => sameId(row.userId, selfId));
  const ru = lang === 'ru';

  return (
    <span className="group-reacts">
      {shown.map((type) => {
        const mineHere = mine?.emoji === type.emoji;
        const popping = pop
          && pop.id === String(messageId)
          && pop.emoji === type.emoji;
        return (
          <button
            key={type.emoji}
            type="button"
            className={`group-react${mineHere ? ' is-mine' : ''}`}
            aria-label={mineHere
              ? (ru ? 'Убрать реакцию' : 'Reaksiyani olish')
              : (ru ? 'Поставить реакцию' : 'Reaksiya qo‘shish')}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              onToggle?.(type.emoji);
            }}
          >
            <span
              key={popping ? pop.token : 'emoji'}
              className={`group-react-emoji${popping ? ' is-pop' : ''}`}
            >
              {type.emoji}
            </span>
            <span className="group-react-count">{type.count}</span>
          </button>
        );
      })}
      {extra > 0 ? (
        <button
          type="button"
          className="group-react is-more"
          aria-label={ru ? 'Все реакции' : 'Barcha reaksiyalar'}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            onMore?.();
          }}
        >
          <span className="group-react-count">{`+${extra}`}</span>
        </button>
      ) : null}
    </span>
  );
};

export default GroupChatReactionChips;
