import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { prefetchChatThread } from '../Message/Chat/chatThreadCache';
import './ProfileFollowingMore.css';

const stopRow = (event) => {
  event.stopPropagation();
};

const ProfileFollowingMore = ({ userId, entityType }) => {
  const { i18n } = useTranslation();
  const ru = String(i18n.language || '').startsWith('ru');
  const navigate = useNavigate();
  const { profile } = useAuth();
  const id = String(userId || '').trim();
  const meId = String(profile?.id || '').trim();
  const kind = String(entityType || '');
  const showMessage = kind === 'user' || kind === 'channel';
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({});
  const wrapperRef = useRef(null);
  const triggerRef = useRef(null);
  const dropdownRef = useRef(null);
  const dropdownId = useId();

  useLayoutEffect(() => {
    if (!open) return undefined;
    const update = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const menuW = dropdownRef.current?.offsetWidth || 168;
      const menuH = dropdownRef.current?.offsetHeight || 52;
      const gap = 6;
      const left = Math.min(Math.max(8, rect.right - menuW), window.innerWidth - menuW - 8);
      let top = rect.bottom + gap;
      if (top + menuH > window.innerHeight - 8) {
        top = Math.max(8, rect.top - menuH - gap);
      }
      setPosition({
        position: 'fixed',
        top,
        left,
        zIndex: 2900,
      });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const outside = (event) => {
      if (
        !wrapperRef.current?.contains(event.target) &&
        !dropdownRef.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    };
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const openChat = () => {
    setOpen(false);
    if (!id || kind !== 'user') return;
    prefetchChatThread(id, meId);
    navigate(`/chats/${id}`);
  };

  const dropdown = (
    <div
      ref={dropdownRef}
      id={dropdownId}
      className={`profile-following-more-dropdown${open ? ' is-open' : ''}`}
      style={position}
      inert={!open}
      onClick={stopRow}
      onPointerDown={stopRow}
    >
      {showMessage ? (
        <button
          type="button"
          className="profile-following-more-item"
          onPointerDown={() => {
            if (id && kind === 'user') prefetchChatThread(id, meId);
          }}
          onClick={openChat}
        >
          <i className="fa-solid fa-message" aria-hidden="true" />
          <span>{ru ? 'Сообщение' : 'Xabar'}</span>
        </button>
      ) : null}
    </div>
  );

  return (
    <div
      ref={wrapperRef}
      className="profile-following-more"
      onClick={stopRow}
      onPointerDown={stopRow}
      onKeyDown={stopRow}
    >
      <button
        ref={triggerRef}
        type="button"
        className="profile-following-more-btn"
        aria-label={ru ? 'Ещё' : 'Yana'}
        aria-expanded={open}
        aria-controls={dropdownId}
        onClick={() => setOpen((prev) => !prev)}
      >
        <i className="fa-solid fa-ellipsis-vertical" aria-hidden="true" />
      </button>
      {typeof document !== 'undefined' ? createPortal(dropdown, document.body) : dropdown}
    </div>
  );
};

export default ProfileFollowingMore;
