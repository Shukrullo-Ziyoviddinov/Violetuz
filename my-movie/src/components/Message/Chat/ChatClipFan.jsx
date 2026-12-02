import React, { useRef } from 'react';
import VoiceIcon from './Microphone/VoiceIcons';
import './ChatClipFan.css';

const SIZE = {
  tall: { w: 128, h: 160, pad: 56, shift: 1.83 },
  wide: { w: 176, h: 112, pad: 48, shift: 1.55 },
  tallCompact: { w: 50, h: 70, pad: 22, shift: 0.72 },
  wideCompact: { w: 88, h: 56, pad: 24, shift: 0.78 },
};

export const clipCards = (list) => (Array.isArray(list) ? list : [])
  .map((item) => ({
    url: String(item?.url || '').trim(),
    poster: String(item?.poster || item?.url || '').trim(),
    width: Number(item?.width) || 0,
    height: Number(item?.height) || 0,
    duration: Number(item?.duration) || 0,
  }))
  .filter((item) => item.poster);

const tiltOf = (index, count) => {
  if (count <= 1) return 0;
  const mid = (count - 1) / 2;
  const spread = count === 2 ? 16 : count === 3 ? 11 : Math.max(3.5, 16 / count);
  return (index - mid) * spread;
};

const bleedOf = (count, size) => {
  if (count <= 1) return 0;
  const tilt = Math.abs(tiltOf(count - 1, count));
  const shift = tilt * size.shift;
  const rad = (tilt * Math.PI) / 180;
  const reach = (size.w / 2) * Math.cos(rad) + size.h * Math.sin(rad);
  return Math.max(0, Math.ceil(shift + reach - (size.w + size.pad) / 2));
};

const PlayMark = ({ small = false }) => (
  <span className={`chat-clip-play${small ? ' is-small' : ''}`} aria-hidden="true">
    <VoiceIcon name="play" />
  </span>
);

const topIndexOf = (count) => {
  const mid = (count - 1) / 2;
  const rank = (index) => 20 - Math.round(Math.abs(index - mid) * 2);
  let top = 0;
  for (let index = 1; index < count; index += 1) {
    if (rank(index) >= rank(top)) top = index;
  }
  return top;
};

const ChatClipFan = ({ clips = [], compact = false, onOpen }) => {
  const downRef = useRef(0);
  const list = clipCards(clips);
  if (!list.length) return null;
  const wide = Number(list[0].width) > Number(list[0].height);
  const size = wide
    ? (compact ? SIZE.wideCompact : SIZE.wide)
    : (compact ? SIZE.tallCompact : SIZE.tall);
  const posters = list.map((item) => item.poster || item.url);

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

  const shot = (src, index, style, play) => (
    onOpen ? (
      <button
        key={`${src}:${index}`}
        type="button"
        className={`chat-clip-shot${style ? ' chat-clip-card' : ''}`}
        data-clip-index={index}
        style={style}
        onPointerDown={() => { downRef.current = Date.now(); }}
        onClick={(event) => open(event, index)}
      >
        <img src={src} alt="" draggable={false} />
        {play ? <PlayMark small={compact} /> : null}
      </button>
    ) : (
      <span key={`${src}:${index}`} className={style ? 'chat-clip-card' : undefined} style={style}>
        <img src={src} alt="" draggable={false} />
        {play ? <PlayMark small={compact} /> : null}
      </span>
    )
  );

  if (posters.length === 1) {
    return (
      <span className={`chat-clip-one${wide ? ' is-wide' : ' is-tall'}${compact ? ' is-compact' : ''}`}>
        {shot(posters[0], 0, null, true)}
      </span>
    );
  }
  const mid = (posters.length - 1) / 2;
  const top = topIndexOf(posters.length);
  return (
    <span
      className={`chat-clip-fan${wide ? ' is-wide' : ' is-tall'}${compact ? ' is-compact' : ''}`}
      style={{ '--fan-bleed': `${bleedOf(posters.length, size)}px` }}
    >
      {posters.map((src, index) => {
        const tilt = tiltOf(index, posters.length);
        return shot(src, index, {
          '--tilt': `${tilt}deg`,
          '--shift': `${tilt * size.shift}px`,
          zIndex: 20 - Math.round(Math.abs(index - mid) * 2),
        }, index === top);
      })}
    </span>
  );
};

export default ChatClipFan;
