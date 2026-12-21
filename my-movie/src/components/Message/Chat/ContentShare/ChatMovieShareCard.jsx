import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useWishlist } from '../../../../context/WishlistContext';
import { formatMovieRating } from '../../../Rating/CalculateRating';
import { useCachedMediaSrc } from './contentShareMediaCache';
import './ChatMovieShareCard.css';

const locOf = (value, lang) => {
  if (!value || typeof value !== 'object') return String(value || '').trim();
  if (lang === 'ru') return String(value.ru || value.uz || '').trim();
  return String(value.uz || value.ru || '').trim();
};

const ChatMovieShareCard = ({ card, lang = 'uz' }) => {
  const navigate = useNavigate();
  const { isInWishlist, toggleWishlist } = useWishlist();
  const id = Number(card?.id);
  const title = locOf(card?.title, lang);
  const rawPoster = locOf(card?.poster, lang);
  const { src: cachedPoster } = useCachedMediaSrc(rawPoster);
  const poster = cachedPoster || rawPoster;
  const meta = locOf(card?.meta, lang);
  const path = String(card?.path || (id ? `/movie/${id}` : '')).trim();
  const badge = String(card?.badge || '').trim();
  const isSoon = badge === 'soon';
  const showRating = !isSoon && card?.rating != null && card.rating !== '';
  const showAge = card?.age != null && card.age !== '';
  if (!title || !id) return null;
  const saved = isInWishlist(id, 'movie');

  return (
    <div
      className="chat-movie-share movies-item"
      onClick={() => path && navigate(path)}
      role="button"
      tabIndex={0}
    >
      <div className="movies-item-image-wrapper">
        {poster ? <img src={poster} alt={title} className="movies-item-image" draggable={false} /> : null}
        <button
          type="button"
          className={`movies-item-wishlist-btn${saved ? ' active' : ''}`}
          onClick={(event) => {
            event.stopPropagation();
            toggleWishlist(id, 'movie');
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
        {isSoon ? (
          <div className="movies-item-badge movies-item-badge-soon">{lang === 'ru' ? 'Скоро' : 'Tez orada'}</div>
        ) : (
          <div className="movies-item-badge movies-item-badge-fhd">FHD</div>
        )}
        {showAge ? <div className="movies-item-badge movies-item-badge-age">{card.age}+</div> : null}
        {showRating ? (
          <div className="movies-item-rating">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="#ffd700" stroke="none">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
            <span>{formatMovieRating(card.rating)}</span>
          </div>
        ) : null}
      </div>
      <h3 className="movies-item-title">{title}</h3>
      {meta ? <p className="movies-item-meta">{meta}</p> : null}
    </div>
  );
};

export default ChatMovieShareCard;
