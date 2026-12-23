import React from 'react';
import ChatMovieShareCard from './ChatMovieShareCard';
import ChatTrailerShareCard from './ChatTrailerShareCard';
import ChatTrillerShareCard from './ChatTrillerShareCard';
import ChatShortsShareCard from './ChatShortsShareCard';
import ChatPostShareCard from './ChatPostShareCard';
import ChatChannelShareCard from './ChatChannelShareCard';
import ChatClipShareCard from './ChatClipShareCard';
import ChatConcertShareCard from './ChatConcertShareCard';
import ChatMusicShareCard from './ChatMusicShareCard';
import ChatAlbumShareCard from './ChatAlbumShareCard';
import ChatMusicMixShareCard from './ChatMusicMixShareCard';
import ChatClipMixShareCard from './ChatClipMixShareCard';

const ChatContentCard = ({ card, lang = 'uz' }) => {
  const kind = String(card?.kind || '').trim();
  if (kind === 'movie') return <ChatMovieShareCard card={card} lang={lang} />;
  if (kind === 'trailer') return <ChatTrailerShareCard card={card} lang={lang} />;
  if (kind === 'triller') return <ChatTrillerShareCard card={card} lang={lang} />;
  if (kind === 'shorts') return <ChatShortsShareCard card={card} lang={lang} />;
  if (kind === 'post') return <ChatPostShareCard card={card} lang={lang} />;
  if (kind === 'channel') return <ChatChannelShareCard card={card} lang={lang} />;
  if (kind === 'clip') return <ChatClipShareCard card={card} lang={lang} />;
  if (kind === 'concert') return <ChatConcertShareCard card={card} lang={lang} />;
  if (kind === 'music') return <ChatMusicShareCard card={card} lang={lang} />;
  if (kind === 'album') return <ChatAlbumShareCard card={card} lang={lang} />;
  if (kind === 'musicMix') return <ChatMusicMixShareCard card={card} lang={lang} />;
  if (kind === 'clipMix') return <ChatClipMixShareCard card={card} lang={lang} />;
  return null;
};

export default ChatContentCard;
