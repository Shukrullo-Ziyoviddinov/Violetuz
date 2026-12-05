import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useMoviesApi } from '../../context/MoviesApiContext';
import { useAuth } from '../../context/AuthContext';
import MiniGlobalModal from '../MiniGlobalModal/MiniGlobalModal';
import NotificationSettingsModal from '../Notifications/NotificationSettingsModal';
import ChatSettingsModal from '../Message/Chat/ChatSettingsModal';
import ProfileAccountModal from './ProfileAccountModal';
import { askDevicePermission, ensureDevicePush } from '../Notifications/enableDevicePush';
import { fetchNotificationSettings } from '../../api/notificationsApi';
import { useModalHardwareBack } from '../../useModalHardwareBack';
import './ProfileInfoModal.css';

const isMobileSlideViewport = () =>
  typeof window !== 'undefined' && window.innerWidth <= 768;

const ProfileInfoModal = ({
  onClose,
  currentLanguage,
  onWishlist,
  onAppLanguage,
  onVioletMarket,
  onContact,
  onSocial,
  overlayOpen = false,
  onOverlayBack,
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const { appStoreLinks } = useMoviesApi();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notificationsExiting, setNotificationsExiting] = useState(false);
  const [showChatSettings, setShowChatSettings] = useState(false);
  const closeChatColorRef = useRef(null);
  const closeAccountStepRef = useRef(null);
  const [chatSettingsExiting, setChatSettingsExiting] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const [accountExiting, setAccountExiting] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [entered, setEntered] = useState(false);
  const [exiting, setExiting] = useState(false);
  const closingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const slideIn = entered && !exiting;
  /** Animatsiya tugaguncha hook uchun «ochiq» */
  const logicalOpen = !exiting;

  const finishClose = () => {
    closingRef.current = false;
    onCloseRef.current?.();
  };

  /** Hardware ortga — faqat slide/yopish (history allaqachon pop) */
  const beginCloseFromHardware = () => {
    if (closingRef.current || exiting) return;
    if (!isMobileSlideViewport()) {
      onCloseRef.current?.();
      return;
    }
    closingRef.current = true;
    setExiting(true);
  };

  const { releaseHistory, abandonHistory } = useModalHardwareBack({
    historyKey: 'violetProfileInfo',
    isOpen: logicalOpen,
    onCloseFromHardware: beginCloseFromHardware,
    hasNested:
      overlayOpen
      || showLogoutConfirm
      || showNotifications
      || showChatSettings
      || showAccount,
    onNestedBack: () => {
      if (closeChatColorRef.current) {
        closeChatColorRef.current();
        return;
      }
      if (showChatSettings) {
        closeChatSettings();
        return;
      }
      if (closeAccountStepRef.current) {
        closeAccountStepRef.current();
        return;
      }
      if (showAccount) {
        closeAccount();
        return;
      }
      if (showNotifications) {
        closeNotifications();
        return;
      }
      if (overlayOpen) {
        onOverlayBack?.();
        return;
      }
      if (!logoutBusy) setShowLogoutConfirm(false);
    },
  });

  const closeNotifications = () => {
    if (!showNotifications || notificationsExiting) return;
    if (!isMobileSlideViewport()) {
      setShowNotifications(false);
      return;
    }
    setNotificationsExiting(true);
  };

  const finishCloseNotifications = () => {
    setNotificationsExiting(false);
    setShowNotifications(false);
  };

  const closeChatSettings = () => {
    if (!showChatSettings || chatSettingsExiting) return;
    if (!isMobileSlideViewport()) {
      setShowChatSettings(false);
      return;
    }
    setChatSettingsExiting(true);
  };

  const finishCloseChatSettings = () => {
    setChatSettingsExiting(false);
    setShowChatSettings(false);
  };

  const closeAccount = () => {
    if (!showAccount || accountExiting) return;
    if (!isMobileSlideViewport()) {
      setShowAccount(false);
      return;
    }
    setAccountExiting(true);
  };

  const finishCloseAccount = () => {
    setAccountExiting(false);
    setShowAccount(false);
  };

  /** Ortga / overlay — mobile’da slide-out, desktop’da darhol */
  const requestClose = () => {
    if (closingRef.current || exiting) return;
    if (!isMobileSlideViewport()) {
      releaseHistory();
      onCloseRef.current?.();
      return;
    }
    closingRef.current = true;
    setExiting(true);
    releaseHistory();
  };

  /** Navigatsiya (wishlist) — history.back qilinmaydi */
  const leaveForAction = (action) => {
    abandonHistory();
    action?.();
  };

  useEffect(() => {
    if (window.innerWidth <= 768) {
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, []);

  /** Mount → slide-in (faqat mobile CSS ishlaydi) */
  useEffect(() => {
    let innerId = 0;
    const outerId = window.requestAnimationFrame(() => {
      innerId = window.requestAnimationFrame(() => {
        setEntered(true);
      });
    });
    return () => {
      window.cancelAnimationFrame(outerId);
      window.cancelAnimationFrame(innerId);
    };
  }, []);

  /** transitionend bo‘lmasa ham (reduced-motion) yopish */
  useEffect(() => {
    if (!exiting) return undefined;
    const reduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const id = window.setTimeout(() => {
      finishClose();
    }, reduced ? 0 : 380);
    return () => window.clearTimeout(id);
  }, [exiting]);

  const handleModalTransitionEnd = (e) => {
    if (e.target !== e.currentTarget) return;
    if (e.propertyName !== 'transform') return;
    if (!exiting) return;
    finishClose();
  };

  const handleLogoutConfirm = async () => {
    if (logoutBusy) return;
    setLogoutBusy(true);
    try {
      await logout();
      setShowLogoutConfirm(false);
      closingRef.current = false;
      abandonHistory();
      onCloseRef.current?.();
      navigate('/', { replace: true });
    } finally {
      setLogoutBusy(false);
    }
  };

  return (
    <>
      <div className="profile-info-overlay" onClick={requestClose} />
      {showNotifications ? (
        <NotificationSettingsModal
          closing={notificationsExiting}
          onClose={closeNotifications}
          onExited={finishCloseNotifications}
        />
      ) : null}
      {showChatSettings ? (
        <ChatSettingsModal
          closing={chatSettingsExiting}
          onClose={closeChatSettings}
          onExited={finishCloseChatSettings}
          closeColorRef={closeChatColorRef}
        />
      ) : null}
      {showAccount ? (
        <ProfileAccountModal
          closing={accountExiting}
          onClose={closeAccount}
          onExited={finishCloseAccount}
          closeStepRef={closeAccountStepRef}
        />
      ) : null}
      <div
        className={`profile-info-modal${slideIn ? ' profile-info-modal--in' : ''}`}
        onClick={(e) => e.stopPropagation()}
        onTransitionEnd={handleModalTransitionEnd}
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-info-modal-title"
      >
        <div className="profile-info-modal-header">
          <button
            type="button"
            className="profile-info-back"
            onClick={requestClose}
            aria-label={t('profile.settingsBack')}
          >
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
          <h2 id="profile-info-modal-title" className="profile-info-modal-title">
            {t('profile.settingsAndActivity')}
          </h2>
          <span className="profile-info-header-spacer" aria-hidden="true" />
        </div>

        <div className="profile-info-modal-body">
          <button
            type="button"
            className="profile-wishlist-block profile-info-action"
            onClick={() => setShowAccount(true)}
          >
            <div className="profile-wishlist-left">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
              <span>{currentLanguage === 'ru' ? 'Данные аккаунта' : 'Hisob ma‘lumotlari'}</span>
            </div>
            <svg className="profile-wishlist-arrow" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>

          <button
            type="button"
            className="profile-wishlist-block profile-info-action"
            onClick={() => leaveForAction(onWishlist)}
          >
            <div className="profile-wishlist-left">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
              </svg>
              <span>{t('navbar.favorites')}</span>
            </div>
            <svg className="profile-wishlist-arrow" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>

          <button type="button" className="profile-wishlist-block profile-info-action" onClick={onAppLanguage}>
            <div className="profile-wishlist-left">
              <img
                src={currentLanguage === 'uz' ? '/img/uzb-by.jpg' : '/img/rubay.png'}
                alt=""
                className="profile-wishlist-flag"
              />
              <span>{t('profile.appLanguage')}</span>
            </div>
            <svg className="profile-wishlist-arrow" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>

          <button type="button" className="profile-wishlist-block profile-info-action" onClick={onVioletMarket}>
            <div className="profile-wishlist-left">
              <div className="profile-violet-market-logo">
                <img
                  src="/img/photo_2026-02-16_20-30-31_preview_rev_1.png"
                  alt="Violet Market"
                  className="profile-violet-market-logo-img"
                />
              </div>
              <span>{t('profile.violetMarket')}</span>
            </div>
            <svg className="profile-wishlist-arrow" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>

          <button type="button" className="profile-wishlist-block profile-info-action" onClick={onContact}>
            <div className="profile-wishlist-left">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
              <span>{t('profile.contactUs')}</span>
            </div>
            <svg className="profile-wishlist-arrow" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>

          <button type="button" className="profile-wishlist-block profile-info-action" onClick={onSocial}>
            <div className="profile-wishlist-left">
              <svg
                className="profile-wishlist-icon"
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="2" y1="12" x2="22" y2="12" />
                <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
              </svg>
              <span>{t('profile.socialNetworks')}</span>
            </div>
            <svg className="profile-wishlist-arrow" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>

          <button
            type="button"
            className="profile-wishlist-block profile-info-action"
            onClick={() => {
              const permissionAsk = askDevicePermission();
              setShowNotifications(true);
              permissionAsk
                .then(async (permission) => {
                  if (permission !== 'granted') return null;
                  const settings = await fetchNotificationSettings();
                  if (settings?.subscribers === false) return null;
                  return ensureDevicePush();
                })
                .catch(() => {});
            }}
          >
            <div className="profile-wishlist-left">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              <span>{t('navbar.notifications', 'Bildirishnomalar')}</span>
            </div>
            <svg className="profile-wishlist-arrow" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>

          <button
            type="button"
            className="profile-wishlist-block profile-info-action"
            onClick={() => setShowChatSettings(true)}
          >
            <div className="profile-wishlist-left">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M16 10a2 2 0 0 1-2 2H6.8a2 2 0 0 0-1.4.6L3.2 14.8A.7.7 0 0 1 2 14.3V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                <path d="M20 9a2 2 0 0 1 2 2v10.3a.7.7 0 0 1-1.2.5l-2.2-2.2a2 2 0 0 0-1.4-.6H10a2 2 0 0 1-2-2v-1" />
              </svg>
              <span>{currentLanguage === 'ru' ? 'Настройки чата' : 'Chat sozlamalari'}</span>
            </div>
            <svg className="profile-wishlist-arrow" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>

          <button
            type="button"
            className="profile-wishlist-block profile-info-action profile-info-action--logout"
            onClick={() => setShowLogoutConfirm(true)}
          >
            <div className="profile-wishlist-left">
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              <span>Hisobdan chiqish</span>
            </div>
            <svg className="profile-wishlist-arrow" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>

          <div className="profile-app-stores profile-info-app-stores">
            <a
              href={appStoreLinks.android?.link || '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="profile-app-store-link"
            >
              <img src={appStoreLinks.android?.icon || ''} alt="Google Play" className="profile-app-store-img" />
            </a>
            <a
              href={appStoreLinks.ios?.link || '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="profile-app-store-link"
            >
              <img src={appStoreLinks.ios?.icon || ''} alt="App Store" className="profile-app-store-img" />
            </a>
          </div>
        </div>
      </div>

      <MiniGlobalModal
        isOpen={showLogoutConfirm}
        onClose={() => {
          if (!logoutBusy) setShowLogoutConfirm(false);
        }}
        title="Chindan ham hisobdan chiqmoqchimi siz?"
      >
        <div className="profile-logout-confirm">
          <div className="profile-logout-confirm-actions">
            <button
              type="button"
              className="profile-logout-confirm-btn profile-logout-confirm-btn--no"
              onClick={() => setShowLogoutConfirm(false)}
              disabled={logoutBusy}
            >
              Yo&apos;q
            </button>
            <button
              type="button"
              className="profile-logout-confirm-btn profile-logout-confirm-btn--yes"
              onClick={handleLogoutConfirm}
              disabled={logoutBusy}
            >
              {logoutBusy ? '...' : 'Ha'}
            </button>
          </div>
        </div>
      </MiniGlobalModal>
    </>
  );
};

export default ProfileInfoModal;
