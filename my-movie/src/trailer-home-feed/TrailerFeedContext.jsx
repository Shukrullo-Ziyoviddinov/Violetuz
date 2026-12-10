import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { useAppSelector } from '../store/hooks';
import { selectAuthReady, selectIsLoggedIn, selectProfile } from '../store/slices/userSlice';
import { fetchTrailerFeedPage } from './feedApi';
import { expireTrailerFeedGate, fetchTrailerSlice, getTrailerFeedCursor, resetTrailerFeedGate } from './trailerFeedGate';

const FULL_PAGE = 40;
const BLOCK_SIZE = 10;

function readHomeWindow(queryClient, viewer, cursor, offset, limit) {
  const items = [];
  let lastPage;
  while (cursor && items.length < limit) {
    const position = offset + items.length;
    const block = Math.floor(position / BLOCK_SIZE);
    if (block >= FULL_PAGE / BLOCK_SIZE) break;
    const data = queryClient.getQueryData(['trailer-home-block', block, viewer]);
    const pages = data?.pages || [];
    let skip = position % BLOCK_SIZE;
    const previousLength = items.length;
    for (const page of pages) {
      if (page.cursor !== cursor || items.length === limit) break;
      if (skip >= page.items.length) {
        skip -= page.items.length;
        continue;
      }
      const remaining = limit - items.length;
      items.push(...page.items.slice(skip, skip + remaining));
      lastPage = {
        hasMore: page.items.length - skip > remaining || page.feedHasMore,
        nextCursor: page.nextCursor,
      };
      skip = 0;
    }
    if (items.length === previousLength || (offset + items.length) % BLOCK_SIZE !== 0) break;
  }
  return { ...lastPage, items, pageCursor: cursor, nextOffset: offset + items.length };
}

const TrailerFeedContext = createContext(null);
export function TrailerFeedProvider({ children }) {
  const { pathname } = useLocation();
  const enabled = pathname === '/' || pathname === '/recommended/trailers';
  const authReady = useAppSelector(selectAuthReady);
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const accountId = useAppSelector(selectProfile)?.id;
  const viewer = authReady && (!isLoggedIn || accountId) ? (isLoggedIn ? `account:${accountId}` : 'guest') : null;
  const queryClient = useQueryClient();
  const [result, setResult] = useState(null);
  const [epoch, setEpoch] = useState(0);
  const [initialLimit, setInitialLimit] = useState(0);
  const generation = useRef(0);
  const controller = useRef(null);
  const busy = useRef(false);
  useEffect(() => {
    const token = ++generation.current;
    setResult(null);
    busy.current = false;
    if (!enabled || !authReady || !viewer) return undefined;
    if (expireTrailerFeedGate(viewer)) {
      queryClient.resetQueries({
        queryKey: ['trailer-home-block'],
        predicate: (query) => query.queryKey[2] === viewer,
      });
    }
    if (pathname === '/' || !initialLimit) return undefined;
    const abort = new AbortController();
    controller.current = abort;
    busy.current = true;
    const cursor = getTrailerFeedCursor(viewer);
    const limit = Math.min(FULL_PAGE, initialLimit);
    const cached = readHomeWindow(queryClient, viewer, cursor, 0, limit);
    const request = cached.items.length === limit || cached.hasMore === false
      ? Promise.resolve(cached)
      : fetchTrailerSlice({ isLoggedIn, signal: abort.signal, viewer, offset: cached.nextOffset, limit: limit - cached.items.length })
        .then((page) => ({ ...page, items: [...cached.items, ...page.items] }));
    request.then((page) => {
      if (!abort.signal.aborted && generation.current === token) {
        setResult({ ...page, viewer, rangeStart: 0, loading: false, error: null });
      }
    }).catch((error) => {
      if (!abort.signal.aborted && generation.current === token) setResult({ viewer, rangeStart: 0, items: [], nextCursor: null, loading: false, error });
    }).finally(() => { if (generation.current === token) busy.current = false; });
    return () => abort.abort();
  }, [enabled, authReady, isLoggedIn, viewer, epoch, pathname, queryClient, initialLimit]);
  const loadMore = useCallback(async (limit) => {
    if (busy.current || (!result?.hasMore && !result?.nextCursor) || result.viewer !== viewer || !(limit > 0)) return;
    const token = generation.current;
    const signal = controller.current?.signal;
    const offset = result.hasMore ? result.nextOffset : 0;
    const cursor = result.hasMore ? result.pageCursor : result.nextCursor;
    const take = Math.min(limit, FULL_PAGE - offset);
    if (!(take > 0)) return;
    busy.current = true;
    setResult((old) => ({ ...old, loading: true, pendingCount: take, error: null }));
    try {
      const cached = readHomeWindow(queryClient, viewer, cursor, offset, take);
      const page = cached.items.length === take || cached.hasMore === false
        ? cached
        : await fetchTrailerFeedPage({ isLoggedIn, signal, cursor, offset: cached.nextOffset, limit: take - cached.items.length })
          .then((window) => ({ ...window, items: [...cached.items, ...window.items] }));
      if (signal?.aborted || generation.current !== token) return;
      setResult((old) => {
        const seen = new Set(old.items.map((item) => item.key));
        return { ...old, ...page, loading: false, error: null,
          items: [...old.items, ...page.items.filter((item) => { if (seen.has(item.key)) return false; seen.add(item.key); return true; })] };
      });
    } catch (error) {
      if (!signal?.aborted && generation.current === token) setResult((old) => ({ ...old, loading: false, error }));
    } finally { if (generation.current === token) busy.current = false; }
  }, [result, viewer, isLoggedIn, queryClient]);
  const ready = authReady && result?.viewer === viewer;
  return <TrailerFeedContext.Provider value={{ items: ready ? result.items : [], ready,
    setInitialLimit,
    rangeStart: ready ? (result.rangeStart ?? 0) : 0,
    loading: !ready || result.loading, nextCursor: ready ? result.nextCursor : null,
    pendingCount: ready ? result.pendingCount : 0,
    hasMore: ready && (result.hasMore || Boolean(result.nextCursor)),
    error: ready ? result.error : null, loadMore, refresh: () => {
      if (ready && result.items.length && result.error?.status !== 410 && result.pendingCount) {
        return loadMore(result.pendingCount);
      }
      resetTrailerFeedGate(viewer);
      queryClient.removeQueries({ queryKey: ['trailer-home-block'], predicate: (query) => query.queryKey[2] === viewer });
      setEpoch((value) => value + 1);
    } }}>
    {children}
  </TrailerFeedContext.Provider>;
}
export function useTrailerFeed() {
  const value = useContext(TrailerFeedContext);
  if (!value) throw new Error('TrailerFeedProvider is required');
  return value;
}
