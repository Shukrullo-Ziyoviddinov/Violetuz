import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { prefetchChatThread } from './chatThreadCache';

const ChatOpenButton = ({ userId, className = '', children }) => {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const id = String(userId || '').trim();
  const meId = String(profile?.id || '').trim();

  return (
    <button
      type="button"
      className={className}
      onPointerDown={() => {
        if (id) prefetchChatThread(id, meId);
      }}
      onClick={() => {
        if (!id) return;
        prefetchChatThread(id, meId);
        navigate(`/chats/${id}`);
      }}
    >
      {children}
    </button>
  );
};

export default ChatOpenButton;
