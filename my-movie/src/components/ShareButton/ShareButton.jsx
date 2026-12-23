import React, { forwardRef, useState, useRef, useEffect, useCallback, useImperativeHandle } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { useContentLanguage } from '../../context/ContentLanguageContext';
import { getShareUrl } from '../../config/api';
import UserAvatar from '../UserAvatar/UserAvatar';
import UserSearchResults from '../UserSearchResults/UserSearchResults';
import ScrollTouch from '../ScrollTouch/ScrollTouch';
import { fetchUserLookup } from '../../api/userLookupApi';
import { fetchBlockedUserIds } from '../../api/messagesApi';
import { useModalHardwareBack } from '../../useModalHardwareBack';
import { useAuth } from '../../context/AuthContext';
import useShareRoster from '../Message/Chat/ContentShare/useShareRoster';
import { shareContentToPeople } from '../Message/Chat/ContentShare/shareContentToPeople';
import './ShareButton.css';

const MOBILE_BREAKPOINT = 768;
const DRAG_THRESHOLD = 8;
const SHEET_COMMIT = 0.2;
const TOP_GAP = 80;
const CLOSE_MS = 320;

const liftedSize = (box) => Math.max(240, box.vvHeight - TOP_GAP);

const readViewport = () => {
  const vv = window.visualViewport;
  const layout = window.innerHeight || 0;
  const offsetTop = vv ? vv.offsetTop : 0;
  const vvHeight = vv ? vv.height : layout;
  const keyboard = Math.max(0, layout - offsetTop - vvHeight);
  return { offsetTop, vvHeight, keyboard, layout };
};

