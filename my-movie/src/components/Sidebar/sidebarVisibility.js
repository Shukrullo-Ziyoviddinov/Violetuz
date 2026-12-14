import { isOpenChatPath } from '../../pages/chatPath';

/** Desktop sidebar: message va ochiq chat sahifalarida yo‘q. */
export const isDesktopSidebarHidden = (pathname) =>
  pathname === '/messages' || isOpenChatPath(pathname);
