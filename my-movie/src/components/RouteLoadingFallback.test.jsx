import React from 'react';
import { render } from '@testing-library/react';
import RouteLoadingFallback from './RouteLoadingFallback';

test.each([
  ['/music', '.route-skeleton-music-banner'],
  ['/movie/42', '.route-skeleton-detail-media'],
  ['/actor/7', '.route-skeleton-profile'],
  ['/recommended', '.route-skeleton-grid'],
  ['/shorts', '.route-skeleton-watch-video'],
  ['/messages', '.route-skeleton-chat-list'],
])('%s shows its page layout while its chunk loads', (pathname, selector) => {
  const { container } = render(<RouteLoadingFallback pathname={pathname} />);
  expect(container.querySelector(selector)).toBeTruthy();
  expect(container.querySelector('.route-loading-skeleton__hero')).toBeNull();
});
