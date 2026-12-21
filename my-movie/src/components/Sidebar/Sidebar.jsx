import React, { useLayoutEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { prepareMenuPage } from '../../menuImports';
import { useLocation, useNavigate } from 'react-router-dom';
import { requestOpenAuthModal } from '../../authModalBridge';
import { useAuth } from '../../context/AuthContext';
import UserAvatar from '../UserAvatar/UserAvatar';
import { useSidebar } from './SidebarContext';
import { isDesktopSidebarHidden } from './sidebarVisibility';
import './Sidebar.css';

const SIDEBAR_EXPANDED_WIDTH = '240px';
const SIDEBAR_COLLAPSED_WIDTH = '72px';

const Sidebar = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { isLoggedIn, profile } = useAuth();
  const { expanded } = useSidebar();
  const hidden = isDesktopSidebarHidden(location.pathname);

  const pathname = location.pathname;
  const isFeedPage = pathname === '/feed';
  const isShortsPage = pathname === '/shorts' || pathname === '/music/shorts';
  const isMusicPage = pathname === '/music';
  const isMoviesPage = pathname === '/' || pathname.startsWith('/movie/');
  const isMessagesPage = pathname === '/messages';
  const isProfilePage = pathname === '/profile';

  useLayoutEffect(() => {
    const apply = () => {
      const desktop = typeof window !== 'undefined' && window.innerWidth > 768;
      const width =
        desktop && !hidden
          ? expanded
            ? SIDEBAR_EXPANDED_WIDTH
            : SIDEBAR_COLLAPSED_WIDTH
          : '0px';
      document.documentElement.style.setProperty('--app-sidebar-width', width);
    };
    apply();
    window.addEventListener('resize', apply);
    return () => {
      window.removeEventListener('resize', apply);
      document.documentElement.style.setProperty('--app-sidebar-width', '0px');
    };
  }, [hidden, expanded]);

  if (hidden) return null;

  const goProfile = () => {
    if (isLoggedIn) navigate('/profile');
    else requestOpenAuthModal('register');
  };

  return (
    <aside
      className={`sidebar${expanded ? ' sidebar--expanded' : ' sidebar--collapsed'}`}
      aria-label={t('navbar.menu', 'Menyu')}
    >
      <nav className="sidebar-nav">
        <button
          type="button"
          className={`sidebar-item${isFeedPage ? ' sidebar-item--active' : ''}`}
          {...prepareMenuPage('feed')}
          onClick={() => navigate('/feed')}
        >
          <i className="fa-solid fa-house" aria-hidden="true" />
          <span className="sidebar-item-label">{t('navbar.home')}</span>
        </button>

        <button
          type="button"
          className={`sidebar-item${isShortsPage ? ' sidebar-item--active' : ''}`}
          {...prepareMenuPage('shorts')}
          onClick={() => navigate('/shorts')}
        >
          <i className="fa-solid fa-clapperboard" aria-hidden="true" />
          <span className="sidebar-item-label">{t('navbar.shorts')}</span>
        </button>

        <button
          type="button"
          className={`sidebar-item${isMusicPage ? ' sidebar-item--active' : ''}`}
          onClick={() => navigate('/music')}
        >
          <i className="fa-solid fa-music" aria-hidden="true" />
          <span className="sidebar-item-label">{t('navbar.music')}</span>
        </button>

        <button
          type="button"
          className={`sidebar-item${isMoviesPage ? ' sidebar-item--active' : ''}`}
          onClick={() => navigate('/')}
        >
          <i className="fa-solid fa-film" aria-hidden="true" />
          <span className="sidebar-item-label">{t('navbar.movies')}</span>
        </button>

        <button
          type="button"
          className={`sidebar-item${isMessagesPage ? ' sidebar-item--active' : ''}`}
          {...prepareMenuPage('messages')}
          onClick={() => navigate('/messages')}
        >
          <i className="fa-solid fa-comments" aria-hidden="true" />
          <span className="sidebar-item-label">{t('navbar.messages')}</span>
        </button>

        <button
          type="button"
          className={`sidebar-item${isProfilePage ? ' sidebar-item--active' : ''}`}
          {...(isLoggedIn ? prepareMenuPage('profile') : {})}
          onClick={goProfile}
        >
          <UserAvatar
            src={profile?.avatar}
            className="sidebar-user-avatar"
            fallback={<i className="fa-solid fa-user" aria-hidden="true" />}
          />
          <span className="sidebar-item-label">{t('navbar.profile')}</span>
        </button>
      </nav>
    </aside>
  );
};

export default Sidebar;
