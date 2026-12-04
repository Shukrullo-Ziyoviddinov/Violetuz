import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './ChatLinkCard.css';

const ChatLinkCard = ({ link, onOpenImage }) => {
  const navigate = useNavigate();
  const [miss, setMiss] = useState(false);
  const url = String(link?.url || '').trim();
  if (!url) return null;
  const kind = link.kind === 'image' || link.kind === 'app' ? link.kind : 'link';
  const title = String(link.title || '').trim();
  const site = String(link.site || '').trim();
  const image = !miss ? String(link.image || (kind === 'image' ? url : '')).trim() : '';
  const path = String(link.path || '').trim();
  const label = title || site || url;

  const open = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (kind === 'image') {
      const box = event.currentTarget.querySelector('img')?.getBoundingClientRect();
      const origin = box && box.width > 2 && box.height > 2 ? {
        left: box.left,
        top: box.top,
        width: box.width,
        height: box.height,
        tilt: 0,
        radius: 12,
      } : null;
      onOpenImage?.(url, origin);
      return;
    }
    if (kind === 'app' && path.startsWith('/')) {
      navigate(path);
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <a
      className={`chat-link-card is-${kind}${image ? ' has-image' : ''}`}
      href={kind === 'app' && path ? path : url}
      rel="noopener noreferrer"
      target={kind === 'app' ? undefined : '_blank'}
      onClick={open}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {image ? (
        <span className="chat-link-card-shot">
          <img src={image} alt="" draggable={false} onError={() => setMiss(true)} />
        </span>
      ) : null}
      <span className="chat-link-card-copy">
        {site ? <span className="chat-link-card-site">{site}</span> : null}
        <strong>{label}</strong>
      </span>
    </a>
  );
};

export default ChatLinkCard;
