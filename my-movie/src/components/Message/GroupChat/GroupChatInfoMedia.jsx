import React, { useMemo, useRef, useState } from 'react';
import { collectMedia, MediaFace, clockOf } from '../Chat/ChatMediaModal';
import '../Chat/ChatMediaModal.css';
import './GroupChatInfoMedia.css';

const monthKey = (date) => `${date.getFullYear()}-${date.getMonth()}`;

const monthLabel = (date, ru) => date
  .toLocaleDateString(ru ? 'ru-RU' : 'uz-UZ', { month: 'long', year: 'numeric' })
  .toLocaleUpperCase(ru ? 'ru-RU' : 'uz-UZ');

const originOf = (node) => {
  const box = node?.getBoundingClientRect();
  if (!box || box.width <= 2 || box.height <= 2) return null;
  return {
    left: box.left,
    top: box.top,
    width: box.width,
    height: box.height,
    tilt: 0,
    radius: parseFloat(window.getComputedStyle(node).borderRadius) || 12,
  };
};

const GroupChatInfoMedia = ({ lang, kind, messages, selfId, onOpenPhoto, onOpenVideo }) => {
  const ru = lang === 'ru';
  const pressRef = useRef(null);
  const [missed, setMissed] = useState(() => new Set());
  const items = useMemo(
    () => collectMedia(messages, selfId).filter((item) => item.kind === kind && !missed.has(item.id)),
    [kind, messages, missed, selfId]
  );
  const groups = useMemo(() => {
    const order = [];
    const map = new Map();
    items.forEach((item) => {
      const key = monthKey(item.createdAt);
      if (!map.has(key)) {
        map.set(key, { key, label: monthLabel(item.createdAt, ru), items: [] });
        order.push(key);
      }
      map.get(key).items.push(item);
    });
    return order.map((key) => map.get(key));
  }, [items, ru]);

  const miss = (id) => {
    if (!id) return;
    setMissed((current) => {
      if (current.has(id)) return current;
      const next = new Set(current);
      next.add(id);
      return next;
    });
  };

  const empty = ru
    ? (kind === 'image' ? 'Фото пока нет' : kind === 'link' ? 'Ссылок пока нет' : 'Видео пока нет')
    : (kind === 'image' ? 'Hali rasm mavjud emas' : kind === 'link' ? 'Hali havola mavjud emas' : 'Hali video mavjud emas');

  if (!groups.length) {
    return (
      <div className="group-chat-info-media is-empty">
        <p className="chat-media-empty">
          <span>{empty}</span>
        </p>
      </div>
    );
  }

  return (
    <div className="group-chat-info-media">
      {groups.map((group) => (
        <section key={group.key} className="chat-media-group">
          <h3>{group.label}</h3>
          {kind === 'link' ? (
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
                      const origin = originOf(event.currentTarget.querySelector('img, video'));
                      const gallery = groups.flatMap((entry) => entry.items).filter((row) => row.kind === 'video');
                      onOpenVideo?.(item, origin, gallery);
                    }}
                  >
                    {face}
                  </button>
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
                    const origin = originOf(img);
                    const gallery = groups.flatMap((entry) => entry.items)
                      .filter((row) => row.kind === 'image' && row.url)
                      .map((row) => ({
                        url: row.url,
                        messageId: row.messageId,
                        photoIndex: row.photoIndex,
                        sentAt: row.createdAt,
                        mine: row.mine === true,
                        remotePhotos: Array.isArray(row.remotePhotos) ? row.remotePhotos : [],
                      }));
                    onOpenPhoto?.(
                      item.messageId,
                      item.photoIndex,
                      origin ? {
                        ...origin,
                        mediaKey: `${item.messageId}:${item.photoIndex}`,
                        mediaIndex: item.photoIndex,
                      } : null,
                      item.url,
                      gallery
                    );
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
  );
};

export default GroupChatInfoMedia;
