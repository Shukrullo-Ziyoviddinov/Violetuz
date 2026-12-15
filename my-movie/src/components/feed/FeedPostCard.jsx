import React from 'react';
import { useTranslation } from 'react-i18next';
import PostCard from '../Post/PostCard';
import './FeedPostCard.css';

const FeedPostCard = ({ item }) => {
  const { i18n } = useTranslation();
  const lang = String(i18n.language || 'uz').slice(0, 2);
  if (!item) return null;

  const post = {
    id: item.postId ?? item.catalogId,
    channelId: item.channelId,
    text: item.text,
    media: Array.isArray(item.media) ? item.media : [],
    likes: item.likes ?? item.like,
    dislikes: item.dislikes ?? item.dislike,
    commentsCount: item.commentsCount,
    views: item.views,
    createdAt: item.createdAt,
    viewerReaction: item.viewerReaction,
  };
  const channel = {
    id: item.channelId,
    name: item.channelName,
    avatar: item.channelImage,
  };

  return (
    <PostCard
      post={post}
      channel={channel}
      lang={lang}
      className="feed-post-card"
      navigateOnBody
    />
  );
};

export default FeedPostCard;
