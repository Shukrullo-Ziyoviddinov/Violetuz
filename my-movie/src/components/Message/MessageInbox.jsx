import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { fetchChatInbox, hideChatThread, openChatStream, pinInboxThread } from '../../api/messagesApi';
import { clearThreadCache, prefetchChatThread } from './Chat/chatThreadCache';
import { unwatchPresence, watchPresence } from '../../api/presenceApi';
import { useModalHardwareBack } from '../../useModalHardwareBack';
import UserAvatar from '../UserAvatar/UserAvatar';
import MessageInboxSkeleton from './MessageInboxSkeleton';
import MessageInboxHoldModal from './MessageInboxHoldModal';
import ChatMuteModal from './Chat/ChatMuteModal';
import ChatDeleteMessageModal from './Chat/ChatDeleteMessageModal';
import './MessageInbox.css';

const HOLD_MS = 420;
const FLIP_MS = 380;

const sortInbox = (rows) => [...(Array.isArray(rows) ? rows : [])].sort((left, right) => {
  const pin = Number(Boolean(right.pinned)) - Number(Boolean(left.pinned));
  if (pin) return pin;
  return new Date(right.createdAt || 0) - new Date(left.createdAt || 0);
});

const FACE_COLORS = ['#7c3aed', '#0f766e', '#ea580c', '#db2777', '#64748b', '#2563eb'];

const colorFor = (id) => {
  const raw = String(id || '');
  let sum = 0;
  for (let i = 0; i < raw.length; i += 1) sum += raw.charCodeAt(i);
  return FACE_COLORS[sum % FACE_COLORS.length];
};

const initialsOf = (name, firstOnly = false) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (firstOnly) return parts[0][0].toUpperCase();
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const UZ_DAYS = ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'];

const formatWhen = (value, lang) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const start = (day) => new Date(day.getFullYear(), day.getMonth(), day.getDate());
  const diff = Math.round((start(new Date()) - start(date)) / 86400000);
  if (diff <= 0) {
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
  }
  if (diff === 1) return lang === 'ru' ? 'Вчера' : 'Kecha';
  if (diff < 7) {
    if (lang === 'ru') return date.toLocaleDateString('ru-RU', { weekday: 'short' });
    return UZ_DAYS[date.getDay()];
  }
  return date.toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'uz-UZ', { day: 'numeric', month: 'short' });
};

