import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useCachedMediaSrc } from './contentShareMediaCache';
import './ChatShortsShareCard.css';

const locOf = (value, lang) => {
  if (!value || typeof value !== 'object') return String(value || '').trim();
  if (lang === 'ru') return String(value.ru || value.uz || '').trim();
  return String(value.uz || value.ru || '').trim();
};

const frameSrc = (url) => {
  const clean = String(url || '').trim();
  if (!clean) return '';
  return clean.includes('#') ? clean : `${clean}#t=0.2`;
};

const ChatShortsShareCard = ({ card, lang = 'uz' }) => {
  const navigate = useNavigate();
  const id = String(card?.id || '').trim();
  const rawVideoUrl = locOf(card?.poster, lang);
  const cachedFrame = useCachedMediaSrc(rawVideoUrl, { isVideo: true });
  const videoUrl = frameSrc(rawVideoUrl);
  const path = String(card?.path || (id ? `/shorts?shortId=${id}` : '')).trim();
  if (!id || !path) return null;

  return (
    <div
      className="chat-shorts-share"
      onClick={() => navigate(path)}
      onContextMenu={(event) => event.preventDefault()}
      role="button"
      tabIndex={0}
    >
      <div className="chat-shorts-share-face">
        {cachedFrame ? (
          <img
            src={cachedFrame}
            alt=""
            className="chat-shorts-share-video"
            draggable={false}
          />
        ) : videoUrl ? (
          <video
            src={videoUrl}
            className="chat-shorts-share-video"
            muted
            playsInline
            preload="auto"
            disablePictureInPicture
            draggable={false}
            onLoadedMetadata={(event) => {
              const node = event.currentTarget;
              try {
                node.currentTime = 0.2;
              } catch {
                // seek blocked
              }
              node.pause();
            }}
            onPlay={(event) => {
              event.currentTarget.pause();
            }}
          />
        ) : null}
        <div className="chat-shorts-share-play" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <polygon points="5 3 19 12 5 21" />
          </svg>
        </div>
      </div>
    </div>
  );
};

export default ChatShortsShareCard;
