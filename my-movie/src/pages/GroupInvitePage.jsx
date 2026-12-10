import React, { useEffect, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import GroupChatRoom from '../components/Message/GroupChat/GroupChatRoom';
import { lookupGroupInvite } from '../api/groupsApi';
import { readWallpaper, wallpaperVars } from '../components/Message/Chat/chatWallpaper';
import useChatPageShell from './useChatPageShell';
import './ChatsPage.css';

const GroupInvitePage = () => {
  const { slug } = useParams();
  const key = String(slug || '').trim().replace(/^@+/, '');
  const wallpaper = readWallpaper();
  const [group, setGroup] = useState(null);
  const [miss, setMiss] = useState(false);
  useChatPageShell('.group-chat-thread');

  useEffect(() => {
    if (!key) {
      setMiss(true);
      return undefined;
    }
    let alive = true;
    lookupGroupInvite(key)
      .then((row) => {
        if (!alive) return;
        setGroup(row);
        setMiss(false);
      })
      .catch(() => {
        if (alive) setMiss(true);
      });
    return () => {
      alive = false;
    };
  }, [key]);

  if (miss) return <Navigate to="/messages" replace />;
  if (group?.joined && group?.id) {
    return <Navigate to={`/groups/${encodeURIComponent(group.id)}`} replace state={{ group }} />;
  }

  return (
    <div
      className="chats-page"
      style={{
        ...wallpaperVars(wallpaper.color),
        backgroundColor: wallpaper.color
          ? `rgb(${wallpaper.color.r}, ${wallpaper.color.g}, ${wallpaper.color.b})`
          : undefined,
      }}
    >
      {group?.id ? (
        <GroupChatRoom key={group.id} groupId={group.id} seed={group} inviteSlug={key} />
      ) : null}
    </div>
  );
};

export default GroupInvitePage;
