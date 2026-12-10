import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import UserAvatar from '../../UserAvatar/UserAvatar';
import { normalizeUsername } from '../../../store/slices/userUtils';
import { useModalHardwareBack } from '../../../useModalHardwareBack';
import GroupChatMembersFilter from './GroupChatMembersFilter';
import { adminTitleOf } from './groupChatPowers';
import './GroupChatMembersModal.css';

const MOBILE_QUERY = '(max-width: 768px)';
const CLOSE_MS = 380;

const initialsOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const memberSearchHaystack = (person) => {
  const name = String(person?.name || '').trim().toLowerCase();
  const username = normalizeUsername(person?.username).toLowerCase();
  return `${name} ${username}`.trim();
};

const memberMatchesQuery = (person, query) => {
  const needle = normalizeUsername(query).toLowerCase();
  if (!needle) return true;
  return memberSearchHaystack(person).includes(needle);
};

const memberKeyOf = (person) => String(person?.id || '').trim().toLowerCase();

const GroupChatMembersModal = ({
  lang,
  members = [],
  memberCount = 0,
  group,
  ownerId = '',
  adminIds = [],
  selfId = '',
  onlineIds = {},
  colorStyle,
  closing = false,
  restored = false,
  onClose,
  onExited,
  onOpenMember,
  onOpenActions,
  actionsOpen = false,
}) => {
  const ru = lang === 'ru';
  const people = Array.isArray(members) ? members : [];
  const count = people.length || Number(memberCount) || 0;
  const me = String(selfId || '').trim().toLowerCase();
  const owner = String(ownerId || '').trim().toLowerCase();
  const ownerBadge = ru ? 'ВЛАДЕЛЕЦ' : 'EGASI';
  const adminSet = useMemo(() => {
    const set = new Set();
    (Array.isArray(adminIds) ? adminIds : []).forEach((id) => {
      const key = String(id || '').trim().toLowerCase();
      if (key) set.add(key);
    });
    return set;
  }, [adminIds]);
  const isAdminMember = (person) => {
    const id = memberKeyOf(person);
    if (!id) return false;
    if (id === owner) return true;
    if (adminSet.has(id)) return true;
    return Boolean(String(person?.adminTitle || '').trim());
  };
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches);
  const [sheetOpen, setSheetOpen] = useState(() => restored === true);
  const [skipEnter, setSkipEnter] = useState(() => restored === true);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const isOnlineMember = (person) => {
    const id = memberKeyOf(person);
    if (!id) return false;
    if (me && id === me) return true;
    if (onlineIds[id] === true) return true;
    return person?.online === true;
  };
  const onlineCount = useMemo(
    () => people.filter(isOnlineMember).length,
    [people, onlineIds, me]
  );
  const adminCount = useMemo(
    () => people.filter(isAdminMember).length,
    [people, owner, adminSet]
  );
  const shown = useMemo(
    () => people.filter((person) => {
      if (!memberMatchesQuery(person, query)) return false;
      if (filter === 'online') return isOnlineMember(person);
      if (filter === 'admins') return isAdminMember(person);
      return true;
    }),
    [people, query, filter, onlineIds, me, owner, adminSet]
  );
  const onCloseRef = useRef(onClose);
  const onExitedRef = useRef(onExited);
  onCloseRef.current = onClose;
  onExitedRef.current = onExited;
  const { releaseAll } = useModalHardwareBack({
    historyKey: 'violetGroupChatMembers',
    isOpen: true,
    hasNested: actionsOpen,
    onCloseFromHardware: () => onCloseRef.current?.(),
  });

  useEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY);
    const apply = () => setMobile(media.matches);
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, []);

  useEffect(() => {
    if (!skipEnter) return undefined;
    const timer = window.setTimeout(() => setSkipEnter(false), 80);
    return () => window.clearTimeout(timer);
  }, [skipEnter]);

  useEffect(() => {
    if (restored) {
      setSheetOpen(true);
      return undefined;
    }
    let inner = 0;
    const outer = window.requestAnimationFrame(() => {
      inner = window.requestAnimationFrame(() => setSheetOpen(true));
    });
    return () => {
      window.cancelAnimationFrame(outer);
      window.cancelAnimationFrame(inner);
    };
  }, [restored]);

  useEffect(() => {
    if (!closing) return undefined;
    const timer = window.setTimeout(() => onExitedRef.current?.(), CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [closing]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape' || closing || actionsOpen) return;
      onCloseRef.current?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [actionsOpen, closing]);

  const close = () => {
    if (closing) return;
    onCloseRef.current?.();
    releaseAll();
  };

  const opened = sheetOpen && !closing;
  const overlayClass = [
    'group-chat-members-overlay',
    opened ? 'is-open' : '',
    closing ? 'is-closing' : '',
    skipEnter && !closing ? 'is-restored' : '',
    mobile ? '' : 'is-desktop',
  ].filter(Boolean).join(' ');
  const sheetClass = [
    'group-chat-members-sheet',
    mobile ? 'is-mobile' : 'is-desktop',
    opened ? 'is-open' : '',
    closing ? 'is-closing' : '',
    skipEnter && !closing ? 'is-restored' : '',
  ].filter(Boolean).join(' ');

  return createPortal(
    <div
      className={overlayClass}
      onClick={(event) => {
        if (event.target !== event.currentTarget || closing || actionsOpen) return;
        close();
      }}
    >
      <section
        className={sheetClass}
        style={colorStyle}
        role="dialog"
        aria-modal="true"
        aria-labelledby="group-chat-members-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="group-chat-members-top">
          <button
            type="button"
            className="group-chat-members-back"
            onClick={close}
            aria-label={ru ? 'Назад' : 'Orqaga'}
          >
            <i className="fa-solid fa-angle-left" aria-hidden="true" />
          </button>
          <h2 id="group-chat-members-title" className="group-chat-members-title">
            {ru ? 'Участники' : 'A’zolar'}
            <span> · {count}</span>
          </h2>
        </header>
        <label className="group-chat-members-search">
          <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={ru ? 'Поиск участников' : 'A’zolarni qidirish'}
            autoComplete="off"
            enterKeyHint="search"
          />
        </label>
        <GroupChatMembersFilter
          lang={lang}
          memberCount={count}
          onlineCount={onlineCount}
          adminCount={adminCount}
          active={filter}
          onChange={setFilter}
        />
        <div className="group-chat-members-list">
          {shown.map((person, index) => {
            const id = String(person?.id || '').trim();
            const key = String(person?.id || '').trim().toLowerCase();
            const blocked = person?.blockedMe === true;
            const mine = Boolean(me) && key === me;
            const isOwner = Boolean(owner) && key === owner;
            const title = adminTitleOf(person, group);
            const label = String(person?.name || '').trim() || (ru ? 'Участник' : 'A’zo');
            return (
              <div key={id || `member-${index}`} className="group-chat-members-row">
                <button
                  type="button"
                  className="group-chat-members-main"
                  onClick={() => {
                    if (!id) return;
                    onOpenMember?.(id);
                  }}
                >
                  <span className="group-chat-members-avatar">
                    <UserAvatar
                      src={person?.avatar}
                      className="group-chat-members-avatar-img"
                      fallback={<span>{initialsOf(label)}</span>}
                    />
                    {blocked ? (
                      <span className="group-chat-members-dot is-blocked" />
                    ) : isOnlineMember(person) ? (
                      <span className="group-chat-members-dot" />
                    ) : null}
                  </span>
                  <span className="group-chat-members-text">
                    <span className="group-chat-members-name">{label}</span>
                    {person?.username ? (
                      <span className="group-chat-members-user">@{normalizeUsername(person.username)}</span>
                    ) : null}
                  </span>
                  {isOwner ? (
                    <span className="group-chat-member-owner">{ownerBadge}</span>
                  ) : title ? (
                    <span className="group-chat-member-title">{title}</span>
                  ) : null}
                </button>
                {mine ? null : (
                  <button
                    type="button"
                    className="group-chat-members-more"
                    aria-label={ru ? 'Ещё' : 'Yana'}
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpenActions?.(person);
                    }}
                  >
                    <i className="fa-solid fa-ellipsis-vertical" aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>,
    document.body
  );
};

export default GroupChatMembersModal;
