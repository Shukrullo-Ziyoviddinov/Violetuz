import React from 'react';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';
import './MessageInbox.css';

const ROWS = 5;

const MessageInboxSkeleton = ({ count = ROWS, withText = true }) => (
  <ul className="message-inbox" aria-hidden="true">
    {Array.from({ length: Math.max(1, Number(count) || ROWS) }, (_, index) => (
      <li key={index}>
        <div className="message-inbox-card is-skeleton">
          <span className="message-inbox-avatar">
            <SkeletonLoader variant="message-inbox-avatar" />
          </span>
          <span className="message-inbox-copy">
            <span className="message-inbox-name">
              <SkeletonLoader variant="message-inbox-name" />
            </span>
            {withText ? (
              <span className="message-inbox-text">
                <SkeletonLoader variant="message-inbox-text" />
              </span>
            ) : null}
          </span>
        </div>
      </li>
    ))}
  </ul>
);

export default MessageInboxSkeleton;
