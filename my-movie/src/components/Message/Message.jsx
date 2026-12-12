import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { forgetMyGroupsCache } from '../../api/groupsApi';
import { fetchMessageSelf, fetchMyChatBackground } from '../../api/messagesApi';
import { warmWallpaper } from './Chat/chatWallpaper';
import { setChatGifCdn } from './Chat/chatGifs';
import { setChatStickerCdn } from './Chat/chatStickers';
import MessageFilter, { MESSAGE_FILTERS } from './MessageFilter';
import MessageCarousel from './MessageCarousel';
import MessageInbox from './MessageInbox';
import MessageFollowList from './MessageFollowList';
import MessageGroupList from './MessageGroupList';
import MessageSearch from './MessageSearch';
import MessageActionsModal from './MessageActionsModal';
import RomLiveUser from './RomLiveUser';
import {
  getNotificationUnread,
  NOTIFICATIONS_UNREAD_EVENT,
  requestOpenNotifications,
} from '../../notificationModalBridge';
import './Message.css';

const FILTER_IDS = new Set(MESSAGE_FILTERS.map((item) => item.id));
const FILTER_KEY = 'violetMessageFilter';

const readMessageFilter = () => {
  try {
    const id = String(sessionStorage.getItem(FILTER_KEY) || '').trim();
    if (FILTER_IDS.has(id)) return id;
  } catch {
    /* sessionStorage yo‘q */
  }
  return 'chats';
};

const writeMessageFilter = (id) => {
  if (!FILTER_IDS.has(id)) return;
  try {
    sessionStorage.setItem(FILTER_KEY, id);
  } catch {
    /* sessionStorage yo‘q */
  }
};

const selfCardOf = (profile) => {
  const id = String(profile?.id || '').trim();
  const name = String(profile?.name || '').trim();
  if (!id || !name) return null;
  return {
    id,
    name,
    username: String(profile.username || '').trim(),
    avatar: String(profile.avatar || '').trim(),
  };
};

const Message = () => {
  const { t, i18n } = useTranslation();
  const { isLoggedIn, authReady, profile } = useAuth();
  const [filter, setFilterState] = useState(readMessageFilter);
  const filterRef = useRef(null);
  const setFilter = useCallback((id) => {
    const next = FILTER_IDS.has(id) ? id : 'chats';
    writeMessageFilter(next);
    setFilterState(next);
  }, []);
  const filterIndex = Math.max(0, MESSAGE_FILTERS.findIndex((item) => item.id === filter));
  const onCarouselDrag = useCallback((shift, dragging) => {
    filterRef.current?.setDrag(shift, dragging);
  }, []);
  const onCarouselIndex = useCallback((at) => {
    const id = MESSAGE_FILTERS[at]?.id;
    if (id) setFilter(id);
  }, [setFilter]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [groupsTick, setGroupsTick] = useState(0);
  const [self, setSelf] = useState(() => (isLoggedIn ? selfCardOf(profile) : null));
  const [unread, setUnread] = useState(getNotificationUnread);
  const badge = unread > 99 ? '99+' : String(unread);
  const bellLabel = t('navbar.notifications', 'Bildirishnomalar');

  useEffect(() => {
    const onUnread = (event) => setUnread(Number(event.detail) || 0);
    window.addEventListener(NOTIFICATIONS_UNREAD_EVENT, onUnread);
    return () => window.removeEventListener(NOTIFICATIONS_UNREAD_EVENT, onUnread);
  }, []);

  useEffect(() => {
    const onLive = (event) => {
      if (event.detail?.type !== 'members' && event.detail?.type !== 'deleted') return;
      forgetMyGroupsCache();
      setGroupsTick((n) => n + 1);
    };
    window.addEventListener('violet-group-live', onLive);
    return () => window.removeEventListener('violet-group-live', onLive);
  }, []);

  useEffect(() => {
    if (!authReady || !isLoggedIn) return undefined;
    let cancelled = false;
    fetchMyChatBackground()
      .then((choice) => {
        if (!cancelled) warmWallpaper(choice?.image);
      })
      .catch(() => {
        if (!cancelled) warmWallpaper();
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, isLoggedIn]);

  useEffect(() => {
    if (!authReady || !isLoggedIn) {
      setSelf(null);
      return undefined;
    }
    const fromProfile = selfCardOf(profile);
    if (fromProfile) setSelf(fromProfile);
    let cancelled = false;
    fetchMessageSelf()
      .then((card) => {
        if (cancelled) return;
        setChatGifCdn(card?.cdn);
        setChatStickerCdn(card?.cdn);
        if (card?.id && card?.name) setSelf(card);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [authReady, isLoggedIn, profile?.id, profile?.name, profile?.avatar, profile?.username]);

  return (
    <section className="message" aria-labelledby="message-page-title">
      <header className="message-bar">
        <h1 id="message-page-title" className="message-title">
          {t('navbar.messages', 'Xabarlar')}
        </h1>
        <div className="message-actions">
          <button
            type="button"
            className="message-icon-btn"
            aria-label={t('navbar.search', 'Qidirish')}
            onClick={() => setSearchOpen(true)}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
            </svg>
          </button>
          <button
            type="button"
            className="message-icon-btn"
            aria-label={String(i18n.language || '').startsWith('ru') ? 'Действия' : 'Amallar'}
            onClick={() => setActionsOpen(true)}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M12 5v14M5 12h14" strokeLinecap="round" />
            </svg>
          </button>
          <button
            type="button"
            className="message-icon-btn message-bell-btn"
            aria-label={unread > 0 ? `${bellLabel}, ${badge}` : bellLabel}
            onClick={requestOpenNotifications}
          >
            <i className="fa-solid fa-bell" aria-hidden="true" />
            {unread > 0 ? <span className="notifications-badge">{badge}</span> : null}
          </button>
        </div>
      </header>
      <RomLiveUser self={self} />
      <div className="message-board">
        <MessageFilter ref={filterRef} active={filter} onChange={setFilter} />
        <MessageCarousel
          index={filterIndex}
          count={MESSAGE_FILTERS.length}
          onIndexChange={onCarouselIndex}
          onDrag={onCarouselDrag}
        >
          <MessageInbox />
          <MessageGroupList refresh={groupsTick} />
          <MessageFollowList type="channel" />
          <MessageFollowList type="artist" />
          <MessageFollowList type="actor" />
        </MessageCarousel>
      </div>
      {searchOpen ? <MessageSearch onClose={() => setSearchOpen(false)} /> : null}
      {actionsOpen ? (
        <MessageActionsModal
          onClose={() => setActionsOpen(false)}
          onCreated={() => {
            setGroupsTick((n) => n + 1);
            setFilter('groups');
          }}
        />
      ) : null}
    </section>
  );
};

export default Message;
