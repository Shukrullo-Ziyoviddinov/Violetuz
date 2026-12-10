import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import UserAvatar from '../../UserAvatar/UserAvatar';
import ScrollTouch from '../../ScrollTouch/ScrollTouch';
import { useModalHardwareBack } from '../../../useModalHardwareBack';
import { reactionTypesOf, sameId } from './groupChatReactions';
import './GroupChatReactionsModal.css';

const CLOSE_MS = 340;

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const initialsOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const GroupChatReactionsModal = ({
  reactions = [],
  members = [],
  selfId = '',
  selfName = '',
  selfAvatar = '',
  lang = 'uz',
  onClose,
}) => {
  const ru = lang === 'ru';
  const [opened, setOpened] = useState(() => reducedMotion());
  const [exiting, setExiting] = useState(false);
  const [filter, setFilter] = useState('');
  const closeTimerRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const exitingRef = useRef(false);
  onCloseRef.current = onClose;

  const types = useMemo(() => reactionTypesOf(reactions), [reactions]);
  const byId = useMemo(() => new Map(
    (Array.isArray(members) ? members : []).map((person) => [String(person.id || '').toLowerCase(), person])
  ), [members]);

  const personOf = useCallback((userId, row = {}) => {
    if (sameId(userId, selfId)) return { name: selfName, avatar: selfAvatar };
    const known = byId.get(String(userId || '').toLowerCase()) || {};
    return {
      name: known.name || row.name || '',
      avatar: known.avatar || row.avatar || '',
    };
  }, [byId, selfAvatar, selfId, selfName]);

  const rows = useMemo(() => {
    const list = (Array.isArray(reactions) ? reactions : [])
      .filter((row) => row?.userId && row?.emoji)
      .filter((row) => !filter || row.emoji === filter)
      .sort((left, right) => new Date(right.at || 0) - new Date(left.at || 0));
    return list.map((row) => ({
      ...row,
      person: personOf(row.userId, row),
    }));
  }, [filter, personOf, reactions]);

  const finishClose = useCallback(() => {
    onCloseRef.current?.();
  }, []);

  const requestClose = useCallback(() => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    if (reducedMotion()) {
      finishClose();
      return;
    }
    setExiting(true);
    setOpened(false);
    closeTimerRef.current = window.setTimeout(finishClose, CLOSE_MS);
  }, [finishClose]);

  const { releaseHistory } = useModalHardwareBack({
    historyKey: 'violetGroupReacts',
    isOpen: true,
    onCloseFromHardware: requestClose,
  });

  const closeFromUi = useCallback(() => {
    requestClose();
    releaseHistory();
  }, [releaseHistory, requestClose]);

  useEffect(() => {
    if (reducedMotion()) {
      setOpened(true);
      return undefined;
    }
    const id = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setOpened(true));
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  useEffect(() => () => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
  }, []);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') closeFromUi();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeFromUi]);

  useEffect(() => {
    if (filter && !types.some((type) => type.emoji === filter)) setFilter('');
  }, [filter, types]);

  const overlayClass = [
    'group-reacts-overlay',
    opened ? 'is-open' : '',
    exiting ? 'is-closing' : '',
  ].filter(Boolean).join(' ');

  const modalClass = [
    'group-reacts-modal',
    opened ? 'is-open' : '',
    exiting ? 'is-closing' : '',
  ].filter(Boolean).join(' ');

  return createPortal(
    <>
      <div className={overlayClass} onClick={closeFromUi} />
      <div
        className={modalClass}
        role="dialog"
        aria-modal="true"
        aria-label={ru ? 'Реакции' : 'Reaksiyalar'}
      >
        <div className="group-reacts-sheet-top">
          <span className="group-reacts-handle" aria-hidden="true" />
          <div className="group-reacts-head">
            <h2>{ru ? 'Реакции' : 'Reaksiyalar'}</h2>
            <button
              type="button"
              className="group-reacts-close"
              onClick={closeFromUi}
              aria-label={ru ? 'Закрыть' : 'Yopish'}
            >
              ×
            </button>
          </div>
        </div>
        <ScrollTouch className="group-reacts-filters">
          <div className="group-reacts-filters-row">
            <button
              type="button"
              className={`group-reacts-filter${!filter ? ' is-on' : ''}`}
              onClick={() => setFilter('')}
            >
              <span>{ru ? 'Все' : 'Hammasi'}</span>
              <span className="group-reacts-filter-count">{reactions.filter((row) => row?.emoji).length}</span>
            </button>
            {types.map((type) => (
              <button
                key={type.emoji}
                type="button"
                className={`group-reacts-filter${filter === type.emoji ? ' is-on' : ''}`}
                onClick={() => setFilter(type.emoji)}
              >
                <span className="group-reacts-filter-emoji">{type.emoji}</span>
                <span className="group-reacts-filter-count">{type.count}</span>
              </button>
            ))}
          </div>
        </ScrollTouch>
        <div className="group-reacts-list">
          {rows.map((row) => (
            <div key={`${row.userId}:${row.emoji}:${row.at || ''}`} className="group-reacts-row">
              <span className="group-reacts-row-avatar">
                <UserAvatar
                  src={row.person.avatar}
                  className="group-reacts-row-avatar-img"
                  alt=""
                  fallback={<span>{initialsOf(row.person.name)}</span>}
                />
              </span>
              <span className="group-reacts-row-name">{row.person.name || (ru ? 'Участник' : 'A‘zo')}</span>
              {filter ? null : <span className="group-reacts-row-emoji">{row.emoji}</span>}
            </div>
          ))}
        </div>
      </div>
    </>,
    document.body
  );
};

export default GroupChatReactionsModal;
