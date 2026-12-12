import React, { useEffect, useState } from 'react';
import UserAvatar from '../../UserAvatar/UserAvatar';
import { fetchOwnedGroups } from '../../../api/groupsApi';
import { normalizeUsername } from '../../../store/slices/userUtils';
import GroupChatGlobalModal from './GroupChatGlobalModal';

const initialsOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const GroupChatOwnedGroupsModal = ({ lang, onClose, onPick, onCreate }) => {
  const ru = lang === 'ru';
  const [rows, setRows] = useState([]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchOwnedGroups()
      .then((items) => {
        if (!alive) return;
        setFailed(false);
        setRows(items);
      })
      .catch(() => {
        if (!alive) return;
        setRows([]);
        setFailed(true);
      })
      .finally(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const openGroup = (row) => {
    const id = String(row?.id || '').trim();
    if (!id) return;
    onPick?.(row);
  };

  return (
    <GroupChatGlobalModal
      title={ru ? 'Ваши существующие группы' : 'Sizning mavjud guruhlaringgiz'}
      historyKey="violetOwnedGroups"
      elevate
      bodyClassName={!ready || failed || !rows.length ? 'is-owned-empty' : ''}
      onClose={onClose}
    >
      {!ready ? (
        <div className="group-chat-owned-empty">
          <p className="group-chat-global-empty">{ru ? 'Загрузка…' : 'Yuklanmoqda…'}</p>
        </div>
      ) : failed ? (
        <div className="group-chat-owned-empty">
          <p className="group-chat-global-empty">{ru ? 'Список не открылся' : 'Ro‘yxat ochilmadi'}</p>
        </div>
      ) : !rows.length ? (
        <div className="group-chat-owned-empty">
          <p className="group-chat-global-empty">{ru ? 'Пока нет групп' : 'Hozircha guruh yo‘q'}</p>
          <button
            type="button"
            className="group-chat-global-save"
            onClick={() => onCreate?.()}
          >
            {ru ? 'Создать группу' : 'Guruh yaratish'}
          </button>
        </div>
      ) : (
        <div className="group-chat-global-people">
          {rows.map((row) => {
            const name = String(row?.name || '').trim();
            const isPublic = row?.visibility === 'public';
            const username = isPublic ? normalizeUsername(row?.username) : '';
            return (
              <button
                key={row.id}
                type="button"
                className="group-chat-global-person is-row"
                onClick={() => openGroup(row)}
              >
                <span className="group-chat-global-person-face">
                  <UserAvatar
                    src={String(row?.avatar || '').trim()}
                    className="group-chat-global-person-img"
                    fallback={<span>{initialsOf(name)}</span>}
                  />
                </span>
                <span className="group-chat-global-person-copy">
                  <span className="group-chat-global-person-name">{name}</span>
                  {username ? (
                    <span className="group-chat-global-person-user">@{username}</span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </GroupChatGlobalModal>
  );
};

export default GroupChatOwnedGroupsModal;
