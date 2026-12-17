import React, { useEffect, useRef, useState } from 'react';
import AnimationEmojModal from './AnimationEmojModal';
import { ChatReplyVideo } from './ChatMessageBlock';
import VoiceRecorderPanel from './Microphone/VoiceRecorderPanel';
import VoiceIcon from './Microphone/VoiceIcons';
import useVoiceRecorder from './Microphone/useVoiceRecorder';

const imageFile = (file) => {
  const type = String(file?.type || '');
  if (type.startsWith('image/')) return true;
  return /\.(png|jpe?g|gif|webp|avif|heic|heif)$/i.test(String(file?.name || ''));
};

const videoFile = (file) => {
  const type = String(file?.type || '');
  if (type.startsWith('video/')) return true;
  return /\.(mp4|mov|webm|m4v)$/i.test(String(file?.name || ''));
};

const formatBanClock = (until) => {
  if (!until || until === 'forever') return '';
  const left = Date.parse(until) - Date.now();
  if (!Number.isFinite(left) || left <= 0) return '';
  const total = Math.ceil(left / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (value) => String(value).padStart(2, '0');
  if (hours > 0) return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  return `${minutes}:${pad(seconds)}`;
};

const ChatComposer = ({ lang, onSend, onSendAnimation, onSendGif, onSendSticker, onTyping, disabled = false, writeBanUntil = '', writeLocked = false, mediaLocked = false, reply = null, onCancelReply, edit = null, onCancelEdit, onCommitEdit, selfId = '', peerName = '', onOpenVideo, onSendVoice, onPickPhotos, onPickClips }) => {
  const recorder = useVoiceRecorder(onSendVoice);
  const recording = recorder.phase !== 'idle';
  const inputRef = useRef(null);
  const emojiRef = useRef(null);
  const [text, setText] = useState('');
  const [quoteDraft, setQuoteDraft] = useState('');
  const [open, setOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [banNow, setBanNow] = useState(() => Date.now());
  const banUntil = String(writeBanUntil || '').trim();
  const banLeft = banUntil === 'forever'
    ? Infinity
    : (Date.parse(banUntil) - banNow);
  const timedBan = Boolean(banUntil) && (banUntil === 'forever' || (Number.isFinite(banLeft) && banLeft > 0));
  const writeBanned = writeLocked || timedBan;
  const locked = disabled || writeBanned;
  const mediaOff = !writeBanned && mediaLocked;
  const banClock = writeBanned ? formatBanClock(banUntil) : '';
  const placeholder = writeBanned
    ? (lang === 'ru' ? 'Отправка сообщений запрещена' : 'Xabar yuborish taqiqlanadi')
    : (lang === 'ru' ? 'Сообщение' : 'Xabar');
  const backLabel = lang === 'ru' ? 'Назад' : 'Orqaga';
  const closeLabel = lang === 'ru' ? 'Закрыть' : 'Yopish';
  const replyMine = String(reply?.senderId || '').trim().toLowerCase() === String(selfId || '').trim().toLowerCase();
  const replyName = String(peerName || '').trim();
  const selfReplyLabel = lang === 'ru' ? 'Ответ себе' : 'O‘zingizga javob';
  const replySuffix = lang === 'ru' ? 'ответ' : 'ga javob';
  const sendLabel = edit?.id
    ? (lang === 'ru' ? 'Сохранить' : 'Saqlash')
    : (lang === 'ru' ? 'Отправить' : 'Yuborish');
  const editLabel = lang === 'ru' ? 'Изменить' : 'Tahrirlash';
  const canSend = text.trim().length > 0;

  useEffect(() => {
    if (!timedBan || banUntil === 'forever') return undefined;
    const tick = window.setInterval(() => setBanNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [banUntil, timedBan]);

  useEffect(() => {
    if (!writeBanned) return;
    setEmojiOpen(false);
    emojiRef.current?.close();
  }, [writeBanned]);

  useEffect(() => {
    if ((reply?.id || edit?.id) && !locked && !document.querySelector('.chat-video-player')) inputRef.current?.focus();
  }, [reply?.id, edit?.id, locked]);

  const editWas = useRef(false);

  useEffect(() => {
    if (edit?.id) {
      editWas.current = true;
      setText(String(edit.text || ''));
      setQuoteDraft(String(edit.quoteText || ''));
      return;
    }
    setQuoteDraft('');
    if (!editWas.current) return;
    editWas.current = false;
    setText('');
  }, [edit?.id, edit?.text, edit?.quoteText]);

  const sentGuard = useRef(0);

  const swallowGalleryTap = () => {
    const stop = (event) => {
      if (event.target?.closest?.('.chat-composer-photo')) {
        event.preventDefault();
        event.stopPropagation();
      }
      window.removeEventListener('click', stop, true);
    };
    window.addEventListener('click', stop, true);
    window.setTimeout(() => window.removeEventListener('click', stop, true), 700);
  };

  const keepKeyboard = () => {
    const field = inputRef.current;
    if (!field || field.disabled) return;
    field.focus({ preventScroll: true });
  };

  const submit = (event) => {
    event?.preventDefault?.();
    const now = Date.now();
    if (now - sentGuard.current < 350) {
      keepKeyboard();
      return;
    }
    const value = text.trim();
    if (!value || locked) return;
    if (edit?.id) {
      if (!onCommitEdit) return;
      sentGuard.current = now;
      swallowGalleryTap();
      onCommitEdit(value, quoteDraft.trim());
      keepKeyboard();
      requestAnimationFrame(keepKeyboard);
      return;
    }
    if (!onSend) return;
    sentGuard.current = now;
    swallowGalleryTap();
    setText('');
    onTyping?.(false);
    onSend(value);
    keepKeyboard();
    requestAnimationFrame(keepKeyboard);
  };

  const holdKeyboard = (event) => {
    event.preventDefault();
    event.stopPropagation();
    keepKeyboard();
  };

  const keyboardIsOpen = () => {
    const fromKeyboard = navigator.virtualKeyboard?.boundingRect?.height || 0;
    const viewport = window.visualViewport;
    const fromViewport = viewport
      ? Math.max(0, window.innerHeight - viewport.offsetTop - viewport.height)
      : 0;
    return Math.max(fromKeyboard, fromViewport) > 80;
  };

  const openComposer = () => {
    if (!locked) setOpen(true);
  };

  const guardBackPress = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!keyboardIsOpen()) inputRef.current?.blur();
  };

  const insertEmoji = (char) => {
    if (writeBanned) return;
    setText((current) => {
      const next = `${current}${char}`.slice(0, 2000);
      onTyping?.(next.trim().length > 0);
      return next;
    });
  };

  const closeComposer = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setOpen(false);
  };

  return (
    <div className={`chat-composer-wrap${recording ? ' is-voice' : ''}`}>
      {edit?.id ? (
        <div className="chat-reply-draft is-edit">
          <svg className="chat-reply-draft-pen" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M4 20h4.2L19 9.2a1.6 1.6 0 0 0 0-2.3l-1.9-1.9a1.6 1.6 0 0 0-2.3 0L4 15.8V20Z" strokeLinejoin="round" />
            <path d="M12.6 6.4l5 5" strokeLinecap="round" />
          </svg>
          <div className="chat-reply-draft-main">
            <p className="chat-reply-draft-who">
              <strong>{editLabel}</strong>
            </p>
            <div className="chat-reply-draft-body">
              {edit.quoteEditable ? (
                <input
                  className="chat-reply-draft-text"
                  value={quoteDraft}
                  maxLength={2000}
                  aria-label={editLabel}
                  onChange={(event) => setQuoteDraft(event.target.value)}
                />
              ) : (
                <span className="chat-reply-draft-text">{String(edit.preview || edit.text || '').replace(/\s+/g, ' ').trim()}</span>
              )}
            </div>
          </div>
          <button type="button" className="chat-reply-draft-x" aria-label={closeLabel} onClick={onCancelEdit}>
            ×
          </button>
        </div>
      ) : null}
      {!edit?.id && reply?.text ? (
        <div className="chat-reply-draft">
          <div className="chat-reply-draft-main">
            <p className="chat-reply-draft-who">
              {replyMine ? (
                <strong>{selfReplyLabel}</strong>
              ) : (
                <>
                  {replyName ? <strong>{replyName}</strong> : null}
                  <span>{replySuffix}</span>
                </>
              )}
            </p>
            <div className="chat-reply-draft-body">
              <span className="chat-reply-film" aria-hidden="true" />
              {reply.clips?.[0]?.poster || reply.clips?.[0]?.url ? (
                <span className="chat-reply-video is-draft">
                  <img src={reply.clips[0].poster || reply.clips[0].url} alt="" />
                </span>
              ) : reply.video?.url || reply.video?.poster || reply.video?.still || reply.video?.covers?.length ? (
                <ChatReplyVideo video={reply.video} draft />
              ) : reply.photo ? (
                <span className="chat-reply-video is-draft">
                  <img src={reply.photo} alt="" />
                </span>
              ) : (
                <span className="chat-reply-draft-text">{String(reply.text).replace(/\s+/g, ' ').trim()}</span>
              )}
            </div>
          </div>
          <button type="button" className="chat-reply-draft-x" aria-label={closeLabel} onClick={onCancelReply}>
            ×
          </button>
        </div>
      ) : null}
      {recorder.error ? <p role="status" className="chat-composer-error">{recorder.error}</p> : null}
      <div className="chat-composer-lane">
      <VoiceRecorderPanel recorder={recorder} />
      <form aria-hidden={recording || undefined} className={`chat-composer${open ? ' is-open' : ''}${writeBanned ? ' is-write-ban' : ''}${mediaOff ? ' is-media-lock' : ''}`} onSubmit={submit}>
        <div className={`chat-composer-field${canSend ? ' has-text' : ''}${writeBanned ? ' is-banned' : ''}`} onPointerDown={openComposer}>
          {timedBan ? (
            <span className="chat-composer-ban-clock" aria-hidden="true">
              <i className="fa-regular fa-clock" />
              {banClock ? <span>{banClock}</span> : null}
            </span>
          ) : null}
          <input
            ref={inputRef}
            className="chat-composer-input"
            value={writeBanned ? '' : text}
            maxLength={2000}
            placeholder={placeholder}
            aria-label={placeholder}
            disabled={locked}
            readOnly={writeBanned}
            onFocus={() => {
              openComposer();
              emojiRef.current?.close();
            }}
            onChange={(event) => {
              const next = event.target.value;
              setText(next);
              onTyping?.(next.trim().length > 0);
            }}
          />
          <span className={`chat-composer-field-end${canSend ? ' is-send' : ''}`}>
            <span className="chat-composer-field-icons" aria-hidden={canSend}>
              <button
                type="button"
                className="chat-composer-emoji"
                aria-label={lang === 'ru' ? 'Эмодзи' : 'Emoji'}
                aria-expanded={emojiOpen}
                disabled={locked}
                tabIndex={canSend ? -1 : 0}
                onPointerDown={(event) => event.stopPropagation()}
                onMouseDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  if (locked || canSend) return;
                  if (emojiOpen) {
                    emojiRef.current?.close();
                    return;
                  }
                  inputRef.current?.blur();
                  setEmojiOpen(true);
                }}
              >
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <circle cx="12" cy="12" r="8.2" />
                  <path d="M8.6 13.6c.7 1.3 1.9 2 3.4 2s2.7-.7 3.4-2" strokeLinecap="round" />
                  <circle cx="9.2" cy="10.2" r="0.9" fill="currentColor" stroke="none" />
                  <circle cx="14.8" cy="10.2" r="0.9" fill="currentColor" stroke="none" />
                </svg>
              </button>
              <label
                className={`chat-composer-photo${mediaOff ? ' is-off' : ''}`}
                aria-label={lang === 'ru' ? 'Фото и видео' : 'Rasm va video'}
                onPointerDown={(event) => event.stopPropagation()}
                onMouseDown={(event) => event.stopPropagation()}
                onClick={(event) => event.stopPropagation()}
              >
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                  <rect x="4" y="5.5" width="16" height="13" rx="2" />
                  <circle cx="9" cy="10" r="1.3" fill="currentColor" stroke="none" />
                  <path d="M4.5 16.2l4.2-3.6 3 2.5 2.2-1.8 5.6 4.2" strokeLinejoin="round" />
                </svg>
                <input
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  disabled={locked || mediaOff || canSend}
                  tabIndex={canSend ? -1 : 0}
                  onChange={(event) => {
                    const files = Array.from(event.target.files || []);
                    event.target.value = '';
                    if (locked || mediaOff) return;
                    const videos = files.filter(videoFile);
                    const pictures = files.filter((file) => imageFile(file) && !videoFile(file));
                    if (pictures.length) onPickPhotos?.(pictures);
                    if (videos.length) onPickClips?.(videos);
                  }}
                />
              </label>
            </span>
            <button
              type="submit"
              className="chat-composer-send"
              aria-label={sendLabel}
              aria-hidden={!canSend}
              disabled={locked || !canSend}
              tabIndex={canSend ? 0 : -1}
              onPointerDown={holdKeyboard}
              onMouseDown={holdKeyboard}
              onPointerUp={submit}
            >
              {edit?.id ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                  <path d="M5 12.5 9.2 17 19 7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M3.4 11.2 20.4 3.6c.7-.3 1.4.4 1.1 1.1l-7.6 17c-.3.8-1.5.7-1.7-.1l-2.1-7.2-7.2-2.1c-.8-.2-.9-1.4-.1-1.7Z" />
                </svg>
              )}
            </button>
          </span>
        </div>
        <div className="chat-composer-tools">
          <button
            type="button"
            className="chat-composer-back"
            aria-label={backLabel}
            tabIndex={open ? 0 : -1}
            onPointerDown={guardBackPress}
            onMouseDown={guardBackPress}
            onClick={closeComposer}
          >
            ‹
          </button>
          <div className="chat-composer-media">
            <button
              type="button"
              className="chat-composer-cam"
              aria-label={lang === 'ru' ? 'Видео' : 'Video'}
              disabled={locked || mediaOff}
              onClick={() => {
                if (locked || mediaOff) return;
                onOpenVideo?.();
              }}
            >
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                <rect x="3" y="7" width="11" height="10" rx="2" />
                <path d="M14 11.2l6.2-3.2v8.2L14 13" strokeLinejoin="round" />
              </svg>
            </button>
            <button type="button" className="chat-composer-mic"
              aria-label="Ovozli xabar yozish" title="Ovoz yozish uchun bosib turing"
              disabled={locked || mediaOff || Boolean(edit?.id)} tabIndex={open || recording ? -1 : 0}
              {...(locked || mediaOff || edit?.id ? {} : recorder.micProps)}>
              <VoiceIcon name="mic" />
            </button>
          </div>
        </div>
      </form>
      </div>
      {emojiOpen ? (
        <AnimationEmojModal
          ref={emojiRef}
          lang={lang}
          onClose={() => setEmojiOpen(false)}
          onPick={insertEmoji}
          onSendAnimation={(item) => {
            if (writeBanned) return;
            setEmojiOpen(false);
            onSendAnimation?.(item);
          }}
          onSendGif={(item) => {
            if (writeBanned) return;
            setEmojiOpen(false);
            onSendGif?.(item);
          }}
          onSendSticker={(item) => {
            if (writeBanned) return;
            setEmojiOpen(false);
            onSendSticker?.(item);
          }}
        />
      ) : null}
    </div>
  );
};

export default ChatComposer;
