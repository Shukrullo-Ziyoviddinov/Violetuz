import React, { useEffect, useRef, useState } from 'react';
import ChatLottie from './ChatLottie';
import ChatTgs from './ChatTgs';
import { useCachedMediaSrc } from './ContentShare/contentShareMediaCache';
import { emojiOnlyCount } from './chatEmojis';
import './ChatPinnedBar.css';

const captionOf = (item, lang) => {
  const ru = lang === 'ru';
  if (item?.gif || item?.kind === 'gif') return 'GIF';
  if (item?.sticker || item?.kind === 'sticker') return ru ? 'Стикер' : 'Stiker';
  if (item?.animationId || item?.kind === 'anim') return ru ? 'Анимация' : 'Animatsiya';
  if (item?.kind === 'emoji' || emojiOnlyCount(item?.text)) return ru ? 'Эмодзи' : 'Emoji';
  if (item?.kind === 'voice') return ru ? 'Голосовое сообщение' : 'Ovozli xabar';
  if (item?.kind === 'photo') return ru ? 'Фото' : 'Rasm';
  if (item?.kind === 'video') return ru ? 'Видео' : 'Video';
  if (item?.kind === 'note') return ru ? 'Видеосообщение' : 'Video xabar';
  if (item?.kind === 'movie') return ru ? 'Кино' : 'Kino';
  if (item?.kind === 'trailer') return ru ? 'Трейлер' : 'Treyler';
  if (item?.kind === 'triller') return ru ? 'За кадром' : 'Parda ortida';
  if (item?.kind === 'shorts') return 'Shorts';
  if (item?.kind === 'post') return ru ? 'Пост' : 'Post';
  if (item?.kind === 'channel') return ru ? 'Канал' : 'Kanal';
  if (item?.kind === 'group') return ru ? 'Группа' : 'Guruh';
  if (item?.kind === 'clip') return ru ? 'Клип' : 'Klip';
  if (item?.kind === 'concert') return ru ? 'Концерт' : 'Konsert';
  if (item?.kind === 'music') return ru ? 'Музыка' : 'Musiqa';
  if (item?.kind === 'album') return ru ? 'Альбом' : 'Albom';
  if (item?.kind === 'musicMix' || item?.kind === 'clipMix') return ru ? 'Микс' : 'Mix';
  return String(item?.text || '').replace(/\s+/g, ' ').trim();
};

const ChatPinnedBar = ({ pins, lang, onJump }) => {
  const items = Array.isArray(pins) ? pins : [];
  const key = items.map((item) => item.id).join('|');
  const [active, setActive] = useState(0);
  const advanceRef = useRef(false);

  useEffect(() => {
    setActive(0);
    advanceRef.current = false;
  }, [key]);

  const index = items.length ? ((active % items.length) + items.length) % items.length : 0;
  const current = items[index] || {};
  const isShortPin = current.kind === 'shorts';
  const { src: cachedPinMedia } = useCachedMediaSrc(current.media || '', { isVideo: isShortPin, passive: isShortPin });

  if (!items.length) return null;
  const isAnim = Boolean(current.animationId || current.kind === 'anim');
  const isSticker = Boolean(current.sticker || current.kind === 'sticker');
  const isEmoji = !isAnim && !isSticker && !current.gif && (current.kind === 'emoji' || emojiOnlyCount(current.text));
  const isShot = current.kind === 'photo' || current.kind === 'video' || current.kind === 'note' || current.kind === 'movie' || current.kind === 'trailer' || current.kind === 'triller' || current.kind === 'shorts' || current.kind === 'post' || current.kind === 'channel' || current.kind === 'group' || current.kind === 'clip' || current.kind === 'concert' || current.kind === 'music' || current.kind === 'album' || current.kind === 'musicMix' || current.kind === 'clipMix';
  const side = isShot || isAnim || isSticker || isEmoji;
  const label = lang === 'ru' ? 'Закреплённое сообщение' : 'Qadalgan xabar';
  const text = captionOf(current, lang);
  const emojiFace = String(current.text || '').trim();

  const jump = () => {
    const next = advanceRef.current ? (index + 1) % items.length : index;
    advanceRef.current = true;
    setActive(next);
    onJump?.(items[next].id);
  };

  return (
    <button type="button" className="chat-pin" onClick={jump}>
      <svg className="chat-pin-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
        <path d="M9 4.2h6l-.8 5.2 2.6 2.4H7.2L9.8 9.4 9 4.2Z" strokeLinejoin="round" />
        <path d="M12 11.8V20" strokeLinecap="round" />
      </svg>
      <span className={`chat-pin-main${side ? ' is-media' : ''}`}>
        {isShot && current.media ? (
          isShortPin && !cachedPinMedia ? (
            <video
              className="chat-pin-media"
              src={current.media.includes('#') ? current.media : `${current.media}#t=0.2`}
              muted
              playsInline
              preload="auto"
              onLoadedMetadata={(event) => {
                try { event.currentTarget.currentTime = 0.2; } catch {}
                event.currentTarget.pause();
              }}
              onPlay={(event) => event.currentTarget.pause()}
            />
          ) : (
            <img className="chat-pin-media" src={cachedPinMedia || current.media} alt="" />
          )
        ) : current.kind === 'group' ? (
          <span className="chat-pin-media chat-pin-thumb" aria-hidden="true">
            <i className="fa-solid fa-users" />
          </span>
        ) : null}
        {isAnim ? (
          <span className="chat-pin-media chat-pin-thumb">
            <ChatLottie className="chat-pin-anim" id={current.animationId} label={text} />
          </span>
        ) : null}
        {isSticker ? (
          <span className="chat-pin-media chat-pin-thumb">
            <ChatTgs className="chat-pin-anim" file={current.sticker} label={text} />
          </span>
        ) : null}
        {isEmoji && emojiFace ? (
          <span className="chat-pin-media chat-pin-thumb" aria-hidden="true">{emojiFace}</span>
        ) : null}
        <span className="chat-pin-copy">
          <strong className="chat-pin-label">{label}</strong>
          <span className="chat-pin-text">{text}</span>
        </span>
      </span>
      {items.length > 1 ? (
        <span className="chat-pin-dots" aria-hidden="true">
          {items.map((item, dot) => (
            <span key={item.id} className={`chat-pin-dot${dot === index ? ' is-active' : ''}`} />
          ))}
        </span>
      ) : null}
    </button>
  );
};

export default ChatPinnedBar;
