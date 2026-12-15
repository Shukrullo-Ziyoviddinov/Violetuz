import React from 'react';
import { formatCount } from '../../utils/utils';
import { formatPostViews } from './postFormat';

const ThumbUpIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M7 10v12M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 15.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2h0a3.13 3.13 0 0 1 3 3.88Z" />
  </svg>
);

const ThumbDownIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M17 14V2" />
    <path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 8.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22h0a3.13 3.13 0 0 1-3-3.88Z" />
  </svg>
);

const SaveIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
  </svg>
);

const PostActions = ({ likes = 0, dislikes = 0, commentsCount = 0, views = 0, lang = 'uz' }) => (
  <footer className="channel-post-actions">
    <div className="channel-post-stats">
      <div className="channel-post-votes">
        <button type="button" className="channel-post-vote" aria-label="Like">
          <ThumbUpIcon />
          <span>{formatCount(likes)}</span>
        </button>
        <button type="button" className="channel-post-vote" aria-label="Dislike">
          <ThumbDownIcon />
          <span>{formatCount(dislikes)}</span>
        </button>
      </div>
      <span className="channel-post-stat">
        <i className="fa-regular fa-comment" aria-hidden="true" />
        {formatCount(commentsCount)}
      </span>
      <span className="channel-post-stat">
        <i className="fa-regular fa-eye" aria-hidden="true" />
        {formatPostViews(views, lang)}
      </span>
      <button type="button" className="channel-post-share" aria-label="Share">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" aria-hidden="true">
          <path d="M14 9V5l7 7-7 7v-4.1c-5 0-8.5 1.6-11 5.1 1.5-4.5 4.5-8.5 11-9V9z" />
        </svg>
      </button>
    </div>
    <button type="button" className="channel-post-save" aria-label="Save">
      <SaveIcon />
    </button>
  </footer>
);

export default PostActions;
