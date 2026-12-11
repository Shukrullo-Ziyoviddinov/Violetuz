import { createContext, useContext, useEffect } from 'react';

export const HomeResourcesContext = createContext(null);
export const useHomeResources = () => useContext(HomeResourcesContext);

export function useHomeResourceRequest(keys) {
  const resources = useHomeResources();
  const request = resources?.request;
  useEffect(() => {
    if (request && keys) request(keys);
  }, [request, keys]);
}
