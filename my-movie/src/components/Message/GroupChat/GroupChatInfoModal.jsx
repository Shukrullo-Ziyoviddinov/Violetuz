import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import UserAvatar from '../../UserAvatar/UserAvatar';
import { normalizeUsername } from '../../../store/slices/userUtils';
import { getShareUrl } from '../../../config/api';
import ShareButton from '../../ShareButton/ShareButton';
import { blockGroupMember, fetchGroup, fetchMyGroups, kickGroupMember } from '../../../api/groupsApi';
import { fetchChatInbox } from '../../../api/messagesApi';
import { useFollowingItems } from '../../../context/FollowingContext';
import { sharePeopleList, shareGroupInviteToPeople } from '../Chat/chatHoldShare';
import { unwatchPresence, watchPresence } from '../../../api/presenceApi';
import { useDominantColor } from '../../../hooks/useDominantColor';
import GroupChatHeaderMenu from './GroupChatHeaderMenu';
import GroupChatInfoFilter from './GroupChatInfoFilter';
import GroupChatInfoMedia from './GroupChatInfoMedia';
import GroupChatMembersModal from './GroupChatMembersModal';
import GroupChatMemberActionsModal from './GroupChatMemberActionsModal';
import GroupChatAppointAdminModal from './GroupChatAppointAdminModal';
import GroupChatRestrictWriteModal from './GroupChatRestrictWriteModal';
import GroupChatAddMembersModal from './GroupChatAddMembersModal';
import GroupChatManageModal from './GroupChatManageModal';
import GroupChatBlockConfirmModal from './GroupChatBlockConfirmModal';
import GroupChatAvatarPreview from './GroupChatAvatarPreview';
import { adminIdsOf, adminTitleOf, groupMemberPowers, groupRoleOf, isGroupStaff } from './groupChatPowers';
import { rememberGroupInfoKeep } from './groupChatInfoKeep';
import { drainModalHistory } from '../../../useModalHardwareBack';
import './GroupChatInfoModal.css';

const MOBILE_QUERY = '(max-width: 768px)';
const CLOSE_MS = 380;

const initialsOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const memberIdOf = (person) => String(person?.id || '').trim().toLowerCase();

const MemberPresenceDot = ({ blocked = false, online = false }) => {
  if (blocked) return <span className="group-chat-info-member-dot is-blocked" />;
  if (online) return <span className="group-chat-info-member-dot" />;
  return null;
};

