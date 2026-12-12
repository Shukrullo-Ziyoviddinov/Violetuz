import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useModalHardwareBack } from '../../useModalHardwareBack';
import {
  searchMessagePeople,
  fetchMessageSearchHistory,
  saveMessageSearchHistory,
  removeMessageSearchHistory,
  clearMessageSearchHistory,
} from '../../api/messagesApi';
import MessageSearchCard from './MessageSearchCard';
import MessageSearchClearModal from './MessageSearchClearModal';
import GroupChatBlockedNoticeModal from './GroupChat/GroupChatBlockedNoticeModal';
import SemicircleLoader from '../SemicircleLoader/SemicircleLoader';
import { assertGroupVisit, isGroupBlockedError } from '../../api/groupsApi';
import './MessageSearch.css';

const MOBILE_QUERY = '(max-width: 768px)';
const OPEN_MS = 20;
const DESKTOP_CLOSE_MS = 280;
const MOBILE_CLOSE_MS = 320;

const kindOf = (item) => String(item?.kind || '').trim().toLowerCase();

const pathOf = (item) => {
  const id = String(item?.id || '').trim();
  if (!id) return '';
  const kind = kindOf(item);
  if (kind === 'user') return `/user/${encodeURIComponent(id)}`;
  if (kind === 'channel') return `/channel/${encodeURIComponent(id)}`;
  if (kind === 'actor') return `/actor/${encodeURIComponent(id)}`;
  if (kind === 'artist') return `/music/artist/${encodeURIComponent(id)}`;
  if (kind === 'group') return `/groups/${encodeURIComponent(id)}`;
  return '';
};

const LupaIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
  </svg>
);

