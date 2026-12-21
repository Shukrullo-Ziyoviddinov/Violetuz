import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useCachedMediaSrc } from './contentShareMediaCache';
import './ChatTrillerShareCard.css';

const locOf = (value, lang) => {
  if (!value || typeof value !== 'object') return String(value || '').trim();
  if (lang === 'ru') return String(value.ru || value.uz || '').trim();
  return String(value.uz || value.ru || '').trim();
};

const ChatTrillerShareCard = ({ card, lang = 'uz' }) => {
  const navigate = useNavigate();
  const id = String(card?.id || '').trim();
  const title = locOf(card?.title, lang);
  const rawPoster = locOf(card?.poster, lang);
  const { src: cachedPoster } = useCachedMediaSrc(rawPoster);
  const poster = cachedPoster || rawPoster;
  const path = String(card?.path || (id ? `/triller/${id}` : '')).trim();
  if (!title || !id || !path) return null;

  return (
    <div
      className="chat-triller-share"
      onClick={() => navigate(path)}
      role="button"
      tabIndex={0}
    >
      <div className="chat-triller-share-face">
        {poster ? <img src={poster} alt={title} className="chat-triller-share-image" draggable={false} /> : null}
        <div className="chat-triller-share-play" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <polygon points="5 3 19 12 5 21" />
          </svg>
        </div>
        <div className="chat-triller-share-copy">
          <h3 className="chat-triller-share-title">{title}</h3>
        </div>
      </div>
    </div>
  );
};

export default ChatTrillerShareCard;
