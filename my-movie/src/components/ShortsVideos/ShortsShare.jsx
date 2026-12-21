import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useContentLanguage } from '../../context/ContentLanguageContext';
import { useAuth } from '../../context/AuthContext';
import { getShareUrl } from '../../config/api';
import { recordShortShareRequest } from '../../api/shortSharesApi';
import { fetchUserLookup } from '../../api/userLookupApi';
import { fetchBlockedUserIds } from '../../api/messagesApi';
import useShareRoster from '../Message/Chat/ContentShare/useShareRoster';
import { shareContentToPeople } from '../Message/Chat/ContentShare/shareContentToPeople';
import { formatShortsLikeCount } from '../../utils/utils';
import ScrollTouch from '../ScrollTouch/ScrollTouch';
import UserAvatar from '../UserAvatar/UserAvatar';
import UserSearchResults from '../UserSearchResults/UserSearchResults';
import { useModalHardwareBack } from '../../useModalHardwareBack';
import './ShortsShare.css';

const personInitials = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const MOBILE_BREAKPOINT = 768;
const DRAG_THRESHOLD = 8;
const CLOSE_MS = 320;

const ShortsShare = ({ shortItem, shortType = 'movieShorts', sharePath, onOpenChange, onShared }) => {
  const { t, i18n } = useTranslation();
  const { contentLang } = useContentLanguage();
  const { isLoggedIn } = useAuth();
  const [isShortsShareOpen, setIsShortsShareOpen] = useState(false);
  const [isShortsMobileView, setIsShortsMobileView] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [isShortsDragging, setIsShortsDragging] = useState(false);
  const [shortsModalTranslateY, setShortsModalTranslateY] = useState(0);
  const [extraShareCount, setExtraShareCount] = useState(0);
  const [picked, setPicked] = useState([]);
  const [sendingPeople, setSendingPeople] = useState(false);
  const [sendError, setSendError] = useState('');
  const [userQuery, setUserQuery] = useState('');
  const [userHits, setUserHits] = useState([]);
  const [userLookupDone, setUserLookupDone] = useState(false);
  const [blockedIds, setBlockedIds] = useState([]);
  const shortsDropdownRef = useRef(null);
  const shortsModalRef = useRef(null);
  const closingRef = useRef(false);
  const closeTimerRef = useRef(null);

  useEffect(() => {
    setExtraShareCount(0);
  }, [shortItem?.id, shortItem?.shareCount]);

  useEffect(() => {
    const check = () => setIsShortsMobileView(window.innerWidth <= MOBILE_BREAKPOINT);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const getShortsTitle = () => {
    if (!shortItem) return '';
    if (shortItem.title && typeof shortItem.title === 'object') {
      return shortItem.title[contentLang] || shortItem.title.uz || shortItem.title.ru;
    }
    return shortItem.title || '';
  };

  const fallbackPath = '/shorts';
  const shortsSharePath = sharePath || (shortItem ? `${fallbackPath}?shortId=${shortItem.id}` : fallbackPath);
  const shortsShareUrl = getShareUrl(shortsSharePath);
  const shortsShareText = getShortsTitle();
  const ru = String(i18n.language || '').startsWith('ru');
  const copyLabel = ru ? 'Копировать' : 'Nusxalash';

  const rosterPeople = useShareRoster(Boolean(isShortsShareOpen && isLoggedIn));
  const blockedSet = useMemo(
    () => new Set(blockedIds.map((id) => String(id || '').trim().toLowerCase()).filter(Boolean)),
    [blockedIds]
  );
  const sharePeople = useMemo(() => (
    (Array.isArray(rosterPeople) ? rosterPeople : []).filter((person) => {
      const id = String(person?.id || '').trim();
      if (!id || !person?.name) return false;
      if (person.kind === 'group' || person.kind === 'channel' || id.startsWith('g:') || id.startsWith('c:')) {
        return person.kind !== 'channel' && !id.startsWith('c:');
      }
      return !blockedSet.has(id.toLowerCase());
    })
  ), [rosterPeople, blockedSet]);

  const queryNeedle = userQuery.trim().toLowerCase();
  const searchHits = useMemo(() => {
    if (!queryNeedle) return [];
    const local = sharePeople.filter((row) => {
      const name = String(row?.name || '').toLowerCase();
      const username = String(row?.username || '').replace(/^@+/, '').toLowerCase();
      return name.includes(queryNeedle) || Boolean(username && username.includes(queryNeedle));
    });
    const seen = new Set(local.map((row) => String(row.id)));
    const extra = (Array.isArray(userHits) ? userHits : []).flatMap((row) => {
      const id = String(row?.id || row?._id || '').trim();
      if (!id || seen.has(id) || blockedSet.has(id.toLowerCase())) return [];
      seen.add(id);
      return [{
        id,
        name: String(row.name || '').trim() || String(row.username || '').trim(),
        username: String(row.username || '').trim(),
        avatar: String(row.avatar || '').trim(),
        kind: 'user',
      }];
    });
    return [...local, ...extra];
  }, [queryNeedle, sharePeople, userHits, blockedSet]);

  const shortsShareLinks = [
    {
      name: copyLabel,
      copy: true,
      icon: (
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z" />
        </svg>
      ),
    },
    {
      name: 'Telegram',
      channel: 'telegram',
      url: `https://t.me/share/url?url=${encodeURIComponent(shortsShareUrl)}&text=${encodeURIComponent(shortsShareText)}`,
      icon: (
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
        </svg>
      ),
    },
    {
      name: 'WhatsApp',
      channel: 'whatsapp',
      url: `https://wa.me/?text=${encodeURIComponent(shortsShareText + ' ' + shortsShareUrl)}`,
      icon: (
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
        </svg>
      ),
    },
    {
      name: 'Facebook',
      channel: 'facebook',
      url: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shortsShareUrl)}`,
      icon: (
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
        </svg>
      ),
    },
    {
      name: 'Twitter',
      channel: 'twitter',
      url: `https://twitter.com/intent/tweet?url=${encodeURIComponent(shortsShareUrl)}&text=${encodeURIComponent(shortsShareText)}`,
      icon: (
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
        </svg>
      ),
    },
  ];

  const finishClose = useCallback(() => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setIsShortsShareOpen(false);
    setSheetOpen(false);
    setIsClosing(false);
    setIsShortsDragging(false);
    setShortsModalTranslateY(0);
    closingRef.current = false;
    onOpenChange?.(false);
  }, [onOpenChange]);

  const beginCloseShortsShare = useCallback(() => {
    if (closingRef.current) return;
    if (!isShortsMobileView) {
      setIsShortsShareOpen(false);
      onOpenChange?.(false);
      return;
    }
    closingRef.current = true;
    setIsShortsDragging(false);
    const h = shortsModalRef.current?.offsetHeight || Math.round(window.innerHeight * 0.4);
    setShortsModalTranslateY(h + 24);
    setSheetOpen(false);
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(finishClose, CLOSE_MS);
  }, [finishClose, isShortsMobileView, onOpenChange]);

  const { releaseHistory: releaseShortsShareHistory } = useModalHardwareBack({
    historyKey: 'violetShortsShare',
    isOpen: isShortsShareOpen && !isClosing,
    onCloseFromHardware: beginCloseShortsShare,
  });

  const closeShortsShareModal = useCallback(() => {
    if (closingRef.current) return;
    releaseShortsShareHistory();
    beginCloseShortsShare();
  }, [beginCloseShortsShare, releaseShortsShareHistory]);

  useEffect(() => {
    if (!isShortsShareOpen || !isShortsMobileView) {
      if (!isShortsShareOpen) {
        setSheetOpen(false);
        setIsClosing(false);
      }
      return undefined;
    }
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    closingRef.current = false;
    setIsClosing(false);
    setShortsModalTranslateY(0);
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => setSheetOpen(true));
    });
    return () => cancelAnimationFrame(id);
  }, [isShortsShareOpen, isShortsMobileView]);

  useEffect(() => () => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
  }, []);

  useEffect(() => {
    if (!isShortsShareOpen) {
      setPicked([]);
      setSendingPeople(false);
      setSendError('');
      setUserQuery('');
      setUserHits([]);
      setUserLookupDone(false);
      setBlockedIds([]);
      return undefined;
    }
    if (!isLoggedIn) return undefined;
    const controller = new AbortController();
    fetchBlockedUserIds(controller.signal)
      .then((ids) => {
        if (!controller.signal.aborted) setBlockedIds(ids);
      })
      .catch((error) => {
        if (error?.name === 'AbortError') return;
        if (!controller.signal.aborted) setBlockedIds([]);
      });
    return () => controller.abort();
  }, [isShortsShareOpen, isLoggedIn]);

  useEffect(() => {
    if (!isShortsShareOpen) return undefined;
    const q = userQuery.trim();
    if (!q) {
      setUserHits([]);
      setUserLookupDone(false);
      return undefined;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const users = await fetchUserLookup(q, controller.signal);
        if (!controller.signal.aborted) {
          setUserHits(users);
          setUserLookupDone(true);
        }
      } catch (error) {
        if (error?.name === 'AbortError') return;
        if (!controller.signal.aborted) {
          setUserHits([]);
          setUserLookupDone(true);
        }
      }
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isShortsShareOpen, userQuery]);

  useEffect(() => {
    if (isShortsShareOpen && isShortsMobileView) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [isShortsShareOpen, isShortsMobileView]);

  const shortsTouchStartRef = useRef(null);

  const shortsTouchEndRef = useRef(null);

  const handleShortsTouchStart = (e) => {
    if (!isShortsMobileView || closingRef.current) return;
    const y = e.touches[0].clientY;
    shortsTouchStartRef.current = y;
    shortsTouchEndRef.current = y;
  };

  const handleShortsTouchMove = useCallback((e) => {
    if (!isShortsMobileView || closingRef.current || shortsTouchStartRef.current === null) return;
    const currentY = e.touches[0].clientY;
    const diff = currentY - shortsTouchStartRef.current;
    if (diff > DRAG_THRESHOLD) {
      e.preventDefault();
      setIsShortsDragging(true);
      setShortsModalTranslateY(diff);
      shortsTouchEndRef.current = currentY;
    } else {
      setIsShortsDragging(false);
      setShortsModalTranslateY(0);
      shortsTouchStartRef.current = null;
    }
  }, [isShortsMobileView]);

  const handleShortsTouchEnd = (e) => {
    if (!isShortsMobileView || closingRef.current || shortsTouchStartRef.current === null) return;
    const endY = e.changedTouches?.[0]?.clientY ?? shortsTouchEndRef.current;
    const distance = endY - shortsTouchStartRef.current;
    if (distance <= DRAG_THRESHOLD) {
      setIsShortsDragging(false);
      setShortsModalTranslateY(0);
      shortsTouchStartRef.current = null;
      return;
    }
    const modalHeight = shortsModalRef.current ? shortsModalRef.current.offsetHeight : 300;
    const closeThreshold = modalHeight * 0.35;
    if (distance > closeThreshold) {
      shortsTouchStartRef.current = null;
      closeShortsShareModal();
      return;
    }
    setIsShortsDragging(false);
    setShortsModalTranslateY(0);
    shortsTouchStartRef.current = null;
  };

  useEffect(() => {
    const el = shortsModalRef.current;
    if (!el || !isShortsShareOpen || !isShortsMobileView) return;
    el.addEventListener('touchmove', handleShortsTouchMove, { passive: false });
    return () => el.removeEventListener('touchmove', handleShortsTouchMove);
  }, [isShortsShareOpen, isShortsMobileView, handleShortsTouchMove]);

  const rememberShare = (channel) => {
    if (!isLoggedIn || shortItem?.id == null || !channel) return;
    setExtraShareCount((n) => n + 1);
    recordShortShareRequest({
      id: shortItem.id,
      type: shortType,
      channel,
    }).catch(() => {
      setExtraShareCount((n) => Math.max(0, n - 1));
    });
  };

  const handleShortsShare = (url, channel) => {
    window.open(url, '_blank', 'width=600,height=400');
    rememberShare(channel);
    onShared?.();
    closeShortsShareModal();
  };

  const copyShareUrl = async () => {
    const text = String(shortsShareUrl || '');
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.left = '-9999px';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        area.remove();
      }
    } catch {
      // clipboard blocked
    }
    onShared?.();
    closeShortsShareModal();
  };

  const togglePerson = (id) => {
    const key = String(id);
    setPicked((current) => (
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key]
    ));
  };

  const sendToPeople = async () => {
    if (!picked.length || sendingPeople || !isLoggedIn || shortItem?.id == null) return;
    setSendingPeople(true);
    setSendError('');
    try {
      await shareContentToPeople({ kind: 'shorts', id: shortItem.id }, picked);
      onShared?.();
      closeShortsShareModal();
    } catch (err) {
      setSendingPeople(false);
      setSendError(String(err?.message || '').trim() || (ru ? 'Не отправлено' : 'Yuborilmadi'));
    }
  };

  const openShareLink = (link) => {
    if (link?.copy) {
      copyShareUrl();
      return;
    }
    handleShortsShare(link.url, link.channel);
  };

  const handleShortsOverlayClick = (e) => {
    if (e.target === e.currentTarget) closeShortsShareModal();
  };

  const openShortsShareModal = () => {
    setIsShortsShareOpen(true);
    onOpenChange?.(true);
  };

  if (!shortItem) return null;

  const shownShareCount = (Number(shortItem.shareCount) || 0) + extraShareCount;
  const sendLabel = ru ? 'Отправить' : 'Yuborish';

  const renderShortsShareContent = () => (
    <>
      <div
        className="shorts-share-drag-zone"
        onTouchStart={(event) => {
          event.stopPropagation();
          handleShortsTouchStart(event);
        }}
        onTouchEnd={handleShortsTouchEnd}
      >
        <div className="shorts-share-drag-handle" />
        <div className="shorts-share-header">
          <label className="shorts-share-search">
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
            <input
              className="shorts-share-title"
              type="text"
              placeholder="Qidirish..."
              aria-label="Qidirish..."
              value={userQuery}
              onChange={(event) => {
                setUserLookupDone(false);
                setUserQuery(event.target.value);
              }}
              onTouchStart={(event) => event.stopPropagation()}
            />
          </label>
        </div>
      </div>
      {userQuery.trim() || sharePeople.length ? (
        <div className="shorts-share-body">
          {userQuery.trim() ? (
            <UserSearchResults
              users={searchHits}
              selectedIds={picked}
              onToggle={togglePerson}
              loading={!userLookupDone && !searchHits.length}
              loadingLabel={ru ? 'Идёт поиск' : 'Qidirilmoqda'}
              emptyLabel={userLookupDone ? (ru ? 'Ничего не найдено' : 'Topilmadi') : ''}
            />
          ) : (
            <div className="shorts-share-people" onTouchStart={(event) => event.stopPropagation()}>
              {sharePeople.map((person) => {
                const id = String(person.id);
                const on = picked.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    className={`shorts-share-person${on ? ' is-picked' : ''}`}
                    onClick={() => togglePerson(id)}
                  >
                    <span className="shorts-share-person-face">
                      <span className="shorts-share-person-avatar">
                        <UserAvatar
                          src={person.avatar}
                          className="shorts-share-person-img"
                          fallback={<span className="shorts-share-person-initials">{personInitials(person.name)}</span>}
                        />
                      </span>
                      {on ? (
                        <span className="shorts-share-person-check" aria-hidden="true">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M5 12.5 9.2 17 19 7" />
                          </svg>
                        </span>
                      ) : null}
                    </span>
                    <span className="shorts-share-person-name">{person.name}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : null}
      <div className={`shorts-share-dock${picked.length && isLoggedIn ? ' is-send' : ''}`}>
        <div className="shorts-share-nav" onTouchStart={(event) => event.stopPropagation()}>
          <ScrollTouch className="shorts-share-nav-scroll">
            {shortsShareLinks.map((link) => (
              <button
                key={link.name}
                type="button"
                className="shorts-share-item"
                onClick={() => openShareLink(link)}
              >
                <span className="shorts-share-icon">{link.icon}</span>
                <span className="shorts-share-item-name">{link.name}</span>
              </button>
            ))}
          </ScrollTouch>
        </div>
        {isLoggedIn ? (
          <div className="shorts-share-send">
            {sendError ? <p className="share-modal-send-error">{sendError}</p> : null}
            <button type="button" onClick={sendToPeople} disabled={!picked.length || sendingPeople}>
              {sendLabel}
            </button>
          </div>
        ) : null}
      </div>
    </>
  );

  return (
    <div className="shorts-share-wrapper" ref={shortsDropdownRef}>
      <button
        type="button"
        className="shorts-share-trigger-btn"
        onClick={(e) => { e.stopPropagation(); openShortsShareModal(); }}
        aria-label={t('share.share')}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="22" y1="2" x2="11" y2="13" />
          <polygon points="22 2 15 22 11 13 2 9 22 2" />
        </svg>
        <span className="shorts-modal-action-count">{formatShortsLikeCount(shownShareCount)}</span>
      </button>

      {isShortsShareOpen && createPortal(
        <div
          className={[
            'shorts-share-overlay',
            isShortsMobileView ? 'shorts-share-overlay-mobile' : 'shorts-share-overlay-desktop',
            isShortsMobileView && sheetOpen && !isClosing ? 'shorts-share-overlay--open' : '',
            isShortsMobileView && isClosing ? 'shorts-share-overlay--closing' : '',
          ].filter(Boolean).join(' ')}
          onClick={handleShortsOverlayClick}
        >
          <div
            ref={shortsModalRef}
            className={[
              'shorts-share-modal-content',
              isShortsMobileView ? 'shorts-share-modal-mobile' : 'shorts-share-modal-desktop',
              isShortsMobileView && sheetOpen && !isClosing ? 'shorts-share-modal--open' : '',
              isShortsDragging ? 'shorts-share-modal-dragging' : '',
              isClosing ? 'shorts-share-modal--closing' : '',
            ].filter(Boolean).join(' ')}
            onClick={(e) => e.stopPropagation()}
            style={isShortsMobileView && shortsModalTranslateY ? { transform: `translateY(${shortsModalTranslateY}px)` } : undefined}
          >
            {renderShortsShareContent()}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default ShortsShare;
