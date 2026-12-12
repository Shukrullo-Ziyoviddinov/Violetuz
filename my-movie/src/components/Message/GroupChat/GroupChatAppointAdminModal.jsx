import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import UserAvatar from '../../UserAvatar/UserAvatar';
import { appointGroupAdmin } from '../../../api/groupsApi';
import { useModalHardwareBack } from '../../../useModalHardwareBack';
import {
  ADMIN_TITLE_MAX,
  DEFAULT_ADMIN_TITLE,
  adminIdsOf,
  adminRightsOf,
  adminTitleOf,
  grantableAdminRightRows,
  grantableAdminRights,
  pinAccessOf,
} from './groupChatPowers';
import './GroupChatAppointAdminModal.css';

const MOBILE_QUERY = '(max-width: 768px)';
const CLOSE_MS = 380;

const initialsOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const GroupChatAppointAdminModal = ({
  lang,
  groupId = '',
  group,
  person,
  meId = '',
  closing = false,
  onClose,
  onExited,
  onAppointed,
}) => {
  const ru = lang === 'ru';
  const name = String(person?.name || '').trim() || (ru ? 'Участник' : 'A’zo');
  const personId = String(person?.id || '').trim().toLowerCase();
  const managing = adminIdsOf(group).some((id) => String(id || '').trim().toLowerCase() === personId);
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [title, setTitle] = useState(() => (
    managing
      ? (adminTitleOf(person, group) || DEFAULT_ADMIN_TITLE)
      : DEFAULT_ADMIN_TITLE
  ));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rights, setRights] = useState(() => {
    const saved = managing ? adminRightsOf(group, personId) : {};
    const draft = {};
    grantableAdminRightRows({ group, meId }).forEach((row) => {
      draft[row.id] = managing ? saved[row.id] === true : row.defaultOn === true;
    });
    return grantableAdminRights({ group, meId, draft });
  });
  const titleRef = useRef(null);
  const busyRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const onExitedRef = useRef(onExited);
  onCloseRef.current = onClose;
  onExitedRef.current = onExited;
  busyRef.current = busy;

  const { releaseAll } = useModalHardwareBack({
    historyKey: 'violetGroupChatAppointAdmin',
    isOpen: true,
    onCloseFromHardware: () => {
      if (busyRef.current) return;
      onCloseRef.current?.();
    },
  });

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

  const close = () => {
    if (closing || busy) return;
    onCloseRef.current?.();
    releaseAll();
  };

  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape' || closing || busy) return;
      event.stopImmediatePropagation();
      close();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [busy, close, closing]);

  const save = async () => {
    if (busy || closing) return;
    const id = String(person?.id || '').trim();
    if (!id || !groupId) return;
    setBusy(true);
    setError('');
    try {
      const row = await appointGroupAdmin(groupId, {
        userId: id,
        title,
        rights: grantableAdminRights({ group, meId, draft: rights }),
      });
      onAppointed?.(row);
      onCloseRef.current?.();
      releaseAll();
    } catch (err) {
      setError(String(err?.message || (ru ? 'Не удалось назначить' : 'Tayinlab bo‘lmadi')));
      setBusy(false);
    }
  };

  const opened = sheetOpen && !closing;
  const overlayClass = [
    'group-chat-appoint-overlay',
    opened ? 'is-open' : '',
    closing ? 'is-closing' : '',
    mobile ? '' : 'is-desktop',
  ].filter(Boolean).join(' ');
  const sheetClass = [
    'group-chat-appoint-sheet',
    mobile ? 'is-mobile' : 'is-desktop',
    opened ? 'is-open' : '',
    closing ? 'is-closing' : '',
  ].filter(Boolean).join(' ');

  const rows = useMemo(
    () => grantableAdminRightRows({ group, meId }),
    [group, meId]
  );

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
        aria-labelledby="group-chat-appoint-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="group-chat-appoint-top">
          <button
            type="button"
            className="group-chat-appoint-back"
            onClick={close}
            aria-label={ru ? 'Назад' : 'Orqaga'}
          >
            <i className="fa-solid fa-angle-left" aria-hidden="true" />
          </button>
          <h2 id="group-chat-appoint-title" className="group-chat-appoint-heading">
            {ru ? 'Права админа' : 'Admin huquqlari'}
          </h2>
        </header>

        <div className="group-chat-appoint-body">
          <div className="group-chat-appoint-person">
            <span className="group-chat-appoint-avatar">
              <UserAvatar
                src={person?.avatar}
                className="group-chat-appoint-avatar-img"
                fallback={<span>{initialsOf(name)}</span>}
              />
            </span>
            <span className="group-chat-appoint-copy">
              <span className="group-chat-appoint-name">{name}</span>
              <span className="group-chat-appoint-sub">
                {managing ? (ru ? 'Админ' : 'Admin') : (ru ? 'Новый админ' : 'Yangi admin')}
              </span>
            </span>
            <span className="group-chat-appoint-chip">ADMIN</span>
          </div>

          <label className="group-chat-appoint-field">
            <span className="group-chat-appoint-label">{ru ? 'Название роли' : 'Lavozim nomi'}</span>
            <span className="group-chat-appoint-input-wrap">
              <input
                ref={titleRef}
                className="group-chat-appoint-input"
                value={title}
                maxLength={ADMIN_TITLE_MAX}
                onChange={(event) => setTitle(event.target.value)}
              />
              <button
                type="button"
                className="group-chat-appoint-edit"
                aria-label={ru ? 'Изменить' : 'O‘zgartirish'}
                onClick={() => titleRef.current?.focus()}
              >
                <i className="fa-solid fa-pen" aria-hidden="true" />
              </button>
            </span>
          </label>

          <p className="group-chat-appoint-rights-label">{ru ? 'Права' : 'HUQUQLAR'}</p>
          <div className="group-chat-appoint-rights">
            {rows.map((row) => {
              const pinLocked = row.id === 'pinMessage' && pinAccessOf(group) === 'all';
              return (
              <div key={row.id} className={`group-chat-appoint-right${pinLocked ? ' is-locked' : ''}`}>
                <span className="group-chat-appoint-right-text">
                  <span>{ru ? row.ru : row.uz}</span>
                  <span className="group-chat-appoint-right-sub">{ru ? row.subRu : row.subUz}</span>
                </span>
                <button
                  type="button"
                  className={`group-chat-appoint-switch${rights[row.id] ? ' is-on' : ''}`}
                  role="switch"
                  aria-checked={rights[row.id] === true}
                  disabled={pinLocked}
                  onClick={() => {
                    if (pinLocked) return;
                    setRights((prev) => grantableAdminRights({
                      group,
                      meId,
                      draft: { ...prev, [row.id]: !prev[row.id] },
                    }));
                  }}
                >
                  <span className="group-chat-appoint-knob" />
                </button>
              </div>
              );
            })}
          </div>
          {error ? <p className="group-chat-appoint-error">{error}</p> : null}
        </div>

        <div className="group-chat-appoint-foot">
          <button
            type="button"
            className="group-chat-appoint-save"
            onClick={save}
            disabled={busy}
          >
            {busy
              ? (ru ? 'Сохранение…' : 'Saqlanmoqda…')
              : managing
                ? (ru ? 'Сохранить' : 'Saqlash')
                : (ru ? 'Сделать админом' : 'Admin qilish')}
          </button>
        </div>
      </section>
    </div>,
    document.body
  );
};

export default GroupChatAppointAdminModal;
