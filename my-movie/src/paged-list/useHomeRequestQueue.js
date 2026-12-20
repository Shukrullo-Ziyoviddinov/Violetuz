import { useCallback } from 'react';
import { useHomeResources } from '../context/HomeResourcesContext';
import { queueHomeRequest } from './homeRequestQueue';

export function useHomeRequestQueue() {
  const home = useHomeResources()?.home === true;
  return useCallback((run, signal) => home
    ? queueHomeRequest(run, { signal, priority: 0 }) : run(), [home]);
}
