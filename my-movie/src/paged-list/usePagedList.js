import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { queueHomeRequest } from './homeRequestQueue';

const pageLength = (page) => (Array.isArray(page?.items) ? page.items.length : 0);

/**
 * Uses the server's next offset and keeps the requested limit through retries.
 */
export function usePagedList({
  queryKey,
  fetchPage,
  getLimit,
  enabled = true,
  maxItems = null,
  staleTime = 60_000,
  homePriorityRef,
  autoResetOn409 = false,
  retry: customRetry,
  retryDelay: customRetryDelay,
} = {}) {
  const getLimitRef = useRef(getLimit);
  const queryClient = useQueryClient();
  const fetchPageRef = useRef(fetchPage);
  const pendingLimitRef = useRef(null);
  const lastNextRequestRef = useRef(null);
  const last409ResetAtRef = useRef(0);
  getLimitRef.current = getLimit;
  fetchPageRef.current = fetchPage;

  const query = useInfiniteQuery({
    queryKey,
    enabled: Boolean(enabled),
    initialPageParam: 0,
    staleTime,
    retry: customRetry ?? ((count, error) => count < 1 && ![409, 410, 429].includes(error?.status)),
    ...(customRetryDelay ? { retryDelay: customRetryDelay } : {}),
    queryFn: ({ pageParam, signal }) => {
      const offset = Math.max(0, Number(pageParam?.offset ?? pageParam) || 0);
      const pending = offset > 0 ? pendingLimitRef.current : null;
      const requested = Number(pending?.limit ?? getLimitRef.current?.() ?? 0);
      const limit = requested > 0 ? Math.floor(requested) : 0;
      if (!(limit > 0)) {
        return Promise.resolve({ items: [], hasMore: false, nextOffset: offset });
      }
      const request = () => fetchPageRef.current({ offset, limit, signal, version: pageParam?.version });
      return homePriorityRef ? queueHomeRequest(request, { node: homePriorityRef, offset, signal }) : request();
    },
    getNextPageParam: (lastPage, allPages, lastPageParam) => {
      const loaded = allPages.reduce((sum, page) => sum + pageLength(page), 0);
      if (maxItems != null && loaded >= maxItems) return undefined;
      if (!lastPage?.hasMore) return undefined;
      const previous = lastPageParam?.offset ?? lastPageParam;
      const offset = lastPage.nextOffset ?? loaded;
      if (!(offset > previous)) return undefined;
      return lastPage.version ? { offset, version: lastPage.version } : offset;
    },
  });

  useEffect(() => {
    if (!autoResetOn409 || query.error?.status !== 409) return;
    const now = Date.now();
    if (now - last409ResetAtRef.current < 10_000) return;
    last409ResetAtRef.current = now;
    queryClient.resetQueries({ queryKey, exact: true });
  }, [autoResetOn409, query.error, queryClient, queryKey]);

  const items = useMemo(() => {
    const flat = (query.data?.pages || []).flatMap((page) => (
      Array.isArray(page.items) ? page.items : []
    ));
    return maxItems != null ? flat.slice(0, maxItems) : flat;
  }, [maxItems, query.data]);

  const fetchNextPage = useCallback((limit) => {
    const next = Number(limit ?? getLimitRef.current?.() ?? 0);
    if (!(next >= 1) || !query.hasNextPage || query.isFetching || pendingLimitRef.current) {
      return Promise.resolve(undefined);
    }
    const pending = { limit: Math.floor(next) };
    pendingLimitRef.current = pending;
    lastNextRequestRef.current = { queryKey, limit: pending.limit };
    return query.fetchNextPage({ cancelRefetch: false }).finally(() => {
      if (pendingLimitRef.current === pending) pendingLimitRef.current = null;
    });
  }, [query, queryKey]);

  const retry = (maxNextLimit = Infinity) => {
    if (query.isFetching) return Promise.resolve(undefined);
    if (maxNextLimit > 0 && query.isFetchNextPageError && ![409, 410].includes(query.error?.status)) {
      const previous = lastNextRequestRef.current;
      const limit = previous?.queryKey === queryKey ? previous.limit : getLimitRef.current?.();
      return fetchNextPage(Math.min(maxNextLimit, Number(limit) || 0));
    }
    return queryClient.resetQueries({ queryKey, exact: true });
  };

  return {
    items,
    lastPage: query.data?.pages?.[query.data.pages.length - 1],
    hasMore: Boolean(query.hasNextPage),
    isLoading: query.isLoading,
    hasLoaded: Boolean(query.data),
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage,
    error: query.error,
    retry,
    refresh: () => queryClient.resetQueries({ queryKey, exact: true }),
  };
}
