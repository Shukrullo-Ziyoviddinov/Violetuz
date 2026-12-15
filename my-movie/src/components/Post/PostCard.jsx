import React, { useRef, useState } from 'react';
import MovieComments from '../MovieDetail/MovieComments';
import PostActions from './PostActions';
import PostHeader from './PostHeader';
import PostMediaGrid from './PostMediaGrid';
import PostText from './PostText';
import './PostCard.css';

const PostCard = ({ post, channel, lang }) => {
  const commentsRef = useRef(null);
  const [commentsCount, setCommentsCount] = useState(Number(post?.commentsCount) || 0);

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
        commentsCount={commentsCount}
        views={post.views}
        lang={lang}
        onOpenComments={() => commentsRef.current?.openModal()}
      />
      <MovieComments
        ref={commentsRef}
        movieId={post.id}
        targetType="post"
        modalOnly
        onCountChange={setCommentsCount}
      />
    </article>
  );
};

export default PostCard;
