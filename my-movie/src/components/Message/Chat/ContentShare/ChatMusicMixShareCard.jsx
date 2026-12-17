import React from 'react';
import { useNavigate } from 'react-router-dom';
import './ChatMusicMixShareCard.css';

const locOf = (value, lang) => {
  if (!value || typeof value !== 'object') return String(value || '').trim();
  if (lang === 'ru') return String(value.ru || value.uz || '').trim();
  return String(value.uz || value.ru || '').trim();
};

const ChatMusicMixShareCard = ({ card, lang = 'uz' }) => {
  const navigate = useNavigate();
  const title = locOf(card?.title, lang);
  const poster = locOf(card?.poster, lang);
  const path = String(card?.path || '').trim();
  if (!title || !path) return null;
  const covers = (Array.isArray(card?.covers) ? card.covers : [])
    .map((src) => String(src || '').trim())
    .filter(Boolean)
    .slice(0, 4);
  const images = covers.length ? covers : poster ? [poster] : [];
  const coverCount = Math.max(images.length, 1);
  const count = Number(card?.count);
  const countLine = Number.isFinite(count) && count > 0
    ? (lang === 'ru' ? `${count} треков` : `${count} ta musiqa`)
    : '';
  return (
    <div
      className="chat-music-mix-share"
      onClick={() => navigate(path)}
      role="button"
      tabIndex={0}
    >
      <div
        className={`chat-music-mix-share-cover chat-music-mix-share-cover--${coverCount}`}
        style={{ '--mix-cover-count': coverCount }}
      >
        {images.map((src, index) => (
          <img
            key={`${src}-${index}`}
            src={src}
            alt=""
            draggable={false}
            style={{ '--mix-cover-index': index }}
          />
        ))}
        <span className="chat-music-mix-share-badge" aria-hidden="true">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="3" y="7" width="13" height="13" rx="2" />
            <path d="M8 7V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" />
          </svg>
          <span>Mix</span>
        </span>
      </div>
      <p className="chat-music-mix-share-title">{title}</p>
      {countLine ? <p className="chat-music-mix-share-meta">{countLine}</p> : null}
    </div>
  );
};

export default ChatMusicMixShareCard;
