import React from 'react';
import ChatLinkCard from './ChatLinkCard';

const LINK_RE = /https?:\/\/[^\s<>"'`]+/gi;
const TRAIL_RE = /[),.;!?]+$/;

const piecesOf = (text) => {
  const raw = String(text || '');
  if (!raw) return [];
  const parts = [];
  let last = 0;
  raw.replace(LINK_RE, (match, offset) => {
    const href = String(match).replace(TRAIL_RE, '');
    if (offset > last) parts.push({ type: 'text', value: raw.slice(last, offset) });
    parts.push({ type: 'url', value: href, tail: match.slice(href.length) });
    last = offset + match.length;
    return match;
  });
  if (last < raw.length) parts.push({ type: 'text', value: raw.slice(last) });
  return parts;
};

const ChatLinkText = ({ text, link = null, onOpenImage }) => {
  const parts = piecesOf(text);
  const hasUrl = parts.some((item) => item.type === 'url');
  const onlyUrl = hasUrl && parts.every((item) => (
    item.type === 'url' || !String(item.value || '').trim()
  ));
  const card = link?.url ? <ChatLinkCard link={link} onOpenImage={onOpenImage} /> : null;
  if (!hasUrl && !card) return <span className="chat-block-text">{text}</span>;
  return (
    <span className="chat-link-wrap">
      {onlyUrl && card ? null : (
        <span className="chat-block-text">
          {parts.length ? parts.map((item, index) => (
            item.type === 'url' ? (
              <React.Fragment key={`${item.value}:${index}`}>
                <a href={item.value} target="_blank" rel="noopener noreferrer" onPointerDown={(event) => event.stopPropagation()}>
                  {item.value}
                </a>
                {item.tail || ''}
              </React.Fragment>
            ) : item.value
          )) : text}
        </span>
      )}
      {card}
    </span>
  );
};

export default ChatLinkText;
