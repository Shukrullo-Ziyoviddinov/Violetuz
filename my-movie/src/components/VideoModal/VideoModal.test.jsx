import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import VideoModal from './VideoModal';

jest.mock('../../Music/MusicVideoPlayer/MusicVideoPlayer', () => () => null);
jest.mock('../VideoPlayerControls/VideoPlayerControls', () => () => null);
jest.mock('../../Music/LikeButton/LikeButton', () => () => null);
jest.mock('../ShareButton/ShareButton', () => () => null);
jest.mock('../../useModalHardwareBack', () => ({ useModalHardwareBack: () => ({ releaseHistory: jest.fn() }) }));
jest.mock('../../utils/primeVideoDraphyThumb', () => ({ primeVideoDraphyThumb: jest.fn() }));

const items = [
  { id: 1, src: '/slow.mp4', title: 'Slow clip' },
  { id: 2, src: '/ready.mp4', title: 'Ready clip' },
  { id: 3, src: '/stalled.mp4', title: 'Stalled clip' },
];

test('related previews time out only after becoming visible and remain selectable', () => {
  jest.useFakeTimers();
  const originalObserver = global.IntersectionObserver;
  const originalMatchMedia = window.matchMedia;
  const originalScrollTo = window.scrollTo;
  const observations = new Map();
  global.IntersectionObserver = class {
    constructor(callback) { this.callback = callback; }
    observe(node) { observations.set(node, this.callback); }
    disconnect() {}
  };
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  window.scrollTo = jest.fn();
  const select = jest.fn();
  const view = render(<VideoModal isOpen src="/main.mp4" relatedVideos={items} onSelectVideo={select} deferRelatedPreviews />);
  try {
    const [slow, ready, stalled] = document.querySelectorAll('.actors-page-video-draphy-item');
    act(() => jest.advanceTimersByTime(20_000));
    expect(slow.querySelector('video')).toBeNull();
    expect(slow.getAttribute('aria-busy')).toBe('true');

    act(() => observations.get(slow)([{ isIntersecting: true }]));
    act(() => observations.get(ready)([{ isIntersecting: true }]));
    act(() => observations.get(stalled)([{ isIntersecting: true }]));
    const slowVideo = slow.querySelector('video');
    expect(slowVideo).not.toBeNull();
    Object.defineProperty(slowVideo, 'readyState', { value: HTMLMediaElement.HAVE_METADATA });
    fireEvent.loadedMetadata(slowVideo);
    const readyVideo = ready.querySelector('video');
    Object.defineProperty(readyVideo, 'readyState', { value: HTMLMediaElement.HAVE_CURRENT_DATA });
    fireEvent.loadedData(readyVideo);
    expect(screen.getByText('Ready clip')).toBeTruthy();

    act(() => jest.advanceTimersByTime(10_000));
    expect(slow.getAttribute('aria-busy')).toBeNull();
    expect(slow.querySelector('video')).toBeNull();
    expect(slow.querySelector('.video-modal-related-preview-fallback')).not.toBeNull();
    expect(screen.getByText('Slow clip')).toBeTruthy();
    expect(stalled.getAttribute('aria-busy')).toBeNull();
    expect(stalled.querySelector('video')).toBeNull();
    expect(screen.getByText('Stalled clip')).toBeTruthy();
    expect(ready.querySelector('video')).toBe(readyVideo);
    fireEvent.click(slow);
    expect(select).toHaveBeenCalledWith(items[0]);

    view.rerender(<VideoModal isOpen={false} src="/main.mp4" relatedVideos={items} onSelectVideo={select} deferRelatedPreviews />);
    view.rerender(<VideoModal isOpen src="/main.mp4" relatedVideos={items} onSelectVideo={select} deferRelatedPreviews />);
    const retried = document.querySelector('.actors-page-video-draphy-item');
    act(() => observations.get(retried)([{ isIntersecting: true }]));
    const retryVideo = retried.querySelector('video');
    expect(retryVideo).not.toBeNull();
    expect(retried.getAttribute('aria-busy')).toBe('true');
    fireEvent.error(retryVideo);
    expect(retried.getAttribute('aria-busy')).toBeNull();
    expect(screen.getByText('Slow clip')).toBeTruthy();
  } finally {
    view.unmount();
    global.IntersectionObserver = originalObserver;
    window.matchMedia = originalMatchMedia;
    window.scrollTo = originalScrollTo;
    jest.useRealTimers();
  }
});
