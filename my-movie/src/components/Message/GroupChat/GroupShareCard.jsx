import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import UserAvatar from '../../UserAvatar/UserAvatar';
import { useAuth } from '../../../context/AuthContext';
import { fetchMyGroups, forgetMyGroupsCache, isGroupBlockedError, joinGroupInvite } from '../../../api/groupsApi';
import GroupChatJoinBar from './GroupChatJoinBar';
import GroupChatBlockedNoticeModal from './GroupChatBlockedNoticeModal';
import './GroupShareCard.css';

const initialsOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const sameKey = (left, right) =>
  String(left || '').trim().replace(/^@+/, '').toLowerCase()
  === String(right || '').trim().replace(/^@+/, '').toLowerCase();

const GroupShareCard = ({ card, lang = 'uz' }) => {
  const navigate = useNavigate();
  const { isLoggedIn } = useAuth();
  const ru = lang === 'ru';
  const name = String(card?.name || '').trim();
  const slug = String(card?.slug || '').trim().replace(/^@+/, '');
  const avatar = String(card?.avatar || '').trim();
  const members = Math.max(0, Number(card?.memberCount) || 0);
  const [joined, setJoined] = useState(false);
  const [blockedNotice, setBlockedNotice] = useState(false);
  useEffect(() => {
    if (!isLoggedIn || (!card?.id && !slug)) {
      setJoined(false);
      return undefined;
    }
    let alive = true;
    fetchMyGroups()
      .then((rows) => {
        if (!alive) return;
        const id = String(card?.id || '').trim();
        setJoined((Array.isArray(rows) ? rows : []).some((row) => (
          (id && sameKey(row?.id, id))
          || (slug && sameKey(row?.username, slug))
        )));
      })
      .catch(() => {
        if (alive) setJoined(false);
      });
    return () => {
      alive = false;
    };
  }, [card?.id, isLoggedIn, slug]);
  if (!name || !slug) return null;
  const memberLabel = `${members} ${ru ? 'подписчиков' : 'obunachi'}`;

  const openGroup = () => {
    const id = String(card?.id || '').trim();
    if (/^[a-f0-9]{24}$/i.test(id)) {
      navigate(`/groups/${encodeURIComponent(id)}`);
      return;
    }
    navigate(`/${encodeURIComponent(slug)}`);
  };

  const joinGroup = async () => {
    try {
      const row = await joinGroupInvite(slug);
      forgetMyGroupsCache();
      if (row?.id) {
        setJoined(true);
        navigate(`/groups/${encodeURIComponent(row.id)}`, { replace: false, state: { group: row } });
      }
    } catch (err) {
      if (isGroupBlockedError(err)) {
        setBlockedNotice(true);
        return;
      }
      throw err;
    }
  };

  return (
    <div className="group-share-card">
      <button
        type="button"
        className="group-share-card-main"
        onClick={openGroup}
      >
        <span className="group-share-card-avatar" aria-hidden="true">
          <UserAvatar
            src={avatar}
            className="group-share-card-avatar-img"
            fallback={<span className="group-share-card-initials">{initialsOf(name)}</span>}
          />
        </span>
        <span className="group-share-card-text">
          <span className="group-share-card-name">{name}</span>
          <span className="group-share-card-members">{memberLabel}</span>
        </span>
      </button>
      <div onClick={(event) => event.stopPropagation()}>
        {joined ? (
          <button
            type="button"
            className="group-chat-join-btn is-visit"
            onClick={openGroup}
          >
            {ru ? 'Перейти' : 'Tashrif'}
          </button>
        ) : (
          <GroupChatJoinBar
            lang={lang}
            loggedIn={isLoggedIn}
            onJoin={joinGroup}
            tone="white"
            embedded
          />
        )}
      </div>
      {blockedNotice ? (
        <GroupChatBlockedNoticeModal
          lang={lang}
          onClose={() => setBlockedNotice(false)}
        />
      ) : null}
    </div>
  );
};

export default GroupShareCard;