const personInitials = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const ShareButton = forwardRef(({
  movie,
  dropdownInPortal = false,
  portalTarget = null,
  label = null,
  className = '',
  buttonClassName = '',
  icon = 'nodes', // 'nodes' | 'send' (yuborish)
  sharePath = null, // ixtiyoriy: joriy pathname o‘rniga
  absoluteUrl = null, // ixtiyoriy: to'liq URL (OG card va h.k.)
  people = null,
  onSendPeople = null,
  contentKind = '',
  hideSocial = false,
  hideTrigger = false,
}, ref) => {
  const { t, i18n } = useTranslation();
  const { isLoggedIn } = useAuth();
  const { contentLang } = useContentLanguage();
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [isMobileView, setIsMobileView] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [dropdownStyle, setDropdownStyle] = useState({});
  const [touchStart, setTouchStart] = useState(null);
  const [touchEnd, setTouchEnd] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [modalTranslateY, setModalTranslateY] = useState(0);
  const [lifted, setLifted] = useState(false);
  const [sheetPx, setSheetPx] = useState(null);
  const [picked, setPicked] = useState([]);
  const [sendingPeople, setSendingPeople] = useState(false);
  const [sendError, setSendError] = useState('');
  const [userQuery, setUserQuery] = useState('');
  const [userHits, setUserHits] = useState([]);
  const [userLookupDone, setUserLookupDone] = useState(false);
  const [blockedIds, setBlockedIds] = useState([]);
  const dropdownRef = useRef(null);
  const modalRef = useRef(null);
  const closingRef = useRef(false);
  const closeTimerRef = useRef(null);
  const liftedRef = useRef(false);
  const draggingRef = useRef(false);
  const restHeightRef = useRef(0);
  const settleTimerRef = useRef(null);
  const releaseRef = useRef(() => {});

  useEffect(() => {
    const checkMobile = () => setIsMobileView(window.innerWidth <= MOBILE_BREAKPOINT);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const getMovieTitle = () => {
    if (movie?.title && typeof movie.title === 'object') {
      return movie.title[contentLang] || movie.title.uz || movie.title.ru;
    }
    return movie?.title || '';
  };

  const abs = String(absoluteUrl || '').trim();
  const shareUrl = abs || getShareUrl(sharePath || location.pathname);
  const shareText = getMovieTitle();

  const copyLabel = String(i18n.language || '').startsWith('ru') ? 'Копировать' : 'Nusxalash';

  const shareLinks = [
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
      url: `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`,
      icon: (
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
        </svg>
      ),
    },
    {
      name: 'WhatsApp',
      url: `https://wa.me/?text=${encodeURIComponent(shareText + ' ' + shareUrl)}`,
      icon: (
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
        </svg>
      ),
    },
    {
      name: 'Facebook',
      url: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`,
      icon: (
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
        </svg>
      ),
    },
    {
      name: 'Twitter',
      url: `https://twitter.com/intent/tweet?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`,
      icon: (
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
        </svg>
      ),
    },
  ];

  const movieId = movie?.id ?? movie?.movieId;
  const shareKind = String(contentKind || '').trim();
  const canShareContent = isLoggedIn
    && (shareKind === 'movie' || shareKind === 'trailer' || shareKind === 'triller' || shareKind === 'shorts' || shareKind === 'post' || shareKind === 'channel' || shareKind === 'clip' || shareKind === 'concert' || shareKind === 'music' || shareKind === 'album' || shareKind === 'musicMix' || shareKind === 'clipMix')
    && movieId != null
    && movieId !== '';
  const rosterPeople = useShareRoster(Boolean(isOpen && canShareContent && !people));
  const blockedSet = new Set(blockedIds.map((id) => String(id || '').trim().toLowerCase()).filter(Boolean));
  const isBlockedUser = (row) => {
    const id = String(row?.id || '').trim();
    if (!id || row?.kind === 'group' || row?.kind === 'channel' || id.startsWith('g:') || id.startsWith('c:')) return false;
    return blockedSet.has(id.toLowerCase());
  };
  const sharePeople = (Array.isArray(people) ? people : canShareContent ? rosterPeople : [])
    .filter((person) => person?.id && person?.name && !isBlockedUser(person));
  const sendPeople = onSendPeople || (canShareContent
    ? (ids) => shareContentToPeople({
      kind: shareKind,
      id: movieId,
      ...((shareKind === 'musicMix' || shareKind === 'clipMix') && movie?.genre ? { genre: movie.genre } : {}),
    }, ids)
    : null);
  const queryNeedle = userQuery.trim().toLowerCase();
  const matchesShareQuery = (row) => {
    if (!queryNeedle) return false;
    const name = String(row?.name || '').toLowerCase();
    const username = String(row?.username || '').replace(/^@+/, '').toLowerCase();
    return name.includes(queryNeedle) || Boolean(username && username.includes(queryNeedle));
  };
  const searchHits = (() => {
    if (!queryNeedle) return [];
    const local = sharePeople.filter(matchesShareQuery);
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
  })();

  useEffect(() => {
    if (!isOpen) {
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
  }, [isOpen, isLoggedIn]);

  useEffect(() => {
    if (!isOpen) return undefined;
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
  }, [isOpen, userQuery]);

  const togglePerson = (id) => {
    const key = String(id);
    setPicked((current) => (
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key]
    ));
  };

  const sendToPeople = async () => {
    if (!picked.length || sendingPeople || !sendPeople) return;
    setSendingPeople(true);
    setSendError('');
    try {
      await sendPeople(picked);
      closeModal();
    } catch (err) {
      setSendingPeople(false);
      setSendError(String(err?.message || '').trim() || (String(i18n.language || '').startsWith('ru') ? 'Не отправлено' : 'Yuborilmadi'));
    }
  };

  const finishClose = useCallback(() => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setIsOpen(false);
    setSheetOpen(false);
    setIsClosing(false);
    setIsDragging(false);
    setModalTranslateY(0);
    setSheetPx(null);
    liftedRef.current = false;
    draggingRef.current = false;
    setLifted(false);
    closingRef.current = false;
  }, []);

  const closeModal = useCallback((fromHardware = false) => {
    if (closingRef.current) return;
    const mobile = window.innerWidth <= MOBILE_BREAKPOINT;
    if (!mobile) {
      if (!fromHardware) releaseRef.current();
      setIsOpen(false);
      liftedRef.current = false;
      setLifted(false);
      setSheetPx(null);
      return;
    }
    closingRef.current = true;
    if (!fromHardware) releaseRef.current();
    modalRef.current?.querySelector('.share-modal-title')?.blur();
    draggingRef.current = false;
    setIsDragging(false);
    const h = modalRef.current?.offsetHeight || Math.round(window.innerHeight * 0.4);
    const box = readViewport();
    setModalTranslateY(h + box.keyboard + 24);
    setSheetOpen(false);
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(finishClose, CLOSE_MS);
  }, [finishClose]);

  const { releaseHistory } = useModalHardwareBack({
    historyKey: 'violetShareModal',
    isOpen: isOpen && isMobileView,
    onCloseFromHardware: () => closeModal(true),
  });
  releaseRef.current = releaseHistory;

  useImperativeHandle(ref, () => ({
    open: () => setIsOpen(true),
    close: () => closeModal(),
  }));

  useEffect(() => {
    if (!isOpen || !isMobileView) {
      if (!isOpen) {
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
    setModalTranslateY(0);
    setSheetPx(null);
    liftedRef.current = false;
    setLifted(false);
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => setSheetOpen(true));
    });
    return () => cancelAnimationFrame(id);
  }, [isOpen, isMobileView]);

  useEffect(() => () => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    window.clearTimeout(settleTimerRef.current);
    window.clearTimeout(guardTimerRef.current);
    delete document.body.dataset.mixShareGuard;
  }, []);

  useEffect(() => {
    if (!isOpen || !isMobileView) return undefined;
    const apply = () => {
      const box = readViewport();
      const el = modalRef.current;
      if (el) {
        el.style.setProperty('--share-vv-height', `${liftedSize(box)}px`);
        el.style.setProperty('--share-kb', `${box.keyboard}px`);
      }
      if (liftedRef.current && !draggingRef.current && !closingRef.current) {
        setSheetPx(liftedSize(box));
      }
    };
    apply();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', apply);
    vv?.addEventListener('scroll', apply);
    window.addEventListener('resize', apply);
    return () => {
      vv?.removeEventListener('resize', apply);
      vv?.removeEventListener('scroll', apply);
      window.removeEventListener('resize', apply);
    };
  }, [isOpen, isMobileView]);

  useEffect(() => {
    if (isOpen && dropdownInPortal && dropdownRef.current && !isMobileView) {
      const updatePosition = () => {
        if (!dropdownRef.current) return;
        const btnRect = dropdownRef.current.getBoundingClientRect();
        const DROPDOWN_WIDTH = 180;
        const GAP = 8;
        let left = btnRect.left;
        if (left + DROPDOWN_WIDTH > window.innerWidth - GAP) {
          left = window.innerWidth - DROPDOWN_WIDTH - GAP;
        }
        if (left < GAP) left = GAP;
        setDropdownStyle({
          position: 'fixed',
          top: btnRect.bottom + GAP,
          left,
          right: 'auto',
          zIndex: 9999,
        });
      };
      requestAnimationFrame(updatePosition);
    }
  }, [isOpen, dropdownInPortal, isMobileView]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (!isMobileView && dropdownRef.current && !dropdownInPortal) {
        const inWrapper = dropdownRef.current.contains(e.target);
        const inDropdown = e.target.closest('.share-button-dropdown');
        if (!inWrapper && !inDropdown) setIsOpen(false);
      }
    };
    if (isOpen && !isMobileView && !dropdownInPortal) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, isMobileView, dropdownInPortal]);

  useEffect(() => {
    if (isOpen && (isMobileView || (dropdownInPortal && !isMobileView))) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [isOpen, isMobileView, dropdownInPortal]);

  const touchStartRef = useRef(null);
  const touchPointRef = useRef(null);
  const blockOverlayClickUntilRef = useRef(0);
  const guardTimerRef = useRef(null);

  const armShareGuard = () => {
    blockOverlayClickUntilRef.current = Date.now() + 700;
    document.body.dataset.mixShareGuard = '1';
    window.clearTimeout(guardTimerRef.current);
    guardTimerRef.current = window.setTimeout(() => {
      delete document.body.dataset.mixShareGuard;
      blockOverlayClickUntilRef.current = 0;
    }, 700);
  };

  const settleToRest = () => {
    draggingRef.current = false;
    setIsDragging(false);
    setModalTranslateY(0);
    if (!restHeightRef.current) {
      setSheetPx(null);
      return;
    }
    setSheetPx(restHeightRef.current);
    window.clearTimeout(settleTimerRef.current);
    settleTimerRef.current = window.setTimeout(() => {
      if (!liftedRef.current && !closingRef.current) setSheetPx(null);
    }, CLOSE_MS);
  };

  const expandToTop = () => {
    if (!isMobileView || closingRef.current || liftedRef.current) return;
    const el = modalRef.current;
    const current = el?.offsetHeight || 0;
    if (current) restHeightRef.current = current;
    const box = readViewport();
    if (el) {
      el.style.setProperty('--share-vv-height', `${liftedSize(box)}px`);
      el.style.setProperty('--share-kb', `${box.keyboard}px`);
    }
    draggingRef.current = true;
    setIsDragging(true);
    setModalTranslateY(0);
    setSheetPx(current || null);
    requestAnimationFrame(() => {
      if (closingRef.current) return;
      draggingRef.current = false;
      setIsDragging(false);
      liftedRef.current = true;
      setLifted(true);
      setSheetPx(liftedSize(readViewport()));
    });
  };

  const handleTouchStart = (e) => {
    if (!isMobileView || closingRef.current) return;
    if (e.target.closest('.share-modal-search')) return;
    const y = e.touches[0].clientY;
    setTouchStart(y);
    setTouchEnd(y);
    touchStartRef.current = y;
    touchPointRef.current = y;
    if (!liftedRef.current && modalRef.current) {
      restHeightRef.current = modalRef.current.offsetHeight;
    }
  };

  const handleTouchMove = useCallback((e) => {
    if (!isMobileView || closingRef.current || touchStartRef.current === null) return;
    const currentY = e.touches[0].clientY;
    const delta = currentY - touchStartRef.current;
    touchPointRef.current = currentY;
    if (Math.abs(delta) <= DRAG_THRESHOLD) return;
    e.preventDefault();
    armShareGuard();
    draggingRef.current = true;
    setIsDragging(true);
    setTouchEnd(currentY);
    if (liftedRef.current) {
      setModalTranslateY(delta > 0 ? delta : delta * 0.2);
      return;
    }
    const rest = restHeightRef.current || modalRef.current?.offsetHeight || 0;
    if (delta < 0) {
      const box = readViewport();
      const maxH = Math.max(rest, liftedSize(box));
      setModalTranslateY(0);
      setSheetPx(Math.min(maxH, rest - delta));
      return;
    }
    setSheetPx(rest || null);
    setModalTranslateY(delta);
  }, [isMobileView]);

  const handleTouchEnd = () => {
    if (!isMobileView || closingRef.current || touchStartRef.current === null) return;
    const endY = touchPointRef.current ?? touchStartRef.current;
    const delta = endY - touchStartRef.current;
    setTouchStart(null);
    setTouchEnd(null);
    touchStartRef.current = null;
    touchPointRef.current = null;
    draggingRef.current = false;
    const box = readViewport();
    const commit = box.vvHeight * SHEET_COMMIT;
    const rest = restHeightRef.current || 0;
    const maxH = Math.max(rest, liftedSize(box));
    const reachedTop = !liftedRef.current && delta < 0 && rest > 0 && (rest - delta) >= maxH - 2;
    if (liftedRef.current) {
      if (delta >= commit) {
        closeModal();
        return;
      }
      setIsDragging(false);
      setModalTranslateY(0);
      return;
    }
    if (delta <= -commit || reachedTop) {
      if (modalRef.current) {
        modalRef.current.style.setProperty('--share-vv-height', `${liftedSize(box)}px`);
        modalRef.current.style.setProperty('--share-kb', `${box.keyboard}px`);
      }
      setIsDragging(false);
      setModalTranslateY(0);
      liftedRef.current = true;
      setLifted(true);
      setSheetPx(liftedSize(box));
      return;
    }
    if (delta >= commit) {
      closeModal();
      return;
    }
    settleToRest();
  };

  // Touch handlers with passive: false to allow preventDefault (fixes console warning)
  useEffect(() => {
    const el = modalRef.current;
    if (!el || !isOpen || !isMobileView) return;
    el.addEventListener('touchmove', handleTouchMove, { passive: false });
    return () => el.removeEventListener('touchmove', handleTouchMove);
  }, [isOpen, isMobileView, handleTouchMove]);

  const copyShareUrl = async () => {
    const text = String(shareUrl || '');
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
    closeModal();
  };

  const handleShare = (link) => {
    if (link?.copy) {
      copyShareUrl();
      return;
    }
    window.open(link.url, '_blank', 'width=600,height=400');
    closeModal();
  };

  const handleOverlayClick = (e) => {
    e.stopPropagation();
    if (Date.now() < blockOverlayClickUntilRef.current) return;
    if (e.target === e.currentTarget) closeModal();
  };

  const keepShareGesture = (event) => {
    event.stopPropagation();
  };

  const toggleOpen = () => {
    if (isOpen) closeModal();
    else setIsOpen(true);
  };

  if (!hideTrigger && !movie && !sharePeople.length && !sendPeople) return null;

  const sendLabel = String(i18n.language || '').startsWith('ru') ? 'Отправить' : 'Yuborish';

  const renderContent = () => (
    <>
      <div
        className="share-modal-drag-zone"
        onTouchStart={(event) => {
          event.stopPropagation();
          handleTouchStart(event);
        }}
        onTouchEnd={handleTouchEnd}
      >
        <div className="share-modal-drag-handle" />
        <div className="share-modal-header">
          <label className="share-modal-search">
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
            <input
              className="share-modal-title"
              type="text"
              placeholder="Qidirish..."
              aria-label="Qidirish..."
              value={userQuery}
              onChange={(event) => {
                setUserLookupDone(false);
                setUserQuery(event.target.value);
              }}
              onTouchStart={(event) => event.stopPropagation()}
              onFocus={expandToTop}
            />
          </label>
        </div>
      </div>
      {userQuery.trim() || sharePeople.length ? (
        <div className="share-modal-body">
          {userQuery.trim() ? (
            <UserSearchResults
              users={searchHits}
              selectedIds={picked}
              onToggle={togglePerson}
              loading={!userLookupDone && !searchHits.length}
              loadingLabel={String(i18n.language || '').startsWith('ru') ? 'Идёт поиск' : 'Qidirilmoqda'}
              emptyLabel={userLookupDone ? (String(i18n.language || '').startsWith('ru') ? 'Ничего не найдено' : 'Topilmadi') : ''}
            />
          ) : (
          <div
            className="share-modal-people"
            onTouchStart={(event) => event.stopPropagation()}
          >
            {sharePeople.map((person) => {
              const id = String(person.id);
              const on = picked.includes(id);
              return (
                <button
                  key={id}
                  type="button"
                  className={`share-modal-person${on ? ' is-picked' : ''}`}
                  onClick={() => togglePerson(id)}
                >
                  <span className="share-modal-person-face">
                    <span className="share-modal-person-avatar">
                      <UserAvatar
                        src={person.avatar}
                        className="share-modal-person-img"
                        fallback={<span className="share-modal-person-initials">{personInitials(person.name)}</span>}
                      />
                    </span>
                    {on ? (
                      <span className="share-modal-person-check" aria-hidden="true">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M5 12.5 9.2 17 19 7" />
                        </svg>
                      </span>
                    ) : null}
                  </span>
                  <span className="share-modal-person-name">{person.name}</span>
                </button>
              );
            })}
          </div>
          )}
        </div>
      ) : null}
      {hideSocial && !(picked.length && sendPeople) ? null : (
      <div className={`share-modal-dock${picked.length && sendPeople ? ' is-send' : ''}${hideSocial ? ' is-people-only' : ''}`}>
        {hideSocial ? null : (
        <div
          className="share-modal-nav"
          onTouchStart={(event) => event.stopPropagation()}
        >
          <ScrollTouch className="share-modal-nav-scroll">
            {shareLinks.map((link) => (
              <button
                key={link.name}
                type="button"
                className="share-modal-item"
                onClick={() => handleShare(link)}
              >
                <span className="share-modal-icon">{link.icon}</span>
                <span className="share-modal-item-name">{link.name}</span>
              </button>
            ))}
          </ScrollTouch>
        </div>
        )}
        {sendPeople ? (
          <div className="share-modal-send">
            {sendError ? <p className="share-modal-send-error">{sendError}</p> : null}
            <button type="button" onClick={sendToPeople} disabled={!picked.length || sendingPeople}>
              {sendLabel}
            </button>
          </div>
        ) : null}
      </div>
      )}
    </>
  );

  const shareLabel = label ?? t('share.share', 'Ulashish');
  const useSendIcon = icon === 'send' || Boolean(label);

  const sendIcon = (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M14 9V5l7 7-7 7v-4.1c-5 0-8.5 1.6-11 5.1 1.5-4.5 4.5-8.5 11-9V9z" />
    </svg>
  );

  const nodesIcon = (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
    </svg>
  );

  return (
    <div className={`share-button-wrapper ${className}`.trim()} ref={dropdownRef}>
      {hideTrigger ? null : (
      <button
        type="button"
        className={`share-button ${label ? 'share-button--labeled' : ''} ${useSendIcon ? 'share-button--send' : ''} ${buttonClassName}`.trim()}
        onClick={toggleOpen}
        aria-label={shareLabel}
      >
        {String(icon).startsWith('fa-') ? (
          <i className={`fa-solid ${icon}`} aria-hidden="true" />
        ) : useSendIcon ? sendIcon : nodesIcon}
        {label ? <span className="share-button-label">{label}</span> : null}
      </button>
      )}

      {isOpen && (
        <>
          {isMobileView ? createPortal(
            <div
              className={`share-modal-overlay${sheetOpen && !isClosing ? ' share-modal-overlay--open' : ''}${isClosing ? ' share-modal-overlay--closing' : ''}`}
              onClick={handleOverlayClick}
              onPointerDown={keepShareGesture}
              onTouchStart={keepShareGesture}
            >
              <div
                ref={modalRef}
                className={[
                  'share-modal-content',
                  'share-modal-content--mobile',
                  sheetOpen && !isClosing ? 'share-modal-content--open' : '',
                  isDragging ? 'share-modal-content--dragging' : '',
                  isClosing ? 'share-modal-content--closing' : '',
                  lifted ? 'share-modal-content--lifted' : '',
                ].filter(Boolean).join(' ')}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={keepShareGesture}
                onTouchStart={keepShareGesture}
                style={(() => {
                  const next = {};
                  if (modalTranslateY) next.transform = `translateY(${modalTranslateY}px)`;
                  if (sheetPx) {
                    next.height = `${sheetPx}px`;
                    next.maxHeight = `${sheetPx}px`;
                  }
                  return Object.keys(next).length ? next : undefined;
                })()}
              >
                {renderContent()}
              </div>
            </div>,
            document.body
          ) : dropdownInPortal ? createPortal(
            <div
              className="share-modal-overlay share-modal-overlay--desktop"
              onClick={handleOverlayClick}
            >
              <div
                className="share-modal-content share-modal-content--desktop"
                onClick={(e) => e.stopPropagation()}
              >
                {renderContent()}
              </div>
            </div>,
            document.body
          ) : (
            <div className="share-button-dropdown">
              {shareLinks.map((link) => (
                <button
                  key={link.name}
                  className="share-button-dropdown-item"
                  onClick={() => handleShare(link)}
                >
                  <span className="share-button-icon">{link.icon}</span>
                  <span>{link.name}</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
});

export default ShareButton;
