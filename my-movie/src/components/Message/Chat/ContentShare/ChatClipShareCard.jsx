import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useWishlist } from '../../../../context/WishlistContext';
import { useCachedMediaSrc } from './contentShareMediaCache';
import './ChatClipShareCard.css';

const locOf = (value, lang) => {
  if (!value || typeof value !== 'object') return String(value || '').trim();
  if (lang === 'ru') return String(value.ru || value.uz || '').trim();
  return String(value.uz || value.ru || '').trim();
};

const ChatClipShareCard = ({ card, lang = 'uz' }) => {
  const navigate = useNavigate();
  const { isInWishlist, toggleWishlist } = useWishlist();
  const id = Number(card?.id);
  const title = locOf(card?.title, lang);
  const rawPoster = locOf(card?.poster, lang);
  const { src: cachedPoster } = useCachedMediaSrc(rawPoster);
  const poster = cachedPoster || rawPoster;
  const meta = locOf(card?.meta, lang);
  const path = String(card?.path || (id ? `/music/video/${id}` : '')).trim();
  if (!title || !id) return null;
  const saved = isInWishlist(id, 'klip');

  return (
    <div
      className="chat-clip-share"
      onClick={() => path && navigate(path)}
      role="button"
      tabIndex={0}
    >
      <div className="chat-clip-share-face">
        {poster ? <img src={poster} alt={title} className="chat-clip-share-image" draggable={false} /> : null}
        <button
          type="button"
          className={`chat-clip-share-wish${saved ? ' is-on' : ''}`}
          onClick={(event) => {
            event.stopPropagation();
            toggleWishlist(id, 'klip');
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
        <div className="chat-clip-share-play" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <polygon points="5 3 19 12 5 21" />
          </svg>
        </div>
        <div className="chat-clip-share-copy">
          <h3 className="chat-clip-share-title">{title}</h3>
          {meta ? <p className="chat-clip-share-meta">{meta}</p> : null}
        </div>
      </div>
    </div>
  );
};

export default ChatClipShareCard;
