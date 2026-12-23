import React, { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { usePagedList } from '../../paged-list/usePagedList';
import { useLoadMoreTrigger } from '../../paged-list/useLoadMoreTrigger';
import PostCard from './PostCard';
import PostCardSkeleton from './PostCardSkeleton';
import { fetchChannelPostsWindow } from './postsApi';
import './ChannelPosts.css';

const POSTS_PAGE_SIZE = 6;

const ChannelPosts = ({ channelId, channel, focusPostId }) => {
  const { t, i18n } = useTranslation();
  const id = String(channelId || '').trim();
  const lang = String(i18n.language || 'uz').slice(0, 2);
  const getLimit = useCallback(() => POSTS_PAGE_SIZE, []);
  const {
    items: posts,
    hasLoaded,
    hasMore,
    isLoading,
    isFetchingNextPage,
    fetchNextPage,
    error,
    refresh,
  } = usePagedList({
    queryKey: ['channel-posts', id],
    enabled: Boolean(id),
    staleTime: 5 * 60_000,
    getLimit,
    fetchPage: ({ offset, limit, signal }) =>
      fetchChannelPostsWindow({ channelId: id, offset, limit, signal }),
  });

  const waiting = !hasLoaded && !error && isLoading;
  const { sentinelRef } = useLoadMoreTrigger({
    enabled: Boolean(id && hasMore && !waiting && !error && !isFetchingNextPage),
    rootMargin: '300px 0px',
    watch: posts.length,
    onLoadMore: () => fetchNextPage(POSTS_PAGE_SIZE),
  });

  useEffect(() => {
    if (waiting || !focusPostId) return undefined;
    const target = document.getElementById(`channel-post-${focusPostId}`);
    if (!target) return undefined;
    const frame = window.requestAnimationFrame(() => {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [waiting, focusPostId, posts]);

  if (!id) return null;

  if (waiting) {
    return (
      <div className="channel-posts" aria-busy="true">
        {Array.from({ length: 3 }, (_, index) => (
          <PostCardSkeleton key={index} />
        ))}
      </div>
    );
  }

  if (error && posts.length === 0) {
    return (
      <div className="channel-posts" role="alert">
        <p className="channel-page-message">{t('channel.postsError', 'Postlarni yuklab bo‘lmadi')}</p>
        <button type="button" onClick={refresh}>
          {t('trailerFeed.refresh', 'Yangilash')}
        </button>
      </div>
    );
  }

  if (hasLoaded && !posts.length) {
    return <p className="channel-page-message">{t('channel.noPosts', 'Hali post yo‘q')}</p>;
  }

  return (
    <div className="channel-posts">
      {posts.map((post) => (
        <PostCard
          key={post.id}
          post={post}
          channel={channel}
          lang={lang}
          highlighted={String(post.id) === String(focusPostId)}
        />
      ))}
      {hasMore && !error && (
        <>
          <div ref={sentinelRef} aria-hidden="true" style={{ height: 1 }} />
          {isFetchingNextPage && (
            <>
              <PostCardSkeleton />
              <PostCardSkeleton />
            </>
          )}
        </>
      )}
      {error && posts.length > 0 && (
        <div role="alert" style={{ padding: '8px 0' }}>
          <button type="button" onClick={refresh}>
            {t('trailerFeed.refresh', 'Yangilash')}
          </button>
        </div>
      )}
    </div>
  );
};

export default ChannelPosts;