const MessageSearch = ({ onClose }) => {
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const ru = String(i18n.language || '').startsWith('ru');
  const placeholder = ru ? 'Поиск каналов, групп и людей' : 'Kanal, guruh va odamlarni qidirish';
  const inputRef = useRef(null);
  const closingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const mobileRef = useRef(
    typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches
  );
  const [mobile, setMobile] = useState(mobileRef.current);
  const [ready, setReady] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState([]);
  const [history, setHistory] = useState([]);
  const [historyReady, setHistoryReady] = useState(false);
  const [searching, setSearching] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [clearBusy, setClearBusy] = useState(false);
  const [blockedNotice, setBlockedNotice] = useState(false);
  const visitLock = useRef(false);
  const searchToken = useRef(0);
  onCloseRef.current = onClose;
  mobileRef.current = mobile;
  const clearOpenRef = useRef(false);
  clearOpenRef.current = clearOpen;

  const finishClose = () => {
    closingRef.current = false;
    onCloseRef.current?.();
  };

  const beginClose = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    setExiting(true);
  };

  const { releaseHistory, abandonHistory } = useModalHardwareBack({
    historyKey: 'violetMessageSearch',
    isOpen: true,
    onCloseFromHardware: () => {
      if (clearOpenRef.current) return;
      beginClose();
    },
  });

  const requestClose = () => {
    if (closingRef.current || clearOpenRef.current) return;
    beginClose();
    releaseHistory();
  };

  const openItem = async (item) => {
    const path = pathOf(item);
    if (!path || visitLock.current) return;
    if (kindOf(item) === 'group') {
      visitLock.current = true;
      try {
        await assertGroupVisit(item.id);
      } catch (err) {
        visitLock.current = false;
        if (isGroupBlockedError(err)) {
          setBlockedNotice(true);
          return;
        }
      }
      visitLock.current = false;
    }
    saveMessageSearchHistory(item).catch(() => {});
    const groupId = String(item?.id || '').trim();
    navigate(
      path,
      kindOf(item) === 'group' && groupId
        ? {
            state: {
              group: {
                id: groupId,
                name: String(item?.name || '').trim(),
                username: String(item?.username || '').trim(),
                avatar: String(item?.avatar || '').trim(),
              },
            },
          }
        : undefined
    );
    abandonHistory();
    onCloseRef.current?.();
  };

  const dropHistory = (item) => {
    const kind = String(item?.kind || '');
    const id = String(item?.id || '');
    setHistory((current) => current.filter((row) => String(row.kind) !== kind || String(row.id) !== id));
    removeMessageSearchHistory(item).catch(() => {
      fetchMessageSearchHistory()
        .then((data) => setHistory(Array.isArray(data?.items) ? data.items : []))
        .catch(() => {});
    });
  };

  const confirmClear = () => {
    if (clearBusy) return;
    setClearBusy(true);
    clearMessageSearchHistory()
      .then(() => {
        setHistory([]);
        setClearOpen(false);
      })
      .catch(() => {})
      .finally(() => setClearBusy(false));
  };

  useEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY);
    const sync = () => {
      const next = media.matches;
      mobileRef.current = next;
      setMobile(next);
    };
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => setReady(true), OPEN_MS);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!exiting) return undefined;
    const ms = mobileRef.current ? MOBILE_CLOSE_MS : DESKTOP_CLOSE_MS;
    const id = window.setTimeout(finishClose, ms);
    return () => window.clearTimeout(id);
  }, [exiting]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event) => {
      if (event.key === 'Escape') requestClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    if (!ready || exiting) return undefined;
    const id = window.setTimeout(() => inputRef.current?.focus(), 50);
    return () => window.clearTimeout(id);
  }, [ready, exiting]);

  useEffect(() => {
    let cancelled = false;
    fetchMessageSearchHistory()
      .then((data) => {
        if (cancelled) return;
        setHistory(Array.isArray(data?.items) ? data.items : []);
        setHistoryReady(true);
      })
      .catch(() => {
        if (cancelled) return;
        setHistory([]);
        setHistoryReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      searchToken.current += 1;
      setSearching(false);
      setItems([]);
      return undefined;
    }
    const token = ++searchToken.current;
    setSearching(true);
    setItems([]);
    const timer = window.setTimeout(() => {
      searchMessagePeople(q, ru ? 'ru' : 'uz')
        .then((data) => {
          if (token !== searchToken.current) return;
          setItems(Array.isArray(data?.items) ? data.items : []);
          setSearching(false);
        })
        .catch(() => {
          if (token !== searchToken.current) return;
          setItems([]);
          setSearching(false);
        });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query, ru]);

  const overlayClass = [
    'message-search-overlay',
    ready && !exiting ? 'is-open' : '',
    exiting ? 'is-closing' : '',
  ].filter(Boolean).join(' ');

  const sheetClass = [
    'message-search-sheet',
    ready && !exiting ? 'is-open' : '',
    exiting ? 'is-closing' : '',
  ].filter(Boolean).join(' ');

  return createPortal(
    <>
    <div className={overlayClass} onClick={requestClose} role="presentation">
      <div
        className={sheetClass}
        role="dialog"
        aria-modal="true"
        aria-label={placeholder}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="message-search-top">
          <button
            type="button"
            className="message-search-back"
            aria-label={ru ? 'Назад' : 'Orqaga'}
            onClick={requestClose}
          >
            ‹
          </button>
          <label className="message-search-field">
            <input
              ref={inputRef}
              type="search"
              className="message-search-input"
              placeholder={placeholder}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              autoComplete="off"
              enterKeyHint="search"
              aria-label={placeholder}
            />
            <span className="message-search-lupa" aria-hidden="true">
              <LupaIcon />
            </span>
          </label>
        </div>
        {query.trim().length < 2 && historyReady && !history.length ? (
          <div className="message-search-empty">
            <i className="fa-solid fa-clock-rotate-left" aria-hidden="true" />
            <p className="message-search-empty-text">
              {ru ? 'История поиска пуста' : 'Qidiruv tarixi bo‘sh'}
            </p>
          </div>
        ) : null}
        {query.trim().length < 2 && (!historyReady || history.length) ? (
          <div className="message-search-results">
            <div className="message-search-history-head">
              <h2 className="message-search-history-title">
                {ru ? 'История поиска' : 'Qidiruv tarixi'}
              </h2>
              {historyReady && history.length ? (
                <button
                  type="button"
                  className="message-search-history-clear"
                  onClick={() => setClearOpen(true)}
                >
                  {ru ? 'Очистить всё' : 'Barchasini tozalash'}
                </button>
              ) : null}
            </div>
            {!historyReady
              ? [0, 1, 2, 3].map((slot) => (
                <MessageSearchCard key={`sk-${slot}`} skeleton lang={ru ? 'ru' : 'uz'} />
              ))
              : history.map((item) => (
                <MessageSearchCard
                  key={`h-${item.kind}-${item.id}`}
                  item={item}
                  lang={ru ? 'ru' : 'uz'}
                  onOpen={() => openItem(item)}
                  onRemove={dropHistory}
                />
              ))}
          </div>
        ) : null}
        {searching ? (
          <div className="message-search-loading">
            <SemicircleLoader label={ru ? 'Идёт поиск' : 'Qidirilmoqda'} />
            <p className="message-search-loading-text">
              {ru ? 'Идёт поиск' : 'Qidirilmoqda'}
            </p>
          </div>
        ) : null}
        {!searching && items.length ? (
          <div className="message-search-results">
            {items.map((item) => (
              <MessageSearchCard
                key={`${item.kind}-${item.id}`}
                item={item}
                lang={ru ? 'ru' : 'uz'}
                onOpen={() => openItem(item)}
              />
            ))}
          </div>
        ) : null}
      </div>
    </div>
    {blockedNotice ? (
      <GroupChatBlockedNoticeModal
        lang={ru ? 'ru' : 'uz'}
        onClose={() => setBlockedNotice(false)}
      />
    ) : null}
    {clearOpen ? (
      <MessageSearchClearModal
        lang={ru ? 'ru' : 'uz'}
        busy={clearBusy}
        onClose={() => {
          if (clearBusy) return;
          setClearOpen(false);
        }}
        onConfirm={confirmClear}
      />
    ) : null}
    </>,
    document.body
  );
};

export default MessageSearch;
