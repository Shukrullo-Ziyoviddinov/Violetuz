import React from 'react';
import ChatMovieShareCard from './ChatMovieShareCard';
import ChatClipShareCard from './ChatClipShareCard';

const ChatContentCard = ({ card, lang = 'uz' }) => {
  const kind = String(card?.kind || '').trim();
  if (kind === 'movie') return <ChatMovieShareCard card={card} lang={lang} />;
  if (kind === 'clip') return <ChatClipShareCard card={card} lang={lang} />;
  return null;
};

export default ChatContentCard;
