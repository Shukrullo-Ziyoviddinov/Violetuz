import React, { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchMixShare } from '../../../../api/musicMixApi';
import ChatMusicMixExpiredModal from './ChatMusicMixExpiredModal';
import { useCachedMediaList } from './contentShareMediaCache';
import './ChatMusicMixShareCard.css';

const locOf = (value, lang) => {
  if (!value || typeof value !== 'object') return String(value || '').trim();
  if (lang === 'ru') return String(value.ru || value.uz || '').trim();
  return String(value.uz || value.ru || '').trim();
};

const tokenOf = (card, path) => {
  const id = String(card?.id || '').trim();
  if (id) return id;
  const query = String(path || '').split('?')[1] || '';
  try {
    return String(new URLSearchParams(query).get('ms') || '').trim();
  } catch {
    return '';
  }
};

const ChatMusicMixShareCard = ({ card, lang = 'uz' }) => {
  const navigate = useNavigate();
  const title = locOf(card?.title, lang);
  const poster = locOf(card?.poster, lang);
  const path = String(card?.path || '').trim();
  const [expiredOpen, setExpiredOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const token = tokenOf(card, path);

  const openMix = useCallback(async () => {
    if (checking) return;
    if (!token) {
      setExpiredOpen(true);
      return;
    }
    setChecking(true);
    try {
      const data = await fetchMixShare(token);
      const tracks = Array.isArray(data?.tracks) ? data.tracks : [];
      const type = String(data?.contentType || 'music').trim().toLowerCase();
      if (!data || !tracks.length || type === 'klip' || type === 'clip') {
        setExpiredOpen(true);
        return;
      }
      navigate(path);
    } catch {
      setExpiredOpen(true);
    } finally {
      setChecking(false);
    }
  }, [checking, navigate, path, token]);

  const covers = (Array.isArray(card?.covers) ? card.covers : [])
    .map((src) => String(src || '').trim())
    .filter(Boolean)
    .slice(0, 4);
  const rawImages = covers.length ? covers : poster ? [poster] : [];
  const cachedImages = useCachedMediaList(rawImages);
  const images = cachedImages.length ? cachedImages : rawImages;

  if (!title || !path) return null;
  const coverCount = Math.max(images.length, 1);
  const count = Number(card?.count);
  const countLine = Number.isFinite(count) && count > 0
    ? (lang === 'ru' ? `${count} треков` : `${count} ta musiqa`)
    : '';

  return (
    <>
      <div
        className={`chat-music-mix-share${checking ? ' is-checking' : ''}`}
        onClick={openMix}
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
      <ChatMusicMixExpiredModal
        open={expiredOpen}
        lang={lang}
        onClose={() => setExpiredOpen(false)}
      />
    </>
  );
};

export default ChatMusicMixShareCard;
