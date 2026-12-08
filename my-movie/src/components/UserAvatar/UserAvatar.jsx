import { useEffect, useRef, useState } from 'react';
import './UserAvatar.css';

const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 500;
const warmed = new Set();

const isHttpUrl = (value) =>
  typeof value === 'string' && /^https?:\/\//i.test(value.trim());

const withCacheBust = (url, nonce) => {
  try {
    const parsed = new URL(url);
    parsed.searchParams.set('v', String(nonce));
    return parsed.toString();
  } catch {
    const sep = url.includes('?') ? '&' : '?';
    return `${url}${sep}v=${nonce}`;
  }
};

export const warmAvatar = (src) => {
  const url = String(src || '').trim();
  if (!url || warmed.has(url)) return;
  warmed.add(url);
  const img = new Image();
  img.referrerPolicy = 'no-referrer';
  img.decoding = 'async';
  img.src = url;
};

export const warmAvatars = (urls) => {
  (Array.isArray(urls) ? urls : []).forEach(warmAvatar);
};

const UserAvatar = ({
  src,
  className,
  alt = '',
  fallback = null,
  referrerPolicy = 'no-referrer',
}) => {
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [bust, setBust] = useState(0);
  const retryTimerRef = useRef(0);

  useEffect(() => {
    setAttempt(0);
    setFailed(false);
    setBust(0);
    window.clearTimeout(retryTimerRef.current);
    if (src) warmAvatar(src);
  }, [src]);

  useEffect(
    () => () => {
      window.clearTimeout(retryTimerRef.current);
    },
    []
  );

  if (!src || failed) {
    return fallback;
  }

  const displaySrc = attempt > 0 && isHttpUrl(src) ? withCacheBust(src, bust) : src;

  return (
    <span className={`user-avatar${className ? ` ${className}` : ''}`}>
      {fallback ? <span className="user-avatar-hold">{fallback}</span> : null}
      <img
        key={`${src}:${attempt}`}
        src={displaySrc}
        alt={alt}
        className="user-avatar-img"
        referrerPolicy={referrerPolicy}
        decoding="sync"
        fetchPriority="high"
        onError={() => {
          if (!isHttpUrl(src) || attempt >= MAX_RETRIES) {
            setFailed(true);
            return;
          }
          window.clearTimeout(retryTimerRef.current);
          retryTimerRef.current = window.setTimeout(() => {
            setBust(Date.now());
            setAttempt((n) => n + 1);
          }, RETRY_DELAY_MS * (attempt + 1));
        }}
      />
    </span>
  );
};

export default UserAvatar;
