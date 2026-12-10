import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { resolveApiBaseUrl } from '../../../api/apiBase';
import { downloadRemoteFile } from '../../../api/uploadsApi';
import { readChatVoiceFile, saveChatVoiceFile } from './chatVideoFile';
import VoiceIcon from './Microphone/VoiceIcons';
import { voiceTime } from './Microphone/voiceWav';
import './ChatMediaModal.css';

const MOBILE_QUERY = '(max-width: 768px)';
const CLOSE_MS = 380;
const LINK_RE = /https?:\/\/[^\s<>"']+/gi;

const clockOf = (seconds) => {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

const hourOf = (date) => {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};

const monthKey = (date) => `${date.getFullYear()}-${date.getMonth()}`;

const monthLabel = (date, ru) => date
  .toLocaleDateString(ru ? 'ru-RU' : 'uz-UZ', { month: 'long', year: 'numeric' })
  .toLocaleUpperCase(ru ? 'ru-RU' : 'uz-UZ');

const cleanUrl = (value) => String(value || '').replace(/[),.;!?]+$/g, '');

const isPicture = (url) => /\.(png|jpe?g|gif|webp|avif)(\?|#|$)/i.test(url);

const inMemory = (value) => String(value || '').startsWith('blob:');

const clipList = (item) => (Array.isArray(item?.clips) ? item.clips : [])
  .map((clip) => ({
    url: String(clip?.url || '').trim(),
    poster: String(clip?.poster || '').trim(),
    duration: Number(clip?.duration) || 0,
  }))
  .filter((clip) => clip.url || clip.poster);

const kindOf = (item) => {
  if (item?.voice?.duration) return 'voice';
  if (clipList(item).length || item?.video?.url) return 'video';
  if (Array.isArray(item?.photos) && item.photos.some(Boolean)) return 'image';
  const text = String(item?.text || '');
  const urls = text.match(LINK_RE);
  if (urls?.length) return urls.some((url) => isPicture(cleanUrl(url))) ? 'image' : 'link';
  const href = String(item?.link?.url || '').trim();
  if (!href) return '';
  return isPicture(cleanUrl(href)) || item.link?.kind === 'image' ? 'image' : 'link';
};

const sentByMe = (item, selfId) => {
  const me = String(selfId || '').trim().toLowerCase();
  const sender = String(item?.senderId || '').trim().toLowerCase();
  if (me && sender) return me === sender;
  return item?.mine === true;
};

const collectMedia = (messages, selfId) => {
  const rows = [];
  (Array.isArray(messages) ? messages : []).forEach((item) => {
    const kind = kindOf(item);
    if (!kind) return;
    const createdAt = item.createdAt || item.updatedAt || '';
    const time = new Date(createdAt || Date.now());
    const base = {
      kind,
      createdAt: time,
      mine: sentByMe(item, selfId),
    };
    if (kind === 'voice') {
      rows.push({
        ...base,
        id: `voice:${item.id}`,
        messageId: item.id,
        duration: item.voice.duration,
        url: String(item.voice?.url || '').trim(),
        blob: item.voice?.blob || null,
      });
      return;
    }
    if (kind === 'video') {
      const clips = clipList(item);
      if (clips.length) {
        const local = Array.isArray(item.clipLocal) ? item.clipLocal : [];
        clips.forEach((clip, index) => {
          const blob = String(local[index] || '').trim();
          const poster = clip.poster;
          const remote = clip.url;
          const preview = poster || blob || remote;
          if (!preview) return;
          rows.push({
            ...base,
            id: `clip:${item.id}:${index}`,
            variant: 'clip',
            messageId: item.id,
            clipIndex: index,
            duration: clip.duration,
            poster,
            url: blob || remote,
            preview: poster || (inMemory(blob) ? blob : ''),
            videoSrc: poster ? '' : (blob || remote),
            local: inMemory(blob) || inMemory(poster),
          });
        });
        return;
      }
      const still = item.video?.still || '';
      const poster = item.video?.poster || '';
      const remote = String(item.video?.url || '');
      const playback = item.video?.playback || (inMemory(remote) ? remote : '');
      const shot = still || poster;
      rows.push({
        ...base,
        id: `video:${item.id}`,
        variant: 'note',
        messageId: item.id,
        duration: item.video?.duration,
        start: item.video?.start,
        poster: shot,
        url: playback || remote,
        preview: shot,
        videoSrc: playback || (shot ? '' : remote),
        local: Boolean(playback) || inMemory(shot),
      });
      return;
    }
    if (kind === 'image' && Array.isArray(item.photos) && item.photos.length) {
      const local = Array.isArray(item.photoLocal) ? item.photoLocal : [];
      const remotePhotos = item.photos
        .map((raw) => String(raw?.url || raw || '').trim())
        .filter((url) => url && !url.startsWith('blob:'));
      item.photos.forEach((raw, index) => {
        const remote = String(raw?.url || raw || '').trim();
        const url = String(local[index] || remote).trim();
        if (!url) return;
        rows.push({
          ...base,
          id: `image:${item.id}:${index}`,
          messageId: item.id,
          photoIndex: index,
          url,
          preview: url,
          local: inMemory(url),
          remotePhotos,
        });
      });
      return;
    }
    const urls = String(item.text || '').match(LINK_RE) || [];
    if (!urls.length && item.link?.url) urls.push(item.link.url);
    urls.forEach((raw, index) => {
      const url = cleanUrl(raw);
      if (!url) return;
      const picture = isPicture(url);
      if (kind === 'image' && !picture) return;
      if (kind === 'link' && picture) return;
      rows.push({
        ...base,
        id: `${kind}:${item.id}:${index}`,
        messageId: item.id,
        photoIndex: index,
        url,
        preview: picture ? url : '',
        local: inMemory(url),
        remotePhotos: picture && !inMemory(url) ? [url] : [],
      });
    });
  });
  return rows.sort((left, right) => right.createdAt - left.createdAt);
};

const frameSource = (src, start) => {
  if (!src || src.startsWith('blob:') || src.includes('#')) return src;
  return `${src}#t=${Math.max(0.25, Number(start) || 0).toFixed(1)}`;
};

const VideoFrame = ({ src, poster = '', start = 0, local = false, onMiss }) => {
  const videoRef = useRef(null);
  const [ready, setReady] = useState(local);
  useEffect(() => {
    const node = videoRef.current;
    if (!node || !src) return undefined;
    let gone = false;
    let armed = false;
    node.muted = true;
    node.defaultMuted = true;
    const stop = () => {
      if (!gone) node.pause();
    };
    const afterFrame = () => {
      if (gone || armed) return;
      armed = true;
      setReady(true);
      if (typeof node.requestVideoFrameCallback === 'function') node.requestVideoFrameCallback(() => stop());
      else window.setTimeout(stop, 240);
    };
    const kick = () => {
      if (gone) return;
      const pending = node.play();
      if (pending && typeof pending.then === 'function') pending.then(afterFrame).catch(() => {});
      else afterFrame();
    };
    node.addEventListener('loadeddata', kick);
    if (node.readyState >= 2) kick();
    return () => {
      gone = true;
      node.removeEventListener('loadeddata', kick);
    };
  }, [src]);
  return (
      <video
        ref={videoRef}
        src={frameSource(src, start)}
        poster={local ? undefined : poster || undefined}
        className={ready ? 'is-ready' : 'is-soft'}
        muted
        playsInline
        preload={local ? 'metadata' : 'auto'}
        onError={onMiss}
      />
  );
};

const MediaFace = ({ item, onMiss }) => {
  const [ready, setReady] = useState(item.local === true);
  const soft = !ready;
  const miss = () => onMiss?.(item.id);
  if (item.kind === 'video' && item.videoSrc) {
    return (
      <VideoFrame
        src={item.videoSrc}
        poster={item.poster}
        start={item.start}
        local={item.local}
        onMiss={miss}
      />
    );
  }
  if (item.kind === 'voice') {
    return (
      <span className="chat-media-voice" aria-hidden="true">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M6 11a6 6 0 0 0 12 0M12 17v3" />
        </svg>
      </span>
    );
  }
  if (item.preview) {
    return (
      <img
        src={item.preview}
        alt=""
        className={soft ? 'is-soft' : 'is-ready'}
        onLoad={() => setReady(true)}
        onError={miss}
      />
    );
  }
  if (item.videoSrc) {
    return (
      <video
        src={item.videoSrc}
        className={soft ? 'is-soft' : 'is-ready'}
        muted
        playsInline
        preload="auto"
        onLoadedData={() => setReady(true)}
        onError={miss}
      />
    );
  }
  return (
    <span className="chat-media-placeholder" aria-hidden="true">
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
        <rect x="3.5" y="5" width="17" height="14" rx="2" />
        <circle cx="9" cy="10" r="1.4" />
        <path d="m3.5 16 4.5-4 3 3 2.2-2 6.3 5" />
      </svg>
    </span>
  );
};

const VoiceTicket = ({ item, ru, username, active = false, onActive, voiceFetchUrl }) => {
  const player = useRef(null);
  const downloadRef = useRef(null);
  const playAfterRef = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [error, setError] = useState('');
  const [cached, setCached] = useState(null);
  const [localUrl, setLocalUrl] = useState('');
  const [progress, setProgress] = useState(null);
  const voiceId = item.messageId || String(item.id || '').replace(/^voice:/, '');
  const file = item.blob || (cached?.id === voiceId ? cached.file : null);
  const publicUrl = /^https?:\/\//i.test(String(item.url || '').trim()) ? String(item.url).trim() : '';
  const apiUrl = (typeof voiceFetchUrl === 'function' && voiceFetchUrl(voiceId))
    || `${resolveApiBaseUrl()}/messages/${encodeURIComponent(voiceId)}/voice`;
  const who = String(username || '').trim();
  const title = item.mine
    ? (ru ? 'Голосовое от вас' : 'Sizdan ovozli xabar')
    : (ru ? `Голосовое от ${who}` : `${who}dan ovozli xabar`);
  const sent = hourOf(item.createdAt);
  const length = Number(item.duration) || 0;
  const shown = error || (playing || position > 0 ? voiceTime(position) : clockOf(length));

  useEffect(() => {
    if (item.blob || !voiceId) return undefined;
    let live = true;
    void readChatVoiceFile(voiceId, publicUrl).then((next) => {
      if (live) setCached({ id: voiceId, file: next });
    });
    return () => {
      live = false;
      downloadRef.current?.abort();
      downloadRef.current = null;
    };
  }, [item.blob, voiceId, publicUrl]);

  useEffect(() => {
    if (!file) return undefined;
    const next = URL.createObjectURL(file);
    setLocalUrl(next);
    setProgress(null);
    return () => URL.revokeObjectURL(next);
  }, [file]);

  useEffect(() => {
    if (!localUrl || !playAfterRef.current) return undefined;
    playAfterRef.current = false;
    const audio = player.current;
    if (!audio) return undefined;
    setError('');
    const timer = window.setTimeout(() => {
      audio.muted = false;
      audio.volume = 1;
      const start = audio.play();
      if (start && typeof start.catch === 'function') start.catch(() => setError(ru ? 'Не удалось воспроизвести' : 'Ijro ochilmadi'));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [localUrl, ru]);

  useEffect(() => {
    if (active) return undefined;
    player.current?.pause();
    return undefined;
  }, [active]);

  const download = async (playAfter = false) => {
    if (downloadRef.current || !voiceId) return;
    const controller = new AbortController();
    downloadRef.current = controller;
    playAfterRef.current = playAfter === true;
    setError('');
    setProgress(0);
    const pull = (src, withCredentials) => downloadRemoteFile(src, {
      signal: controller.signal,
      withCredentials,
      onProgress: (ratio) => setProgress(Math.min(99, Math.round(ratio * 100))),
    });
    try {
      let next;
      try {
        if (!publicUrl) throw new Error('no public url');
        next = await pull(publicUrl, false);
      } catch {
        next = await pull(apiUrl, true);
      }
      if (!(next instanceof Blob) || !next.size) throw new Error('Empty voice file');
      if (controller.signal.aborted) return;
      await saveChatVoiceFile(voiceId, next, publicUrl);
      if (!controller.signal.aborted) setCached({ id: voiceId, file: next });
    } catch {
      playAfterRef.current = false;
      if (!controller.signal.aborted) {
        setError(ru ? 'Не удалось загрузить' : 'Yuklab bo‘lmadi');
        setProgress(null);
      }
    } finally {
      if (downloadRef.current === controller) downloadRef.current = null;
    }
  };

  const toggle = () => {
    const audio = player.current;
    if (!audio) return;
    if (playing || !audio.paused) {
      audio.pause();
      setPlaying(false);
      return;
    }
    onActive?.();
    if (localUrl) {
      if (audio.error) audio.load();
      setError('');
      audio.muted = false;
      audio.volume = 1;
      const start = audio.play();
      if (start && typeof start.catch === 'function') start.catch(() => setError(ru ? 'Не удалось воспроизвести' : 'Ijro ochilmadi'));
      return;
    }
    void download(true);
  };

  return (
    <article className={`chat-media-ticket${playing ? ' is-playing' : ''}`}>
      <audio
        ref={player}
        preload="none"
        src={localUrl || undefined}
        onPlay={() => { setPlaying(true); onActive?.(); }}
        onPause={() => setPlaying(false)}
        onError={() => {
          setPlaying(false);
          setError(ru ? 'Не удалось воспроизвести' : 'Ijro ochilmadi');
        }}
        onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)}
        onEnded={() => { setPlaying(false); setPosition(0); }}
      />
      <button
        type="button"
        className="chat-media-ticket-play"
        aria-label={progress != null ? `${progress}%` : playing ? (ru ? 'Пауза' : 'Pauza') : (ru ? 'Слушать' : 'Eshitish')}
        disabled={progress != null || (file ? !localUrl : false)}
        onClick={toggle}
      >
        {progress != null ? <span>{progress}%</span> : <VoiceIcon name={playing ? 'pause' : 'play'} size={26} />}
      </button>
      <span className="chat-media-ticket-body">
        <strong>{title}</strong>
        <span className="chat-media-ticket-dots" aria-hidden="true">
          {Array.from({ length: 14 }, (_, index) => (
            <i key={index} className={length > 0 && position / length > index / 14 ? 'is-on' : ''} />
          ))}
        </span>
        <span className="chat-media-ticket-meta">
          <span>{shown}</span>
          {sent ? <span>{sent}</span> : null}
        </span>
      </span>
    </article>
  );
};

const EmptyIcon = ({ kind }) => {
  if (kind === 'video') {
    return (
      <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <rect x="3" y="5" width="13" height="14" rx="2" />
        <path d="m16 10 5-2.5v9L16 14" />
      </svg>
    );
  }
  if (kind === 'voice') {
    return (
      <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <rect x="9" y="3" width="6" height="11" rx="3" />
        <path d="M6 11a6 6 0 0 0 12 0M12 17v3" />
      </svg>
    );
  }
  if (kind === 'link') {
    return (
      <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M10 13a5 5 0 0 0 7.1.1l2-2a5 5 0 0 0-7.1-7.1l-1.2 1.2" />
        <path d="M14 11a5 5 0 0 0-7.1-.1l-2 2a5 5 0 0 0 7.1 7.1l1.2-1.2" />
      </svg>
    );
  }
  return (
    <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="14" rx="2" />
      <circle cx="9" cy="10" r="1.4" />
      <path d="m3.5 16 4.5-4 3 3 2.2-2 6.3 5" />
    </svg>
  );
};

const ChatMediaModal = ({ lang, peerName = '', peerUsername = '', selfId = '', messages = [], closing = false, fadeClosing = false, layer = null, onClose, onExited, onOpenPhoto, onOpenVideo, voiceFetchUrl }) => {
  const ru = lang === 'ru';
  const name = peerName || (ru ? 'Собеседник' : 'Suhbatdosh');
  const username = String(peerUsername || '').trim().replace(/^@+/, '') || name;
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [filter, setFilter] = useState('image');
  const [missed, setMissed] = useState(() => new Set());
  const [voicePlay, setVoicePlay] = useState('');
  const onCloseRef = useRef(onClose);
  const onExitedRef = useRef(onExited);
  const onOpenPhotoRef = useRef(onOpenPhoto);
  const onOpenVideoRef = useRef(onOpenVideo);
  const pressRef = useRef(null);
  onCloseRef.current = onClose;
  onExitedRef.current = onExited;
  onOpenPhotoRef.current = onOpenPhoto;
  onOpenVideoRef.current = onOpenVideo;

  const items = useMemo(() => collectMedia(messages, selfId), [messages, selfId]);
  const counts = useMemo(() => ({
    image: items.filter((item) => item.kind === 'image' && !missed.has(item.id)).length,
    video: items.filter((item) => item.kind === 'video' && !missed.has(item.id)).length,
    voice: items.filter((item) => item.kind === 'voice' && !missed.has(item.id)).length,
    link: items.filter((item) => item.kind === 'link' && !missed.has(item.id)).length,
  }), [items, missed]);

  const visible = useMemo(
    () => items.filter((item) => item.kind === filter && !missed.has(item.id)),
    [filter, items, missed],
  );
  const miss = (id) => {
    if (!id) return;
    setMissed((current) => {
      if (current.has(id)) return current;
      const next = new Set(current);
      next.add(id);
      return next;
    });
  };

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
    if (layer) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onCloseRef.current?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [layer]);

  const filters = [
    { id: 'image', label: ru ? 'Фото' : 'Rasm' },
    { id: 'video', label: ru ? 'Видео' : 'Video' },
    { id: 'voice', label: ru ? 'Голосовые' : 'Ovozli' },
    { id: 'link', label: ru ? 'Ссылки' : 'Havola' },
  ];

  const slideAway = closing && !fadeClosing;
  const opened = sheetOpen && !slideAway;
  const sheetClass = [
    'chat-media-sheet',
    mobile ? 'chat-media-sheet--mobile' : 'chat-media-sheet--desktop',
    opened ? 'is-open' : '',
    slideAway ? 'is-closing' : '',
  ].filter(Boolean).join(' ');

  const empty = ru
    ? (filter === 'image' ? 'Фото пока нет' : filter === 'video' ? 'Видео пока нет' : filter === 'voice' ? 'Голосовых сообщений пока нет' : 'Ссылок пока нет')
    : (filter === 'image' ? 'Hali rasm mavjud emas' : filter === 'video' ? 'Hali video mavjud emas' : filter === 'voice' ? 'Hali ovozli xabar mavjud emas' : 'Hali havola mavjud emas');

  return createPortal(
    <div
      className={`chat-media-overlay${opened || (sheetOpen && fadeClosing) ? ' is-open' : ''}${closing ? ' is-closing' : ''}${fadeClosing ? ' is-fade' : ''}${mobile ? '' : ' chat-media-overlay--desktop'}`}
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
        </header>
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
        <div className={`chat-media-body${groups.length ? '' : ' is-empty'}`}>
          {!groups.length ? (
            <p className="chat-media-empty">
              <EmptyIcon kind={filter} />
              <span>{empty}</span>
            </p>
          ) : groups.map((group) => (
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
              ) : filter === 'voice' ? (
                <div className="chat-media-voices">
                  {group.items.map((item) => (
                    <VoiceTicket
                      key={item.id}
                      item={item}
                      ru={ru}
                      username={username}
                      active={voicePlay === item.id}
                      onActive={() => setVoicePlay(item.id)}
                      voiceFetchUrl={voiceFetchUrl}
                    />
                  ))}
                </div>
              ) : (
                <div className="chat-media-grid">
                  {group.items.map((item) => {
                    const face = (
                      <>
                        <MediaFace item={item} onMiss={miss} />
                        {item.duration ? <span className="chat-media-time">{clockOf(item.duration)}</span> : null}
                      </>
                    );
                    if (item.kind === 'video') {
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`chat-media-tile is-${item.kind}`}
                          data-media-photo={item.id}
                          onPointerDown={(event) => {
                            pressRef.current = { x: event.clientX, y: event.clientY };
                          }}
                          onClick={(event) => {
                            const start = pressRef.current;
                            pressRef.current = null;
                            if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) return;
                            const faceNode = event.currentTarget.querySelector('img, video');
                            const box = faceNode?.getBoundingClientRect();
                            const origin = box && box.width > 2 && box.height > 2 ? {
                              left: box.left,
                              top: box.top,
                              width: box.width,
                              height: box.height,
                              tilt: 0,
                              radius: parseFloat(window.getComputedStyle(faceNode).borderRadius) || 12,
                            } : null;
                            const gallery = groups.flatMap((group) => group.items)
                              .filter((row) => row.kind === 'video');
                            onOpenVideoRef.current?.(item, origin, gallery);
                          }}
                        >
                          {face}
                        </button>
                      );
                    }
                    if (item.kind !== 'image') {
                      return (
                        <div key={item.id} className={`chat-media-tile is-${item.kind}`}>
                          {face}
                        </div>
                      );
                    }
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`chat-media-tile is-${item.kind}`}
                        data-media-photo={`${item.messageId}:${item.photoIndex}`}
                        onPointerDown={(event) => {
                          pressRef.current = { x: event.clientX, y: event.clientY };
                        }}
                        onClick={(event) => {
                          const start = pressRef.current;
                          pressRef.current = null;
                          if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) return;
                          const img = event.currentTarget.querySelector('img');
                          const box = img?.getBoundingClientRect();
                          const origin = box && box.width > 2 && box.height > 2 ? {
                            left: box.left,
                            top: box.top,
                            width: box.width,
                            height: box.height,
                            tilt: 0,
                            radius: parseFloat(window.getComputedStyle(img).borderRadius) || 12,
                            mediaKey: `${item.messageId}:${item.photoIndex}`,
                            mediaIndex: item.photoIndex,
                          } : null;
                          const gallery = groups.flatMap((group) => group.items)
                            .filter((row) => row.kind === 'image' && row.url)
                            .map((row) => ({
                              url: row.url,
                              messageId: row.messageId,
                              photoIndex: row.photoIndex,
                              sentAt: row.createdAt,
                              mine: row.mine === true,
                              remotePhotos: Array.isArray(row.remotePhotos) ? row.remotePhotos : [],
                            }));
                          onOpenPhotoRef.current?.(item.messageId, item.photoIndex, origin, item.url, gallery);
                        }}
                      >
                        {face}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          ))}
        </div>
      </section>
      {layer ? (
        <div className="chat-media-layer" onClick={(event) => event.stopPropagation()}>
          {layer}
        </div>
      ) : null}
    </div>,
    document.body
  );
};

export { collectMedia, MediaFace, clockOf };
export default ChatMediaModal;
