import React, { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import PostCard from './PostCard';
import PostCardSkeleton from './PostCardSkeleton';
import { fetchPostsByChannel } from './postsApi';
import './ChannelPosts.css';

const ChannelPosts = ({ channelId, channel, focusPostId }) => {
  const { t, i18n } = useTranslation();
  const id = String(channelId || '').trim();
  const lang = String(i18n.language || 'uz').slice(0, 2);
  const { data: posts = [], isLoading, isError } = useQuery({
    queryKey: ['channel-posts', id],
    queryFn: () => fetchPostsByChannel(id),
    enabled: Boolean(id),
  });

  useEffect(() => {
    if (isLoading || !focusPostId) return undefined;
    const target = document.getElementById(`channel-post-${focusPostId}`);
    if (!target) return undefined;
    const frame = window.requestAnimationFrame(() => {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isLoading, focusPostId, posts]);

  if (!id) return null;

  if (isLoading) {
    return (
      <div className="channel-posts" aria-busy="true">
        {Array.from({ length: 3 }, (_, index) => (
          <PostCardSkeleton key={index} />
        ))}
      </div>
    );
  }

  if (isError) {
    return <p className="channel-page-message">{t('channel.postsError', 'Postlarni yuklab bo‘lmadi')}</p>;
  }

  if (!posts.length) {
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
    </div>
  );
};

export default ChannelPosts;
