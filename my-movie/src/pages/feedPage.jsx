import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import FeedHeader from '../components/feed/FeedHeader';
import FeedCategory from '../components/feed/FeedCategory';
import FeedList from '../components/feed/FeedList';
import { FeedShortsPlaybackProvider } from '../components/feed/FeedShortsPlayback';
import { useFeedProfile } from '../context/AuthContext';
import { useFollowingItems } from '../context/FollowingContext';
import { getFeedHeaderFromFollowingItems } from '../store/slices/followingUtils';
import { useAppSelector } from '../store/hooks';
import { selectAuthReady, selectIsLoggedIn } from '../store/slices/userSlice';
import { fetchFeed } from '../api/feedApi';
import './feedPage.css';

const PAGE_SIZE = 12;

const FeedPage = () => {
  const { i18n } = useTranslation();
  const feedLang = i18n.language?.toLowerCase().startsWith('ru') ? 'ru' : 'uz';
  const [activeCategory, setActiveCategory] = useState('all');
  const followingItems = useFollowingItems();
  const feedProfileUser = useFeedProfile();
  const authReady = useAppSelector(selectAuthReady);
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const sentinelRef = useRef(null);

  const followingKey = useMemo(
    () =>
      followingItems
        .map((x) => `${x.type}:${x.id}`)
        .sort()
        .join('|'),
    [followingItems]
  );

  const headerFollowedPeople = useMemo(
    () => getFeedHeaderFromFollowingItems(followingItems, feedLang),
    [followingItems, feedLang]
  );

  const feedQuery = useInfiniteQuery({
    queryKey: ['feed', activeCategory, followingKey],
    queryFn: ({ pageParam = 0 }) =>
      fetchFeed({ type: activeCategory, offset: pageParam, limit: PAGE_SIZE }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => {
      if (!lastPage?.hasMore) return undefined;
      return lastPage.offset + lastPage.items.length;
    },
    enabled: Boolean(authReady && isLoggedIn),
    staleTime: 60_000,
    retry: 1,
  });

  const {
    data,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
  } = feedQuery;

  const feedItems = useMemo(
    () => (data?.pages || []).flatMap((p) => (Array.isArray(p.items) ? p.items : [])),
    [data]
  );

  const feedLoading = Boolean(authReady && isLoggedIn && isLoading);
  const loadingMore = Boolean(isFetchingNextPage);
  const hasMore = Boolean(hasNextPage);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || loadingMore || feedLoading) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          fetchNextPage();
        }
      },
      { rootMargin: '160px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loadingMore, feedLoading, fetchNextPage]);

  return (
    <FeedShortsPlaybackProvider>
      <div className="feed-page">
        <FeedHeader currentUser={feedProfileUser} followedPeople={headerFollowedPeople} />
        <FeedCategory
          activeCategory={activeCategory}
          onChangeCategory={setActiveCategory}
        />
        <FeedList
          items={feedItems}
          loading={!authReady || feedLoading}
          category={activeCategory}
        />
        {isLoggedIn && hasMore ? (
          <div ref={sentinelRef} className="feed-page-sentinel" aria-hidden="true" />
        ) : null}
        {loadingMore ? (
          <div className="feed-page-load-more" role="status" aria-label="Yuklanmoqda">
            <span className="feed-page-load-more-arc" />
          </div>
        ) : null}
      </div>
    </FeedShortsPlaybackProvider>
  );
};

export default FeedPage;
