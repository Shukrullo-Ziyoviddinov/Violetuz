import React from 'react';
import PostActions from './PostActions';
import PostHeader from './PostHeader';
import PostMediaGrid from './PostMediaGrid';
import PostText from './PostText';
import './PostCard.css';

const PostCard = ({ post, channel, lang }) => {
  if (!post) return null;

  return (
    <article className="channel-post-card">
      <PostHeader channel={channel} createdAt={post.createdAt} lang={lang} />
      <PostText text={post.text} />
      <PostMediaGrid media={post.media} />
      <PostActions
        postId={post.id}
        likes={post.likes}
        dislikes={post.dislikes}
        viewerReaction={post.viewerReaction}
        commentsCount={post.commentsCount}
        views={post.views}
        lang={lang}
      />
    </article>
  );
};

export default PostCard;
