import { useCallback } from 'react';

export function useHomeRequestQueue() {
  return useCallback((run) => run(), []);
}
