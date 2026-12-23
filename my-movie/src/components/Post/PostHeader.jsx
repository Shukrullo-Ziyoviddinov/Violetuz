import React from 'react';
import PostMenu from './PostMenu';
import { formatPostTime } from './postFormat';

const PostHeader = ({
  channel,
  createdAt,
  lang,
  hideMenu = false,
  endSlot = null,
  postId,
  channelId,
  shareTitle,
}) => {
  const name = String(channel?.name || '').trim();
  const avatar = String(channel?.avatar || '').trim();
  const initial = name ? name.slice(0, 1) : 'V';

  return (
    <header className="channel-post-header">
      <div className="channel-post-identity">
        <div className="channel-post-avatar" aria-hidden="true">
          {avatar ? <img src={avatar} alt="" loading="lazy" decoding="async" /> : <span>{initial}</span>}
        </div>
        <div className="channel-post-meta">
          <p className="channel-post-name">{name || 'VioletPlay'}</p>
          <p className="channel-post-time">{formatPostTime(createdAt, lang)}</p>
        </div>
      </div>
      {endSlot}
      {hideMenu ? null : (
        <PostMenu postId={postId} channelId={channelId ?? channel?.id} shareTitle={shareTitle} />
      )}
    </header>
  );
};

export default PostHeader;
