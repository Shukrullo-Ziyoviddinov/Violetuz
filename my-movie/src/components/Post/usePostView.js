import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchViewCount, recordViewRequest } from '../../api/viewsApi';
import { useAuth } from '../../context/AuthContext';

const VIEW_TYPE = 'post';
const DWELL_MS = 1200;
const VISIBLE_RATIO = 0.5;
const recordedThisSession = new Set();

const sessionKey = (userId, postId) => `${userId}:${postId}`;

const usePostView = (postId, rootRef) => {
  const { isLoggedIn, profile } = useAuth();
  const userId = profile?.id ? String(profile.id) : '';
  const [viewCount, setViewCount] = useState(0);
  const recordingRef = useRef(false);
  const wroteThisMountRef = useRef(false);
  const timerRef = useRef(null);

  useEffect(() => {
    recordingRef.current = false;
    wroteThisMountRef.current = false;
  }, [postId, userId]);

  useEffect(() => {
    let cancelled = false;
    if (postId == null) return undefined;

    fetchViewCount({ id: postId, type: VIEW_TYPE })
      .then((data) => {
        if (cancelled || wroteThisMountRef.current) return;
        if (data?.viewCount != null) {
          setViewCount(Number(data.viewCount) || 0);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [postId]);

  const markSeen = useCallback(async () => {
    if (postId == null || !isLoggedIn || !userId) return;
    const key = sessionKey(userId, postId);
    if (recordedThisSession.has(key) || recordingRef.current) return;
    recordingRef.current = true;
    try {
      const data = await recordViewRequest({ id: postId, type: VIEW_TYPE });
      recordedThisSession.add(key);
      wroteThisMountRef.current = true;
      if (data?.viewCount != null) {
        setViewCount(Number(data.viewCount) || 0);
      }
    } catch {
      recordingRef.current = false;
    }
  }, [postId, isLoggedIn, userId]);

  useEffect(() => {
    const el = rootRef?.current;
    if (!el || postId == null) return undefined;

    const clearTimer = () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        const visible = Boolean(entry?.isIntersecting && entry.intersectionRatio >= VISIBLE_RATIO);
        if (visible) {
          if (!timerRef.current) {
            timerRef.current = setTimeout(() => {
              timerRef.current = null;
              markSeen();
            }, DWELL_MS);
          }
        } else {
          clearTimer();
        }
      },
      { threshold: [0, VISIBLE_RATIO, 0.75, 1] }
    );

    observer.observe(el);
    return () => {
      clearTimer();
      observer.disconnect();
    };
  }, [postId, rootRef, markSeen]);

  return { viewCount, markSeen };
};

export default usePostView;
