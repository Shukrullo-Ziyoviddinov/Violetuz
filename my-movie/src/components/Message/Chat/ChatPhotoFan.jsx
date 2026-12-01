import React, { useRef } from 'react';
import './ChatPhotoFan.css';

export const photoTilt = (index, count) => {
  if (count <= 1) return 0;
  const mid = (count - 1) / 2;
  const spread = count === 2 ? 16 : count === 3 ? 11 : Math.max(3.5, 16 / count);
  return (index - mid) * spread;
};

const fanShift = (tilt, compact) => tilt * (compact ? 0.72 : 1.83);

const fanBleed = (count, compact) => {
  if (count <= 1) return 0;
  const tilt = Math.abs(photoTilt(count - 1, count));
  const shift = Math.abs(fanShift(tilt, compact));
  const w = compact ? 50 : 128;
  const h = compact ? 70 : 160;
  const box = w + (compact ? 22 : 56);
  const rad = (tilt * Math.PI) / 180;
  const reach = (w / 2) * Math.cos(rad) + h * Math.sin(rad);
  return Math.max(0, Math.ceil(shift + reach - box / 2));
};

const ChatPhotoFan = ({ photos = [], compact = false, onOpen }) => {
  const downRef = useRef(0);
  const list = (Array.isArray(photos) ? photos : []).filter(Boolean);
  if (!list.length) return null;

  const open = (event, index) => {
    event.stopPropagation();
    if (!onOpen) return;
    if (Date.now() - downRef.current > 420) return;
    const button = event.currentTarget;
    const img = button.querySelector('img');
    const tilt = parseFloat(button.style.getPropertyValue('--tilt')) || 0;
    let box = null;
    if (img) {
      if (tilt) {
        const shift = button.style.getPropertyValue('--shift') || '0px';
        const previous = button.style.transform;
        button.style.transform = `translateX(calc(-50% + ${shift}))`;
        box = img.getBoundingClientRect();
        button.style.transform = previous;
      } else {
        box = img.getBoundingClientRect();
      }
    }
    const origin = box && box.width > 2 && box.height > 2 ? {
      left: box.left,
      top: box.top,
      width: box.width,
      height: box.height,
      tilt,
      radius: parseFloat(window.getComputedStyle(img).borderRadius) || 18,
    } : null;
    onOpen(index, origin);
  };

  const shot = (src, index, style) => (
    onOpen ? (
      <button
        key={`${src}:${index}`}
        type="button"
        className="chat-photo-shot"
        data-photo-index={index}
        style={style}
        onPointerDown={() => { downRef.current = Date.now(); }}
        onClick={(event) => open(event, index)}
      >
        <img src={src} alt="" draggable={false} />
      </button>
    ) : (
      <img key={`${src}:${index}`} src={src} alt="" style={style} />
    )
  );

  if (list.length === 1) return <span className={`chat-photo-one${compact ? ' is-compact' : ''}`}>{shot(list[0], 0)}</span>;

  const mid = (list.length - 1) / 2;
  return (
    <span className={`chat-photo-fan${compact ? ' is-compact' : ''}`} style={{ '--fan-bleed': `${fanBleed(list.length, compact)}px` }}>
      {list.map((src, index) => {
        const tilt = photoTilt(index, list.length);
        return shot(src, index, {
          '--tilt': `${tilt}deg`,
          '--shift': `${fanShift(tilt, compact)}px`,
          zIndex: 20 - Math.round(Math.abs(index - mid) * 2),
        });
      })}
    </span>
  );
};

export default ChatPhotoFan;
