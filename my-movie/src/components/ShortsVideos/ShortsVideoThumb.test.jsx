import React from 'react';
import { act, render } from '@testing-library/react';
import ShortsVideoThumb from './ShortsVideoThumb';

test('a Home preview waits for visibility before preloading media and mounting its stats', () => {
  const original = global.IntersectionObserver;
  let report;
  global.IntersectionObserver = class {
    constructor(callback) { report = callback; }
    observe() {}
    disconnect() {}
  };
  try {
    const { container, queryByText, unmount } = render(
      <ShortsVideoThumb deferMedia videoSrc="/sample.mp4">Views</ShortsVideoThumb>
    );
    const video = container.querySelector('video');
    expect(video.getAttribute('preload')).toBe('none');
    expect(queryByText('Views')).toBeNull();

    act(() => report([{ isIntersecting: true }]));
    expect(video.getAttribute('preload')).toBe('auto');
    expect(queryByText('Views')).not.toBeNull();
    unmount();
  } finally {
    global.IntersectionObserver = original;
  }
});
