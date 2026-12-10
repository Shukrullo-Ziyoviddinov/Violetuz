import React from 'react';
import { useLocation, useParams } from 'react-router-dom';
import GroupChatRoom from '../components/Message/GroupChat/GroupChatRoom';
import { readWallpaper, wallpaperPageStyle } from '../components/Message/Chat/chatWallpaper';
import useChatPageShell from './useChatPageShell';
import './ChatsPage.css';

const GroupChatsPage = () => {
  const { groupId } = useParams();
  const location = useLocation();
  const wallpaper = readWallpaper();
  useChatPageShell('.group-chat-thread');
  const seed = location.state?.group && location.state.group.id === groupId
    ? location.state.group
    : null;

  return (
    <div
      className="chats-page"
      style={wallpaperPageStyle(wallpaper)}
    >
      <GroupChatRoom key={groupId} groupId={groupId} seed={seed} />
    </div>
  );
};

export default GroupChatsPage;
