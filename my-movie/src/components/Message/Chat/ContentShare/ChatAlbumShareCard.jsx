import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useWishlist } from '../../../../context/WishlistContext';
import { useCachedMediaSrc } from './contentShareMediaCache';
import './ChatAlbumShareCard.css';

const locOf = (value, lang) => {
  if (!value || typeof value !== 'object') return String(value || '').trim();
  if (lang === 'ru') return String(value.ru || value.uz || '').trim();
  return String(value.uz || value.ru || '').trim();
};

const ChatAlbumShareCard = ({ card, lang = 'uz' }) => {
  const navigate = useNavigate();
  const { isInWishlist, toggleWishlist } = useWishlist();
  const id = Number(card?.id);
  const title = locOf(card?.title, lang);
  const rawPoster = locOf(card?.poster, lang);
  const { src: cachedPoster } = useCachedMediaSrc(rawPoster);
  const poster = cachedPoster || rawPoster;
  const meta = locOf(card?.meta, lang);
  const path = String(card?.path || (id ? `/music/album/${id}` : '')).trim();
  if (!title || !id) return null;
  const saved = isInWishlist(id, 'album');

  return (
    <div
      className="chat-album-share"
      onClick={() => path && navigate(path)}
      role="button"
      tabIndex={0}
    >
      <div className="chat-album-share-face">
        {poster ? <img src={poster} alt={title} className="chat-album-share-image" draggable={false} /> : null}
        <button
          type="button"
          className={`chat-album-share-wish${saved ? ' is-on' : ''}`}
          onClick={(event) => {
            event.stopPropagation();
            toggleWishlist(id, 'album');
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
        <div className="chat-album-share-play" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <path d="M8 5v14l11-7z" />
          </svg>
        </div>
        <div className="chat-album-share-copy">
          <h3 className="chat-album-share-title">{title}</h3>
          {meta ? <p className="chat-album-share-meta">{meta}</p> : null}
        </div>
      </div>
    </div>
  );
};

export default ChatAlbumShareCard;
