import React, { useEffect, useId, useState } from 'react';
import UserAvatar from '../../UserAvatar/UserAvatar';
import { normalizeUsername } from '../../../store/slices/userUtils';
import { useModalHardwareBack } from '../../../useModalHardwareBack';
import ChatHeaderMenu from './ChatHeaderMenu';

const initialsOf = (name, firstOnly = false) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (firstOnly) return parts[0][0].toUpperCase();
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const ChatHeader = ({ peer, onBack, lang, online = false, blockedMe = false, blockedByMe = false, filmCount = 0, onMenuSelect }) => {
  const name = peer?.name || '';
  const username = normalizeUsername(peer?.username);
  const usernameLabel = username ? `@${username}` : '';
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const peerKey = peer?.id || peer?.username || '';
  const { releaseAll, abandonHistory } = useModalHardwareBack({
    historyKey: 'violetChatHeaderMenu',
    isOpen: menuOpen,
    onCloseFromHardware: () => setMenuOpen(false),
  });

  const closeMenuSoft = () => {
    abandonHistory();
    setMenuOpen(false);
  };

  const closeMenuThen = (after) => {
    const finish = () => {
      setMenuOpen(false);
      after?.();
    };
    if (window.history.state?.violetChatHeaderMenu) {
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
    closeMenuSoft();
  }, [peerKey]);

  return (
    <header className={`chat-header${menuOpen ? ' is-menu-open' : ''}`}>
      <button type="button" className="chat-back" onClick={onBack} aria-label={lang === 'ru' ? 'Назад' : 'Orqaga'}>
        ‹
      </button>
      {name ? (
        <span className="chat-header-person">
          <span className="chat-header-avatar" aria-hidden="true">
            <span className={`chat-header-avatar-face${peer?.hideAvatar ? ' is-blocked-face' : ''}`}>
              <UserAvatar
                src={peer?.hideAvatar ? '' : peer?.avatar}
                className="chat-header-avatar-img"
                fallback={<span>{initialsOf(name, peer?.hideAvatar === true)}</span>}
              />
            </span>
            {blockedMe || peer?.hideAvatar ? (
              <span className="chat-header-dot is-blocked" />
            ) : online ? (
              <span className="chat-header-dot" />
            ) : null}
          </span>
          <span className="chat-header-text">
            <span className="chat-header-name">{name}</span>
            {usernameLabel ? <span className="chat-header-username">{usernameLabel}</span> : null}
          </span>
        </span>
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
            aria-label={lang === 'ru' ? 'Ещё' : 'Yana'}
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={() => (menuOpen ? releaseAll() : setMenuOpen(true))}
          >
            <i className="fa-solid fa-ellipsis-vertical" aria-hidden="true" />
          </button>
        </span>
      ) : null}
      {name ? (
        <ChatHeaderMenu
          id={menuId}
          open={menuOpen}
          lang={lang}
          filmCount={filmCount}
          blockedByMe={blockedByMe}
          onClose={() => releaseAll()}
          onSelect={(action) => {
            closeMenuThen(() => onMenuSelect?.(action));
          }}
        />
      ) : null}
    </header>
  );
};

export default ChatHeader;
