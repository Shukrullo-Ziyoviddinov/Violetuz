import React, { useEffect, useRef, useState } from 'react';
import lottie from 'lottie-web/build/player/lottie_svg';
import SkeletonLoader from '../../SkeletonLoader/SkeletonLoader';
import { stickerId, stickerUrls } from './chatStickers';
import './ChatTgs.css';

const dataCache = new Map();

const unzipGzip = async (buffer) => {
  if (typeof DecompressionStream !== 'function') throw new Error('tgs');
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(await new Response(stream).text());
};

const loadTgs = async (file) => {
  const id = stickerId(file);
  if (!id) throw new Error('tgs');
  if (dataCache.has(id)) return dataCache.get(id);
  let lastError = new Error('tgs');
  for (const href of stickerUrls(id)) {
    try {
      const res = await fetch(href, { cache: 'force-cache' });
      if (!res.ok) throw new Error('tgs');
      const data = await unzipGzip(await res.arrayBuffer());
      dataCache.set(id, data);
      return data;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
};

const ChatTgs = ({ file, className = '', label = '', root = null, armed = true }) => {
  const hostRef = useRef(null);
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);
  const safe = stickerId(file);

  useEffect(() => {
    const node = hostRef.current;
    if (!node || !armed) return undefined;
    if (typeof IntersectionObserver !== 'function') {
      setVisible(true);
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting);
    }, { root: root || null, rootMargin: '48px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [armed, root]);

  useEffect(() => {
    const node = hostRef.current;
    if (!armed || !node || !visible || !safe) return undefined;
    let gone = false;
    let anim = null;
    setReady(false);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    loadTgs(safe).then((data) => {
      if (gone || !hostRef.current) return;
      anim = lottie.loadAnimation({
        container: hostRef.current,
        renderer: 'svg',
        loop: !reduced,
        autoplay: !reduced,
        animationData: data,
        rendererSettings: { preserveAspectRatio: 'xMidYMid meet' },
      });
      const mark = () => {
        if (!gone) setReady(true);
      };
      anim.addEventListener('DOMLoaded', mark);
      anim.addEventListener('data_failed', mark);
      if (reduced) anim.addEventListener('DOMLoaded', () => anim.goToAndStop(0, true));
    }).catch(() => {
      if (!gone) setReady(true);
    });
    return () => {
      gone = true;
      if (anim) anim.destroy();
      setReady(false);
    };
  }, [armed, safe, visible]);

  return (
    <span className={`chat-tgs ${className}`.trim()} role="img" aria-label={label || undefined}>
      {visible && !ready ? <SkeletonLoader variant="block" className="chat-tgs-skeleton" /> : null}
      <span ref={hostRef} className="chat-tgs-host" />
    </span>
  );
};

export default ChatTgs;
