import React, { useRef } from 'react';
import { act, render, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { measureVisibleCount, measureVisibleGridEnd, measureVisibleScreen, visibleSlotCount } from './visibleCount';
import { useVisibleCount } from './useVisibleCount';
import { usePagedList } from './usePagedList';
import { isCarouselNearEnd, useLoadMoreTrigger } from './useLoadMoreTrigger';

const clients = [];

const wrapperFor = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  clients.push(client);
  const wrapper = ({ children }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
};

beforeEach(() => {
  clients.splice(0).forEach((client) => client.clear());
});

test('visible count comes from container, card and gap', () => {
  expect(visibleSlotCount(700, 90, 10)).toBe(7);
  expect(visibleSlotCount(180, 80, 10)).toBe(2);
  expect(visibleSlotCount(100, 90, 10)).toBe(1);
  expect(visibleSlotCount(0, 80, 10)).toBe(0);

  const container = { clientWidth: 250 };
  const item = {
    parentElement: {},
    getBoundingClientRect: () => ({ width: 100 }),
  };
  const original = global.getComputedStyle;
  global.getComputedStyle = () => ({ columnGap: '20px', gap: '20px' });
  expect(measureVisibleCount(container, item)).toBe(3);
  const screenItem = {
    parentElement: {},
    getBoundingClientRect: () => ({ width: 100, height: 180 }),
  };
  global.getComputedStyle = () => ({ columnGap: '20px', rowGap: '10px', gap: '20px' });
  expect(measureVisibleScreen({ clientWidth: 240 }, screenItem, 400)).toBe(6);
  global.getComputedStyle = original;
});

test('a partially filled visible grid row only requests its missing slots', () => {
  const parentElement = document.createElement('div');
  parentElement.style.gap = '10px';
  const item = {
    parentElement,
    getBoundingClientRect: () => ({ width: 100, height: 150, top: 680 }),
  };
  const end = measureVisibleGridEnd({ clientWidth: 430 }, item, 3, 700);
  expect(end - 3).toBe(1);
});

test('visible count hook follows the measured nodes', () => {
  const observed = [];
  global.ResizeObserver = class {
    constructor(callback) {
      this.callback = callback;
    }
    observe(node) {
      observed.push(node);
    }
    disconnect() {}
  };
  const originalStyle = global.getComputedStyle;
  global.getComputedStyle = () => ({ columnGap: '0px', gap: '0px' });

  function Probe() {
    const containerRef = useRef(null);
    const itemRef = useRef(null);
    const count = useVisibleCount(containerRef, itemRef);
    return (
      <div
        ref={(node) => {
          if (node) Object.defineProperty(node, 'clientWidth', { value: 200 });
          containerRef.current = node;
        }}
      >
        <div
          ref={(node) => {
            if (node) node.getBoundingClientRect = () => ({ width: 80 });
            itemRef.current = node;
          }}
          data-count={count}
        />
      </div>
    );
  }

  const view = render(<Probe />);
  expect(view.container.querySelector('[data-count="3"]')).toBeTruthy();
  expect(observed.length).toBeGreaterThan(0);
  global.getComputedStyle = originalStyle;
});

test('visible count hook measures when container and item mount after async loading', () => {
  const originalStyle = global.getComputedStyle;
  global.getComputedStyle = () => ({ columnGap: '0px', gap: '0px' });

  function DelayedProbe({ ready }) {
    const containerRef = useRef(null);
    const itemRef = useRef(null);
    const count = useVisibleCount(containerRef, itemRef);
    if (!ready) return <div data-count={count} />;
    return (
      <div
        ref={(node) => {
          if (node) Object.defineProperty(node, 'clientWidth', { value: 320 });
          containerRef.current = node;
        }}
      >
        <div
          ref={(node) => {
            if (node) node.getBoundingClientRect = () => ({ width: 80 });
            itemRef.current = node;
          }}
          data-count={count}
        />
      </div>
    );
  }

  const view = render(<DelayedProbe ready={false} />);
  expect(view.container.querySelector('[data-count="0"]')).toBeTruthy();
  view.rerender(<DelayedProbe ready />);
  expect(view.container.querySelector('[data-count="4"]')).toBeTruthy();
  global.getComputedStyle = originalStyle;
});

test('paged cache asks for the limit set before the next page and shares the key', async () => {
  const calls = [];
  const fetchPage = jest.fn(async ({ offset, limit }) => {
    calls.push({ offset, limit });
    if (offset === 0) {
      return { items: [{ id: 'a' }, { id: 'b' }], hasMore: true, nextOffset: 2 };
    }
    return {
      items: [{ id: 'c' }, { id: 'd' }, { id: 'e' }],
      hasMore: false,
      nextOffset: 5,
    };
  });
  const { wrapper } = wrapperFor();
  const first = renderHook(
    () => usePagedList({
      queryKey: ['shared-page'],
      fetchPage,
      getLimit: () => 2,
    }),
    { wrapper }
  );

  await waitFor(() => expect(first.result.current.items.map((item) => item.id)).toEqual(['a', 'b']));
  await act(async () => {
    await first.result.current.fetchNextPage(3);
  });
  expect(calls).toEqual([
    { offset: 0, limit: 2 },
    { offset: 2, limit: 3 },
  ]);
  await waitFor(() => expect(first.result.current.hasMore).toBe(false));

  first.unmount();
  const second = renderHook(
    () => usePagedList({
      queryKey: ['shared-page'],
      fetchPage,
      getLimit: () => 2,
    }),
    { wrapper }
  );
  await waitFor(() => expect(second.result.current.items).toHaveLength(5));
  expect(fetchPage).toHaveBeenCalledTimes(2);
});

test('load more uses one call for the vertical sentinel and the carousel signal', () => {
  let observer;
  global.IntersectionObserver = class {
    constructor(callback) {
      this.callback = callback;
      observer = this;
    }
    observe() {}
    disconnect() {}
  };
  const onLoadMore = jest.fn();
  const { result } = renderHook(() => useLoadMoreTrigger({ enabled: true, onLoadMore }));
  const node = document.createElement('div');
  act(() => {
    result.current.sentinelRef(node);
  });
  act(() => {
    observer.callback([{ isIntersecting: true }]);
  });
  act(() => {
    result.current.notifyNearEnd();
  });
  expect(onLoadMore).toHaveBeenCalledTimes(2);

  const paused = renderHook(() => useLoadMoreTrigger({ enabled: false, onLoadMore }));
  act(() => {
    paused.result.current.notifyNearEnd();
  });
  expect(onLoadMore).toHaveBeenCalledTimes(2);
  expect(isCarouselNearEnd(9, 100)).toBe(true);
  expect(isCarouselNearEnd(100, 100)).toBe(false);
});

test('rechecks a visible grid sentinel after a page is appended without another scroll', () => {
  const original = global.IntersectionObserver;
  const observers = [];
  global.IntersectionObserver = class {
    constructor(callback) {
      this.callback = callback;
      observers.push(this);
    }
    observe() {}
    disconnect() {}
  };
  try {
    const onLoadMore = jest.fn();
    const { result, rerender } = renderHook(
      ({ loaded }) => useLoadMoreTrigger({ enabled: true, onLoadMore, watch: loaded }),
      { initialProps: { loaded: 4 } }
    );
    act(() => result.current.sentinelRef(document.createElement('div')));
    act(() => observers[0].callback([{ isIntersecting: true }]));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
    rerender({ loaded: 8 });
    expect(observers).toHaveLength(2);
    act(() => observers[1].callback([{ isIntersecting: true }]));
    expect(onLoadMore).toHaveBeenCalledTimes(2);
  } finally {
    global.IntersectionObserver = original;
  }
});
