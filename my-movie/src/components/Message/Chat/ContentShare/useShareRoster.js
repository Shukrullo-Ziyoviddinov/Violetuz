import { useEffect, useState } from 'react';
import { useAuth } from '../../../../context/AuthContext';
import { useFollowingItems } from '../../../../context/FollowingContext';
import { fetchChatInbox } from '../../../../api/messagesApi';
import { fetchMyGroups } from '../../../../api/groupsApi';
import { sharePeopleList } from '../chatHoldShare';

const useShareRoster = (enabled) => {
  const { profile } = useAuth();
  const following = useFollowingItems();
  const selfId = profile?.id || profile?._id || '';
  const [people, setPeople] = useState([]);

  useEffect(() => {
    if (!enabled) {
      setPeople([]);
      return undefined;
    }
    let alive = true;
    const paint = (groups = [], inbox = []) => {
      if (!alive) return;
      setPeople(sharePeopleList({
        groups,
        following,
        inbox,
        selfId,
      }));
    };
    paint();
    Promise.all([
      fetchMyGroups().catch(() => []),
      fetchChatInbox().catch(() => ({ items: [] })),
    ]).then(([groups, inbox]) => {
      paint(groups, Array.isArray(inbox?.items) ? inbox.items : []);
    });
    return () => {
      alive = false;
    };
  }, [enabled, following, selfId]);

  return people;
};

export default useShareRoster;
