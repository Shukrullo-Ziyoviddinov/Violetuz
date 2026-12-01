import React, { useRef } from 'react';
import './ChatPhotoFan.css';

export const photoTilt = (index, count) => {
  if (count <= 1) return 0;
  const mid = (count - 1) / 2;
  const spread = count === 2 ? 16 : count === 3 ? 11 : Math.max(3.5, 16 / count);
  return (index - mid) * spread;
};

const ChatPhotoFan = ({ photos = [], compact = false, onOpen }) => {
  const tapRef = useRef(null);
  const list = (Array.isArray(photos) ? photos : []).filter(Boolean);
  if (!list.length) return null;

  const press = (event, index) => {
    if (!onOpen || (event.button != null && event.button !== 0)) return;
    tapRef.current = {
      x: event.clientX,
      y: event.clientY,
      pointerId: event.pointerId,
      time: event.timeStamp,
      index,
    };
  };

  const release = (event, index) => {
    const start = tapRef.current;
    tapRef.current = null;
    if (!onOpen || !start || start.index !== index || start.pointerId !== event.pointerId) return;
    if (event.timeStamp - start.time > 380) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 12) return;
    onOpen(index);
  };

  if (list.length === 1) {
    return (
      <span className={`chat-photo-one${compact ? ' is-compact' : ''}`}>
        <img
          src={list[0]}
          alt=""
          draggable={false}
          onDragStart={(event) => event.preventDefault()}
          onPointerDown={(event) => press(event, 0)}
          onPointerUp={(event) => release(event, 0)}
          onPointerCancel={() => { tapRef.current = null; }}
        />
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
            draggable={false}
            onDragStart={(event) => event.preventDefault()}
            onPointerDown={(event) => press(event, index)}
            onPointerUp={(event) => release(event, index)}
            onPointerCancel={() => { tapRef.current = null; }}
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
