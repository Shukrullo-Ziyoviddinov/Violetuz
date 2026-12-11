import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import UserAvatar from '../../UserAvatar/UserAvatar';
import { normalizeUsername } from '../../../store/slices/userUtils';
import { useModalHardwareBack } from '../../../useModalHardwareBack';
import { setGroupWriteAccess } from '../../../api/groupsApi';
import { writeAccessOf } from './groupChatPowers';
import GroupChatGlobalModal from './GroupChatGlobalModal';
import GroupChatRadio from './GroupChatRadio';
import './GroupChatManageModal.css';

const WRITE_WHO = [
  { id: 'all', uz: 'Hamma', ru: 'Все' },
  { id: 'admins', uz: 'Adminlar', ru: 'Админы' },
  { id: 'none', uz: 'Hech kim', ru: 'Никто' },
];

const MOBILE_QUERY = '(max-width: 768px)';
const CLOSE_MS = 380;

const initialsOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const GroupChatManageModal = ({
  lang,
  group,
  closing = false,
  onClose,
  onExited,
  onGroupChange,
}) => {
  const ru = lang === 'ru';
  const name = String(group?.name || '').trim() || (ru ? 'Группа' : 'Guruh');
  const isPublic = group?.visibility === 'public';
  const username = normalizeUsername(group?.username);
  const privacy = isPublic
    ? (username ? `@${username}` : (ru ? 'Открытая' : 'Ommaviy'))
    : (ru ? 'Секретная · по ссылке' : 'Maxfiy · havola orqali');
  const avatarSrc = String(group?.avatar || '').trim();
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [writeOpen, setWriteOpen] = useState(false);
  const [writeClosing, setWriteClosing] = useState(false);
  const [writeWho, setWriteWho] = useState(() => writeAccessOf(group));
  const [writeBusy, setWriteBusy] = useState(false);
  const [writeError, setWriteError] = useState('');
  const onCloseRef = useRef(onClose);
  const onGroupChangeRef = useRef(onGroupChange);
  onGroupChangeRef.current = onGroupChange;
  const onExitedRef = useRef(onExited);
  onCloseRef.current = onClose;
  onExitedRef.current = onExited;

  const { releaseAll } = useModalHardwareBack({
    historyKey: 'violetGroupChatManage',
    isOpen: true,
    hasNested: writeOpen && !writeClosing,
    onNestedBack: () => setWriteClosing(true),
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
    if (writeOpen) setWriteClosing(true);
    const timer = window.setTimeout(() => onExitedRef.current?.(), CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [closing]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape' || closing) return;
      if (writeOpen && !writeClosing) return;
      event.stopImmediatePropagation();
      onCloseRef.current?.();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [closing, writeClosing, writeOpen]);

  const writeSaved = writeAccessOf(group);
  const writeLabel = WRITE_WHO.find((item) => item.id === writeSaved) || WRITE_WHO[0];

  const openWrite = () => {
    setWriteWho(writeSaved);
    setWriteError('');
    setWriteBusy(false);
    setWriteClosing(false);
    setWriteOpen(true);
  };

  const saveWriteWho = () => {
    if (writeBusy || writeClosing) return;
    const gid = String(group?.id || '').trim();
    if (!gid) return;
    if (writeWho === writeSaved) {
      setWriteClosing(true);
      return;
    }
    setWriteBusy(true);
    setWriteError('');
    setGroupWriteAccess(gid, writeWho)
      .then((row) => {
        if (row?.id) onGroupChangeRef.current?.(row);
        setWriteClosing(true);
      })
      .catch((err) => {
        setWriteError(String(err?.message || (ru ? 'Не удалось сохранить' : 'Saqlab bo‘lmadi')));
      })
      .finally(() => setWriteBusy(false));
  };

  const close = () => {
    if (closing) return;
    onCloseRef.current?.();
    releaseAll();
  };

  const opened = sheetOpen && !closing;
  const overlayClass = [
    'group-chat-manage-overlay',
    opened ? 'is-open' : '',
    closing ? 'is-closing' : '',
    mobile ? '' : 'is-desktop',
  ].filter(Boolean).join(' ');
  const sheetClass = [
    'group-chat-manage-sheet',
    mobile ? 'is-mobile' : 'is-desktop',
    opened ? 'is-open' : '',
    closing ? 'is-closing' : '',
  ].filter(Boolean).join(' ');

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
        aria-labelledby="group-chat-manage-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="group-chat-manage-top">
          <button
            type="button"
            className="group-chat-manage-back"
            onClick={close}
            aria-label={ru ? 'Назад' : 'Orqaga'}
          >
            <i className="fa-solid fa-angle-left" aria-hidden="true" />
          </button>
          <h2 id="group-chat-manage-title" className="group-chat-manage-title">
            {ru ? 'Управление' : 'Boshqaruv'}
          </h2>
        </header>

        <div className="group-chat-manage-body">
          <p className="group-chat-manage-label">{ru ? 'ОБЩЕЕ' : 'UMUMIY'}</p>
          <button type="button" className="group-chat-manage-group">
            <span className="group-chat-manage-group-avatar">
              <UserAvatar
                src={avatarSrc}
                className="group-chat-manage-group-img"
                fallback={<span>{initialsOf(name)}</span>}
              />
            </span>
            <span className="group-chat-manage-group-copy">
              <span className="group-chat-manage-group-name">{name}</span>
              <span className="group-chat-manage-group-meta">{privacy}</span>
            </span>
            <i className="fa-solid fa-angle-down" aria-hidden="true" />
          </button>
          <p className="group-chat-manage-hint">
            {ru
              ? 'Название, фото, описание, тип и имя пользователя меняются здесь.'
              : 'Nomi, rasmi, tavsifi, turi va username shu yerda o‘zgartiriladi.'}
          </p>

          <p className="group-chat-manage-label">{ru ? 'КТО ЧТО МОЖЕТ' : 'KIM NIMA QILA OLADI'}</p>
          <button
            type="button"
            className="group-chat-manage-row"
            onClick={openWrite}
          >
            <span>{ru ? 'Писать сообщения' : 'Xabar yozish'}</span>
            <span className="group-chat-manage-row-value">
              {ru ? writeLabel.ru : writeLabel.uz}
              <i className="fa-solid fa-angle-right" aria-hidden="true" />
            </span>
          </button>
          <button type="button" className="group-chat-manage-row">
            <span>{ru ? 'Начать сеанс' : 'Seans boshlash'}</span>
            <span className="group-chat-manage-row-value">
              {ru ? 'Админы' : 'Adminlar'}
              <i className="fa-solid fa-angle-right" aria-hidden="true" />
            </span>
          </button>
          <div className="group-chat-manage-row is-switch">
            <span className="group-chat-manage-row-text">
              <span>{ru ? 'Отправлять медиа' : 'Media yuborish'}</span>
              <span className="group-chat-manage-row-sub">
                {ru ? 'Фото, видео, голосовые' : 'Rasm, video, ovozli xabar'}
              </span>
            </span>
            <span className="group-chat-manage-switch is-on" aria-hidden="true">
              <span className="group-chat-manage-knob" />
            </span>
          </div>
        </div>
      </section>
      {writeOpen ? (
        <GroupChatGlobalModal
          title={ru ? 'Писать сообщения' : 'Xabar yozish'}
          historyKey="violetGroupChatManageWrite"
          closing={writeClosing || closing}
          onClose={() => setWriteClosing(true)}
          onExited={() => {
            setWriteOpen(false);
            setWriteClosing(false);
          }}
        >
          <div className="group-chat-global-options" role="radiogroup" aria-label={ru ? 'Кто может писать' : 'Kim yozishi mumkin'}>
            {WRITE_WHO.map((item) => {
              const on = writeWho === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className="group-chat-global-option"
                  disabled={writeBusy}
                  onClick={() => {
                    if (writeBusy) return;
                    setWriteWho(item.id);
                    setWriteError('');
                  }}
                >
                  <span>{ru ? item.ru : item.uz}</span>
                  <GroupChatRadio on={on} />
                </button>
              );
            })}
          </div>
          {writeError ? <p className="group-chat-global-error">{writeError}</p> : null}
          <button
            type="button"
            className="group-chat-global-save"
            disabled={writeBusy}
            onClick={saveWriteWho}
          >
            {ru ? 'Сохранить' : 'Saqlash'}
          </button>
        </GroupChatGlobalModal>
      ) : null}
    </div>,
    document.body
  );
};

export default GroupChatManageModal;
