import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { fetchChannelById } from '../../api/channelsApi';
import PostHeader from './PostHeader';
import PostMediaGrid from './PostMediaGrid';
import PostText from './PostText';
import { getPostSharePath } from './postFormat';
import './PostCard.css';
import './WishlistSavedPost.css';

const SaveIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
  </svg>
);

const WishlistSavedPost = ({ post, lang, onUnsave }) => {
  const navigate = useNavigate();
  const channelId = String(post?.channelId || '').trim();
  const path = getPostSharePath(channelId, post?.id);
  const { data: channel } = useQuery({
    queryKey: ['channel', channelId],
    queryFn: () => fetchChannelById(channelId),
    enabled: Boolean(channelId),
  });

  if (!post) return null;

  return (
    <article
      className="channel-post-card wishlist-saved-post"
      role="button"
      tabIndex={0}
      onClick={() => {
        if (path) navigate(path);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          if (path) navigate(path);
        }
      }}
    >
      <PostHeader
        channel={channel || { id: channelId, name: channelId }}
        createdAt={post.createdAt}
        lang={lang}
        hideMenu
        endSlot={(
          <button
            type="button"
            className="channel-post-save is-active"
            aria-label="Sevimlilardan olib tashlash"
            onClick={(event) => {
              event.stopPropagation();
              onUnsave?.(post.id);
            }}
          >
            <SaveIcon />
          </button>
        )}
      />
      <PostText
        text={post.text}
        hasMedia={Array.isArray(post.media) && post.media.some((item) => item?.url)}
      />
      <PostMediaGrid media={post.media} postId={post.id} previewOnly />
    </article>
  );
};

export default WishlistSavedPost;
