import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useWishlist } from '../../../../context/WishlistContext';
import './ChatMusicMixShareCard.css';

const locOf = (value, lang) => {
  if (!value || typeof value !== 'object') return String(value || '').trim();
  if (lang === 'ru') return String(value.ru || value.uz || '').trim();
  return String(value.uz || value.ru || '').trim();
};

const ChatMusicMixShareCard = ({ card, lang = 'uz' }) => {
  const navigate = useNavigate();
  const { isInWishlist, toggleWishlist } = useWishlist();
  const title = locOf(card?.title, lang);
  const poster = locOf(card?.poster, lang);
  const genre = locOf(card?.meta, lang);
  const path = String(card?.path || '').trim();
  if (!title || !path) return null;
  const wishId = genre ? `music:${genre}` : '';
  const saved = Boolean(wishId) && isInWishlist(wishId, 'mix');

  return (
    <div
      className="chat-music-mix-share"
      onClick={() => navigate(path)}
      role="button"
      tabIndex={0}
    >
      <div className="chat-music-mix-share-face">
        {poster ? <img src={poster} alt={title} className="chat-music-mix-share-image" draggable={false} /> : null}
        {wishId ? (
          <button
            type="button"
            className={`chat-music-mix-share-wish${saved ? ' is-on' : ''}`}
            onClick={(event) => {
              event.stopPropagation();
              toggleWishlist(wishId, 'mix');
            }}
            aria-label={lang === 'ru' ? 'Сохранить' : 'Saqlash'}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill={saved ? 'currentColor' : 'none'}
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
            </svg>
          </button>
        ) : null}
        <div className="chat-music-mix-share-play" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <path d="M8 5v14l11-7z" />
          </svg>
        </div>
        <div className="chat-music-mix-share-copy">
          <h3 className="chat-music-mix-share-title">{title}</h3>
          {genre ? <p className="chat-music-mix-share-meta">{genre}</p> : null}
        </div>
      </div>
    </div>
  );
};

export default ChatMusicMixShareCard;
