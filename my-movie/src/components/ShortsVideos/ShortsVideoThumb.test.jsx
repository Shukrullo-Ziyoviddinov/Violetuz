/* Direct video DOM inspection is required to verify that the same media element keeps its source. */
/* eslint-disable testing-library/no-container, testing-library/no-node-access, testing-library/prefer-screen-queries, testing-library/prefer-presence-queries */
import React from 'react';
import { act, render } from '@testing-library/react';
import ShortsVideoThumb, { setShortsStillLoadingSuspended } from './ShortsVideoThumb';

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
    expect(video.getAttribute('src')).toBeNull();
    expect(queryByText('Views')).toBeNull();

    act(() => report([{ isIntersecting: true }]));
    expect(video.getAttribute('preload')).toBe('auto');
    expect(video.getAttribute('src')).toBe('/sample.mp4');
    expect(queryByText('Views')).not.toBeNull();
    act(() => report([{ isIntersecting: false }]));
    expect(container.querySelector('video')).toBe(video);
    expect(video.getAttribute('src')).toBe('/sample.mp4');
    expect(video.getAttribute('preload')).toBe('none');
    act(() => report([{ isIntersecting: true }]));
    expect(container.querySelector('video')).toBe(video);
    expect(video.getAttribute('src')).toBe('/sample.mp4');
    unmount();
  } finally {
    global.IntersectionObserver = original;
  }
});

test('a changed Home preview source stays deferred while its card is offscreen', () => {
  const original = global.IntersectionObserver;
  let report;
  global.IntersectionObserver = class {
    constructor(callback) { report = callback; }
    observe() {}
    disconnect() {}
  };
  try {
    const view = render(<ShortsVideoThumb deferMedia videoSrc="/first.mp4" />);
    act(() => report([{ isIntersecting: true }]));
    act(() => report([{ isIntersecting: false }]));
    view.rerender(<ShortsVideoThumb deferMedia videoSrc="/second.mp4" />);
    expect(view.container.querySelector('video').getAttribute('src')).toBeNull();
    act(() => report([{ isIntersecting: true }]));
    expect(view.container.querySelector('video').getAttribute('src')).toBe('/second.mp4');
    view.unmount();
  } finally {
    global.IntersectionObserver = original;
  }
});

test('a still Home thumbnail uses metadata preload so multi-MB videos do not starve poster images', () => {
  const original = global.IntersectionObserver;
  let report;
  global.IntersectionObserver = class {
    constructor(callback) { report = callback; }
    observe() {}
    disconnect() {}
  };
  try {
    const view = render(<ShortsVideoThumb deferMedia still videoSrc="/short-still.mp4" />);
    expect(view.container.querySelector('video')).toBeNull();
    act(() => report([{ isIntersecting: true }]));
    const video = view.container.querySelector('video');
    expect(video).not.toBeNull();
    expect(video.getAttribute('preload')).toBe('metadata');
    expect(video.getAttribute('src')).toBe('/short-still.mp4');
    view.unmount();
  } finally {
    global.IntersectionObserver = original;
  }
});

test('an offscreen Home preview does not time out while waiting for its first frame', () => {
  const original = global.IntersectionObserver;
  let report;
  global.IntersectionObserver = class {
    constructor(callback) { report = callback; }
    observe() {}
    disconnect() {}
  };
  jest.useFakeTimers();
  try {
    const view = render(<ShortsVideoThumb deferMedia videoSrc="/slow.mp4" />);
    act(() => report([{ isIntersecting: true }]));
    act(() => report([{ isIntersecting: false }]));
    act(() => jest.advanceTimersByTime(21_000));
    expect(view.container.querySelector('video').getAttribute('src')).toBe('/slow.mp4');
    act(() => report([{ isIntersecting: true }]));
    expect(view.container.querySelector('video').getAttribute('src')).toBe('/slow.mp4');
    view.unmount();
  } finally {
    jest.useRealTimers();
    global.IntersectionObserver = original;
  }
});

test('suspending still loading unmounts grid preview videos while modal plays and resumes on close', () => {
  const original = global.IntersectionObserver;
  let report;
  global.IntersectionObserver = class {
    constructor(callback) { report = callback; }
    observe() {}
    disconnect() {}
  };
  try {
    const view = render(<ShortsVideoThumb deferMedia still videoSrc="/short-suspend.mp4" />);
    act(() => report([{ isIntersecting: true }]));
    expect(view.container.querySelector('video')).not.toBeNull();

    act(() => setShortsStillLoadingSuspended(true));
    expect(view.container.querySelector('video')).toBeNull();

    act(() => setShortsStillLoadingSuspended(false));
    expect(view.container.querySelector('video')).not.toBeNull();
    view.unmount();
  } finally {
    setShortsStillLoadingSuspended(false);
    global.IntersectionObserver = original;
  }
});

test('still thumbnails with R2 thumbImg render lightweight img and clear skeleton on load', () => {
  const r2Url = 'https://cdn.example.com/shortsVideokader/sample.webp';
  const view = render(<ShortsVideoThumb still videoSrc="/video/shorts1.mp4" thumbImg={r2Url} />);
  expect(view.container.querySelector('video')).toBeNull();
  const img = view.container.querySelector('img');
  expect(img).not.toBeNull();
  expect(img.getAttribute('src')).toBe(r2Url);
  expect(view.container.querySelector('.shorts-video-thumb--loading')).not.toBeNull();
  act(() => {
    img.dispatchEvent(new Event('load'));
  });
  expect(view.container.querySelector('.shorts-video-thumb--loading')).toBeNull();
  view.unmount();
});
