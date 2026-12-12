import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import UserAvatar from '../../UserAvatar/UserAvatar';
import { normalizeUsername } from '../../../store/slices/userUtils';
import { useModalHardwareBack } from '../../../useModalHardwareBack';
import { deleteGroupRequest, setGroupAllowMedia, setGroupPinAccess, setGroupWriteAccess, unblockGroupMember } from '../../../api/groupsApi';
import { adminIdsOf, adminRightsOf, allowMediaOf, GROUP_ROLE, groupRoleOf, pinAccessOf, writeAccessOf } from './groupChatPowers';
import GroupChatGlobalModal from './GroupChatGlobalModal';
import GroupChatEditGroupForm from './GroupChatEditGroupForm';
import GroupChatDeleteGroupModal from './GroupChatDeleteGroupModal';
import GroupChatRadio from './GroupChatRadio';
import './GroupChatManageModal.css';

const WHO_OPTIONS = [
  { id: 'all', uz: 'Hamma', ru: 'Все' },
  { id: 'admins', uz: 'Adminlar', ru: 'Админы' },
  { id: 'none', uz: 'Hech kim', ru: 'Никто' },
];

const whoLabelOf = (id) => WHO_OPTIONS.find((item) => item.id === id) || WHO_OPTIONS[0];

const PIN_WHO = WHO_OPTIONS.filter((item) => item.id !== 'none');

