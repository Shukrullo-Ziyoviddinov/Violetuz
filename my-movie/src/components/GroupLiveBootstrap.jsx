import { useEffect } from 'react';
import { openGroupStream } from '../api/groupsApi';
import { useAuth } from '../context/AuthContext';

const isImmediateChatRoute = () => {
  if (typeof window === 'undefined') return false;
  return /^\/(?:messages|chats|groups)(?:\/|$)/i.test(window.location.pathname || '');
};

/** Guruh live (chiqarish / qo‘shish) barcha sahifada ochiq tursin. */
const GroupLiveBootstrap = () => {
  const { authReady, isLoggedIn } = useAuth();

  useEffect(() => {
    if (!authReady || !isLoggedIn) return undefined;
    let close = null;
    const delayMs = isImmediateChatRoute() ? 0 : 1800;
    const timerId = window.setTimeout(() => {
      close = openGroupStream({});
    }, delayMs);
    return () => {
      window.clearTimeout(timerId);
      close?.();
    };
  }, [authReady, isLoggedIn]);

  return null;
};

export default GroupLiveBootstrap;
