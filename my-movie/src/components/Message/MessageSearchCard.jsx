import React, { useEffect, useState } from 'react';
import UserAvatar from '../UserAvatar/UserAvatar';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';
import { useImageReady } from '../../utils/useImageReady';
import './MessageSearchCard.css';

const HOLD_MS = 240;
const FACE_COLORS = ['#7c3aed', '#0f766e', '#ea580c', '#db2777', '#64748b', '#2563eb'];

const colorFor = (id) => {
  const raw = String(id || '');
  let sum = 0;
  for (let i = 0; i < raw.length; i += 1) sum += raw.charCodeAt(i);
  return FACE_COLORS[sum % FACE_COLORS.length];
};

const initialsOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const typeLabel = (kind, ru) => {
  if (kind === 'actor') return ru ? 'Актёр' : 'Aktyor';
  if (kind === 'artist') return ru ? 'Артист' : 'Artist';
  if (kind === 'channel') return ru ? 'Канал' : 'Kanal';
  if (kind === 'group') return ru ? 'Группа' : 'Guruh';
  return '';
};

const MessageSearchCard = ({ item, lang = 'uz', onOpen, onRemove, skeleton = false }) => {
  const ru = lang === 'ru';
  const name = String(item?.name || '').trim();
  const kind = String(item?.kind || '');
  const username = String(item?.username || '').trim().replace(/^@+/, '');
  const sub = kind === 'user' || kind === 'group'
    ? (username ? `@${username}` : typeLabel(kind, ru))
    : typeLabel(kind, ru);
  const verifiedSrc = kind === 'actor' ? '/img/galichka2.png' : kind === 'artist' ? '/img/galichka.png' : '';
  const history = Boolean(onRemove) || skeleton;
  const src = history ? String(item?.avatar || '') : String(item?.avatar || '');
  const { showSkeleton: imageSkeleton } = useImageReady(history && !skeleton ? src : '');
  const [hold, setHold] = useState(history);

  useEffect(() => {
    if (!history || skeleton) {
      setHold(Boolean(skeleton));
      return undefined;
    }
    setHold(true);
    const id = window.setTimeout(() => setHold(false), HOLD_MS);
    return () => window.clearTimeout(id);
  }, [history, skeleton, src]);

  const pending = skeleton || (history && (hold || imageSkeleton));

  return (
    <div className={`message-search-card${pending ? ' is-loading' : ''}`}>
      <button
        type="button"
        className="message-search-card-main"
        onClick={() => {
          if (pending) return;
          onOpen?.();
        }}
      >
        <span className="message-search-card-avatar" style={pending ? undefined : { background: colorFor(item?.id) }}>
          {pending ? (
            <SkeletonLoader variant="message-search-card-avatar" />
          ) : (
            <UserAvatar
              src={item?.avatar}
              className="message-search-card-avatar-img"
              fallback={<span>{initialsOf(name)}</span>}
            />
          )}
        </span>
        <span className="message-search-card-copy">
          {pending ? (
            <>
              <SkeletonLoader variant="message-search-card-name" />
              <SkeletonLoader variant="message-search-card-sub" />
            </>
          ) : (
            <>
              <span className="message-search-card-name-row">
                <span className="message-search-card-name">{name}</span>
                {verifiedSrc ? (
                  <img src={verifiedSrc} alt="" className="message-search-card-verified" aria-hidden="true" />
                ) : null}
              </span>
              {sub ? <span className="message-search-card-sub">{sub}</span> : null}
            </>
          )}
        </span>
      </button>
      {onRemove && !skeleton ? (
        <button
          type="button"
          className="message-search-card-remove"
          aria-label={ru ? 'Удалить' : 'O‘chirish'}
          onClick={() => onRemove(item)}
        >
          ×
        </button>
      ) : null}
    </div>
  );
};

export default MessageSearchCard;