const GroupChatInfoModal = ({
  group,
  avatarColor: avatarColorProp,
  lang,
  filmCount = 0,
  closing = false,
  closeMenuRef,
  closeMembersRef,
  closeManageRef,
  onMenuOpenChange,
  onMembersOpenChange,
  onManageOpenChange,
  onClose,
  onExited,
  onOpenMember,
  onOpenChat,
  onVisitMember,
  restoreMembers = false,
  restored = false,
  onMenuSelect,
  messages = [],
  selfId = '',
  onOpenPhoto,
  onOpenVideo,
  onGroupChange,
  onDeleted,
}) => {
  const ru = lang === 'ru';
  const name = String(group?.name || '').trim();
  const isPublic = group?.visibility === 'public';
  const username = normalizeUsername(group?.username);
  const secretToken = String(group?.secretToken || '').trim();
  const shareUrl = !isPublic && secretToken ? getShareUrl(`/${secretToken}`) : '';
  const shareHost = shareUrl.replace(/^https?:\/\//i, '').replace(/^www\./i, '');
  const inviteUrl = isPublic && username
    ? getShareUrl(`/${username}`)
    : shareUrl;
  const shareSlug = isPublic ? username : secretToken;
  const following = useFollowingItems();
  const [sharePeople, setSharePeople] = useState([]);
  const description = String(group?.description || '').trim();
  const members = Array.isArray(group?.members) ? group.members : [];
  const memberCount = members.length || Number(group?.memberCount) || 0;
  const ownerId = String(group?.ownerId || '').trim().toLowerCase();
  const adminIds = adminIdsOf(group);
  const joined = group?.joined !== false;
  const staff = isGroupStaff(groupRoleOf({ userId: selfId, ownerId, adminIds }));
  const ownerBadge = ru ? 'ВЛАДЕЛЕЦ' : 'EGASI';
  const avatarSrc = String(group?.avatar || '').trim();
  const avatarColorFromSrc = useDominantColor(avatarSrc || null);
  const avatarColor = avatarColorProp || avatarColorFromSrc;
  const colorStyle = avatarColor
    ? { '--group-color': `${avatarColor.r}, ${avatarColor.g}, ${avatarColor.b}` }
    : undefined;
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches);
  const [sheetOpen, setSheetOpen] = useState(() => restored === true);
  const [skipEnter, setSkipEnter] = useState(() => restored === true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [infoFilter, setInfoFilter] = useState('members');
  const [membersOpen, setMembersOpen] = useState(() => restoreMembers === true);
  const [membersClosing, setMembersClosing] = useState(false);
  const [membersMount, setMembersMount] = useState(0);
  const [actionPerson, setActionPerson] = useState(null);
  const [appointPerson, setAppointPerson] = useState(null);
  const [appointClosing, setAppointClosing] = useState(false);
  const [restrictPerson, setRestrictPerson] = useState(null);
  const [restrictClosing, setRestrictClosing] = useState(false);
  const [blockPerson, setBlockPerson] = useState(null);
  const [blockBusy, setBlockBusy] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [addClosing, setAddClosing] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [manageClosing, setManageClosing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [onlineIds, setOnlineIds] = useState({});
  const menuId = useId();
  const watchKey = useMemo(() => {
    const me = String(selfId || '').trim().toLowerCase();
    return members
      .filter((person) => {
        const id = memberIdOf(person);
        return /^[a-f0-9]{24}$/.test(id) && id !== me;
      })
      .map(memberIdOf)
      .join(',');
  }, [members, selfId]);
  useEffect(() => {
    let alive = true;
    const paint = (groups = [], inbox = []) => {
      if (!alive) return;
      setSharePeople(sharePeopleList({
        groups,
        following,
        inbox,
        members,
        selfId,
        skipGroupId: group?.id,
      }));
    };
    paint();
    Promise.all([
      fetchMyGroups().catch(() => []),
      fetchChatInbox().catch(() => ({ items: [] })),
    ]).then(([groups, inbox]) => {
      paint(groups, Array.isArray(inbox?.items) ? inbox.items : []);
    });
    return () => {
      alive = false;
    };
  }, [following, group?.id, selfId]);
  const copiedTimerRef = useRef(0);
  const onCloseRef = useRef(onClose);
  const onExitedRef = useRef(onExited);
  const onMenuOpenChangeRef = useRef(onMenuOpenChange);
  const leaveAfterActionRef = useRef(null);
  onCloseRef.current = onClose;
  onExitedRef.current = onExited;
  onMenuOpenChangeRef.current = onMenuOpenChange;
  const onMembersOpenChangeRef = useRef(onMembersOpenChange);
  onMembersOpenChangeRef.current = onMembersOpenChange;
  const onManageOpenChangeRef = useRef(onManageOpenChange);
  onManageOpenChangeRef.current = onManageOpenChange;

  useEffect(() => {
    if (!closeMenuRef) return undefined;
    closeMenuRef.current = () => setMenuOpen(false);
    return () => {
      closeMenuRef.current = () => {};
    };
  }, [closeMenuRef]);

  useEffect(() => {
    onMenuOpenChangeRef.current?.(menuOpen);
    return () => onMenuOpenChangeRef.current?.(false);
  }, [menuOpen]);

  useEffect(() => {
    if (!closeMembersRef) return undefined;
    closeMembersRef.current = () => {
      if (membersOpen && !membersClosing) setMembersClosing(true);
    };
    return () => {
      closeMembersRef.current = () => {};
    };
  }, [closeMembersRef, membersClosing, membersOpen]);

  useEffect(() => {
    onMembersOpenChangeRef.current?.(membersOpen && !membersClosing);
    return () => onMembersOpenChangeRef.current?.(false);
  }, [membersClosing, membersOpen]);

  useEffect(() => {
    if (!closeManageRef) return undefined;
    closeManageRef.current = () => {
      if (manageOpen && !manageClosing) setManageClosing(true);
    };
    return () => {
      closeManageRef.current = () => {};
    };
  }, [closeManageRef, manageClosing, manageOpen]);

  useEffect(() => {
    onManageOpenChangeRef.current?.(manageOpen && !manageClosing);
    return () => onManageOpenChangeRef.current?.(false);
  }, [manageClosing, manageOpen]);

  const closeMenuThen = (after) => {
    setMenuOpen(false);
    after?.();
  };

  useEffect(() => () => window.clearTimeout(copiedTimerRef.current), []);

  const copyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      const area = document.createElement('textarea');
      area.value = shareUrl;
      area.setAttribute('readonly', '');
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    setCopied(true);
    window.clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = window.setTimeout(() => setCopied(false), 1600);
  };

  useEffect(() => {
    if (!watchKey) {
      setOnlineIds({});
      return undefined;
    }
    const ids = watchKey.split(',');
    setOnlineIds((prev) => {
      const next = { ...prev };
      members.forEach((person) => {
        const id = memberIdOf(person);
        if (person?.online === true) next[id] = true;
      });
      return next;
    });
    let cancelled = false;
    ids.forEach((id) => {
      watchPresence(id)
        .then((online) => {
          if (cancelled) return;
          setOnlineIds((prev) => ({ ...prev, [id]: online === true }));
        })
        .catch(() => {
          if (cancelled) return;
          setOnlineIds((prev) => ({ ...prev, [id]: false }));
        });
    });
    const onPresence = (event) => {
      const id = String(event.detail?.userId || '').trim().toLowerCase();
      if (!ids.includes(id)) return;
      setOnlineIds((prev) => ({ ...prev, [id]: event.detail?.online === true }));
    };
    window.addEventListener('violet-presence', onPresence);
    return () => {
      cancelled = true;
      window.removeEventListener('violet-presence', onPresence);
      ids.forEach((id) => {
        unwatchPresence(id).catch(() => {});
      });
    };
  }, [watchKey]);

  useEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY);
    const apply = () => setMobile(media.matches);
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, []);

  useEffect(() => {
    if (!skipEnter) return undefined;
    const timer = window.setTimeout(() => setSkipEnter(false), 80);
    return () => window.clearTimeout(timer);
  }, [skipEnter]);

  useEffect(() => {
    if (restored) {
      setSheetOpen(true);
      return undefined;
    }
    let inner = 0;
    const outer = window.requestAnimationFrame(() => {
      inner = window.requestAnimationFrame(() => setSheetOpen(true));
    });
    return () => {
      window.cancelAnimationFrame(outer);
      window.cancelAnimationFrame(inner);
    };
  }, [restored]);

  useEffect(() => {
    if (!closing) return undefined;
    setMenuOpen(false);
    setMembersClosing(true);
    if (appointPerson) setAppointClosing(true);
    if (restrictPerson) setRestrictClosing(true);
    if (blockPerson) {
      setBlockPerson(null);
      setBlockBusy(false);
      drainModalHistory(['violetGroupChatBlockConfirm']);
    }
    if (addOpen) setAddClosing(true);
    if (manageOpen) setManageClosing(true);
    if (avatarOpen) {
      setAvatarOpen(false);
      drainModalHistory(['violetGroupChatAvatarPreview']);
    }
    const timer = window.setTimeout(() => onExitedRef.current?.(), CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [closing]);

  useEffect(() => {
    if (!manageOpen || manageClosing || staff) return;
    setManageClosing(true);
  }, [manageClosing, manageOpen, staff]);

  useEffect(() => {
    if (!restrictPerson || restrictClosing) return;
    const powers = groupMemberPowers({
      meId: selfId,
      targetId: restrictPerson.id,
      ownerId,
      adminIds,
      group,
    });
    if (!powers.restrict) setRestrictClosing(true);
  }, [adminIds, group, ownerId, restrictClosing, restrictPerson, selfId]);

  useEffect(() => {
    if (!appointPerson || appointClosing) return;
    const powers = groupMemberPowers({
      meId: selfId,
      targetId: appointPerson.id,
      ownerId,
      adminIds,
      group,
    });
    if (!powers.promoteAdmin && !powers.manageAdmin) setAppointClosing(true);
  }, [adminIds, appointClosing, appointPerson, group, ownerId, selfId]);

  useEffect(() => {
    if (!actionPerson) return;
    const id = memberIdOf(actionPerson);
    if (!members.some((row) => memberIdOf(row) === id)) setActionPerson(null);
  }, [actionPerson, members]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      if (closing) return;
      if (actionPerson) return;
      if (appointPerson && !appointClosing) return;
      if (restrictPerson && !restrictClosing) return;
      if (blockPerson) return;
      if (addOpen && !addClosing) return;
      if (manageOpen && !manageClosing) return;
      if (membersOpen && !membersClosing) return;
      if (avatarOpen) return;
      if (menuOpen) {
        setMenuOpen(false);
        return;
      }
      onCloseRef.current?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [actionPerson, addClosing, addOpen, appointClosing, appointPerson, avatarOpen, blockPerson, closing, manageClosing, manageOpen, membersClosing, membersOpen, menuOpen, restrictClosing, restrictPerson]);

  const opened = sheetOpen && !closing;
  const overlayClass = [
    'group-chat-info-overlay',
    opened ? 'is-open' : '',
    closing ? 'is-closing' : '',
    skipEnter && !closing ? 'is-restored' : '',
    mobile ? '' : 'is-desktop',
  ].filter(Boolean).join(' ');
  const sheetClass = [
    'group-chat-info-sheet',
    mobile ? 'is-mobile' : 'is-desktop',
    opened ? 'is-open' : '',
    closing ? 'is-closing' : '',
    skipEnter && !closing ? 'is-restored' : '',
    avatarColor ? 'has-color' : '',
  ].filter(Boolean).join(' ');

  return createPortal(
    <div
      className={overlayClass}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        if (closing || actionPerson || appointPerson || restrictPerson || addOpen || blockPerson) return;
        onCloseRef.current?.();
      }}
    >
      <section
        className={sheetClass}
        style={colorStyle}
        role="dialog"
        aria-modal="true"
        aria-labelledby="group-chat-info-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className={`group-chat-info-top${menuOpen ? ' is-menu-open' : ''}`}>
          <button
            type="button"
            className="group-chat-info-back"
            onClick={() => {
              if (closing || actionPerson || appointPerson || restrictPerson || addOpen || blockPerson) return;
              onCloseRef.current?.();
            }}
            aria-label={ru ? 'Назад' : 'Orqaga'}
          >
            <i className="fa-solid fa-angle-left" aria-hidden="true" />
          </button>
          <span className="group-chat-info-top-space" />
          {inviteUrl ? (
            <ShareButton
              icon="send"
              dropdownInPortal
              className="group-chat-info-share"
              buttonClassName="group-chat-info-share-btn"
              movie={{ title: name }}
              absoluteUrl={inviteUrl}
              people={sharePeople}
              onSendPeople={(ids) => shareGroupInviteToPeople(
                { id: group?.id, slug: shareSlug, name, avatar: avatarSrc, memberCount },
                ids,
                group?.id
              )}
            />
          ) : null}
          <button
            type="button"
            className={`group-chat-info-more${menuOpen ? ' is-open' : ''}`}
            aria-label={ru ? 'Ещё' : 'Yana'}
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <i className="fa-solid fa-ellipsis-vertical" aria-hidden="true" />
          </button>
          <GroupChatHeaderMenu
            id={menuId}
            open={menuOpen}
            lang={lang}
            filmCount={filmCount}
            hideProfile
            onClose={() => setMenuOpen(false)}
            onSelect={(action) => {
              closeMenuThen(() => {
                if (action === 'profile') return;
                onMenuSelect?.(action);
              });
            }}
          />
        </header>
        <div className="group-chat-info-scroll">
          <div className="group-chat-info-hero">
            <button
              type="button"
              className="group-chat-info-face"
              onClick={() => {
                if (closing) return;
                setAvatarOpen(true);
              }}
              aria-label={ru ? 'Фото группы' : 'Guruh rasmi'}
            >
              <UserAvatar
                src={avatarSrc}
                className="group-chat-info-face-img"
                fallback={<span>{initialsOf(name)}</span>}
              />
            </button>
            <div className="group-chat-info-copy">
              <h2 id="group-chat-info-title">{name}</h2>
              {isPublic && username ? (
                <p className="group-chat-info-user">@{username}</p>
              ) : shareHost ? (
                <button
                  type="button"
                  className={`group-chat-info-link${copied ? ' is-copied' : ''}`}
                  onClick={copyShareUrl}
                  aria-label={copied
                    ? (ru ? 'Ссылка скопирована' : 'Havola nusxa olindi')
                    : (ru ? 'Копировать ссылку' : 'Havolani nusxalash')}
                >
                  <i className="fa-solid fa-link" aria-hidden="true" />
                  <span>{shareHost}</span>
                  <i className={`fa-${copied ? 'solid fa-check' : 'regular fa-copy'}`} aria-hidden="true" />
                </button>
              ) : null}
              <p className="group-chat-info-count">
                {memberCount} {ru ? 'подписчиков' : 'obunachi'}
              </p>
            </div>
            {description ? <p className="group-chat-info-bio">{description}</p> : null}
          </div>
          <div className="group-chat-info-live">
            <button type="button" className="group-chat-info-live-btn">
              <span className="group-chat-info-live-icon" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 8a2 2 0 0 0 0-4 2 2 0 0 0-4 0 2 2 0 0 0-4 0 2 2 0 0 0-4 0 2 2 0 0 0 0 4" />
                  <path d="M10 22 9 8" />
                  <path d="m14 22 1-14" />
                  <path d="M20 8c.5 0 .9.4.8 1l-2.6 12c-.1.5-.7 1-1.2 1H7c-.6 0-1.1-.4-1.2-1L3.2 9c-.1-.6.3-1 .8-1Z" />
                </svg>
              </span>
              <span>{ru ? 'Прямой эфир' : 'Jonli efir'}</span>
            </button>
          </div>
          <div className="group-chat-info-tools">
            <button
              type="button"
              className="group-chat-info-tool"
              onClick={() => {
                setAddClosing(false);
                setAddOpen(true);
              }}
            >
              <i className="fa-solid fa-user-plus" aria-hidden="true" />
              <span>{ru ? 'Добавить участников' : 'A’zolar qo‘shish'}</span>
            </button>
            <button
              type="button"
              className="group-chat-info-tool"
              onClick={() => {
                setMembersClosing(false);
                setMembersMount((n) => n + 1);
                setMembersOpen(true);
              }}
            >
              <i className="fa-solid fa-users" aria-hidden="true" />
              <span>{ru ? 'Фильтр участников' : 'A’zolar filteri'}</span>
            </button>
          </div>
          {staff && joined ? (
            <button
              type="button"
              className="group-chat-info-manage"
              onClick={() => {
                setManageClosing(false);
                setManageOpen(true);
              }}
            >
              <i className="fa-solid fa-shield-halved" aria-hidden="true" />
              <span>{ru ? 'Управление и настройки' : 'Boshqaruv va sozlamalar'}</span>
              <i className="fa-solid fa-angle-right" aria-hidden="true" />
            </button>
          ) : null}
          <GroupChatInfoFilter
            lang={lang}
            memberCount={memberCount}
            active={infoFilter}
            onChange={setInfoFilter}
          />
          {infoFilter === 'photos' || infoFilter === 'videos' || infoFilter === 'links' ? (
            <GroupChatInfoMedia
              lang={lang}
              kind={infoFilter === 'photos' ? 'image' : infoFilter === 'videos' ? 'video' : 'link'}
              messages={messages}
              selfId={selfId}
              onOpenPhoto={onOpenPhoto}
              onOpenVideo={onOpenVideo}
            />
          ) : infoFilter === 'members' ? (
            <div className="group-chat-info-members">
              {members.map((person, index) => {
                const id = String(person?.id || '').trim();
                const key = memberIdOf(person);
                const blocked = person?.blockedMe === true;
                const mine = Boolean(selfId) && key === String(selfId).trim().toLowerCase();
                const live = mine || onlineIds[key] === true || person?.online === true;
                const owner = Boolean(ownerId) && key === ownerId;
                const title = adminTitleOf(person, group);
                const label = String(person?.name || '').trim() || (ru ? 'Участник' : 'A’zo');
                return (
                  <div key={id || `member-${index}`} className="group-chat-info-member">
                    <button
                      type="button"
                      className="group-chat-info-member-main"
                      onClick={() => {
                        if (!id) return;
                        onOpenMember?.(id);
                      }}
                    >
                      <span className="group-chat-info-member-avatar">
                        <UserAvatar
                          src={person?.avatar}
                          className="group-chat-info-member-avatar-img"
                          fallback={<span>{initialsOf(label)}</span>}
                        />
                        <MemberPresenceDot blocked={blocked} online={live} />
                      </span>
                      <span className="group-chat-info-member-text">
                        <span className="group-chat-info-member-name">{label}</span>
                        {person?.username ? (
                          <span className="group-chat-info-member-user">@{normalizeUsername(person.username)}</span>
                        ) : null}
                      </span>
                      {owner ? (
                        <span className="group-chat-member-owner">{ownerBadge}</span>
                      ) : title ? (
                        <span className="group-chat-member-title">{title}</span>
                      ) : null}
                    </button>
                    {mine || !joined ? null : (
                      <button
                        type="button"
                        className="group-chat-info-member-more"
                        aria-label={ru ? 'Ещё' : 'Yana'}
                        onClick={(event) => {
                          event.stopPropagation();
                          setActionPerson(person);
                        }}
                      >
                        <i className="fa-solid fa-ellipsis-vertical" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="group-chat-info-filter-empty">
              {ru ? 'Пока ничего нет' : 'Hozircha hech narsa yo‘q'}
            </p>
          )}
        </div>
      </section>
      {manageOpen ? (
        <GroupChatManageModal
          lang={lang}
          group={group}
          meId={selfId}
          closing={manageClosing || closing}
          onClose={() => setManageClosing(true)}
          onExited={() => {
            setManageOpen(false);
            setManageClosing(false);
          }}
          onGroupChange={onGroupChange}
          onDeleted={onDeleted}
        />
      ) : null}
      {membersOpen ? (
        <GroupChatMembersModal
          key={membersMount}
          restored={restoreMembers === true && membersMount === 0}
          lang={lang}
          members={members}
          memberCount={memberCount}
          group={group}
          ownerId={ownerId}
          adminIds={adminIds}
          selfId={selfId}
          onlineIds={onlineIds}
          colorStyle={colorStyle}
          closing={membersClosing}
          onClose={() => setMembersClosing(true)}
          onExited={() => {
            setMembersOpen(false);
            setMembersClosing(false);
          }}
          onOpenMember={onOpenMember}
          onOpenActions={(person) => {
            setActionPerson(person);
            const id = String(group?.id || '').trim();
            if (!id) return;
            fetchGroup(id).then((row) => {
              if (row?.id) onGroupChange?.(row);
            }).catch(() => {});
          }}
          actionsOpen={Boolean(actionPerson) || Boolean(appointPerson) || Boolean(restrictPerson) || addOpen || Boolean(blockPerson)}
        />
      ) : null}
      {actionPerson ? (
        <GroupChatMemberActionsModal
          lang={lang}
          person={actionPerson}
          group={group}
          meId={selfId}
          ownerId={ownerId}
          adminIds={adminIds}
          online={
            memberIdOf(actionPerson) === String(selfId || '').trim().toLowerCase()
            || onlineIds[memberIdOf(actionPerson)] === true
            || actionPerson?.online === true
          }
          closing={closing}
          onClose={() => {
            const pending = leaveAfterActionRef.current;
            leaveAfterActionRef.current = null;
            setActionPerson(null);
            if (!pending?.action || !pending?.person) return;
            if (pending.action === 'admin') {
              setAppointClosing(false);
              setAppointPerson(pending.person);
              return;
            }
            if (pending.action === 'restrict') {
              setRestrictClosing(false);
              setRestrictPerson(pending.person);
              return;
            }
            if (pending.action === 'block') {
              setBlockBusy(false);
              setBlockPerson(pending.person);
              return;
            }
            rememberGroupInfoKeep(group?.id, {
              membersOpen: membersOpen && !membersClosing,
            });
            onVisitMember?.(pending.action === 'message' ? 'message' : 'profile', pending.person);
          }}
          onSelect={(action) => {
            if (action === 'kick') {
              const person = actionPerson;
              const gid = String(group?.id || '').trim();
              const uid = String(person?.id || '').trim();
              if (!gid || !uid) return;
              kickGroupMember(gid, uid)
                .then((row) => {
                  if (row?.id) onGroupChange?.(row);
                })
                .catch(() => {});
              return;
            }
            leaveAfterActionRef.current = { action, person: actionPerson };
          }}
        />
      ) : null}
      {appointPerson ? (
        <GroupChatAppointAdminModal
          lang={lang}
          groupId={group?.id}
          group={group}
          meId={selfId}
          person={appointPerson}
          closing={appointClosing || closing}
          onClose={() => setAppointClosing(true)}
          onExited={() => {
            setAppointPerson(null);
            setAppointClosing(false);
          }}
          onAppointed={(row) => {
            if (row?.id) onGroupChange?.(row);
          }}
        />
      ) : null}
      {restrictPerson ? (
        <GroupChatRestrictWriteModal
          lang={lang}
          groupId={group?.id}
          group={group}
          person={
            (members || []).find((row) => memberIdOf(row) === memberIdOf(restrictPerson))
            || restrictPerson
          }
          closing={restrictClosing || closing}
          onClose={() => setRestrictClosing(true)}
          onExited={() => {
            setRestrictPerson(null);
            setRestrictClosing(false);
          }}
          onSaved={(row) => {
            if (row?.id) onGroupChange?.(row);
          }}
        />
      ) : null}
      {addOpen ? (
        <GroupChatAddMembersModal
          lang={lang}
          groupId={group?.id}
          group={group}
          closing={addClosing || closing}
          onClose={() => setAddClosing(true)}
          onExited={() => {
            setAddOpen(false);
            setAddClosing(false);
          }}
          onAdded={(row) => {
            if (row?.id) onGroupChange?.(row);
          }}
        />
      ) : null}
      {avatarOpen ? (
        <GroupChatAvatarPreview
          group={group}
          lang={lang}
          inviteUrl={inviteUrl}
          sharePeople={sharePeople}
          onClose={() => setAvatarOpen(false)}
        />
      ) : null}
      {blockPerson ? (
        <GroupChatBlockConfirmModal
          lang={lang}
          name={blockPerson.name}
          busy={blockBusy}
          onClose={() => {
            setBlockBusy(false);
            setBlockPerson(null);
          }}
          onConfirm={() => {
            const person = blockPerson;
            const gid = String(group?.id || '').trim();
            const uid = String(person?.id || '').trim();
            if (!gid || !uid || blockBusy) return Promise.reject();
            setBlockBusy(true);
            return blockGroupMember(gid, uid)
              .then((row) => {
                if (row?.id) onGroupChange?.(row);
              })
              .catch((err) => {
                setBlockBusy(false);
                throw err;
              });
          }}
        />
      ) : null}
    </div>,
    document.body
  );
};

export default GroupChatInfoModal;
