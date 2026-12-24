import { useMemo, useRef } from 'react';
import { fetchShortsRecoPage } from '../../api/shortsRecoApi';
import { usePagedList } from '../../paged-list/usePagedList';
import { matchCatalogShort } from './useShortsRecoPlayback';

const itemKey = (item) => `${item?.type || ''}:${item?.id}`;

/**
 * Shorts page grid order. Preserves shorts-reco ranking while paging vertically.
 */
export const useShortsPageOrder = ({
  enabled,
  catalog,
  refreshKey,
  getLimit,
}) => {
  const catalogRef = useRef(catalog);
  catalogRef.current = catalog;

  const paged = usePagedList({
    queryKey: ['shorts-reco-page', refreshKey, catalog.length > 0 ? 1 : 0],
    enabled: Boolean(enabled && catalog.length > 0),
    getLimit: getLimit || (() => 24),
    fetchPage: ({ offset, limit, signal }) =>
      fetchShortsRecoPage({ offset, limit, signal }),
  });

  const list = useMemo(() => {
    if (!enabled || !paged.hasLoaded) return null;
    const seen = new Set();
    const mapped = [];
    for (const row of paged.items) {
      const item = matchCatalogShort(catalogRef.current, row);
      if (!item) continue;
      const key = itemKey(item);
      if (seen.has(key)) continue;
      seen.add(key);
      mapped.push(item);
    }
    return mapped;
  }, [enabled, paged.hasLoaded, paged.items]);

  return {
    list,
    failed: Boolean(paged.error),
    hasMore: paged.hasMore,
    hasLoaded: paged.hasLoaded,
    isLoading: paged.isLoading,
    isFetchingNextPage: paged.isFetchingNextPage,
    fetchNextPage: paged.fetchNextPage,
    refresh: paged.refresh,
  };
};
