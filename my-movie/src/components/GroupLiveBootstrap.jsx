import { useEffect } from 'react';
import { openGroupStream } from '../api/groupsApi';
import { useAuth } from '../context/AuthContext';

/** Guruh live (chiqarish / qo‘shish) barcha sahifada ochiq tursin. */
const GroupLiveBootstrap = () => {
  const { authReady, isLoggedIn } = useAuth();

  useEffect(() => {
    if (!authReady || !isLoggedIn) return undefined;
    return openGroupStream({});
  }, [authReady, isLoggedIn]);

  return null;
};

export default GroupLiveBootstrap;
