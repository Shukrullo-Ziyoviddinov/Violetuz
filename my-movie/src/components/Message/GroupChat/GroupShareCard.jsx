import React from 'react';
import { useNavigate } from 'react-router-dom';
import UserAvatar from '../../UserAvatar/UserAvatar';
import { useAuth } from '../../../context/AuthContext';
import { joinGroupInvite } from '../../../api/groupsApi';
import GroupChatJoinBar from './GroupChatJoinBar';
import './GroupShareCard.css';

const initialsOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const GroupShareCard = ({ card, lang = 'uz' }) => {
  const navigate = useNavigate();
  const { isLoggedIn } = useAuth();
  const ru = lang === 'ru';
  const name = String(card?.name || '').trim();
  const slug = String(card?.slug || '').trim().replace(/^@+/, '');
  const avatar = String(card?.avatar || '').trim();
  const members = Math.max(0, Number(card?.memberCount) || 0);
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
    const row = await joinGroupInvite(slug);
    if (row?.id) {
      navigate(`/groups/${encodeURIComponent(row.id)}`, { replace: false, state: { group: row } });
    }
  };

  return (
    <div className="group-share-card">
      <button
        type="button"
        className="group-share-card-main"
        onClick={openGroup}
        onPointerDown={(event) => event.stopPropagation()}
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
      <div
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        <GroupChatJoinBar
          lang={lang}
          loggedIn={isLoggedIn}
          onJoin={joinGroup}
          tone="white"
          embedded
        />
      </div>
    </div>
  );
};

export default GroupShareCard;
