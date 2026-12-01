import React from 'react';
import './ChatPhotoFan.css';

export const photoTilt = (index, count) => {
  if (count <= 1) return 0;
  const mid = (count - 1) / 2;
  const spread = count === 2 ? 16 : count === 3 ? 11 : Math.max(3.5, 16 / count);
  return (index - mid) * spread;
};

const ChatPhotoFan = ({ photos = [], compact = false }) => {
  const list = (Array.isArray(photos) ? photos : []).filter(Boolean);
  if (!list.length) return null;
  if (list.length === 1) {
    return (
      <span className={`chat-photo-one${compact ? ' is-compact' : ''}`}>
        <img src={list[0]} alt="" />
      </span>
    );
  }
  const mid = (list.length - 1) / 2;
  return (
    <span className={`chat-photo-fan${compact ? ' is-compact' : ''}`}>
      {list.map((src, index) => {
        const tilt = photoTilt(index, list.length);
        return (
          <img
            key={`${src}:${index}`}
            src={src}
            alt=""
            style={{
              '--tilt': `${tilt}deg`,
              '--shift': `${tilt * (compact ? 0.72 : 2.4)}px`,
              zIndex: 20 - Math.round(Math.abs(index - mid) * 2),
            }}
          />
        );
      })}
    </span>
  );
};

export default ChatPhotoFan;
