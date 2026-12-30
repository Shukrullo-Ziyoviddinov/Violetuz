import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchChannelFilterCatalog } from '../../api/channelsApi';
import { channelOnly } from './channelFilterLogic';

const EMPTY_CATALOG = { movie: [], music: [], klip: [], album: [], konsert: [] };

export default function useChannelFilterCatalogs(channelId) {
  const safeId = String(channelId || '').trim();
  const query = useQuery({
    queryKey: ['channel-filter-catalog', safeId],
    queryFn: ({ signal }) => fetchChannelFilterCatalog(safeId, { signal }),
    enabled: Boolean(safeId),
    staleTime: 2 * 60_000,
    retry: 1,
  });

  const data = query.data || EMPTY_CATALOG;
  const loading = Boolean(safeId) && query.isPending && query.fetchStatus === 'fetching';

  return useMemo(() => ({
    movie: channelOnly(data.movie, safeId),
    music: channelOnly(data.music, safeId),
    klip: channelOnly(data.klip, safeId),
    album: channelOnly(data.album, safeId),
    konsert: channelOnly(data.konsert, safeId),
    loading,
  }), [safeId, data, loading]);
}
