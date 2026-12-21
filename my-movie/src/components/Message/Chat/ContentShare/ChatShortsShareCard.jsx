import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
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
  const videoRef = useRef(null);
  const id = String(card?.id || '').trim();
  const videoUrl = frameSrc(locOf(card?.poster, lang));
  const path = String(card?.path || (id ? `/shorts?shortId=${id}` : '')).trim();

  useEffect(() => {
    const node = videoRef.current;
    if (!node || !videoUrl) return undefined;
    let gone = false;
    node.muted = true;
    node.defaultMuted = true;
    const stop = () => {
      if (!gone) node.pause();
    };
    const pending = node.play();
    if (pending && typeof pending.then === 'function') {
      pending.then(() => {
        if (typeof node.requestVideoFrameCallback === 'function') node.requestVideoFrameCallback(stop);
        else window.setTimeout(stop, 240);
      }).catch(() => {});
    } else {
      window.setTimeout(stop, 240);
    }
    return () => {
      gone = true;
      node.pause();
    };
  }, [videoUrl]);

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
        {videoUrl ? (
          <video
            ref={videoRef}
            src={videoUrl}
            className="chat-shorts-share-video"
            muted
            playsInline
            preload="auto"
            disablePictureInPicture
            draggable={false}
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
