import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import UserAvatar from '../../UserAvatar/UserAvatar';
import ScrollTouch from '../../ScrollTouch/ScrollTouch';
import SemicircleLoader from '../../SemicircleLoader/SemicircleLoader';
import { addGroupMembers, fetchGroupMemberCandidates } from '../../../api/groupsApi';
import { fetchUserLookup } from '../../../api/userLookupApi';
import { useModalHardwareBack } from '../../../useModalHardwareBack';
import { normalizeUsername } from '../../../store/slices/userUtils';
import './GroupAddMembers.css';
import './GroupChatAddMembersModal.css';

const MOBILE_QUERY = '(max-width: 768px)';
const CLOSE_MS = 380;
const SEARCH_WAIT_MS = 350;

const idOf = (value) => String(value || '').trim().toLowerCase();

const normalizeQuery = (raw) =>
  String(raw || '')
    .trim()
    .replace(/^@+/, '')
    .replace(/\s/g, '');

const peopleOf = (rows) => {
  const list = [];
  const seen = new Set();
  (Array.isArray(rows) ? rows : []).forEach((row) => {
    const id = idOf(row?.id);
    if (!id || seen.has(id)) return;
    seen.add(id);
    list.push(row);
  });
  return list;
};

const initialsOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const GroupChatAddMembersModal = ({
  lang,
  groupId = '',
  group,
  closing = false,
  onClose,
  onExited,
  onAdded,
}) => {
  const ru = lang === 'ru';
  const memberSet = useMemo(() => {
    const set = new Set();
    (Array.isArray(group?.members) ? group.members : []).forEach((row) => {
      const id = idOf(row?.id || row);
      if (id) set.add(id);
    });
    return set;
  }, [group]);
  const [mobile, setMobile] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches
  );
  const [sheetOpen, setSheetOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [suggested, setSuggested] = useState([]);
  const [hits, setHits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const busyRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const onExitedRef = useRef(onExited);
  const closingRef = useRef(false);
  onCloseRef.current = onClose;
  onExitedRef.current = onExited;
  busyRef.current = busy;
  closingRef.current = closing;

  const { releaseAll } = useModalHardwareBack({
    historyKey: 'violetGroupChatAddMembers',
    isOpen: true,
    onCloseFromHardware: () => onCloseRef.current?.(),
  });

  const close = useCallback(() => {
    if (closing || busy) return;
    onCloseRef.current?.();
    releaseAll();
  }, [busy, closing, releaseAll]);

  useEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY);
    const apply = () => setMobile(media.matches);
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, []);

  useEffect(() => {
    let inner = 0;
    const outer = window.requestAnimationFrame(() => {
      inner = window.requestAnimationFrame(() => setSheetOpen(true));
    });
    return () => {
      window.cancelAnimationFrame(outer);
      window.cancelAnimationFrame(inner);
    };
  }, []);

  useEffect(() => {
    if (!closing) return undefined;
    const timer = window.setTimeout(() => onExitedRef.current?.(), CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [closing]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape' || closing || busy) return;
      event.stopImmediatePropagation();
      close();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [busy, close, closing]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetchGroupMemberCandidates()
      .then((rows) => {
        if (!alive) return;
        setSuggested(peopleOf(rows));
      })
      .catch(() => {
        if (!alive) return;
        setSuggested([]);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const clean = normalizeQuery(query);
    if (!clean) {
      setSearching(false);
      setHits([]);
      return undefined;
    }

    const controller = new AbortController();
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const rows = await fetchUserLookup(clean, controller.signal);
        if (controller.signal.aborted) return;
        setHits(peopleOf(rows));
      } catch (err) {
        if (err?.name === 'AbortError' || controller.signal.aborted) return;
        setHits([]);
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, SEARCH_WAIT_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const selectedIds = useMemo(() => new Set(selected.map((row) => idOf(row.id))), [selected]);

  const pick = (person) => {
    const id = idOf(person?.id);
    if (!id || memberSet.has(id) || selectedIds.has(id) || busy) return;
    setSelected((current) => [...current, person]);
    setError('');
  };

  const drop = (id) => {
    if (busy) return;
    const key = idOf(id);
    setSelected((current) => current.filter((row) => idOf(row.id) !== key));
  };

  const save = async () => {
    if (busy || closing || !selected.length || !groupId) return;
    setBusy(true);
    setError('');
    try {
      const row = await addGroupMembers(groupId, selected.map((item) => item.id));
      if (closingRef.current) return;
      onAdded?.(row);
      onCloseRef.current?.();
      releaseAll();
    } catch (err) {
      if (closingRef.current) return;
      setError(String(err?.message || (ru ? 'Не удалось добавить' : 'Qo‘shib bo‘lmadi')));
      setBusy(false);
    }
  };

  const opened = sheetOpen && !closing;
  const overlayClass = [
    'group-chat-add-overlay',
    opened ? 'is-open' : '',
    closing ? 'is-closing' : '',
    mobile ? '' : 'is-desktop',
  ].filter(Boolean).join(' ');
  const sheetClass = [
    'group-chat-add-sheet',
    mobile ? 'is-mobile' : 'is-desktop',
    opened ? 'is-open' : '',
    closing ? 'is-closing' : '',
  ].filter(Boolean).join(' ');
  const hasPicks = selected.length > 0;
  const searchQ = normalizeQuery(query);
  const people = searchQ ? hits : suggested;
  const emptyText = searchQ
    ? (ru ? 'Никого не найдено' : 'Hech kim topilmadi')
    : (ru ? 'Пока некого добавить' : 'Hozircha qo‘shiladigan odam yo‘q');

  return createPortal(
    <div
      className={overlayClass}
      onClick={(event) => {
        if (event.target !== event.currentTarget || closing) return;
        close();
      }}
    >
      <section
        className={sheetClass}
        role="dialog"
        aria-modal="true"
        aria-labelledby="group-chat-add-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="group-chat-add-top">
          <button
            type="button"
            className="group-chat-add-back"
            onClick={close}
            aria-label={ru ? 'Назад' : 'Orqaga'}
          >
            <i className="fa-solid fa-angle-left" aria-hidden="true" />
          </button>
          <label className="group-chat-add-search">
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
            <input
              id="group-chat-add-title"
              type="search"
              value={query}
              onChange={(event) =>
                setQuery(event.target.value.replace(/^@+/, '').replace(/\s/g, ''))
              }
              placeholder={ru ? 'Поиск' : 'Qidirish'}
              autoComplete="off"
              enterKeyHint="search"
            />
          </label>
        </header>

        {hasPicks ? (
          <div className="group-add-picked-wrap group-chat-add-picked-wrap">
            <ScrollTouch className="group-add-picked">
              {selected.map((person) => (
                <div key={person.id} className="group-add-picked-item">
                  <div className="group-add-picked-avatar-wrap">
                    {person.avatar ? (
                      <img src={person.avatar} alt="" className="group-add-picked-avatar" />
                    ) : (
                      <span className="group-add-picked-avatar is-fallback" aria-hidden="true">
                        {initialsOf(person.name || person.username || '?').slice(0, 1)}
                      </span>
                    )}
                    <button
                      type="button"
                      className="group-add-picked-remove"
                      aria-label={ru ? 'Убрать' : 'Olib tashlash'}
                      onClick={() => drop(person.id)}
                    >
                      ×
                    </button>
                  </div>
                  <span className="group-add-picked-name">
                    {person.name || person.username}
                  </span>
                </div>
              ))}
            </ScrollTouch>
          </div>
        ) : null}

        <div className={`group-chat-add-body${hasPicks ? ' has-foot' : ''}`}>
          {searching ? (
            <div className="group-chat-add-loading">
              <SemicircleLoader label={ru ? 'Идёт поиск' : 'Qidirilmoqda'} />
              <p className="group-chat-add-loading-text">
                {ru ? 'Идёт поиск' : 'Qidirilmoqda'}
              </p>
            </div>
          ) : loading ? (
            <div className="group-chat-add-loading">
              <SemicircleLoader label={ru ? 'Загрузка' : 'Yuklanmoqda'} />
              <p className="group-chat-add-loading-text">
                {ru ? 'Загрузка' : 'Yuklanmoqda'}
              </p>
            </div>
          ) : people.length === 0 ? (
            <p className="group-chat-add-empty">{emptyText}</p>
          ) : (
            people.map((person) => {
              const id = idOf(person.id);
              const inGroup = memberSet.has(id);
              const picked = selectedIds.has(id);
              const label = String(person.name || '').trim() || (ru ? 'Пользователь' : 'Foydalanuvchi');
              const username = normalizeUsername(person.username);
              return (
                <button
                  key={id}
                  type="button"
                  className={`group-chat-add-row${inGroup ? ' is-in' : ''}${picked ? ' is-picked' : ''}`}
                  disabled={inGroup}
                  onClick={() => pick(person)}
                >
                  <span className="group-chat-add-avatar">
                    <UserAvatar
                      src={person.avatar}
                      className="group-chat-add-avatar-img"
                      fallback={<span>{initialsOf(label)}</span>}
                    />
                  </span>
                  <span className="group-chat-add-copy">
                    <span className="group-chat-add-name">{label}</span>
                    {username ? <span className="group-chat-add-user">@{username}</span> : null}
                  </span>
                  {inGroup ? <span className="group-chat-add-check" aria-hidden="true" /> : null}
                </button>
              );
            })
          )}
        </div>

        {error ? <p className="group-chat-add-error">{error}</p> : null}

        <div className={`group-chat-add-foot${hasPicks ? ' is-on' : ''}`}>
          <button
            type="button"
            className="group-chat-add-save"
            disabled={busy || !hasPicks}
            onClick={save}
          >
            {busy ? (ru ? 'Добавление…' : 'Qo‘shilmoqda…') : (ru ? 'Добавить' : 'Qo‘shish')}
          </button>
        </div>
      </section>
    </div>,
    document.body
  );
};

export default GroupChatAddMembersModal;
