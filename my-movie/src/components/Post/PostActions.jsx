import React from 'react';
import { formatCount } from '../../utils/utils';
import { formatPostViews } from './postFormat';

const PostActions = ({ likes = 0, commentsCount = 0, views = 0, lang = 'uz' }) => (
  <footer className="channel-post-actions">
    <div className="channel-post-stats">
      <span className="channel-post-stat">
        <i className="fa-regular fa-heart" aria-hidden="true" />
        {formatCount(likes)}
      </span>
      <span className="channel-post-stat">
        <i className="fa-regular fa-comment" aria-hidden="true" />
        {formatCount(commentsCount)}
      </span>
      <span className="channel-post-stat">
        <i className="fa-regular fa-eye" aria-hidden="true" />
        {formatPostViews(views, lang)}
      </span>
    </div>
    <button type="button" className="channel-post-share" aria-label="Share">
      <i className="fa-solid fa-arrow-up-from-bracket" aria-hidden="true" />
    </button>
  </footer>
);

export default PostActions;
