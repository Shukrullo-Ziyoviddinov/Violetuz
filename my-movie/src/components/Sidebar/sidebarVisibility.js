import { isOpenChatPath } from '../../pages/chatPath';

/** Desktop sidebar: ochiq 1:1/guruh chatda yo‘q, /messages da ko‘rinadi. */
export const isDesktopSidebarHidden = (pathname) => isOpenChatPath(pathname);
