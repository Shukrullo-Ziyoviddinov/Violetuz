import React, { useState } from 'react';
import { requestOpenAuthModal } from '../../../authModalBridge';
import './GroupChatJoinBar.css';

const GroupChatJoinBar = ({ lang, busy = false, loggedIn = false, onJoin }) => {
  const ru = lang === 'ru';
  const [pending, setPending] = useState(false);
  const wait = busy || pending;
  const label = ru ? 'Подписаться' : 'Obuna bo‘lish';

  const click = async () => {
    if (wait) return;
    if (!loggedIn) {
      requestOpenAuthModal('register');
      return;
    }
    setPending(true);
    try {
      await onJoin?.();
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="chat-composer-wrap group-chat-join-wrap">
      <button
        type="button"
        className="group-chat-join-btn"
        disabled={wait}
        onClick={click}
      >
        {wait ? (ru ? 'Подписка…' : 'Obuna…') : label}
      </button>
    </div>
  );
};

export default GroupChatJoinBar;
