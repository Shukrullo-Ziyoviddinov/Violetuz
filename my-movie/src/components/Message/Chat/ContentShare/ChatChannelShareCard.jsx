import React from 'react';
import { useNavigate } from 'react-router-dom';
import UserAvatar from '../../../UserAvatar/UserAvatar';
import { useFollowing, useIsFollowing } from '../../../../context/FollowingContext';
import { useCachedMediaSrc } from './contentShareMediaCache';
import './ChatChannelShareCard.css';

const locOf = (value, lang) => {
  if (!value || typeof value !== 'object') return String(value || '').trim();
  if (lang === 'ru') return String(value.ru || value.uz || '').trim();
  return String(value.uz || value.ru || '').trim();
};

const initialsOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const ChatChannelShareCard = ({ card, lang = 'uz' }) => {
  const navigate = useNavigate();
  const ru = lang === 'ru';
  const id = String(card?.id || '').trim();
  const name = locOf(card?.title, lang);
  const rawAvatar = locOf(card?.poster, lang);
  const { src: cachedAvatar } = useCachedMediaSrc(rawAvatar);
  const avatar = cachedAvatar || rawAvatar;
  const path = String(card?.path || (id ? `/channel/${encodeURIComponent(id)}` : '')).trim();

  const isSubscribed = useIsFollowing(id, 'channel');
  const { follow } = useFollowing();

  if (!id || !name) return null;

  const baseCount = Math.max(0, Number(card?.count) || 0);
  const displayCount = baseCount + (isSubscribed ? 1 : 0);
  const countLabel = `${displayCount} ${ru ? 'подписчиков' : 'obunachi'}`;

  const openChannel = () => {
    if (path) navigate(path);
  };

  const subscribeChannel = (event) => {
    event.stopPropagation();
    if (!id || isSubscribed) return;
    follow(id, 'channel');
  };

  return (
    <div className="chat-channel-share">
      <button
        type="button"
        className="chat-channel-share-main"
        onClick={openChannel}
      >
        <span className="chat-channel-share-avatar" aria-hidden="true">
          <UserAvatar
            src={avatar}
            className="chat-channel-share-avatar-img"
            fallback={<span className="chat-channel-share-initials">{initialsOf(name)}</span>}
          />
        </span>
        <span className="chat-channel-share-text">
          <span className="chat-channel-share-name">{name}</span>
          <span className="chat-channel-share-subs">{countLabel}</span>
        </span>
      </button>
      <div onClick={(event) => event.stopPropagation()}>
        {isSubscribed ? (
          <button
            type="button"
            className="chat-channel-share-btn is-visit"
            onClick={openChannel}
          >
            {ru ? 'Перейти' : 'Tashrif'}
          </button>
        ) : (
          <button
            type="button"
            className="chat-channel-share-btn"
            onClick={subscribeChannel}
          >
            {ru ? 'Подписаться' : 'Obuna'}
          </button>
        )}
      </div>
    </div>
  );
};

export default ChatChannelShareCard;