const peerIdsOf = (rows) => {
  const ids = [];
  const seen = new Set();
  for (const item of rows) {
    const id = String(item?.peer?.id || '').trim().toLowerCase();
    if (!/^[a-f0-9]{24}$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
};

const inboxSendCopy = (lang) => (lang === 'ru'
  ? { sending: 'Отправляется', failed: 'Не отправлено', delivered: 'Доставлено', read: 'Прочитано' }
  : { sending: 'Yuborilmoqda', failed: 'Yuborilmadi', delivered: 'Yetkazildi', read: 'O‘qildi' });

const inboxStatusOf = (item, lang) => {
  if (!item?.lastMine) return null;
  const copy = inboxSendCopy(lang);
  const status = String(item.lastStatus || '');
  if (status === 'sending') return { text: copy.sending, kind: 'send' };
  if (status === 'failed') return { text: copy.failed, kind: 'fail' };
  if (item.readAt) return { text: copy.read, kind: 'read' };
  return { text: copy.delivered, kind: 'sent' };
};

const previewOf = (item) => {
  if (item?.sticker) return 'Stiker';
  if (item?.gif) return 'GIF';
  if (item?.contentShare?.title) {
    const title = item.contentShare.title;
    const name = typeof title === 'string' ? title : (title.uz || title.ru);
    if (name) return String(name);
  }
  if (item?.text) return String(item.text);
  if (item?.voice?.duration) return 'Ovozli xabar';
  if (item?.photos?.length) return 'Rasm';
  if (item?.clips?.length) return 'Video';
  if (item?.video?.url) return 'Video xabar';
  return '';
};

const applyLiveInbox = (rows, item, meId) => {
  const list = Array.isArray(rows) ? rows : [];
  const sender = String(item?.senderId || '').trim().toLowerCase();
  const recipient = String(item?.recipientId || '').trim().toLowerCase();
  const me = String(meId || '').trim().toLowerCase();
  const peerId = sender && sender === me ? recipient : sender;
  const convId = String(item?.conversationId || '');
  if (!peerId && !convId) return { rows: list, hit: false };
  const index = list.findIndex((row) => {
    const id = String(row?.peer?.id || '').trim().toLowerCase();
    return (peerId && id === peerId) || (convId && String(row.id) === convId);
  });
  if (index < 0) return { rows: list, hit: false };
  const row = list[index];
  const fromPeer = Boolean(me) && Boolean(sender) && sender !== me;
  const next = {
    ...row,
    text: previewOf(item) || row.text,
    createdAt: item.createdAt || row.createdAt,
    unread: fromPeer ? (Number(row.unread) || 0) + 1 : Number(row.unread) || 0,
    lastMine: Boolean(me) && sender === me,
    readAt: fromPeer ? null : (item.readAt || null),
    lastStatus: String(item.status || ''),
  };
  return {
    rows: sortInbox(list.map((entry, i) => (i === index ? next : entry))),
    hit: true,
  };
};

let inboxCacheKey = '';
let inboxCacheItems = [];

const cacheKeyOf = (userId) => String(userId || '').trim().toLowerCase();

const rememberInbox = (userId, rows) => {
  inboxCacheKey = cacheKeyOf(userId);
  inboxCacheItems = Array.isArray(rows) ? rows : [];
};

const MessageInbox = () => {
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const { isLoggedIn, authReady, profile } = useAuth();
  const meId = String(profile?.id || '').trim().toLowerCase();
  const lang = String(i18n.language || '').startsWith('ru') ? 'ru' : 'uz';
  const [items, setItems] = useState(() => (
    meId && inboxCacheKey === meId ? inboxCacheItems : []
  ));
  const [loading, setLoading] = useState(() => (
    Boolean(isLoggedIn) && !(meId && inboxCacheKey === meId)
  ));
  const [onlineIds, setOnlineIds] = useState({});
  const [typingIds, setTypingIds] = useState({});
  const [hold, setHold] = useState(null);
  const [mutePeer, setMutePeer] = useState(null);
  const [muteClosing, setMuteClosing] = useState(false);
  const [deletePeer, setDeletePeer] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const skipClickRef = useRef(false);
  const listRef = useRef(null);
  const flipRef = useRef(null);

  const { releaseAll: releaseMute } = useModalHardwareBack({
    historyKey: 'violetInboxMute',
    isOpen: Boolean(mutePeer),
    onCloseFromHardware: () => setMuteClosing(true),
  });

  const { releaseAll: releaseDelete, abandonHistory: abandonDelete } = useModalHardwareBack({
    historyKey: 'violetInboxDeleteThread',
    isOpen: Boolean(deletePeer),
    onCloseFromHardware: () => {
      if (deleteBusy) return;
      setDeletePeer(null);
    },
  });
  const loadToken = useRef(0);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const peerKey = peerIdsOf(items).join(',');

  const beginHold = (event, item) => {
    if (event.button != null && event.button !== 0) return;
    const node = event.currentTarget;
    const startX = event.clientX;
    const startY = event.clientY;
    const timer = window.setTimeout(() => {
      if (!node.isConnected) return;
      try {
        navigator.vibrate?.(18);
      } catch (_err) {
        // Qurilma tebranishni qo‘llamasa modal baribir ochiladi.
      }
      skipClickRef.current = true;
      setHold(item);
    }, HOLD_MS);
    const move = (ev) => {
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) <= 10) return;
      window.clearTimeout(timer);
      end();
    };
    const end = () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  const pickHold = (action) => {
    const item = hold;
    setHold(null);
    if (!item) return;
    if (action === 'pin') {
      const peerId = String(item.peer?.id || '').trim();
      if (!peerId) return;
      const nextPinned = item.pinned !== true;
      captureFlip();
      setItems((current) => {
        const next = sortInbox(current.map((row) => (
          String(row.id) === String(item.id) ? { ...row, pinned: nextPinned } : row
        )));
        rememberInbox(meId, next);
        return next;
      });
      pinInboxThread(peerId, nextPinned).catch(() => load());
      return;
    }
    if (action === 'notify') {
      setMuteClosing(false);
      setMutePeer(item);
      return;
    }
    if (action === 'delete') setDeletePeer(item);
  };

  const captureFlip = () => {
    const map = new Map();
    listRef.current?.querySelectorAll('[data-inbox-id]').forEach((node) => {
      node.getAnimations?.().forEach((run) => run.cancel());
      node.style.zIndex = '';
      map.set(node.getAttribute('data-inbox-id'), node.getBoundingClientRect());
    });
    flipRef.current = map;
  };

  const confirmInboxDelete = (forPeer) => {
    const id = String(deletePeer?.peer?.id || '').trim();
    if (!id || deleteBusy) return;
    setDeleteBusy(true);
    hideChatThread(id, forPeer === true)
      .then(() => {
        const gone = String(deletePeer?.id || '');
        setItems((current) => {
          const next = current.filter((row) => String(row.id) !== gone && String(row.peer?.id || '') !== id);
          rememberInbox(meId, next);
          return next;
        });
        abandonDelete();
        setDeletePeer(null);
      })
      .catch(() => {})
      .finally(() => setDeleteBusy(false));
  };

  const load = useCallback(() => {
    const token = ++loadToken.current;
    if (!isLoggedIn) {
      rememberInbox('', []);
      setLoading(false);
      setItems([]);
      return Promise.resolve();
    }
    if (!itemsRef.current.length) setLoading(true);
    return fetchChatInbox()
      .then((data) => {
        if (token !== loadToken.current) return;
        const next = sortInbox(Array.isArray(data?.items) ? data.items : []);
        rememberInbox(meId, next);
        captureFlip();
        setItems(next);
      })
      .catch(() => {})
      .finally(() => {
        if (token !== loadToken.current) return;
        setLoading(false);
      });
  }, [isLoggedIn, meId]);

  useEffect(() => {
    if (!isLoggedIn) {
      clearThreadCache();
      setLoading(false);
      setItems([]);
      return;
    }
    if (!meId) {
      setLoading(false);
      setItems([]);
      return;
    }
    if (inboxCacheKey === meId) {
      setItems(inboxCacheItems);
      setLoading(false);
      return;
    }
    setItems([]);
  }, [isLoggedIn, meId]);

  useEffect(() => {
    if (!authReady) return undefined;
    load();
    if (!isLoggedIn) return undefined;
    const timers = new Map();
    const stopTyping = (id) => {
      const timer = timers.get(id);
      if (timer) window.clearTimeout(timer);
      timers.delete(id);
      setTypingIds((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
    };
    const close = openChatStream({
      onItem: (item) => {
        const sender = String(item?.senderId || '').trim().toLowerCase();
        if (sender) stopTyping(sender);
        const patched = applyLiveInbox(itemsRef.current, item, meId);
        if (!patched.hit) {
          load();
          return;
        }
        loadToken.current += 1;
        rememberInbox(meId, patched.rows);
        captureFlip();
        setItems(patched.rows);
      },
      onTyping: (item) => {
        const id = String(item?.userId || '').trim().toLowerCase();
        if (!/^[a-f0-9]{24}$/.test(id)) return;
        if (!item.typing) {
          stopTyping(id);
          return;
        }
        const existing = timers.get(id);
        if (existing) window.clearTimeout(existing);
        setTypingIds((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
        timers.set(id, window.setTimeout(() => stopTyping(id), 2500));
      },
      onReconnect: () => {
        load();
      },
      onThreadGone: (item) => {
        const peerId = String(item?.peerId || '').trim().toLowerCase();
        if (!peerId) {
          load();
          return;
        }
        setItems((current) => {
          const next = current.filter((row) => String(row.peer?.id || '').trim().toLowerCase() !== peerId);
          rememberInbox(meId, next);
          return next;
        });
      },
      onBlock: () => {
        load();
      },
      onRead: (item) => {
        const reader = String(item?.userId || '').trim().toLowerCase();
        const readAt = item?.readAt || null;
        if (!reader || !readAt) return;
        setItems((current) => {
          let hit = false;
          const next = current.map((row) => {
            const id = String(row?.peer?.id || '').trim().toLowerCase();
            if (id !== reader || !row.lastMine) return row;
            hit = true;
            return { ...row, readAt, lastStatus: '' };
          });
          if (!hit) return current;
          rememberInbox(meId, next);
          return next;
        });
      },
    });
    return () => {
      close();
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [authReady, isLoggedIn, load, meId]);

  useLayoutEffect(() => {
    const prev = flipRef.current;
    flipRef.current = null;
    if (!prev || !prev.size) return undefined;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    listRef.current?.querySelectorAll('[data-inbox-id]').forEach((node) => {
      const first = prev.get(node.getAttribute('data-inbox-id'));
      if (!first) return;
      const last = node.getBoundingClientRect();
      const dy = first.top - last.top;
      if (Math.abs(dy) < 1) return;
      if (reduced) return;
      if (typeof node.animate !== 'function') return;
      node.style.zIndex = '2';
      const run = node.animate(
        [{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }],
        { duration: FLIP_MS, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
      if (!run?.finished) {
        node.style.zIndex = '';
        return;
      }
      run.finished.then(() => {
        run.cancel();
        node.style.zIndex = '';
      }).catch(() => {
        node.style.zIndex = '';
      });
    });
    return undefined;
  }, [items]);

  useEffect(() => {
    if (!authReady || !isLoggedIn || !peerKey) {
      setOnlineIds({});
      return undefined;
    }
    const ids = peerKey.split(',');
    let cancelled = false;
    ids.forEach((id) => {
      watchPresence(id)
        .then((online) => {
          if (cancelled) return;
          setOnlineIds((prev) => ({ ...prev, [id]: online === true }));
        })
        .catch(() => {
          if (cancelled) return;
          setOnlineIds((prev) => ({ ...prev, [id]: false }));
        });
    });
    const onPresence = (event) => {
      const id = String(event.detail?.userId || '').trim().toLowerCase();
      if (!ids.includes(id)) return;
      setOnlineIds((prev) => ({ ...prev, [id]: event.detail?.online === true }));
    };
    window.addEventListener('violet-presence', onPresence);
    return () => {
      cancelled = true;
      window.removeEventListener('violet-presence', onPresence);
      ids.forEach((id) => {
        unwatchPresence(id).catch(() => {});
      });
    };
  }, [authReady, isLoggedIn, peerKey]);

  const hasModal = Boolean(hold || mutePeer || deletePeer);
  const showSkeleton = Boolean(isLoggedIn && loading && items.length === 0);
  if (!isLoggedIn) return null;
  if (items.length === 0 && !hasModal && !showSkeleton) return null;

  return (
    <>
            {showSkeleton ? <MessageInboxSkeleton /> : null}
            {items.length ? (
            <ul className="message-inbox" ref={listRef}>
      {items.map((item) => {
        const name = item.peer?.name || '';
        const unread = Number(item.unread) || 0;
        const peerId = String(item.peer?.id || '').trim().toLowerCase();
        const typing = typingIds[peerId] === true;
        const typingLabel = lang === 'ru' ? 'Печатает...' : 'Yozmoqda...';
        const sendStatus = typing ? null : inboxStatusOf(item, lang);
        return (
          <li key={item.id}>
            <button
              type="button"
              data-inbox-id={item.id}
              className={`message-inbox-card${hold?.id === item.id ? ' is-held' : ''}${item.pinned ? ' is-pinned' : ''}`}
              onContextMenu={(event) => event.preventDefault()}
              onPointerDown={(event) => {
                beginHold(event, item);
                if (event.button === 0 && event.pointerType === 'mouse' && item.peer?.id) {
                  prefetchChatThread(item.peer.id, meId);
                }
              }}
              onClick={() => {
                if (skipClickRef.current) {
                  skipClickRef.current = false;
                  return;
                }
                if (!item.peer?.id) return;
                prefetchChatThread(item.peer.id, meId);
                navigate(`/chats/${encodeURIComponent(item.peer.id)}`, { state: { peer: item.peer } });
              }}
            >
              <span className={`message-inbox-avatar${item.peer?.hideAvatar ? ' is-blocked-face' : ''}`} style={{ background: colorFor(item.peer?.id) }}>
                <UserAvatar
                  src={item.peer?.hideAvatar ? '' : item.peer?.avatar}
                  className="message-inbox-avatar-img"
                  fallback={<span>{initialsOf(name, item.peer?.hideAvatar === true)}</span>}
                />
                {unread > 0 ? (
                  <span className="message-inbox-badge">{unread > 99 ? '99+' : unread}</span>
                ) : null}
                {item.peer?.hideAvatar ? (
                  <span className="chat-header-dot is-blocked" />
                ) : onlineIds[peerId] ? (
                  <span className="chat-header-dot" />
                ) : null}
              </span>
              <span className="message-inbox-copy">
                <span className="message-inbox-line">
                  <span className="message-inbox-name">{name}</span>
                  <span className="message-inbox-meta">
                    {item.pinned ? (
                      <span className="message-inbox-pin" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                          <path d="M9 4.2h6l-.8 5.2 2.6 2.4H7.2L9.8 9.4 9 4.2Z" strokeLinejoin="round" />
                          <path d="M12 11.8V20" strokeLinecap="round" />
                        </svg>
                      </span>
                    ) : null}
                    <span className="message-inbox-time">{formatWhen(item.createdAt, lang)}</span>
                  </span>
                </span>
                <span className="message-inbox-line">
                  {typing ? (
                    <span className="message-inbox-typing">{typingLabel}</span>
                  ) : (
                    <span className="message-inbox-text">{item.text}</span>
                  )}
                  {sendStatus ? (
                    <span className={`message-inbox-status is-${sendStatus.kind}`}>{sendStatus.text}</span>
                  ) : null}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
            ) : null}
    {hold ? (
      <MessageInboxHoldModal
        lang={lang}
        peer={hold.peer}
        pinned={hold.pinned === true}
        onClose={() => setHold(null)}
        onSelect={pickHold}
      />
    ) : null}
    {mutePeer ? (
      <ChatMuteModal
        lang={lang}
        peerName={mutePeer.peer?.name || ''}
        closing={muteClosing}
        onClose={releaseMute}
        onExited={() => {
          setMuteClosing(false);
          setMutePeer(null);
        }}
      />
    ) : null}
    {deletePeer ? (
      <ChatDeleteMessageModal
        peerName={deletePeer.peer?.name}
        lang={lang}
        busy={deleteBusy}
        title={lang === 'ru' ? 'Удалить чат' : 'Chatni o‘chirish'}
        question={lang === 'ru' ? 'Вы действительно хотите удалить чат?' : 'Haqiqatdan ham chatni o‘chirmoqchimisiz?'}
        onClose={() => {
          if (deleteBusy) return;
          releaseDelete();
          setDeletePeer(null);
        }}
        onConfirm={confirmInboxDelete}
      />
    ) : null}
    </>
  );
};

export default MessageInbox;
