import React, { useCallback, useState } from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HomeResourcesContext } from '../context/HomeResourcesContext';
import { MoviesApiProvider } from '../context/MoviesApiContext';
import { MusicApiProvider } from '../context/MusicApiContext';
import { ActorsApiProvider } from '../context/ActorsApiContext';
import DeferredHomeBlock, { HOME_BLOCK_RESOURCES } from './DeferredHomeBlock';
import { useSectionInView } from '../paged-list/useSectionInView';
import { DeferredSectionContext } from '../context/DeferredSectionContext';

jest.mock('../api/apiBase', () => ({ resolveApiBaseUrl: () => '/api' }));

test('a deferred section shares current visibility with its loader through one observer', () => {
  const original = global.IntersectionObserver;
  let notify;
  const observe = jest.fn();
  global.IntersectionObserver = jest.fn().mockImplementation(callback => {
    notify = callback;
    return { observe, disconnect() {} };
  });
  function Loader() {
    const ref = React.useRef(null);
    const parentVisible = React.useContext(DeferredSectionContext);
    const visible = useSectionInView(ref, parentVisible);
    return <div ref={ref}>{visible ? 'visible loader' : 'hidden loader'}</div>;
  }
  try {
    const view = render(<DeferredHomeBlock><Loader /></DeferredHomeBlock>);
    expect(view.queryByText('visible loader')).toBeNull();
    act(() => notify([{ isIntersecting: true }]));
    expect(view.getByText('visible loader')).toBeTruthy();
    expect(observe).toHaveBeenCalledTimes(1);
    act(() => notify([{ isIntersecting: false }]));
    expect(view.getByText('hidden loader')).toBeTruthy();
    expect(observe).toHaveBeenCalledTimes(1);
    view.unmount();
  } finally {
    global.IntersectionObserver = original;
  }
});

test('a deferred section child with once:true latches visibility when scrolled past', () => {
  const original = global.IntersectionObserver;
  let notify;
  const observe = jest.fn();
  global.IntersectionObserver = jest.fn().mockImplementation(callback => {
    notify = callback;
    return { observe, disconnect() {} };
  });
  function LatchedLoader() {
    const ref = React.useRef(null);
    const parentVisible = React.useContext(DeferredSectionContext);
    const visible = useSectionInView(ref, parentVisible, { once: true });
    return <div ref={ref}>{visible ? 'latched loader' : 'hidden loader'}</div>;
  }
  try {
    const view = render(<DeferredHomeBlock><LatchedLoader /></DeferredHomeBlock>);
    expect(view.queryByText('latched loader')).toBeNull();
    act(() => notify([{ isIntersecting: true }]));
    expect(view.getByText('latched loader')).toBeTruthy();
    act(() => notify([{ isIntersecting: false }]));
    expect(view.getByText('latched loader')).toBeTruthy();
    expect(observe).toHaveBeenCalledTimes(1);
    view.unmount();
  } finally {
    global.IntersectionObserver = original;
  }
});

function Fixture() {
  const [keys, setKeys] = useState([]);
  const request = useCallback((requested) => setKeys(requested), []);
  return (
    <HomeResourcesContext.Provider value={{ home: true, keys, request }}>
      <MoviesApiProvider>
        <ActorsApiProvider>
          <MusicApiProvider>
            <DeferredHomeBlock resources={HOME_BLOCK_RESOURCES.videoBanner}>Visible video shelf</DeferredHomeBlock>
          </MusicApiProvider>
        </ActorsApiProvider>
      </MoviesApiProvider>
    </HomeResourcesContext.Provider>
  );
}

test('starts with movie Home metadata and defers the video shelf until it intersects', async () => {
  const fetchBefore = global.fetch;
  const observerBefore = global.IntersectionObserver;
  const call = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ data: [] }) });
  global.fetch = call;
  let intersect;
  global.IntersectionObserver = class {
    constructor(callback) { intersect = callback; }
    observe() {}
    disconnect() {}
  };
  const client = new QueryClient();
  const urls = () => call.mock.calls.map(([url]) => url);
  try {
    const view = render(<QueryClientProvider client={client}><Fixture /></QueryClientProvider>);
    await waitFor(() => expect(urls().sort()).toEqual([
      '/api/banners?includeMovie=1', '/api/categories', '/api/movie-sections', '/api/movie-sections/home-content',
    ]));
    expect(view.queryByText('Visible video shelf')).toBeNull();
    act(() => intersect([{ isIntersecting: true }]));
    await view.findByText('Visible video shelf');
    await waitFor(() => expect(urls()).toContain('/api/video-banners/type/movie'));
    expect(call).toHaveBeenCalledTimes(5);
  } finally {
    client.clear();
    global.fetch = fetchBefore;
    global.IntersectionObserver = observerBefore;
  }
});

test('paged recommendations load filter metadata without the full movie or music catalogues', async () => {
  const before = global.fetch;
  const call = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ data: [] }) });
  global.fetch = call;
  const client = new QueryClient();
  try {
    render(
      <QueryClientProvider client={client}>
        <HomeResourcesContext.Provider value={{ home: false, pagedMoviePage: true, onDemand: true, keys: [] }}>
          <MoviesApiProvider><ActorsApiProvider><MusicApiProvider>Recommendations</MusicApiProvider></ActorsApiProvider></MoviesApiProvider>
        </HomeResourcesContext.Provider>
      </QueryClientProvider>
    );
    await waitFor(() => expect(call.mock.calls.map(([url]) => url).sort()).toEqual([
      '/api/categories', '/api/genres', '/api/movie-sections', '/api/movies?view=filters',
    ]));
  } finally {
    client.clear();
    global.fetch = before;
  }
});