const WhoPickSheet = ({
  ru,
  title,
  ariaLabel,
  historyKey,
  closing,
  onClose,
  onExited,
  value,
  onChange,
  onSave,
  busy = false,
  error = '',
  options = WHO_OPTIONS,
}) => (
  <GroupChatGlobalModal
    title={title}
    historyKey={historyKey}
    closing={closing}
    onClose={onClose}
    onExited={onExited}
  >
    <div className="group-chat-global-options" role="radiogroup" aria-label={ariaLabel}>
      {options.map((item) => {
        const on = value === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={on}
            className="group-chat-global-option"
            disabled={busy}
            onClick={() => {
              if (busy) return;
              onChange(item.id);
            }}
          >
            <span>{ru ? item.ru : item.uz}</span>
            <GroupChatRadio on={on} />
          </button>
        );
      })}
    </div>
    {error ? <p className="group-chat-global-error">{error}</p> : null}
    <button
      type="button"
      className="group-chat-global-save"
      disabled={busy}
      onClick={onSave}
    >
      {ru ? 'Сохранить' : 'Saqlash'}
    </button>
  </GroupChatGlobalModal>
);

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
  meId = '',
  closing = false,
  onClose,
  onExited,
  onGroupChange,
  onDeleted,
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
  const [sessionOpen, setSessionOpen] = useState(false);
  const [sessionClosing, setSessionClosing] = useState(false);
  const [sessionSaved, setSessionSaved] = useState('admins');
  const [sessionWho, setSessionWho] = useState('admins');
  const [mediaBusy, setMediaBusy] = useState(false);
  const [mediaWait, setMediaWait] = useState(null);
  const [pinOpen, setPinOpen] = useState(false);
  const [pinClosing, setPinClosing] = useState(false);
  const [pinWho, setPinWho] = useState(() => pinAccessOf(group));
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState('');
  const [blockedOpen, setBlockedOpen] = useState(false);
  const [blockedClosing, setBlockedClosing] = useState(false);
  const [unblockBusy, setUnblockBusy] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [editClosing, setEditClosing] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const onCloseRef = useRef(onClose);
  const onGroupChangeRef = useRef(onGroupChange);
  const onDeletedRef = useRef(onDeleted);
  onGroupChangeRef.current = onGroupChange;
  onDeletedRef.current = onDeleted;
  const onExitedRef = useRef(onExited);
  onCloseRef.current = onClose;
  onExitedRef.current = onExited;

  const { releaseAll } = useModalHardwareBack({
    historyKey: 'violetGroupChatManage',
    isOpen: true,
    hasNested: (writeOpen && !writeClosing) || (sessionOpen && !sessionClosing) || (pinOpen && !pinClosing) || (blockedOpen && !blockedClosing) || (editOpen && !editClosing) || deleteOpen,
    onNestedBack: () => {
      if (deleteOpen) return;
      if (editOpen && !editClosing) setEditClosing(true);
      else if (writeOpen && !writeClosing) setWriteClosing(true);
      else if (sessionOpen && !sessionClosing) setSessionClosing(true);
      else if (pinOpen && !pinClosing) setPinClosing(true);
      else if (blockedOpen && !blockedClosing) setBlockedClosing(true);
    },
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
    if (sessionOpen) setSessionClosing(true);
    if (pinOpen) setPinClosing(true);
    if (blockedOpen) setBlockedClosing(true);
    if (editOpen) setEditClosing(true);
    const timer = window.setTimeout(() => onExitedRef.current?.(), CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [closing]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape' || closing) return;
      if ((writeOpen && !writeClosing) || (sessionOpen && !sessionClosing) || (pinOpen && !pinClosing) || (blockedOpen && !blockedClosing) || (editOpen && !editClosing)) return;
      event.stopImmediatePropagation();
      onCloseRef.current?.();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [blockedClosing, blockedOpen, closing, editClosing, editOpen, pinClosing, pinOpen, sessionClosing, sessionOpen, writeClosing, writeOpen]);

  const writeSaved = writeAccessOf(group);
  const writeLabel = whoLabelOf(writeSaved);
  const sessionLabel = whoLabelOf(sessionSaved);
  const mediaOn = mediaWait == null ? allowMediaOf(group) : mediaWait;
  const pinSaved = pinAccessOf(group);
  const pinLabel = whoLabelOf(pinSaved);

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

  const openSession = () => {
    setSessionWho(sessionSaved);
    setSessionClosing(false);
    setSessionOpen(true);
  };

  const saveSessionWho = () => {
    if (sessionClosing) return;
    setSessionSaved(sessionWho);
    setSessionClosing(true);
  };

  const toggleMedia = () => {
    if (mediaBusy) return;
    const gid = String(group?.id || '').trim();
    if (!gid) return;
    const next = !mediaOn;
    setMediaBusy(true);
    setMediaWait(next);
    setGroupAllowMedia(gid, next)
      .then((row) => {
        if (row?.id) onGroupChangeRef.current?.(row);
      })
      .finally(() => {
        setMediaBusy(false);
        setMediaWait(null);
      });
  };

  const openPin = () => {
    setPinWho(pinSaved);
    setPinError('');
    setPinBusy(false);
    setPinClosing(false);
    setPinOpen(true);
  };

  const blockedPeople = Array.isArray(group?.blockedUsers) ? group.blockedUsers.filter((row) => row?.id) : [];
  const meRole = groupRoleOf({
    userId: meId,
    ownerId: group?.ownerId,
    adminIds: adminIdsOf(group),
  });
  const meRights = adminRightsOf(group, meId);
  const canUnblock = meRole === GROUP_ROLE.owner
    || meRights.blockMembers === true;

  const openBlocked = () => {
    setUnblockBusy('');
    setBlockedClosing(false);
    setBlockedOpen(true);
  };

  const unblockPerson = (person) => {
    const gid = String(group?.id || '').trim();
    const uid = String(person?.id || '').trim();
    if (!gid || !uid || unblockBusy || !canUnblock) return;
    setUnblockBusy(uid);
    unblockGroupMember(gid, uid)
      .then((row) => {
        if (row?.id) onGroupChangeRef.current?.(row);
      })
      .finally(() => setUnblockBusy(''));
  };

  const savePinWho = () => {
    if (pinBusy || pinClosing) return;
    const gid = String(group?.id || '').trim();
    if (!gid) return;
    if (pinWho === pinSaved) {
      setPinClosing(true);
      return;
    }
    setPinBusy(true);
    setPinError('');
    setGroupPinAccess(gid, pinWho)
      .then((row) => {
        if (row?.id) onGroupChangeRef.current?.(row);
        setPinClosing(true);
      })
      .catch((err) => {
        setPinError(String(err?.message || (ru ? 'Не удалось сохранить' : 'Saqlab bo‘lmadi')));
      })
      .finally(() => setPinBusy(false));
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
          <button
            type="button"
            className="group-chat-manage-group"
            onClick={() => {
              setEditClosing(false);
              setEditOpen(true);
            }}
          >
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
          <button type="button" className="group-chat-manage-row" onClick={openSession}>
            <span>{ru ? 'Управление сеансом' : 'Seans boshqarish'}</span>
            <span className="group-chat-manage-row-value">
              {ru ? sessionLabel.ru : sessionLabel.uz}
              <i className="fa-solid fa-angle-right" aria-hidden="true" />
            </span>
          </button>
          <button
            type="button"
            className="group-chat-manage-row is-switch"
            role="switch"
            aria-checked={mediaOn}
            disabled={mediaBusy}
            onClick={toggleMedia}
          >
            <span className="group-chat-manage-row-text">
              <span>{ru ? 'Отправлять медиа' : 'Media yuborish'}</span>
              <span className="group-chat-manage-row-sub">
                {ru ? 'Фото, видео, голосовые' : 'Rasm, video, ovozli xabar'}
              </span>
            </span>
            <span className={`group-chat-manage-switch${mediaOn ? ' is-on' : ''}`} aria-hidden="true">
              <span className="group-chat-manage-knob" />
            </span>
          </button>
          <button type="button" className="group-chat-manage-row" onClick={openPin}>
            <span>{ru ? 'Закреплять сообщения' : 'Xabarlarni qadash'}</span>
            <span className="group-chat-manage-row-value">
              {ru ? pinLabel.ru : pinLabel.uz}
              <i className="fa-solid fa-angle-right" aria-hidden="true" />
            </span>
          </button>
          <button type="button" className="group-chat-manage-row" onClick={openBlocked}>
            <span>{ru ? 'Заблокированные' : 'Bloklangan foydalanuvchilar'}</span>
            <span className="group-chat-manage-row-value">
              {blockedPeople.length ? blockedPeople.length : ''}
              <i className="fa-solid fa-angle-right" aria-hidden="true" />
            </span>
          </button>
          {meRole === GROUP_ROLE.owner ? (
            <>
              <p className="group-chat-manage-label">{ru ? 'ОПАСНАЯ ЗОНА' : 'XAVFLI ZONA'}</p>
              <button
                type="button"
                className="group-chat-manage-row is-danger"
                onClick={() => setDeleteOpen(true)}
              >
                <span>{ru ? 'Удалить группу' : 'Guruhni o‘chirish'}</span>
              </button>
            </>
          ) : null}
        </div>
      </section>
      {editOpen ? (
        <GroupChatGlobalModal
          historyKey="violetGroupChatManageEdit"
          closing={editClosing || closing}
          bodyClassName="is-edit-group"
          onClose={() => setEditClosing(true)}
          onExited={() => {
            setEditOpen(false);
            setEditClosing(false);
          }}
        >
          <GroupChatEditGroupForm
            lang={lang}
            group={group}
            canSave={meRole === GROUP_ROLE.owner}
            onChange={(row) => {
              if (row?.id) onGroupChangeRef.current?.(row);
            }}
            onSaved={() => setEditClosing(true)}
          />
        </GroupChatGlobalModal>
      ) : null}
      {writeOpen ? (
        <WhoPickSheet
          ru={ru}
          title={ru ? 'Писать сообщения' : 'Xabar yozish'}
          ariaLabel={ru ? 'Кто может писать' : 'Kim yozishi mumkin'}
          historyKey="violetGroupChatManageWrite"
          closing={writeClosing || closing}
          onClose={() => setWriteClosing(true)}
          onExited={() => {
            setWriteOpen(false);
            setWriteClosing(false);
          }}
          value={writeWho}
          onChange={(id) => {
            setWriteWho(id);
            setWriteError('');
          }}
          onSave={saveWriteWho}
          busy={writeBusy}
          error={writeError}
        />
      ) : null}
      {sessionOpen ? (
        <WhoPickSheet
          ru={ru}
          title={ru ? 'Управление сеансом' : 'Seans boshqarish'}
          ariaLabel={ru ? 'Кто может управлять сеансом' : 'Kim seansni boshqaradi'}
          historyKey="violetGroupChatManageSession"
          closing={sessionClosing || closing}
          onClose={() => setSessionClosing(true)}
          onExited={() => {
            setSessionOpen(false);
            setSessionClosing(false);
          }}
          value={sessionWho}
          onChange={setSessionWho}
          onSave={saveSessionWho}
        />
      ) : null}
      {pinOpen ? (
        <WhoPickSheet
          ru={ru}
          title={ru ? 'Закреплять сообщения' : 'Xabarlarni qadash'}
          ariaLabel={ru ? 'Кто может закреплять' : 'Kim qadaydi'}
          historyKey="violetGroupChatManagePin"
          closing={pinClosing || closing}
          onClose={() => setPinClosing(true)}
          onExited={() => {
            setPinOpen(false);
            setPinClosing(false);
          }}
          options={PIN_WHO}
          value={pinWho}
          onChange={(id) => {
            setPinWho(id);
            setPinError('');
          }}
          onSave={savePinWho}
          busy={pinBusy}
          error={pinError}
        />
      ) : null}
      {blockedOpen ? (
        <GroupChatGlobalModal
          title={ru ? 'Заблокированные' : 'Bloklangan foydalanuvchilar'}
          historyKey="violetGroupChatManageBlocked"
          closing={blockedClosing || closing}
          onClose={() => setBlockedClosing(true)}
          onExited={() => {
            setBlockedOpen(false);
            setBlockedClosing(false);
            setUnblockBusy('');
          }}
        >
          {blockedPeople.length ? (
            <div className="group-chat-global-people">
              {blockedPeople.map((person) => {
                const uid = String(person.id || '').trim();
                const label = String(person.name || '').trim() || (person.username ? `@${person.username}` : uid);
                return (
                  <div key={uid} className="group-chat-global-person">
                    <span className="group-chat-global-person-face" aria-hidden="true">
                      <UserAvatar
                        src={String(person.avatar || '').trim()}
                        className="group-chat-global-person-img"
                        fallback={<span>{initialsOf(label)}</span>}
                      />
                    </span>
                    <span className="group-chat-global-person-name">{label}</span>
                    {canUnblock ? (
                      <button
                        type="button"
                        className="group-chat-global-unblock"
                        disabled={Boolean(unblockBusy)}
                        aria-label={ru ? 'Разблокировать' : 'Blokdan chiqarish'}
                        onClick={() => unblockPerson(person)}
                      >
                        <i className="fa-solid fa-xmark" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="group-chat-global-empty">
              {ru ? 'Пока никого нет' : 'Hozircha hech kim yo‘q'}
            </p>
          )}
        </GroupChatGlobalModal>
      ) : null}
      {deleteOpen ? (
        <GroupChatDeleteGroupModal
          lang={lang}
          busy={deleteBusy}
          onClose={() => {
            if (deleteBusy) return;
            setDeleteOpen(false);
          }}
          onConfirm={() => {
            const gid = String(group?.id || '').trim();
            if (!gid || deleteBusy) return Promise.reject();
            setDeleteBusy(true);
            return deleteGroupRequest(gid)
              .then(() => {
                onDeletedRef.current?.();
              })
              .catch((err) => {
                setDeleteBusy(false);
                throw err;
              });
          }}
        />
      ) : null}
    </div>,
    document.body
  );
};

export default GroupChatManageModal;
