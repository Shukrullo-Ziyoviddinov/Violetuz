import React from 'react';
import './ShortsVideoLoader.css';

/**
 * 3-dot sequential bouncing loader centered over the active Shorts modal video while loading/buffering.
 */
const ShortsVideoLoader = () => (
  <div className="shorts-video-loader" role="status" aria-label="Yuklanmoqda">
    <span className="shorts-video-loader__dot" aria-hidden="true" />
    <span className="shorts-video-loader__dot" aria-hidden="true" />
    <span className="shorts-video-loader__dot" aria-hidden="true" />
  </div>
);

export default ShortsVideoLoader;
