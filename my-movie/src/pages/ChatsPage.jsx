import React from 'react';
import { useParams } from 'react-router-dom';
import Chat from '../components/Message/Chat/Chat';
import { readWallpaper, wallpaperVars } from '../components/Message/Chat/chatWallpaper';
import useChatPageShell from './useChatPageShell';
import './ChatsPage.css';

const ChatsPage = () => {
  const { userId } = useParams();
  const wallpaper = readWallpaper();
  useChatPageShell();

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
      <Chat key={userId} userId={userId} />
    </div>
  );
};

export default ChatsPage;
