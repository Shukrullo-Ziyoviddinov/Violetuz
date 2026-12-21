import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { saveCachedMediaBlob, useCachedMediaSrc } from './contentShareMediaCache';
import './ChatShortsShareCard.css';

const locOf = (value, lang) => {
  if (!value || typeof value !== 'object') return String(value || '').trim();
  if (lang === 'ru') return String(value.ru || value.uz || '').trim();
  return String(value.uz || value.ru || '').trim();
};

const frameSrc = (url) => {
  const clean = String(url || '').trim();
  if (!clean) return '';
  return clean.includes('#') ? clean : `${clean}#t=0.1`;
};

const snapVideoToBlob = (node) => new Promise((resolve) => {
  try {
    const w = node.videoWidth || 0;
    const h = node.videoHeight || 0;
    if (!w || !h) {
      resolve(null);
      return;
    }
    const scale = Math.min(1, 360 / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      resolve(null);
      return;
    }
    ctx.drawImage(node, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => resolve(blob || null), 'image/jpeg', 0.82);
  } catch {
    resolve(null);
  }
});

const ChatShortsShareCard = ({ card, lang = 'uz' }) => {
  const navigate = useNavigate();
  const id = String(card?.id || '').trim();
  const rawVideoUrl = locOf(card?.poster, lang);
  const { src: cachedFrame } = useCachedMediaSrc(rawVideoUrl, { isVideo: true, passive: true });
  const [corsMode, setCorsMode] = useState('anonymous');
  const [localFrame, setLocalFrame] = useState('');
  const videoUrl = frameSrc(rawVideoUrl);
  const path = String(card?.path || (id ? `/shorts?shortId=${id}` : '')).trim();

  useEffect(() => {
    setCorsMode('anonymous');
    setLocalFrame('');
  }, [rawVideoUrl]);

  if (!id || !path) return null;

  const shownImg = cachedFrame || localFrame;

  const captureFromElement = async (node) => {
    if (shownImg || corsMode !== 'anonymous') return;
    const blob = await snapVideoToBlob(node);
    if (!blob) return;
    const saved = await saveCachedMediaBlob(rawVideoUrl, blob);
    if (saved) setLocalFrame(saved);
  };

  return (
    <div
      className="chat-shorts-share"
      onClick={() => navigate(path)}
      role="button"
      tabIndex={0}
    >
      <div className="chat-shorts-share-face">
        {shownImg ? (
          <img
            src={shownImg}
            alt=""
            className="chat-shorts-share-video"
            draggable={false}
          />
        ) : videoUrl ? (
          <video
            key={corsMode || 'nocors'}
            src={videoUrl}
            crossOrigin={corsMode || undefined}
            className="chat-shorts-share-video"
            muted
            playsInline
            preload="metadata"
            disablePictureInPicture
            draggable={false}
            onLoadedData={(event) => {
              const node = event.currentTarget;
              node.pause();
              void captureFromElement(node);
            }}
            onSeeked={(event) => {
              const node = event.currentTarget;
              node.pause();
              void captureFromElement(node);
            }}
            onPlay={(event) => {
              event.currentTarget.pause();
            }}
            onError={() => {
              if (corsMode === 'anonymous') setCorsMode('');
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
