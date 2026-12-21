export const menuImports = {
  feed: () => import('./pages/feedPage'),
  shorts: () => import('./pages/ShortsPage'),
  messages: () => import('./pages/MessagePage'),
  profile: () => import('./pages/ProfilePage'),
};

export function prepareMenuPage(page) {
  const prepare = () => {
    // Navigation retries a failed speculative import through React.lazy.
    void menuImports[page]().catch(() => {});
  };
  return { onPointerEnter: prepare, onFocus: prepare };
}
