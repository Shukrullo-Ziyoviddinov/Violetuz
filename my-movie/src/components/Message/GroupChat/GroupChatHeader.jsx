import React, { useEffect, useId, useState } from 'react';
import UserAvatar from '../../UserAvatar/UserAvatar';
import { useModalHardwareBack } from '../../../useModalHardwareBack';
import GroupChatHeaderMenu from './GroupChatHeaderMenu';

const initialsOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const GroupChatHeader = ({ group, onBack, lang, filmCount = 0, onMenuSelect, onOpenProfile }) => {
  const ru = lang === 'ru';
  const name = String(group?.name || '').trim();
  const memberCount = Array.isArray(group?.members) && group.members.length
    ? group.members.length
    : Number(group?.memberCount) || 0;
  const memberLabel = `${memberCount} ${ru ? 'подписчиков' : 'obunachi'}`;
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const groupKey = group?.id || '';
  const { releaseAll, abandonHistory } = useModalHardwareBack({
    historyKey: 'violetGroupChatHeaderMenu',
    isOpen: menuOpen,
    onCloseFromHardware: () => setMenuOpen(false),
  });

  const closeMenuThen = (after) => {
    const finish = () => {
      setMenuOpen(false);
      after?.();
    };
    if (window.history.state?.violetGroupChatHeaderMenu) {
      let done = false;
      const onPop = () => {
        if (done) return;
        done = true;
        window.removeEventListener('popstate', onPop);
        finish();
      };
      window.addEventListener('popstate', onPop);
      abandonHistory();
      window.history.back();
      return;
    }
    abandonHistory();
    finish();
  };

  useEffect(() => {
    setMenuOpen(false);
  }, [groupKey]);

  return (
    <header className={`chat-header${menuOpen ? ' is-menu-open' : ''}`}>
      <button type="button" className="chat-back" onClick={onBack} aria-label={ru ? 'Назад' : 'Orqaga'}>
        ‹
      </button>
      {name ? (
        <button type="button" className="chat-header-person" onClick={() => onOpenProfile?.()}>
          <span className="chat-header-avatar" aria-hidden="true">
            <span className="chat-header-avatar-face">
              <UserAvatar
                src={group?.avatar}
                className="chat-header-avatar-img"
                fallback={<span>{initialsOf(name)}</span>}
              />
            </span>
          </span>
          <span className="chat-header-text">
            <span className="chat-header-name">{name}</span>
            <span className="chat-header-username">{memberLabel}</span>
          </span>
        </button>
      ) : null}
      {name ? (
        <span className="chat-header-tools">
          <span className="chat-header-popcorn" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8a2 2 0 0 0 0-4 2 2 0 0 0-4 0 2 2 0 0 0-4 0 2 2 0 0 0-4 0 2 2 0 0 0 0 4" />
              <path d="M10 22 9 8" />
              <path d="m14 22 1-14" />
              <path d="M20 8c.5 0 .9.4.8 1l-2.6 12c-.1.5-.7 1-1.2 1H7c-.6 0-1.1-.4-1.2-1L3.2 9c-.1-.6.3-1 .8-1Z" />
            </svg>
          </span>
          <button
            type="button"
            className={`chat-header-more${menuOpen ? ' is-open' : ''}`}
            aria-label={ru ? 'Ещё' : 'Yana'}
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={() => (menuOpen ? releaseAll() : setMenuOpen(true))}
          >
            <i className="fa-solid fa-ellipsis-vertical" aria-hidden="true" />
          </button>
        </span>
      ) : null}
      {name ? (
        <GroupChatHeaderMenu
          id={menuId}
          open={menuOpen}
          lang={lang}
          filmCount={filmCount}
          onClose={() => releaseAll()}
          onSelect={(action) => {
            closeMenuThen(() => onMenuSelect?.(action));
          }}
        />
      ) : null}
    </header>
  );
};

export default GroupChatHeader;
