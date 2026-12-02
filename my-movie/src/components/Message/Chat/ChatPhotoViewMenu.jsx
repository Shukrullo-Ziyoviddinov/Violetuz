import { useEffect, useRef, useState } from 'react';
import './ChatPhotoViewMenu.css';

const RING = 2 * Math.PI * 15;

const extensionFor = (type, url = '') => {
  const value = String(type || '').toLowerCase();
  const path = String(url || '').toLowerCase();
  if (value.includes('webm') || path.includes('.webm')) return 'webm';
  if (value.includes('quicktime') || path.includes('.mov')) return 'mov';
  if (value.includes('mp4') || value.includes('video') || path.includes('.mp4')) return 'mp4';
  if (value.includes('png')) return 'png';
  if (value.includes('webp')) return 'webp';
  if (value.includes('gif')) return 'gif';
  return 'jpg';
};

const clickDownload = (href, name) => {
  const link = document.createElement('a');
  link.href = href;
  link.download = name;
  link.rel = 'noopener';
  link.target = '_blank';
  document.body.appendChild(link);
  link.click();
  link.remove();
};

const saveImage = async (url, onProgress, kind) => {
  const fallbackType = kind === 'video' ? 'video/mp4' : 'image/jpeg';
  if (String(url).startsWith('blob:') || String(url).startsWith('data:')) {
    onProgress(1);
    clickDownload(url, `violet-${Date.now()}.${extensionFor(fallbackType, url)}`);
    return;
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error('save failed');
  const type = response.headers.get('content-type') || fallbackType;
  const total = Number(response.headers.get('content-length')) || 0;
  let blob;
  if (response.body) {
    const reader = response.body.getReader();
    const chunks = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.length;
      onProgress(total ? Math.min(0.96, received / total) : Math.min(0.9, 0.15 + received / 800000));
    }
    blob = new Blob(chunks, { type });
  } else {
    blob = await response.blob();
    onProgress(0.96);
  }
  const fileUrl = URL.createObjectURL(blob);
  clickDownload(fileUrl, `violet-${Date.now()}.${extensionFor(type, url)}`);
  window.setTimeout(() => URL.revokeObjectURL(fileUrl), 60000);
};

const ChatPhotoViewMenu = ({ id, open, onClose, onMedia, onReply, onDelete, imageUrl, kind, lang }) => {
  const onCloseRef = useRef(onClose);
  const onMediaRef = useRef(onMedia);
  const onReplyRef = useRef(onReply);
  const onDeleteRef = useRef(onDelete);
  const busyRef = useRef(false);
  const [phase, setPhase] = useState('idle');
  const [progress, setProgress] = useState(0);
  const timersRef = useRef([]);
  onCloseRef.current = onClose;
  onMediaRef.current = onMedia;
  onReplyRef.current = onReply;
  onDeleteRef.current = onDelete;
  const ru = lang === 'ru';

  const later = (fn, ms) => {
    const timer = window.setTimeout(fn, ms);
    timersRef.current.push(timer);
    return timer;
  };

  useEffect(() => () => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onCloseRef.current?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const save = async () => {
    const url = String(imageUrl || '').trim();
    if (!url || busyRef.current) return;
    busyRef.current = true;
    setPhase('saving');
    setProgress(0.08);
    try {
      await saveImage(url, (value) => setProgress(value), kind);
      setProgress(1);
      later(() => setPhase('saved'), 220);
      later(() => {
        setPhase('idle');
        setProgress(0);
        busyRef.current = false;
      }, 980);
    } catch {
      setPhase('idle');
      setProgress(0);
      busyRef.current = false;
    }
  };

  return (
    <>
      {open ? (
        <div
          className="chat-photo-view-menu-shade"
          onClick={() => onCloseRef.current?.()}
        />
      ) : null}
      <div
        id={id}
        className={`chat-photo-view-menu-clip${open ? ' is-open' : ''}`}
        inert={open ? undefined : true}
        aria-hidden={open ? undefined : true}
      >
        <div className="chat-photo-view-menu" role="menu">
          <button
            type="button"
            role="menuitem"
            className="chat-photo-view-menu-item"
            onClick={save}
            disabled={phase !== 'idle'}
          >
            <span className={`chat-photo-view-save is-${phase}`} aria-hidden="true">
              <svg className="chat-photo-view-save-ring" viewBox="0 0 36 36">
                <circle className="is-track" cx="18" cy="18" r="15" />
                <circle
                  className="is-value"
                  cx="18"
                  cy="18"
                  r="15"
                  style={{ strokeDashoffset: RING * (1 - progress) }}
                />
              </svg>
              <svg className="chat-photo-view-save-glyph is-gallery" viewBox="0 0 24 24">
                <rect x="6" y="6" width="14" height="12" rx="2" />
                <path d="M3.5 9.5v8A2.5 2.5 0 0 0 6 20h11" />
                <circle cx="10" cy="10.2" r="1.1" />
                <path d="m6.4 16.2 3.2-2.8 2.2 1.8 2.4-2.1 3.4 3.1" />
              </svg>
              <svg className="chat-photo-view-save-glyph is-download" viewBox="0 0 24 24">
                <path d="M12 4.5v9" />
                <path d="m8.2 10.2 3.8 3.8 3.8-3.8" />
                <path d="M5 18.5h14" />
              </svg>
              <svg className="chat-photo-view-save-glyph is-check" viewBox="0 0 24 24">
                <path d="M6 12.4 10 16.2 18 8" />
              </svg>
            </span>
            <span className="chat-photo-view-menu-label">
              {ru ? 'Сохранить в галерею' : 'Galeriyaga saqlash'}
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="chat-photo-view-menu-item"
            onClick={() => onMediaRef.current?.()}
          >
            <span className="chat-photo-view-menu-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <rect x="3.5" y="5" width="17" height="14" rx="2" />
                <circle cx="8.5" cy="10" r="1.3" />
                <path d="m3.5 16 4.6-4 3.2 3 2.2-2 6 5" />
              </svg>
            </span>
            <span className="chat-photo-view-menu-label">
              {ru ? 'Медиа, ссылки и файлы' : 'Media, havola va fayllar'}
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="chat-photo-view-menu-item"
            onClick={() => onReplyRef.current?.()}
          >
            <span className="chat-photo-view-menu-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M9 14 4.5 9.5 9 5" />
                <path d="M4.8 9.5H14a5.5 5.5 0 0 1 5.5 5.5V19" />
              </svg>
            </span>
            <span className="chat-photo-view-menu-label">
              {ru ? 'Ответить' : 'Javob berish'}
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="chat-photo-view-menu-item is-danger"
            onClick={() => onDeleteRef.current?.()}
          >
            <span className="chat-photo-view-menu-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M4.5 7h15" />
                <path d="M9 7V5.2A1.2 1.2 0 0 1 10.2 4h3.6A1.2 1.2 0 0 1 15 5.2V7" />
                <path d="M7.2 7 8 19.2A1.2 1.2 0 0 0 9.2 20.2h5.6a1.2 1.2 0 0 0 1.2-1L16.8 7" />
                <path d="M10 10.5v6M14 10.5v6" />
              </svg>
            </span>
            <span className="chat-photo-view-menu-label">
              {ru ? 'Удалить' : 'O‘chirish'}
            </span>
          </button>
        </div>
      </div>
    </>
  );
};

export default ChatPhotoViewMenu;
