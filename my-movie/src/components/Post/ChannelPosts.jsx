import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import PostCard from './PostCard';
import { fetchPostsByChannel } from './postsApi';
import './ChannelPosts.css';

const ChannelPosts = ({ channelId, channel }) => {
  const { t, i18n } = useTranslation();
  const id = String(channelId || '').trim();
  const lang = String(i18n.language || 'uz').slice(0, 2);
  const { data: posts = [], isLoading, isError } = useQuery({
    queryKey: ['channel-posts', id],
    queryFn: () => fetchPostsByChannel(id),
    enabled: Boolean(id),
  });

  if (!id) return null;

  if (isLoading) {
    return (
      <div className="channel-posts" aria-busy="true">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="channel-post-card channel-post-card--skeleton" />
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
        <PostCard key={post.id} post={post} channel={channel} lang={lang} />
      ))}
    </div>
  );
};

export default ChannelPosts;
