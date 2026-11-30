import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './ChatMediaModal.css';

const MOBILE_QUERY = '(max-width: 768px)';
const CLOSE_MS = 380;
const LINK_RE = /https?:\/\/[^\s<>"']+/gi;

const clockOf = (seconds) => {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

const monthKey = (date) => `${date.getFullYear()}-${date.getMonth()}`;

const monthLabel = (date, ru) => date
  .toLocaleDateString(ru ? 'ru-RU' : 'uz-UZ', { month: 'long', year: 'numeric' })
  .toLocaleUpperCase(ru ? 'ru-RU' : 'uz-UZ');

const cleanUrl = (value) => String(value || '').replace(/[),.;!?]+$/g, '');

const isPicture = (url) => /\.(png|jpe?g|gif|webp|avif)(\?|#|$)/i.test(url);

const kindOf = (item) => {
  if (item?.voice?.duration) return 'voice';
  if (item?.video?.url) return 'video';
  if (item?.gif) return 'image';
  const text = String(item?.text || '');
  const urls = text.match(LINK_RE);
  if (!urls?.length) return '';
  return urls.some((url) => isPicture(cleanUrl(url))) ? 'image' : 'link';
};

const collectMedia = (messages) => {
  const rows = [];
  (Array.isArray(messages) ? messages : []).forEach((item) => {
    const kind = kindOf(item);
    if (!kind) return;
    const createdAt = item.createdAt || item.updatedAt || '';
    const time = new Date(createdAt || Date.now());
    const base = {
      kind,
      createdAt: time,
      mine: item.mine === true,
    };
    if (kind === 'voice') {
      rows.push({ ...base, id: `voice:${item.id}`, duration: item.voice.duration });
      return;
    }
    if (kind === 'video') {
      rows.push({
        ...base,
        id: `video:${item.id}`,
        duration: item.video.duration,
        still: item.video.still || item.video.poster || '',
        playback: item.video.playback || (String(item.video.url || '').startsWith('blob:') ? item.video.url : ''),
      });
      return;
    }
    if (kind === 'image' && item.gif) {
      rows.push({ ...base, id: `gif:${item.id}`, file: item.gif });
      return;
    }
    const urls = String(item.text || '').match(LINK_RE) || [];
    urls.forEach((raw, index) => {
      const url = cleanUrl(raw);
      if (!url) return;
      const picture = isPicture(url);
      if (kind === 'image' && !picture) return;
      if (kind === 'link' && picture) return;
      rows.push({
        ...base,
        id: `${kind}:${item.id}:${index}`,
        url,
        still: picture ? url : '',
      });
    });
  });
  return rows.sort((left, right) => right.createdAt - left.createdAt);
};

const ChatMediaModal = ({ lang, peerName = '', messages = [], closing = false, onClose, onExited }) => {
  const ru = lang === 'ru';
  const name = peerName || (ru ? 'Собеседник' : 'Suhbatdosh');
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [filter, setFilter] = useState('image');
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const onCloseRef = useRef(onClose);
  const onExitedRef = useRef(onExited);
  onCloseRef.current = onClose;
  onExitedRef.current = onExited;

  const items = useMemo(() => collectMedia(messages), [messages]);
  const counts = useMemo(() => ({
    image: items.filter((item) => item.kind === 'image').length,
    video: items.filter((item) => item.kind === 'video').length,
    voice: items.filter((item) => item.kind === 'voice').length,
    link: items.filter((item) => item.kind === 'link').length,
  }), [items]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter((item) => {
      if (item.kind !== filter) return false;
      if (!needle) return true;
      return String(item.url || item.file || '').toLowerCase().includes(needle);
    });
  }, [filter, items, query]);

  const groups = useMemo(() => {
    const order = [];
    const map = new Map();
    visible.forEach((item) => {
      const key = monthKey(item.createdAt);
      if (!map.has(key)) {
        map.set(key, { key, label: monthLabel(item.createdAt, ru), items: [] });
        order.push(key);
      }
      map.get(key).items.push(item);
    });
    return order.map((key) => map.get(key));
  }, [ru, visible]);

  useEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY);
    const apply = () => setMobile(media.matches);
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setSheetOpen(true));
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!closing) return undefined;
    const timer = window.setTimeout(() => onExitedRef.current?.(), CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [closing]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onCloseRef.current?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const filters = [
    { id: 'image', label: ru ? 'Фото' : 'Rasm' },
    { id: 'video', label: ru ? 'Видео' : 'Video' },
    { id: 'voice', label: ru ? 'Голосовые' : 'Ovozli' },
    { id: 'link', label: ru ? 'Ссылки' : 'Havola' },
  ];

  const opened = sheetOpen && !closing;
  const sheetClass = [
    'chat-media-sheet',
    mobile ? 'chat-media-sheet--mobile' : 'chat-media-sheet--desktop',
    opened ? 'is-open' : '',
    closing ? 'is-closing' : '',
  ].filter(Boolean).join(' ');

  const empty = ru
    ? (filter === 'image' ? 'Фото пока нет' : filter === 'video' ? 'Видео пока нет' : filter === 'voice' ? 'Голосовых пока нет' : 'Ссылок пока нет')
    : (filter === 'image' ? 'Hali rasm yo‘q' : filter === 'video' ? 'Hali video yo‘q' : filter === 'voice' ? 'Hali ovozli xabar yo‘q' : 'Hali havola yo‘q');

  return createPortal(
    <div
      className={`chat-media-overlay${opened ? ' is-open' : ''}${closing ? ' is-closing' : ''}${mobile ? '' : ' chat-media-overlay--desktop'}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) onCloseRef.current?.();
      }}
    >
      <section
        className={sheetClass}
        role="dialog"
        aria-modal="true"
        aria-labelledby="chat-media-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="chat-media-head">
          <button type="button" className="chat-media-back" onClick={() => onCloseRef.current?.()} aria-label={ru ? 'Назад' : 'Orqaga'}>
            ‹
          </button>
          <span className="chat-media-heading">
            <strong id="chat-media-title">{ru ? 'Медиа' : 'Media'}</strong>
            <span>{ru ? `с ${name}` : `${name} bilan`}</span>
          </span>
          {mobile ? null : (
            <button type="button" className="chat-media-x" onClick={() => onCloseRef.current?.()} aria-label={ru ? 'Закрыть' : 'Yopish'}>
              ×
            </button>
          )}
          <button
            type="button"
            className={`chat-media-search${searching ? ' is-on' : ''}`}
            aria-label={ru ? 'Поиск' : 'Qidirish'}
            onClick={() => setSearching((value) => !value)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          </button>
        </header>
        {searching ? (
          <input
            className="chat-media-query"
            value={query}
            autoFocus
            placeholder={ru ? 'Поиск' : 'Qidirish'}
            onChange={(event) => setQuery(event.target.value)}
          />
        ) : null}
        <div className="chat-media-filters" role="tablist">
          {filters.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={filter === item.id}
              className={`chat-media-filter${filter === item.id ? ' is-on' : ''}`}
              onClick={() => setFilter(item.id)}
            >
              {item.label} {counts[item.id]}
            </button>
          ))}
        </div>
        <div className="chat-media-body">
          {!groups.length ? <p className="chat-media-empty">{empty}</p> : groups.map((group) => (
            <section key={group.key} className="chat-media-group">
              <h3>{group.label}</h3>
              {filter === 'link' ? (
                <div className="chat-media-links">
                  {group.items.map((item) => (
                    <a key={item.id} className="chat-media-link" href={item.url} target="_blank" rel="noreferrer">
                      <span className="chat-media-link-icon" aria-hidden="true">↗</span>
                      <span>{item.url}</span>
                    </a>
                  ))}
                </div>
              ) : (
                <div className="chat-media-grid">
                  {group.items.map((item) => (
                    <div key={item.id} className={`chat-media-tile is-${item.kind}`}>
                      {item.kind === 'image' && item.file ? (
                        <video src={`/Gif/${encodeURIComponent(item.file)}`} muted playsInline preload="metadata" />
                      ) : null}
                      {item.kind === 'image' && item.still ? <img src={item.still} alt="" /> : null}
                      {item.kind === 'video' && item.still ? <img src={item.still} alt="" /> : null}
                      {item.kind === 'video' && !item.still && item.playback ? (
                        <video src={item.playback} muted playsInline preload="metadata" />
                      ) : null}
                      {item.kind === 'voice' ? (
                        <span className="chat-media-voice" aria-hidden="true">
                          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                            <rect x="9" y="3" width="6" height="11" rx="3" />
                            <path d="M6 11a6 6 0 0 0 12 0M12 17v3" />
                          </svg>
                        </span>
                      ) : null}
                      {(item.kind === 'image' && !item.file && !item.still) || (item.kind === 'video' && !item.still && !item.playback) ? (
                        <span className="chat-media-placeholder" aria-hidden="true">
                          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                            <rect x="3.5" y="5" width="17" height="14" rx="2" />
                            <circle cx="9" cy="10" r="1.4" />
                            <path d="m3.5 16 4.5-4 3 3 2.2-2 6.3 5" />
                          </svg>
                        </span>
                      ) : null}
                      {item.duration ? <span className="chat-media-time">{clockOf(item.duration)}</span> : null}
                    </div>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      </section>
    </div>,
    document.body
  );
};

export default ChatMediaModal;
