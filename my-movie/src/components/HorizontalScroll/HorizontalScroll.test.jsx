import React from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import HorizontalScroll from './HorizontalScroll';

let resizeCallback;

beforeAll(() => {
  global.ResizeObserver = class {
    constructor(callback) {
      resizeCallback = callback;
    }
    observe() {}
    disconnect() {}
  };
});

afterEach(() => {
  resizeCallback = undefined;
});

const layout = (view) => {
  const viewport = view.container.querySelector('.horizontal-scroll-viewport');
  const track = view.container.querySelector('.horizontal-scroll-track');
  const card = track.firstElementChild;
  Object.defineProperty(viewport, 'clientWidth', { configurable: true, value: 200 });
  Object.defineProperty(track, 'scrollWidth', { configurable: true, value: 800 });
  Object.defineProperty(card, 'offsetWidth', { configurable: true, value: 100 });
  act(() => {
    resizeCallback();
  });
  return { viewport, track };
};

test('signals once when less than one card remains, without changing the drag math', () => {
  jest.useFakeTimers();
  const onNearEnd = jest.fn();
  const scrollToIndexRef = React.createRef();
  const view = render(
    <HorizontalScroll onNearEnd={onNearEnd} scrollToIndexRef={scrollToIndexRef}>
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} className="card">{index}</div>
      ))}
    </HorizontalScroll>
  );
  const { track } = layout(view);
  expect(onNearEnd).not.toHaveBeenCalled();

  const clickRight = () => {
    fireEvent.click(view.getByRole('button', { name: 'Scroll right' }));
    act(() => {
      jest.runOnlyPendingTimers();
    });
  };

  clickRight();
  clickRight();
  expect(onNearEnd).not.toHaveBeenCalled();
  const before = track.style.transform;

  clickRight();
  clickRight();
  clickRight();
  expect(onNearEnd).toHaveBeenCalledTimes(1);
  expect(track.style.transform).not.toBe(before);
  expect(track.style.transform).toContain('translate3d(');

  act(() => {
    scrollToIndexRef.current(0);
    jest.runOnlyPendingTimers();
  });
  clickRight();
  clickRight();
  clickRight();
  clickRight();
  clickRight();
  expect(onNearEnd).toHaveBeenCalledTimes(2);
  jest.useRealTimers();
});

test('a visible-only carousel waits for movement before requesting the next slot', () => {
  jest.useFakeTimers();
  const onNearEnd = jest.fn();
  const view = render(
    <HorizontalScroll onNearEnd={onNearEnd} requireNearEndInteraction>
      <div>Card</div><div>Pending</div>
    </HorizontalScroll>
  );
  const { track } = layout(view);
  Object.defineProperty(track, 'scrollWidth', { configurable: true, value: 230 });
  Object.defineProperty(track.lastElementChild, 'offsetWidth', { configurable: true, value: 100 });
  act(() => resizeCallback());
  expect(onNearEnd).not.toHaveBeenCalled();
  fireEvent.click(view.getByRole('button', { name: 'Scroll right' }));
  act(() => jest.runOnlyPendingTimers());
  expect(onNearEnd).toHaveBeenCalledTimes(1);
  expect(onNearEnd).toHaveBeenCalledWith(1);
  jest.useRealTimers();
});

test('reserved slots allow a jump to the end and drain the demand without another gesture', () => {
  jest.useFakeTimers();
  const notify = jest.fn();
  const scrollToIndexRef = React.createRef();
  const row = (loaded, report = notify) => (
    <HorizontalScroll pendingSlots={10 - loaded} onVisibleSlots={report} scrollToIndexRef={scrollToIndexRef}>
      {Array.from({ length: 10 }, (_, index) => (
        <div key={index}>{index < loaded ? 'Card' : 'Pending'}</div>
      ))}
    </HorizontalScroll>
  );
  const view = render(row(3));
  const { track } = layout(view);
  Object.defineProperty(track, 'scrollWidth', { configurable: true, value: 1108 });
  expect(notify).not.toHaveBeenCalled();

  act(() => scrollToIndexRef.current(2));
  expect(notify).toHaveBeenLastCalledWith(1);

  view.rerender(row(3, () => {}));
  act(() => scrollToIndexRef.current(9));
  expect(track.style.transform).toContain('-908px');

  view.rerender(row(6));
  expect(track.style.transform).toContain('-908px');
  expect(notify).toHaveBeenLastCalledWith(4);
  jest.useRealTimers();
});

test('opt-in wheel scrolling reveals pending slots while other carousels keep their usual behavior', () => {
  const report = jest.fn();
  const row = (wheelScroll) => (
    <HorizontalScroll wheelScroll={wheelScroll} pendingSlots={6} onVisibleSlots={report}>
      {Array.from({ length: 8 }, (_, index) => <div key={index}>{index}</div>)}
    </HorizontalScroll>
  );
  const view = render(row(false));
  const { viewport, track } = layout(view);
  fireEvent.wheel(viewport, { deltaY: 180 });
  expect(report).not.toHaveBeenCalled();
  view.rerender(row(true));
  fireEvent.wheel(viewport, { deltaY: 180 });
  expect(track.style.transform).toContain('-180px');
  expect(report).toHaveBeenLastCalledWith(2);
});

test('a fling aimed past the old end continues when the next cards arrive', () => {
  const view = render(
    <HorizontalScroll>
      {Array.from({ length: 3 }, (_, index) => <div key={index} className="card">{index}</div>)}
    </HorizontalScroll>
  );
  const viewport = view.container.querySelector('.horizontal-scroll-viewport');
  const track = view.container.querySelector('.horizontal-scroll-track');
  const size = (scrollWidth) => {
    Object.defineProperty(viewport, 'clientWidth', { configurable: true, value: 220 });
    Object.defineProperty(track, 'scrollWidth', { configurable: true, value: scrollWidth });
    Object.defineProperty(track.firstElementChild, 'offsetWidth', { configurable: true, value: 100 });
    act(() => resizeCallback());
  };
  size(300);
  const queue = [];
  let now = 1000;
  const nowSpy = jest.spyOn(performance, 'now').mockImplementation(() => now);
  const rafSpy = jest.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    queue.push(callback);
    return queue.length;
  });
  const runFrames = () => {
    act(() => {
      let guard = 0;
      while (queue.length && guard < 40) {
        const callback = queue.shift();
        now += 16;
        callback(now);
        guard += 1;
      }
    });
  };

  fireEvent.mouseDown(viewport, { button: 0, clientX: 400, clientY: 20 });
  now += 16;
  fireEvent.mouseMove(window, { clientX: 250, clientY: 20 });
  now += 16;
  fireEvent.mouseMove(window, { clientX: 40, clientY: 20 });
  fireEvent.mouseUp(window);
  runFrames();
  const stoppedAt = track.style.transform;

  view.rerender(
    <HorizontalScroll>
      {Array.from({ length: 8 }, (_, index) => <div key={index} className="card">{index}</div>)}
    </HorizontalScroll>
  );
  size(900);

  const readX = (value) => Number(String(value).match(/translate3d\(([-\d.]+)px/)?.[1] || 0);
  expect(readX(track.style.transform)).toBeLessThan(readX(stoppedAt));
  nowSpy.mockRestore();
  rafSpy.mockRestore();
});
