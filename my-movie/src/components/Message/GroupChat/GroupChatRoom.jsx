import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../context/AuthContext';
import {
  fetchGroup,
  fetchGroupMessages,
  lookupGroupInvite,
  joinGroupInvite,
  isGroupBlockedError,
  sendGroupMessageRequest,
  sendGroupVoiceRequest,
  viewGroupVideoRequest,
  reactGroupMessageRequest,
  editGroupMessageRequest,
  pinGroupMessageRequest,
  unpinGroupMessageRequest,
  deleteGroupMessageRequest,
  hideGroupRequest,
  forgetMyGroupsCache,
  openGroupStream,
  groupVoiceFetchUrl,
} from '../../../api/groupsApi';
import { forwardHoldItem } from '../Chat/chatHoldShare';
import { requestPresign, putFileToR2, deleteUpload, downloadRemoteFile } from '../../../api/uploadsApi';
import {
  saveChatVoiceFile,
  saveChatVideoFile,
  readChatVideoFile,
  dropChatVideoFile,
  readChatVideoStill,
  saveChatVideoStill,
  dropChatVideoStill,
  frameLooksBlank,
  stillWasMissed,
  rememberStillMiss,
  captureRemoteStill,
  saveChatPhotoFiles,
  readChatPhotoFiles,
  dropChatPhotoFiles,
  saveChatClipFiles,
  readChatClipFiles,
  dropChatClipFiles,
  dropChatVoiceFile,
} from '../Chat/chatVideoFile';
import { clipCards } from '../Chat/ChatClipFan';
import { deliverChatClips, resumeClipJobs, retryChatClip, savedClipKey } from '../Chat/chatClipSend';
import { deliverChatPhotos, resumePhotoJobs, retryChatPhoto, savedPhotoSendKey } from '../Chat/chatPhotoSend';
import { bindMediaRoom, groupOutboxKey, outboxRows } from '../Chat/chatMediaOutbox';
import { cancelVideoNoteSend, resumeVideoNotes, runVideoNoteSend } from '../Chat/chatVideoNoteSend';
import { bubbleVars, readBubbleChoice } from '../Chat/chatBubbles';
import { readWallpaper } from '../Chat/chatWallpaper';
import { chatGifUrls, gifByFile, gifId } from '../Chat/chatGifs';
import { stickerByFile, stickerId } from '../Chat/chatStickers';
import { rememberEmoji } from '../Chat/chatEmojis';
import useChatHoldSession from '../Chat/useChatHoldSession';
import ChatComposer from '../Chat/ChatComposer';
import GroupChatJoinBar from './GroupChatJoinBar';
import ChatVideoRecorder from '../Chat/ChatVideoRecorder';
import ChatVideoPlayer from '../Chat/ChatVideoPlayer';
import ChatPhotoViewer from '../Chat/ChatPhotoViewer';
import ChatClipViewer from '../Chat/ChatClipViewer';
import ChatMessageHold from '../Chat/ChatMessageHold';
import ChatReactionModal from '../Chat/ChatReactionModal';
import ChatDeleteMessageModal from '../Chat/ChatDeleteMessageModal';
import ChatPinMessageModal from '../Chat/ChatPinMessageModal';
import ChatPinnedBar from '../Chat/ChatPinnedBar';
import ChatSettingsModal from '../Chat/ChatSettingsModal';
import ChatMuteModal from '../Chat/ChatMuteModal';
import ChatMediaModal from '../Chat/ChatMediaModal';
import { drainModalHistory, useModalHardwareBack } from '../../../useModalHardwareBack';
import { prefetchChatThread } from '../Chat/chatThreadCache';
import { takeGroupInfoKeep } from './groupChatInfoKeep';
import { applyGroupAdmins, applyGroupSettings, applyGroupWriteBan, groupCanPinMessage, groupCanSendMedia, groupCanWipeMessage, groupCanWrite, writeUntilOf } from './groupChatPowers';
import { useDominantColor } from '../../../hooks/useDominantColor';
import { pinDraftOf, shareKindOf, sharePosterOf, shareCoversOf, mixQuoteOf, quoteVideoOf, isShareQuote, isWideShareQuote, shareLabelOf } from '../Chat/chatPinDraft';
import { evictUnusedContentShareMedia } from '../Chat/ContentShare/contentShareMediaCache';
import { revealRepliedMessage } from '../Chat/ChatThread';
import { shatterElement, SHATTER_MS } from '../Chat/chatShatter';
import GroupChatHeader from './GroupChatHeader';
import GroupChatBlockedNoticeModal from './GroupChatBlockedNoticeModal';
import GroupChatInfoModal from './GroupChatInfoModal';
import GroupChatThread from './GroupChatThread';
import GroupChatReactionsModal from './GroupChatReactionsModal';
import '../Chat/Chat.css';
import './GroupChatRoom.css';

const HEADER_FALLBACK = { r: 20, g: 16, b: 31 };
const HEADER_ALPHA = 0.8;
const HEADER_PILL_ALPHA = 0.92;
const HEADER_SHADOW_ALPHA = 0.35;
const sameId = (left, right) =>
  String(left || '').trim().toLowerCase() === String(right || '').trim().toLowerCase();

const remoteHttp = (value) => {
  const url = String(value || '').trim();
  return url && /^https?:\/\//i.test(url) ? url : '';
};

const viewablePhotos = (item) => {
  const remote = (Array.isArray(item?.photos) ? item.photos : [])
    .map((url) => String(url || '').trim())
    .filter(Boolean);
  const local = Array.isArray(item?.photoLocal) ? item.photoLocal : [];
  if (!remote.length) return local.map((url) => String(url || '').trim()).filter(Boolean);
  return remote.map((url, index) => String(local[index] || '').trim() || url);
};

const viewableClips = (item) => {
  const cards = clipCards(item?.clips);
  const local = Array.isArray(item?.clipLocal) ? item.clipLocal : [];
  return cards.map((clip, index) => ({
    ...clip,
    url: String(local[index] || '').trim() || clip.url,
  }));
};

const upsertGroupMessage = (current, item) => {
  const index = current.findIndex((row) => row.id === item.id);
  if (index < 0) return [...current, item];
  const prev = current[index];
  const next = current.slice();
  next[index] = {
    ...prev,
    ...item,
    ...(item.clipLocal?.length || prev.clipLocal?.length ? {
      clipLocal: item.clipLocal?.length ? item.clipLocal : prev.clipLocal,
    } : {}),
    ...(item.photoLocal?.length || prev.photoLocal?.length ? {
      photoLocal: item.photoLocal?.length ? item.photoLocal : prev.photoLocal,
    } : {}),
    ...(item.video?.url || prev.video?.url ? {
      video: {
        ...(prev.video || {}),
        ...(item.video || {}),
        ...(prev.video?.playback ? { playback: prev.video.playback } : {}),
        ...(prev.video?.still ? { still: prev.video.still } : {}),
      },
    } : {}),
    ...(prev.voice?.blob || item.voice?.blob ? {
      voice: {
        ...(item.voice || prev.voice || {}),
        blob: item.voice?.blob || prev.voice?.blob,
      },
    } : {}),
    ...(prev.downloadProgress != null && item.downloadProgress == null
      ? { downloadProgress: prev.downloadProgress }
      : {}),
    reads: Array.isArray(item.reads) ? item.reads : prev.reads,
    reactions: (() => {
      const incoming = Array.isArray(item.reactions) ? item.reactions : null;
      const previous = Array.isArray(prev.reactions) ? prev.reactions : [];
      if (!incoming) return previous;
      if (incoming.length) return incoming;
      return previous.length ? previous : incoming;
    })(),
    replyTo: Object.prototype.hasOwnProperty.call(item, 'replyTo') ? item.replyTo : prev.replyTo,
    pinned: Object.prototype.hasOwnProperty.call(item, 'pinned') ? item.pinned === true : prev.pinned === true,
    pinnedAt: Object.prototype.hasOwnProperty.call(item, 'pinnedAt') ? item.pinnedAt : prev.pinnedAt,
  };
  return next;
};

const liveMatchesLocal = (row, item) => {
  if (!String(row?.id || '').startsWith('local-')) return false;
  if (row.status !== 'sending' && row.uploading !== true) return false;
  if (!sameId(row.senderId, item?.senderId)) return false;
  if (row.gif || item.gif) {
    return Boolean(row.gif) && Boolean(item.gif) && (row.gif === item.gif || gifId(row.gif) === gifId(item.gif));
  }
  if (row.sticker || item.sticker) return Boolean(row.sticker) && row.sticker === item.sticker;
  if (row.animationId || item.animationId) {
    return Boolean(row.animationId) && String(row.animationId) === String(item.animationId);
  }
  if (row.voice?.duration && item.voice?.duration) {
    return Math.abs(Number(row.voice.duration) - Number(item.voice.duration)) < 0.8;
  }
  if (row.video?.url && item.video?.url) {
    return row.video.url === item.video.url || row.remoteUrl === item.video.url;
  }
  const localPhotos = (Array.isArray(row.photos) ? row.photos : []).filter((url) => url && !String(url).startsWith('blob:'));
  if (localPhotos.length && item.photos?.length) {
    return localPhotos.join('|') === item.photos.join('|');
  }
  const localClips = (Array.isArray(row.clips) ? row.clips : [])
    .map((clip) => String(clip?.url || '').trim())
    .filter((url) => url && !url.startsWith('blob:'));
  if (localClips.length && item.clips?.length) {
    return localClips.join('|') === (item.clips || []).map((clip) => String(clip?.url || '').trim()).join('|');
  }
  if (row.groupShare || item.groupShare) {
    return Boolean(row.groupShare?.slug)
      && row.groupShare.slug === item.groupShare?.slug
      && String(row.groupShare.id || '') === String(item.groupShare?.id || '');
  }
  if (row.photos?.length || row.clips?.length || row.video?.url || row.voice?.duration) return false;
  const localText = String(row.text || '').trim();
  const liveText = String(item.text || '').trim();
  if (!localText || !liveText) return false;
  return localText === liveText;
};

const GroupChatRoom = ({ groupId, seed = null, inviteSlug = '' }) => {
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const { isLoggedIn, authReady, profile } = useAuth();
  const lang = String(i18n.language || '').startsWith('ru') ? 'ru' : 'uz';
  const [wallTick, setWallTick] = useState(0);
  const wallpaper = useMemo(() => readWallpaper(), [wallTick]);
  const headerRgb = wallpaper.color || HEADER_FALLBACK;
  const roomRef = useRef(null);
  const threadRef = useRef(null);
  const [group, setGroup] = useState(seed);
  const [ready, setReady] = useState(Boolean(seed?.id));
  const [failed, setFailed] = useState(false);
  const [messages, setMessages] = useState(() => outboxRows(groupOutboxKey(groupId)));
  const [bubbles, setBubbles] = useState(readBubbleChoice);
  const [videoOpen, setVideoOpen] = useState(false);
  const [playing, setPlaying] = useState(null);
  const [videoBurst, setVideoBurst] = useState(null);
  const [videoEmojiOpen, setVideoEmojiOpen] = useState(false);
  const [photoView, setPhotoView] = useState(null);
  const [clipView, setClipView] = useState(null);
  const {
    hold,
    reactionOpen,
    setReactionOpen,
    deleteOpen,
    setDeleteOpen,
    pinOpen,
    setPinOpen,
    holdRef,
    holdUiRef,
    reactionUiRef,
    closeHoldRef,
    dismissHoldRef,
    releaseHold,
    openHoldSheet,
  } = useChatHoldSession({ historyKey: 'violetGroupChatHold' });
  const [replyTarget, setReplyTarget] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);
  const [reactsId, setReactsId] = useState('');
  const infoKeepRef = useRef(takeGroupInfoKeep(groupId));
  const restoredInfoRef = useRef(Boolean(infoKeepRef.current));
  const restoreMembersRef = useRef(infoKeepRef.current?.membersOpen === true);
  const [showProfile, setShowProfile] = useState(() => Boolean(infoKeepRef.current));
  const [membersSheetOpen, setMembersSheetOpen] = useState(() => infoKeepRef.current?.membersOpen === true);
  const closeMembersSheetRef = useRef(() => {});
  const closeManageSheetRef = useRef(() => {});
  const [manageSheetOpen, setManageSheetOpen] = useState(false);
  const [profileClosing, setProfileClosing] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMemberRef = useRef('');
  const profileChatRef = useRef(null);
  const profileActionRef = useRef('');
  const revealChatRef = useRef(false);
  const closeProfileMenuRef = useRef(() => {});
  const [showMute, setShowMute] = useState(false);
  const [muteClosing, setMuteClosing] = useState(false);
  const [showMedia, setShowMedia] = useState(false);
  const [mediaClosing, setMediaClosing] = useState(false);
  const [mediaFadeClose, setMediaFadeClose] = useState(false);
  const [showChatSettings, setShowChatSettings] = useState(false);
  const [chatSettingsExiting, setChatSettingsExiting] = useState(false);
  const [chatSettingsNested, setChatSettingsNested] = useState(false);
  const [groupHideOpen, setGroupHideOpen] = useState(false);
  const [groupHideBusy, setGroupHideBusy] = useState(false);
  const [blockedNotice, setBlockedNotice] = useState(false);
  const closeChatColorRef = useRef(null);
  const replyTargetRef = useRef(null);
  const voiceUploadsRef = useRef(new Map());
  const videoHydrateRef = useRef(new Set());
  const videoFetchesRef = useRef(new Set());
  const photoHydrateRef = useRef(new Set());
  const clipHydrateRef = useRef(new Set());
  const photoSendFilesRef = useRef(new Map());
  const clipSendFilesRef = useRef(new Map());
  const messagesRef = useRef([]);
  const flyMessageAwayRef = useRef(() => {});
  const flyingIdsRef = useRef(new Set());
  const localSeq = useRef(0);

  const selfId = profile?.id || '';
  const joined = Boolean(group) && group.joined !== false;
  const groupAvatarColor = useDominantColor(String(group?.avatar || '').trim() || null);
  const [senderFaces, setSenderFaces] = useState({});
  useEffect(() => {
    setSenderFaces((current) => {
      let changed = false;
      const next = { ...current };
      (Array.isArray(group?.members) ? group.members : []).forEach((person) => {
        const id = String(person?.id || '').trim().toLowerCase();
        if (!id) return;
        const prev = next[id];
        if (!prev || prev.avatar !== person.avatar || prev.name !== person.name) {
          next[id] = person;
          changed = true;
        }
      });
      const remember = (id, name, avatar) => {
        const key = String(id || '').trim().toLowerCase();
        if (!key || next[key]) return;
        if (!name && !avatar) return;
        next[key] = { id: key, name: name || '', avatar: avatar || '' };
        changed = true;
      };
      messages.forEach((item) => {
        remember(item?.senderId, item?.senderName, item?.senderAvatar);
        (Array.isArray(item?.reads) ? item.reads : []).forEach((row) => {
          remember(row?.userId, row?.name, row?.avatar);
        });
        (Array.isArray(item?.reactions) ? item.reactions : []).forEach((row) => {
          remember(row?.userId, row?.name, row?.avatar);
        });
      });
      return changed ? next : current;
    });
  }, [group?.members, messages]);
  const threadMembers = useMemo(() => {
    const map = new Map();
    Object.values(senderFaces).forEach((person) => {
      const id = String(person?.id || '').trim().toLowerCase();
      if (id) map.set(id, person);
    });
    (Array.isArray(group?.members) ? group.members : []).forEach((person) => {
      const id = String(person?.id || '').trim().toLowerCase();
      if (id) map.set(id, person);
    });
    return [...map.values()];
  }, [group?.members, senderFaces]);
  messagesRef.current = messages;
  replyTargetRef.current = replyTarget;
  const canWipeHold = groupCanWipeMessage({
    meId: selfId,
    senderId: hold?.senderId,
    ownerId: group?.ownerId,
    group,
  });
  const canPinHold = groupCanPinMessage({
    meId: selfId,
    ownerId: group?.ownerId,
    group,
  });

  const { releaseAll: releaseChatSettings } = useModalHardwareBack({
    historyKey: 'violetGroupChatSettings',
    isOpen: showChatSettings,
    hasNested: chatSettingsNested,
    onNestedBack: () => closeChatColorRef.current?.(),
    onCloseFromHardware: () => {
      if (window.innerWidth > 768) {
        setChatSettingsExiting(false);
        setChatSettingsNested(false);
        setShowChatSettings(false);
        setWallTick((value) => value + 1);
        setBubbles(readBubbleChoice());
        return;
      }
      setChatSettingsExiting(true);
    },
  });

  const { releaseAll: releaseMute } = useModalHardwareBack({
    historyKey: 'violetGroupChatMute',
    isOpen: showMute,
    onCloseFromHardware: () => setMuteClosing(true),
  });

  const { releaseAll: releaseMedia, abandonHistory: abandonMedia } = useModalHardwareBack({
    historyKey: 'violetGroupChatMedia',
    isOpen: showMedia,
    onCloseFromHardware: () => setMediaClosing(true),
  });

  const closeMedia = () => {
    if (mediaClosing) return;
    setMediaClosing(true);
    releaseMedia();
  };

  const { releaseAll: releaseProfile, abandonHistory: abandonProfile } = useModalHardwareBack({
    historyKey: 'violetGroupChatInfo',
    isOpen: showProfile,
    hasNested: profileMenuOpen || membersSheetOpen || manageSheetOpen,
    onNestedBack: () => {
      if (profileMenuOpen) {
        closeProfileMenuRef.current?.();
        return;
      }
      if (manageSheetOpen) {
        closeManageSheetRef.current?.();
        return;
      }
      closeMembersSheetRef.current?.();
    },
    onCloseFromHardware: () => {
      setProfileMenuOpen(false);
      setProfileClosing(true);
    },
  });

  const closeProfile = () => {
    if (profileClosing) return;
    setProfileMenuOpen(false);
    setProfileClosing(true);
    releaseProfile();
  };

  const leaveProfileTo = (next) => {
    if (profileClosing) return;
    profileMemberRef.current = next?.memberId || '';
    profileChatRef.current = next?.chat || null;
    profileActionRef.current = '';
    setProfileMenuOpen(false);
    setProfileClosing(true);
    abandonProfile();
    drainModalHistory([
      'violetGroupChatAppointAdmin',
      'violetGroupChatAddMembers',
      'violetGroupChatRestrictWrite',
      'violetGroupChatMemberActions',
      'violetGroupChatManageEdit',
      'violetGroupChatManageWrite',
      'violetGroupChatManageSession',
      'violetGroupChatBlockConfirm',
      'violetGroupChatManageBlocked',
      'violetGroupChatManagePin',
      'violetGroupChatDeleteConfirm',
      'violetGroupChatManage',
      'violetGroupChatMembers',
      'violetGroupChatAvatarPreview',
      'violetGroupChatInfo',
    ]);
  };

  const { releaseAll: releaseGroupHide, abandonHistory: abandonGroupHide } = useModalHardwareBack({
    historyKey: 'violetGroupChatHide',
    isOpen: groupHideOpen,
    onCloseFromHardware: () => {
      if (groupHideBusy) return;
      setGroupHideOpen(false);
    },
  });

  const leavingGroupRef = useRef(false);
  const leaveHiddenGroup = useCallback(() => {
    if (leavingGroupRef.current) return;
    leavingGroupRef.current = true;
    forgetMyGroupsCache();
    abandonGroupHide();
    abandonProfile();
    setGroupHideOpen(false);
    setGroupHideBusy(false);
    setShowProfile(false);
    setGroup(null);
    setFailed(true);
    drainModalHistory([
      'violetGroupChatHold',
      'violetGroupChatSettings',
      'violetGroupChatMute',
      'violetGroupChatMedia',
      'violetGroupChatAppointAdmin',
      'violetGroupChatAddMembers',
      'violetGroupChatRestrictWrite',
      'violetGroupChatMemberActions',
      'violetGroupChatManageEdit',
      'violetGroupChatManageWrite',
      'violetGroupChatManageSession',
      'violetGroupChatBlockConfirm',
      'violetGroupChatBlockedNotice',
      'violetGroupChatManageBlocked',
      'violetGroupChatManagePin',
      'violetGroupChatDeleteConfirm',
      'violetGroupChatManage',
      'violetGroupChatMembers',
      'violetGroupChatAvatarPreview',
      'violetGroupChatInfo',
      'violetGroupChatHide',
    ], () => {
      navigate('/messages', { replace: true });
    });
  }, [abandonGroupHide, abandonProfile, navigate]);
  const leaveHiddenGroupRef = useRef(leaveHiddenGroup);
  leaveHiddenGroupRef.current = leaveHiddenGroup;
  const selfIdRef = useRef(selfId);
  selfIdRef.current = selfId;
  const groupIdRef = useRef(groupId);
  groupIdRef.current = groupId;
  const joinedRef = useRef(joined);
  joinedRef.current = joined;
  const inviteSlugRef = useRef(inviteSlug);
  inviteSlugRef.current = inviteSlug;

  const withGroupReply = (payload) => {
    const reply = replyTargetRef.current;
    if (!reply?.id) return payload;
    setReplyTarget(null);
    return { ...payload, replyTo: { id: reply.id } };
  };

  const postGroupMedia = (payload) => sendGroupMessageRequest(groupId, withGroupReply(payload)).catch((error) => {
    if (error?.details?.code === 'MEDIA_RESTRICTED') {
      setGroup((current) => applyGroupSettings(current, {
        groupId: current?.id || groupId,
        allowMedia: false,
      }));
    }
    throw error;
  });

  const dropQuotedReply = (id) => {
    const strip = (row) => (sameId(row?.replyTo?.id, id) ? { ...row, replyTo: null } : row);
    setMessages((current) => current.map(strip));
    setReplyTarget((current) => (sameId(current?.id, id) ? null : current));
  };

  const flyQuotesAway = (id) => {
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches && typeof CSS !== 'undefined' && CSS.escape) {
      const nodes = document.querySelectorAll(`.chat-reply-quote[data-reply-id="${CSS.escape(String(id))}"]`);
      const layers = [...nodes].map((node) => shatterElement(node)).filter(Boolean);
      window.setTimeout(() => layers.forEach((layer) => layer.remove()), SHATTER_MS);
    }
    dropQuotedReply(id);
  };

  flyMessageAwayRef.current = (id, after) => {
    const key = String(id);
    if (flyingIdsRef.current.has(key)) return;
    flyingIdsRef.current.add(key);
    const finish = () => {
      flyingIdsRef.current.delete(key);
      setMessages((current) => current
        .filter((row) => !sameId(row.id, id))
        .map((row) => (sameId(row.replyTo?.id, id) ? { ...row, replyTo: null } : row)));
      after?.();
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finish();
      return;
    }
    if (holdRef.current?.id && sameId(holdRef.current.id, id) && holdUiRef.current?.shatter) {
      holdUiRef.current.shatter(finish);
      return;
    }
    const escaped = window.CSS?.escape ? CSS.escape(String(id)) : String(id).replace(/"/g, '');
    const row = threadRef.current?.querySelector(`[data-message-id="${escaped}"]`)
      || document.querySelector(`[data-message-id="${escaped}"]`);
    const block = row?.querySelector('.chat-block') || row;
    const layer = block ? shatterElement(block, false, () => {
      row.classList.add('is-shattering');
      window.setTimeout(() => {
        layer.remove();
        finish();
      }, SHATTER_MS);
    }) : null;
    if (!row || !layer) {
      finish();
    }
  };

  useEffect(() => {
    const key = groupOutboxKey(groupId);
    return bindMediaRoom(key, {
      put: (row) => {
        setMessages((current) => upsertGroupMessage(current, row));
      },
      drop: (id) => {
        setMessages((current) => current.filter((row) => row.id !== id));
      },
      restore: (rows) => {
        setMessages((current) => {
          const known = new Set(rows.map((row) => row.id));
          return [...current.filter((row) => !known.has(row.id)), ...rows];
        });
      },
    });
  }, [groupId]);

  useEffect(() => {
    if (!groupId || !selfId) return;
    const key = groupOutboxKey(groupId);
    resumeVideoNotes(key, {
      postVideo: (video) => postGroupMedia({ video }),
      onSaved: ({ saved, preview, posterBlob, localId }) => {
        setMessages((current) => current
          .filter((row) => row.id !== localId && row.id !== saved.id)
          .concat([{
            ...saved,
            video: {
              ...(saved.video || {}),
              playback: preview,
              ...(posterBlob?.size ? { still: URL.createObjectURL(posterBlob) } : {}),
            },
          }]));
      },
    });
    resumeClipJobs(key, {
      userId: groupId,
      messagesRef,
      setMessages,
      upsertMessage: upsertGroupMessage,
      keepLocalClips,
      stashClipFiles: (clipKey, blobs) => {
        if (clipKey && blobs?.length) clipSendFilesRef.current.set(clipKey, blobs);
      },
      postClips: (clips) => postGroupMedia({ clips }),
    });
    resumePhotoJobs(key, {
      userId: groupId,
      messagesRef,
      setMessages,
      upsertMessage: upsertGroupMessage,
      keepLocalPhotos,
      stashPhotoFiles: (photoKey, blobs) => {
        if (photoKey && blobs?.length) photoSendFilesRef.current.set(photoKey, blobs);
      },
      postPhotos: (photos) => postGroupMedia({ photos }),
    });
  }, [groupId, selfId]);

  const pinningRef = useRef(false);
  const stickRef = useRef(true);
  const openedThreadRef = useRef(false);
  const lastOutgoingRef = useRef('');

  const pinBottom = () => {
    const node = threadRef.current;
    if (!node) return;
    pinningRef.current = true;
    node.scrollTop = node.scrollHeight;
    pinningRef.current = false;
  };

  useEffect(() => {
    if (!authReady) return undefined;
    if (!groupId && !inviteSlug) {
      setReady(true);
      return undefined;
    }
    let alive = true;
    const load = inviteSlug ? lookupGroupInvite(inviteSlug) : fetchGroup(groupId);
    load
      .then((row) => {
        if (!alive) return;
        setGroup(row);
        setFailed(false);
      })
      .catch(() => {
        if (!alive) return;
        if (seed?.id && seed.joined === false) {
          setGroup(seed);
          setFailed(false);
          return;
        }
        setGroup(null);
        setFailed(true);
      })
      .finally(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, [authReady, isLoggedIn, groupId, inviteSlug, seed?.id, seed?.joined]);

  useEffect(() => {
    if (!authReady || !isLoggedIn || !group?.id || failed) return undefined;
    const canRead = group.joined !== false
      || group.visibility === 'public'
      || String(group.ownerId || '').trim().toLowerCase() === String(selfId || '').trim().toLowerCase();
    if (!canRead) return undefined;
    let alive = true;
    fetchGroupMessages(group.id)
      .then((rows) => {
        if (!alive) return;
        setMessages((current) => {
          const prevById = new Map(current.map((row) => [row.id, row]));
          const locals = current.filter((row) => String(row.id || '').startsWith('local-'));
          const merged = (Array.isArray(rows) ? rows : []).map((row) => {
            const previous = prevById.get(row.id);
            if (!previous) return row;
            return {
              ...row,
              reactions: Array.isArray(row.reactions) ? row.reactions : (previous.reactions || []),
              ...(previous.downloadProgress != null ? { downloadProgress: previous.downloadProgress } : {}),
              ...(previous.photoLocal?.length ? { photoLocal: previous.photoLocal, photoCaching: false } : {}),
              ...(previous.clipLocal?.length ? { clipLocal: previous.clipLocal } : {}),
              ...(row.video?.url ? {
                video: {
                  ...row.video,
                  ...(previous.video?.playback ? { playback: previous.video.playback } : {}),
                  ...(previous.video?.still ? { still: previous.video.still } : {}),
                },
              } : {}),
            };
          });
          const extras = outboxRows(groupOutboxKey(group.id)).filter((row) => (
            String(row.id || '').startsWith('local-') && !merged.some((item) => item.id === row.id)
          ));
          const leftover = locals.filter((row) => !merged.some((item) => item.id === row.id) && !extras.some((item) => item.id === row.id));
          return leftover.length || extras.length ? [...merged, ...extras, ...leftover] : merged;
        });
      })
      .catch(() => {
        if (!alive) return;
        setMessages((current) => {
          const extras = outboxRows(groupOutboxKey(group.id)).filter((row) => (
            String(row.id || '').startsWith('local-')
          ));
          const locals = current.filter((row) => String(row.id || '').startsWith('local-'));
          const known = new Set(extras.map((row) => row.id));
          return extras.length || locals.length
            ? [...extras, ...locals.filter((row) => !known.has(row.id))]
            : current;
        });
      });
    return () => {
      alive = false;
    };
  }, [authReady, failed, group?.id, group?.joined, group?.ownerId, group?.visibility, isLoggedIn, selfId]);

  useEffect(() => {
    if (!authReady || !isLoggedIn || !groupId || failed) return undefined;
    let closed = false;
    const sameGroup = (id) => (
      String(id || '').trim().toLowerCase() === String(groupIdRef.current || '').trim().toLowerCase()
    );
    const close = openGroupStream({
      onItem: (item) => {
        if (closed || !item?.id || !sameGroup(item.groupId)) return;
        setMessages((current) => {
          if (current.some((row) => row.id === item.id)) return upsertGroupMessage(current, item);
          const dropId = current.find((row) => liveMatchesLocal(row, item))?.id;
          const next = dropId ? current.filter((row) => row.id !== dropId) : current;
          return upsertGroupMessage(next, item);
        });
      },
      onReact: (item) => {
        if (closed || !sameGroup(item.groupId) || !item.id || !item.userId) return;
        setMessages((current) => current.map((row) => {
          if (!sameId(row.id, item.id)) return row;
          if (Array.isArray(item.reactions)) return { ...row, reactions: item.reactions };
          const rest = (row.reactions || []).filter((reaction) => !sameId(reaction.userId, item.userId));
          if (!item.emoji) return { ...row, reactions: rest };
          return {
            ...row,
            reactions: [...rest, {
              userId: item.userId,
              emoji: item.emoji,
              ...(item.emojiId ? { emojiId: item.emojiId } : {}),
              at: item.at,
            }],
          };
        }));
      },
      onPin: (item) => {
        if (closed || !sameGroup(item.groupId) || !item.id) return;
        setMessages((current) => current.map((row) => (
          sameId(row.id, item.id)
            ? { ...row, pinned: item.pinned === true, pinnedAt: item.pinnedAt || row.pinnedAt }
            : row
        )));
      },
      onGone: (item) => {
        if (closed || !sameGroup(item.groupId) || !item.id) return;
        const gone = String(item.id);
        const kept = messagesRef.current.find((row) => sameId(row.id, gone));
        if (!kept) {
          if (sameId(holdRef.current?.id, gone)) closeHoldRef.current();
          return;
        }
        void evictUnusedContentShareMedia(kept, messagesRef.current.filter((row) => !sameId(row.id, gone)));
        flyQuotesAway(gone);
        flyMessageAwayRef.current(gone, () => {
          if (sameId(holdRef.current?.id, gone)) closeHoldRef.current();
        });
      },
      onWrite: (item) => {
        if (closed || !sameGroup(item.groupId) || !item.userId) return;
        setGroup((current) => applyGroupWriteBan(current, item, selfIdRef.current));
      },
      onSettings: (item) => {
        if (closed || !sameGroup(item.groupId)) return;
        setGroup((current) => applyGroupSettings(current, item));
      },
      onAdmins: (item) => {
        if (closed || !sameGroup(item.groupId)) return;
        setGroup((current) => applyGroupAdmins(current, item));
      },
      onDeleted: (item) => {
        if (closed || !sameGroup(item.groupId)) return;
        leaveHiddenGroupRef.current?.();
      },
      onMembers: (item) => {
        if (closed || !sameGroup(item.groupId)) return;
        const removed = String(item.removedUserId || '').trim().toLowerCase();
        const me = String(selfIdRef.current || '').trim().toLowerCase();
        if (removed && me && removed === me) {
          leaveHiddenGroupRef.current?.();
          return;
        }
        fetchGroup(groupIdRef.current).then((row) => {
          if (closed || !row?.id) return;
          setGroup(row);
        }).catch((err) => {
          if (closed) return;
          if (err?.status === 404 && joinedRef.current) leaveHiddenGroupRef.current?.();
        });
      },
      onRead: (item) => {
        if (closed || !sameGroup(item.groupId) || !item.userId) return;
        const readerId = String(item.userId);
        const at = item.at || new Date().toISOString();
        setMessages((current) => current.map((row) => {
          if (String(row.id || '').startsWith('local-')) return row;
          if (sameId(row.senderId, readerId)) return row;
          const reads = Array.isArray(row.reads) ? row.reads : [];
          if (reads.some((entry) => sameId(entry.userId, readerId))) return row;
          return { ...row, reads: [...reads, { userId: readerId, at }] };
        }));
      },
      onReconnect: () => {
        if (closed) return;
        const gid = groupIdRef.current;
        fetchGroup(gid).then((row) => {
          if (closed || !row?.id) return;
          setGroup(row);
        }).catch((err) => {
          if (closed) return;
          if (err?.status === 404 && joinedRef.current) leaveHiddenGroupRef.current?.();
        });
        if (!joinedRef.current) return;
        fetchGroupMessages(gid).then((rows) => {
          if (closed) return;
          setMessages((current) => {
            const prevById = new Map(current.map((row) => [row.id, row]));
            const locals = current.filter((row) => String(row.id || '').startsWith('local-'));
            const merged = (Array.isArray(rows) ? rows : []).map((row) => {
              const previous = prevById.get(row.id);
              if (!previous) return row;
              return {
                ...row,
                reactions: Array.isArray(row.reactions) ? row.reactions : (previous.reactions || []),
                ...(previous.photoLocal?.length ? { photoLocal: previous.photoLocal } : {}),
                ...(previous.clipLocal?.length ? { clipLocal: previous.clipLocal } : {}),
                ...(row.video?.url ? {
                  video: {
                    ...row.video,
                    ...(previous.video?.playback ? { playback: previous.video.playback } : {}),
                    ...(previous.video?.still ? { still: previous.video.still } : {}),
                  },
                } : {}),
              };
            });
            const leftover = locals.filter((row) => !merged.some((item) => item.id === row.id));
            return leftover.length ? [...merged, ...leftover] : merged;
          });
        }).catch(() => {});
      },
    });
    return () => {
      closed = true;
      close();
    };
  }, [authReady, isLoggedIn, groupId, failed]);

  useEffect(() => {
    if (!authReady || !isLoggedIn || !groupId || failed || !joined) return undefined;
    const timer = window.setInterval(() => {
      fetchGroup(groupId).catch((err) => {
        if (err?.status === 404 && joinedRef.current) leaveHiddenGroupRef.current?.();
      });
    }, 2000);
    return () => window.clearInterval(timer);
  }, [authReady, isLoggedIn, groupId, failed, joined]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--chat-header-rgb', `${headerRgb.r}, ${headerRgb.g}, ${headerRgb.b}`);
    return undefined;
  }, [headerRgb.r, headerRgb.g, headerRgb.b]);

  useLayoutEffect(() => {
    const root = roomRef.current;
    if (!root) return undefined;
    const header = root.querySelector('.chat-header');
    const composer = root.querySelector('.chat-composer-wrap');
    const apply = () => {
      const thread = threadRef.current;
      const composerH = composer?.offsetHeight || 0;
      const stick = thread
        ? (thread.scrollHeight - thread.scrollTop - thread.clientHeight) < 96
        : true;
      root.style.setProperty('--chat-header-height', `${header?.offsetHeight || 0}px`);
      root.style.setProperty('--chat-overlay-top', `${header?.offsetHeight || 0}px`);
      if (composerH > 0) root.style.setProperty('--chat-overlay-bottom', `${composerH}px`);
      if (stick && thread) thread.scrollTop = thread.scrollHeight;
    };
    apply();
    if (typeof ResizeObserver !== 'function') return undefined;
    const observer = new ResizeObserver(apply);
    if (header) observer.observe(header);
    if (composer) observer.observe(composer);
    return () => observer.disconnect();
  }, [group?.id, ready, failed, isLoggedIn, joined]);

  useLayoutEffect(() => {
    const node = threadRef.current;
    if (!node) return undefined;
    const last = messages[messages.length - 1];
    const lastId = String(last?.id || '');
    const outgoing = Boolean(last && (
      last.status === 'sending'
      || last.uploading === true
      || lastId.startsWith('local-')
    ));
    const newOutgoing = outgoing && lastId && lastId !== lastOutgoingRef.current;
    if (newOutgoing) lastOutgoingRef.current = lastId;
    if (!messages.length) {
      openedThreadRef.current = false;
      lastOutgoingRef.current = '';
      node.classList.remove('is-docked');
      return undefined;
    }
    if (!openedThreadRef.current || stickRef.current || newOutgoing) {
      openedThreadRef.current = true;
      pinBottom();
    }
    node.classList.add('is-docked');
    const list = node.firstElementChild;
    if (!list || typeof ResizeObserver !== 'function') return undefined;
    const observer = new ResizeObserver(() => {
      if (stickRef.current) pinBottom();
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [messages]);

  useEffect(() => {
    const onBubbles = (event) => {
      if (event.detail?.outgoing && event.detail?.incoming) setBubbles(event.detail);
    };
    window.addEventListener('violet-chat-bubbles', onBubbles);
    return () => window.removeEventListener('violet-chat-bubbles', onBubbles);
  }, []);

  const applyWriteDenied = useCallback((error) => {
    const code = error?.details?.code;
    if (code !== 'WRITE_RESTRICTED' && code !== 'MEDIA_RESTRICTED') return;
    const access = error.details.writeAccess;
    const until = error.details.until;
    setGroup((current) => {
      let next = current;
      if (access === 'all' || access === 'admins' || access === 'none') {
        next = applyGroupSettings(next, { groupId: next?.id || groupId, writeAccess: access });
      }
      if (error.details.allowMedia === false) {
        next = applyGroupSettings(next, { groupId: next?.id || groupId, allowMedia: false });
      }
      if (until) {
        next = applyGroupWriteBan(next, {
          groupId: next?.id || groupId,
          userId: selfId,
          until,
        }, selfId);
      }
      return next;
    });
  }, [groupId, selfId]);

  const postMessage = useCallback(async (payload, reuseId = '') => {
    if (!groupId || !isLoggedIn) return;
    const localId = reuseId || `local-${Date.now()}-${localSeq.current + 1}`;
    if (!reuseId) localSeq.current += 1;
    const reply = payload?.replyTo || (!reuseId ? replyTargetRef.current : null);
    const replyTo = reply?.id ? {
      id: reply.id,
      senderId: reply.senderId,
      text: reply.text,
      ...(reply.animationId ? { animationId: reply.animationId, animated: true } : {}),
      ...(reply.gif ? { gif: reply.gif } : {}),
      ...(reply.sticker ? { sticker: reply.sticker } : {}),
      ...(reply.photo ? { photo: reply.photo } : {}),
      ...(reply.clips?.length ? { clips: reply.clips } : {}),
      ...(reply.video ? { video: reply.video } : {}),
      ...(reply.animated ? { animated: true } : {}),
    } : null;
    if (!reuseId && replyTargetRef.current) setReplyTarget(null);
    const optimistic = {
      id: localId,
      senderId: selfId,
      groupId,
      text: String(payload?.text || ''),
      createdAt: new Date().toISOString(),
      status: 'sending',
      ...(payload?.animationId ? { animationId: payload.animationId, animated: true } : {}),
      ...(payload?.animated ? { animated: true } : {}),
      ...(payload?.gif ? { gif: payload.gif } : {}),
      ...(payload?.sticker ? { sticker: payload.sticker } : {}),
      ...(replyTo ? { replyTo } : {}),
    };
    setMessages((current) => {
      if (reuseId) {
        return current.map((item) => (item.id === localId ? { ...item, ...optimistic, createdAt: item.createdAt } : item));
      }
      return [...current, optimistic];
    });
    try {
      const row = await sendGroupMessageRequest(groupId, {
        ...payload,
        ...(replyTo ? { replyTo: { id: replyTo.id } } : {}),
      });
      if (!row?.id) {
        setMessages((current) => current.map((item) => (
          item.id === localId ? { ...item, status: 'failed' } : item
        )));
        return;
      }
      setMessages((current) => current
        .filter((item) => item.id !== localId && item.id !== row.id)
        .concat([{ ...row, ...(replyTo && !row.replyTo ? { replyTo } : {}) }]));
    } catch (error) {
      applyWriteDenied(error);
      setMessages((current) => current.map((item) => (
        item.id === localId ? { ...item, status: 'failed' } : item
      )));
    }
  }, [applyWriteDenied, groupId, isLoggedIn, selfId]);

  const deliverGroupVoice = useCallback(async (row) => {
    const localId = row?.id;
    const blob = row?.voice?.blob;
    if (!groupId || !isLoggedIn || !blob || !localId) return;
    const uploads = voiceUploadsRef.current;
    if (uploads.has(localId)) return;
    const controller = new AbortController();
    uploads.set(localId, controller);
    const draftId = String(localId).startsWith('local-voice-')
      ? localId.slice('local-voice-'.length)
      : '';
    setMessages((current) => current.map((item) => (
      item.id === localId ? { ...item, status: 'sending', sendError: undefined } : item
    )));
    try {
      const bytes = new Blob([
        `${String(selfId).toLowerCase()}:${String(groupId).toLowerCase()}:${draftId}:`,
        blob,
      ]);
      const digest = await crypto.subtle.digest('SHA-256', await bytes.arrayBuffer());
      const voiceMessageId = Array.from(new Uint8Array(digest, 0, 12), (byte) =>
        byte.toString(16).padStart(2, '0')).join('');
      if (controller.signal.aborted) return;
      setMessages((current) => current.map((item) => (
        item.id === localId ? { ...item, voiceMessageId } : item
      )));
      const saved = await sendGroupVoiceRequest(
        groupId,
        blob,
        draftId,
        controller.signal,
        row.replyTo?.id || ''
      );
      if (controller.signal.aborted) return;
      void saveChatVoiceFile(saved.id, blob, saved.voice?.url);
      setMessages((current) => {
        const kept = current.find((item) => item.id === saved.id);
        const blobUrl = kept?.voice?.blob || blob;
        return upsertGroupMessage(
          current.filter((item) => item.id !== localId && item.id !== saved.id),
          { ...saved, voice: { ...saved.voice, blob: blobUrl } }
        );
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      applyWriteDenied(error);
      setMessages((current) => current.map((item) => (
        item.id === localId
          ? { ...item, status: 'failed', sendError: error.userMessage }
          : item
      )));
    } finally {
      if (uploads.get(localId) === controller) uploads.delete(localId);
    }
  }, [applyWriteDenied, groupId, isLoggedIn, selfId]);

  const queueVoice = useCallback((blob, draftId, duration) => {
    if (!groupId || !isLoggedIn || !blob) return;
    const reply = replyTargetRef.current;
    const replyTo = reply?.id ? {
      id: reply.id,
      senderId: reply.senderId,
      text: reply.text,
      ...(reply.animationId ? { animationId: reply.animationId, animated: true } : {}),
      ...(reply.gif ? { gif: reply.gif } : {}),
      ...(reply.sticker ? { sticker: reply.sticker } : {}),
      ...(reply.photo ? { photo: reply.photo } : {}),
      ...(reply.clips?.length ? { clips: reply.clips } : {}),
      ...(reply.video ? { video: reply.video } : {}),
      ...(reply.animated ? { animated: true } : {}),
    } : null;
    if (replyTargetRef.current) setReplyTarget(null);
    const localId = `local-voice-${draftId}`;
    const row = {
      id: localId,
      senderId: selfId,
      groupId,
      text: '',
      createdAt: new Date().toISOString(),
      voice: { duration, blob },
      status: 'sending',
      ...(replyTo ? { replyTo } : {}),
    };
    setMessages((current) => [...current, row]);
    void deliverGroupVoice(row);
  }, [deliverGroupVoice, groupId, isLoggedIn, selfId]);

  const putVideoLocal = (key, patch, url) => {
    setMessages((current) => current.map((row) => {
      if (row.id !== key || !row.video?.url || row.video[patch]) {
        if (row.id === key && row.video?.[patch]) URL.revokeObjectURL(url);
        return row;
      }
      return { ...row, video: { ...row.video, [patch]: url } };
    }));
  };

  const attachSavedVideo = async (id) => {
    const key = String(id || '').trim();
    if (!key || videoHydrateRef.current.has(key)) return;
    videoHydrateRef.current.add(key);
    const blob = await readChatVideoFile(key);
    if (blob?.size) {
      putVideoLocal(key, 'playback', URL.createObjectURL(blob));
      return;
    }
    const savedStill = await readChatVideoStill(key);
    if (savedStill?.size && !(await frameLooksBlank(savedStill))) {
      putVideoLocal(key, 'still', URL.createObjectURL(savedStill));
      return;
    }
    if (savedStill?.size) dropChatVideoStill(key);
    const row = messagesRef.current.find((item) => item.id === key);
    const poster = String(row?.video?.poster || '');
    if (poster) {
      try {
        const response = await fetch(poster);
        const shot = response.ok ? await response.blob() : null;
        if (shot?.size && String(shot.type || '').startsWith('image/')) {
          await saveChatVideoStill(key, shot);
          putVideoLocal(key, 'still', URL.createObjectURL(shot));
        }
      } catch {
        /* Kadr manzili rasmda qoladi. */
      }
      return;
    }
    const remote = String(row?.video?.url || '');
    if (!remote || remote.startsWith('blob:') || stillWasMissed(key)) return;
    const shot = await captureRemoteStill(remote, row?.video?.start || 0);
    if (!shot?.size || await frameLooksBlank(shot)) {
      rememberStillMiss(key);
      return;
    }
    await saveChatVideoStill(key, shot);
    putVideoLocal(key, 'still', URL.createObjectURL(shot));
  };

  const downloadVideo = async (item) => {
    const id = item?.id;
    const source = String(item?.video?.url || '');
    if (!id || !source || videoFetchesRef.current.has(id)) return '';
    if (item.video?.playback || source.startsWith('blob:')) return item.video?.playback || source;
    videoFetchesRef.current.add(id);
    setMessages((current) => current.map((row) => (
      row.id === id ? { ...row, downloadProgress: 0 } : row
    )));
    try {
      const blob = await downloadRemoteFile(source, {
        onProgress: (ratio) => {
          const downloadProgress = Math.max(0, Math.min(99, Math.round((Number(ratio) || 0) * 100)));
          setMessages((current) => current.map((row) => (
            row.id === id ? { ...row, downloadProgress } : row
          )));
        },
      });
      if (!(blob instanceof Blob) || !blob.size) throw new Error('Yuklab bo‘lmadi');
      await saveChatVideoFile(id, blob);
      const playback = URL.createObjectURL(blob);
      setMessages((current) => current.map((row) => (
        row.id === id && row.video?.url
          ? { ...row, downloadProgress: undefined, video: { ...row.video, playback } }
          : row
      )));
      return playback;
    } catch {
      setMessages((current) => current.map((row) => (
        row.id === id ? { ...row, downloadProgress: undefined } : row
      )));
      return '';
    } finally {
      videoFetchesRef.current.delete(id);
    }
  };

  const putPhotoLocal = (id, urls) => {
    setMessages((current) => current.map((row) => {
      if (row.id !== id) return row;
      const previous = Array.isArray(row.photoLocal) ? row.photoLocal : [];
      if (previous.length === urls.length && previous.every((url, index) => url === urls[index])) {
        return { ...row, photoCaching: false };
      }
      previous.forEach((url) => {
        if (!urls.includes(url) && String(url).startsWith('blob:')) URL.revokeObjectURL(url);
      });
      return { ...row, photoLocal: urls, photoCaching: false };
    }));
  };

  const putClipLocal = (id, urls) => {
    setMessages((current) => current.map((row) => {
      if (row.id !== id) return row;
      const previous = Array.isArray(row.clipLocal) ? row.clipLocal : [];
      if (previous.length === urls.length && previous.every((url, index) => url === urls[index])) return row;
      previous.forEach((url) => {
        if (!urls.includes(url) && String(url).startsWith('blob:')) URL.revokeObjectURL(url);
      });
      return { ...row, clipLocal: urls };
    }));
  };

  const attachSavedPhotos = async (item) => {
    const id = String(item?.id || '').trim();
    const remote = (Array.isArray(item?.photos) ? item.photos : [])
      .map((url) => String(url?.url || url || '').trim())
      .filter((url) => url && !url.startsWith('blob:'));
    if (!id || !remote.length || item.photoLocal?.length === remote.length) return;
    if (photoHydrateRef.current.has(id)) return;
    photoHydrateRef.current.add(id);
    try {
      const owned = photoSendFilesRef.current.get(remote.join('|'));
      let blobs = owned?.length === remote.length ? owned : await readChatPhotoFiles(id, remote.length);
      if (!blobs) {
        blobs = await Promise.all(remote.map((url) => downloadRemoteFile(url)));
        if (blobs.some((blob) => !(blob instanceof Blob) || !blob.size)) throw new Error('Rasm yo‘q');
      }
      photoSendFilesRef.current.delete(remote.join('|'));
      await saveChatPhotoFiles(id, blobs);
      putPhotoLocal(id, blobs.map((blob) => URL.createObjectURL(blob)));
    } catch {
      photoHydrateRef.current.delete(id);
      setMessages((current) => current.map((row) => (
        row.id === id ? { ...row, photoCaching: false } : row
      )));
    }
  };

  const attachSavedClips = async (item) => {
    const id = String(item?.id || '').trim();
    const remote = clipCards(item?.clips)
      .map((clip) => String(clip?.url || '').trim())
      .filter((url) => url && !url.startsWith('blob:'));
    const known = messagesRef.current.find((row) => row.id === id);
    if (!id || !remote.length || item.clipLocal?.length === remote.length || known?.clipLocal?.length === remote.length) return;
    if (clipHydrateRef.current.has(id)) return;
    clipHydrateRef.current.add(id);
    try {
      const owned = clipSendFilesRef.current.get(remote.join('|'));
      let blobs = owned?.length === remote.length ? owned : await readChatClipFiles(id, remote.length);
      if (!blobs) {
        blobs = await Promise.all(remote.map((url) => downloadRemoteFile(url)));
        if (blobs.some((blob) => !(blob instanceof Blob) || !blob.size)) throw new Error('Video yo‘q');
      }
      clipSendFilesRef.current.delete(remote.join('|'));
      await saveChatClipFiles(id, blobs);
      putClipLocal(id, blobs.map((blob) => URL.createObjectURL(blob)));
    } catch {
      clipHydrateRef.current.delete(id);
    }
  };

  useEffect(() => {
    messages.forEach((item) => {
      if (item.video?.url && !item.video.playback && !String(item.video.url).startsWith('blob:')) {
        void attachSavedVideo(item.id);
      }
      if (item.photos?.length && !item.photoLocal?.length) void attachSavedPhotos(item);
      if (item.clips?.length && !item.clipLocal?.length) void attachSavedClips(item);
    });
  }, [messages]);

  const cancelVideoUpload = useCallback((id) => {
    cancelVideoNoteSend(groupOutboxKey(groupId), id);
  }, [groupId]);

  const sendVideo = useCallback(async (clip) => {
    const blob = clip?.blob;
    if (!blob || !isLoggedIn || !groupId) return;
    const rawType = String(clip.type || blob.type || 'video/webm').split(';')[0].trim().toLowerCase();
    const contentType = ['video/mp4', 'video/webm', 'video/quicktime'].includes(rawType)
      ? rawType
      : 'video/webm';
    const ext = contentType === 'video/mp4' ? 'mp4' : contentType === 'video/quicktime' ? 'mov' : 'webm';
    const start = Math.min(60, Math.max(0, Number(clip.start) || 0));
    let duration = Math.min(60, Math.max(0.1, Number(clip.duration) || 1));
    if (start + duration > 60) duration = Math.max(0.1, 60 - start);
    localSeq.current += 1;
    const localId = `local-${Date.now()}-${localSeq.current}`;
    setVideoOpen(false);
    void runVideoNoteSend({
      blob,
      contentType,
      ext,
      start,
      duration,
      viewOnce: clip.viewOnce === true,
      localId,
      roomKey: groupOutboxKey(groupId),
      senderId: selfId,
      groupId,
      postVideo: (video) => postGroupMedia({ video }),
      onSaved: ({ saved, preview, posterBlob, localId }) => {
        setMessages((current) => current
          .filter((row) => row.id !== localId && row.id !== saved.id)
          .concat([{
            ...saved,
            video: {
              ...(saved.video || {}),
              playback: preview,
              ...(posterBlob?.size ? { still: URL.createObjectURL(posterBlob) } : {}),
            },
          }]));
      },
    });
  }, [groupId, isLoggedIn, selfId]);

  const keepLocalPhotos = async (id, files) => {
    const list = (Array.isArray(files) ? files : []).filter((blob) => blob instanceof Blob && blob.size);
    if (!id || !list.length) return [];
    photoHydrateRef.current.add(id);
    await saveChatPhotoFiles(id, list);
    return list.map((blob) => URL.createObjectURL(blob));
  };

  const sendPhotos = useCallback((files) => {
    if (!isLoggedIn || !groupId || !selfId) return;
    void deliverChatPhotos({
      files,
      userId: groupId,
      senderId: selfId,
      roomKey: groupOutboxKey(groupId),
      groupId,
      messagesRef,
      setMessages,
      upsertMessage: upsertGroupMessage,
      keepLocalPhotos,
      stashPhotoFiles: (key, blobs) => {
        if (key && blobs?.length) photoSendFilesRef.current.set(key, blobs);
      },
      postPhotos: (photos) => postGroupMedia({ photos }),
      nextId: () => {
        localSeq.current += 1;
        return `local-${Date.now()}-${localSeq.current}`;
      },
    });
  }, [groupId, isLoggedIn, selfId]);

  const keepLocalClips = async (id, files) => {
    const list = (Array.isArray(files) ? files : []).filter((blob) => blob instanceof Blob && blob.size);
    if (!id || !list.length) return [];
    clipHydrateRef.current.add(id);
    await saveChatClipFiles(id, list);
    return list.map((blob) => URL.createObjectURL(blob));
  };

  const retrySend = useCallback((localId) => {
    const id = String(localId || '').trim();
    if (!id.startsWith('local-') || !groupId) return;
    if (retryChatClip(id, {
      pendingRef: messagesRef,
      messagesRef,
      setMessages,
      upsertMessage: upsertGroupMessage,
      keepLocalClips,
      stashClipFiles: (key, files) => {
        if (key && files?.length) clipSendFilesRef.current.set(key, files);
      },
      setPending: setMessages,
      fetchSaved: async (key) => {
        const local = messagesRef.current.find((item) => savedClipKey(item) === key);
        if (local?.id && !String(local.id).startsWith('local-')) return local;
        const rows = await fetchGroupMessages(groupId);
        return (rows || []).find((item) => savedClipKey(item) === key);
      },
    })) return;
    if (retryChatPhoto(id, {
      pendingRef: messagesRef,
      messagesRef,
      setMessages,
      upsertMessage: upsertGroupMessage,
      keepLocalPhotos,
      stashPhotoFiles: (key, blobs) => {
        if (key && blobs?.length) photoSendFilesRef.current.set(key, blobs);
      },
      postPhotos: (photos) => postGroupMedia({ photos }),
      setPending: setMessages,
      fetchSaved: async (key) => {
        const local = messagesRef.current.find((item) => savedPhotoSendKey(item) === key);
        if (local?.id && !String(local.id).startsWith('local-')) return local;
        const rows = await fetchGroupMessages(groupId);
        return (rows || []).find((item) => savedPhotoSendKey(item) === key);
      },
    })) return;
    const row = messagesRef.current.find((item) => item.id === id);
    if (!row || row.status !== 'failed') return;
    if (row.voice?.blob) {
      void deliverGroupVoice(row);
      return;
    }
    void postMessage({
      text: row.text,
      ...(row.animationId ? { animationId: row.animationId, animated: true } : {}),
      ...(row.animated ? { animated: true } : {}),
      ...(row.gif ? { gif: row.gif } : {}),
      ...(row.sticker ? { sticker: row.sticker } : {}),
      ...(row.replyTo ? { replyTo: row.replyTo } : {}),
    }, id);
  }, [deliverGroupVoice, groupId, postMessage]);

  const sendClips = useCallback((files) => {
    if (!isLoggedIn || !groupId || !selfId) return;
    void deliverChatClips({
      files,
      userId: groupId,
      senderId: selfId,
      roomKey: groupOutboxKey(groupId),
      groupId,
      messagesRef,
      setMessages,
      upsertMessage: upsertGroupMessage,
      keepLocalClips,
      stashClipFiles: (key, blobs) => {
        if (key && blobs?.length) clipSendFilesRef.current.set(key, blobs);
      },
      postClips: (clips) => postGroupMedia({ clips }),
      nextId: () => {
        localSeq.current += 1;
        return `local-${Date.now()}-${localSeq.current}`;
      },
    });
  }, [groupId, isLoggedIn, selfId]);

  const memberOf = (id) => {
    const key = String(id || '').trim().toLowerCase();
    return (group?.members || []).find((person) => sameId(person.id, id))
      || senderFaces[key]
      || {};
  };

  const replyFrom = (item) => {
    if (!item?.id || String(item.id).startsWith('local-')) return null;
    const sourceVideo = item.video?.url ? item.video : null;
    const video = sourceVideo ? {
      url: sourceVideo.url,
      ...(sourceVideo.still ? { still: sourceVideo.still } : {}),
      ...(sourceVideo.poster ? { poster: sourceVideo.poster } : {}),
      ...(sourceVideo.playback ? { playback: sourceVideo.playback } : {}),
      start: Number(sourceVideo.start) || 0,
      duration: Number(sourceVideo.duration) || 0,
    } : null;
    const storedPhotos = Array.isArray(item.photoLocal) && item.photoLocal.length ? item.photoLocal : item.photos;
    const photo = String((Array.isArray(storedPhotos) ? storedPhotos : []).find(Boolean) || '').trim();
    const clips = clipCards(item.clips);
    const postFirstMedia = shareKindOf(item.contentShare) === 'post' && Array.isArray(item.contentShare?.post?.media)
      ? item.contentShare.post.media[0]
      : null;
    const moviePoster = postFirstMedia
      ? (postFirstMedia.type === 'video' ? (postFirstMedia.thumbnail || postFirstMedia.url || '') : (postFirstMedia.url || ''))
      : sharePosterOf(item.contentShare);
    const postVideoNoThumb = Boolean(postFirstMedia?.type === 'video' && !postFirstMedia.thumbnail && postFirstMedia.url);
    const mixKind = mixQuoteOf(item.contentShare);
    const mixCovers = shareCoversOf(item.contentShare);
    const shareTitle = isShareQuote(item.contentShare)
      ? shareLabelOf(item.contentShare, lang)
      : String(item.groupShare?.name || '').trim();
    const text = String(item.text || '').trim()
      || (item.sticker ? (lang === 'ru' ? 'Стикер' : 'Stiker') : '')
      || (item.voice?.duration ? 'Ovozli xabar' : '')
      || (photo ? (lang === 'ru' ? 'Фото' : 'Rasm') : '')
      || shareTitle
      || (clips.length || video || moviePoster ? (lang === 'ru' ? 'Видео' : 'Video') : '');
    if (!text) return null;
    return {
      id: item.id,
      senderId: item.senderId,
      text,
      ...(photo ? { photo } : {}),
      ...(clips.length ? { clips } : {}),
      ...(video && !clips.length
        ? { video: isWideShareQuote(item.contentShare) ? { ...video, wide: true } : video }
        : (moviePoster || mixCovers.length) && !clips.length
          ? { video: {
            ...(shareKindOf(item.contentShare) === 'shorts' || postVideoNoThumb
              ? { url: moviePoster, staticFrame: true }
              : { poster: moviePoster || mixCovers[0] }),
            ...(isWideShareQuote(item.contentShare) ? { wide: true } : {}),
            ...(mixKind ? { mix: mixKind, covers: mixCovers } : {}),
          } }
          : {}),
      ...(item.animationId ? { animationId: item.animationId } : {}),
      ...(item.gif ? { gif: item.gif } : {}),
      ...(item.sticker ? { sticker: item.sticker } : {}),
      ...(item.animated || item.animationId ? { animated: true } : {}),
    };
  };

  const beginReply = (item) => {
    const reply = replyFrom(item);
    if (!reply) return false;
    setEditTarget(null);
    setReplyTarget(reply);
    return true;
  };

  const requestRevealChat = () => {
    revealChatRef.current = Boolean(showProfile || showMedia);
  };

  const revealChatIfNeeded = () => {
    if (!revealChatRef.current) return;
    revealChatRef.current = false;
    if (showProfile) {
      setProfileMenuOpen(false);
      setProfileClosing(true);
      abandonProfile();
    }
    if (showMedia) {
      setMediaFadeClose(true);
      setMediaClosing(true);
      abandonMedia();
    }
    drainModalHistory([
      'violetChatPhotoView',
      'violetChatClipView',
      'violetChatMedia',
      'violetGroupChatMedia',
      'violetGroupChatAppointAdmin',
      'violetGroupChatAddMembers',
      'violetGroupChatRestrictWrite',
      'violetGroupChatMemberActions',
      'violetGroupChatManageEdit',
      'violetGroupChatManageWrite',
      'violetGroupChatManageSession',
      'violetGroupChatBlockConfirm',
      'violetGroupChatBlockedNotice',
      'violetGroupChatManageBlocked',
      'violetGroupChatManagePin',
      'violetGroupChatDeleteConfirm',
      'violetGroupChatManage',
      'violetGroupChatMembers',
      'violetGroupChatAvatarPreview',
      'violetGroupChatInfo',
    ]);
  };

  const beginEdit = (item) => {
    const text = String(item?.text || '').trim();
    if (!item?.id || !item?.mine || !text || String(item.id).startsWith('local-')) return false;
    if (item.gif || item.sticker || item.animationId || item.animated || item.photos?.length || item.clips?.length || item.video?.url || item.voice) return false;
    setReplyTarget(null);
    setEditTarget({
      id: item.id,
      text,
      preview: text,
    });
    return true;
  };

  const commitEdit = (text) => {
    const target = editTarget;
    if (!target?.id || !groupId) return;
    const before = messages;
    setMessages((current) => current.map((row) => (sameId(row.id, target.id) ? { ...row, text } : row)));
    setEditTarget(null);
    editGroupMessageRequest(groupId, target.id, text)
      .then((saved) => {
        if (saved?.id) setMessages((current) => upsertGroupMessage(current, saved));
      })
      .catch(() => {
        setMessages(before);
        setEditTarget(target);
      });
  };

  const openHold = ({ item, mine, quote, anchor }) => {
    if (groupId) {
      fetchGroup(groupId).then((row) => {
        if (row?.id) setGroup(row);
      }).catch(() => {});
    }
    const quoted = messages.find((row) => sameId(row.id, item.replyTo?.id));
    openHoldSheet({
      id: item.id,
      groupId,
      text: item.text,
      senderId: item.senderId,
      mine,
      quote,
      replyId: item.replyTo?.id || '',
      animated: item.animated === true,
      animationId: item.animationId || '',
      gif: item.gif || '',
      sticker: item.sticker || '',
      photos: item.photoLocal?.length ? item.photoLocal : (Array.isArray(item.photos) ? item.photos : []),
      clips: Array.isArray(item.clips) ? item.clips : [],
      link: item.link || null,
      groupShare: item.groupShare || null,
      contentShare: item.contentShare || null,
      video: item.video?.url ? item.video : null,
      voice: item.voice,
      voiceId: item.voiceMessageId || item.id,
      fetchUrl: groupId && item.id && !String(item.id).startsWith('local-')
        ? groupVoiceFetchUrl(groupId, item.id)
        : '',
      quoteAnimated: item.replyTo?.animated === true,
      quoteAnimationId: item.replyTo?.animationId || '',
      quoteGif: item.replyTo?.gif || '',
      quoteSticker: item.replyTo?.sticker || '',
      quoteVideo: quoteVideoOf(quoted, item.replyTo),
      quotePhotos: (() => {
        if (sharePosterOf(quoted?.contentShare) || isShareQuote(quoted?.contentShare)) return [];
        const list = quoted?.photoLocal?.length ? quoted.photoLocal : quoted?.photos;
        const shots = (Array.isArray(list) ? list : []).map((url) => String(url || '').trim()).filter(Boolean);
        if (shots.length) return shots;
        const one = String(item.replyTo?.photo || '').trim();
        return one ? [one] : [];
      })(),
      quoteClips: sharePosterOf(quoted?.contentShare) || isShareQuote(quoted?.contentShare)
        ? []
        : clipCards(quoted?.clips || item.replyTo?.clips),
      anchor,
      quoteSenderId: item.replyTo?.senderId || '',
      pinned: item.pinned === true,
    });
  };

  const copyHold = async () => {
    const text = String(hold?.text || '');
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    dismissHoldRef.current(releaseHold);
  };

  const shareHoldToPeople = async (ids) => {
    const held = holdRef.current;
    const live = messagesRef.current.find((row) => sameId(row.id, held?.id)) || held;
    const photos = (Array.isArray(live?.photos) ? live.photos : [])
      .map((url) => remoteHttp(url?.url || url))
      .filter(Boolean);
    await forwardHoldItem({
      ...live,
      photos,
      text: String(live?.text || held?.text || '').trim(),
      groupShare: live?.groupShare || held?.groupShare || null,
      contentShare: live?.contentShare || held?.contentShare || null,
    }, ids);
  };

  const applyOwnReaction = (id, me, mine) => {
    setMessages((current) => current.map((row) => {
      if (!sameId(row.id, id)) return row;
      const rest = (row.reactions || []).filter((entry) => !sameId(entry.userId, me));
      return { ...row, reactions: mine ? [...rest, mine] : rest };
    }));
  };

  const reactToMessage = (id, emoji) => {
    const char = String(emoji?.char || '').trim();
    if (!id || !char || !groupId || String(id).startsWith('local-')) return;
    if (emoji?.id) rememberEmoji(emoji.id);
    const me = String(profile?.id || '');
    const source = messagesRef.current.find((row) => sameId(row.id, id));
    const beforeMine = (source?.reactions || []).find((row) => sameId(row.userId, me));
    if (beforeMine?.emoji === char) return;
    const mine = {
      userId: me,
      emoji: char,
      ...(emoji?.id ? { emojiId: emoji.id } : {}),
      at: new Date().toISOString(),
    };
    applyOwnReaction(id, me, mine);
    reactGroupMessageRequest(groupId, id, char, emoji?.id || '')
      .then((saved) => {
        if (!saved?.id) return;
        if (Array.isArray(saved.reactions)) {
          setMessages((current) => current.map((row) => (
            sameId(row.id, id) ? { ...row, reactions: saved.reactions } : row
          )));
          return;
        }
        applyOwnReaction(id, me, saved.emoji ? {
          userId: saved.userId || me,
          emoji: saved.emoji,
          ...(saved.emojiId ? { emojiId: saved.emojiId } : {}),
          at: saved.at,
        } : null);
      })
      .catch(() => applyOwnReaction(id, me, beforeMine || null));
  };

  const reactToHold = (emoji) => {
    reactToMessage(holdRef.current?.id || hold?.id, emoji);
  };

  const clearReaction = (item) => {
    const id = item?.id;
    if (!id || !groupId || String(id).startsWith('local-')) return;
    const me = String(profile?.id || '');
    const source = messagesRef.current.find((row) => sameId(row.id, id)) || item;
    const beforeMine = (source?.reactions || []).find((row) => sameId(row.userId, me));
    if (!beforeMine) return;
    applyOwnReaction(id, me, null);
    reactGroupMessageRequest(groupId, id, '')
      .then((saved) => {
        if (!saved?.id) return;
        if (Array.isArray(saved.reactions)) {
          setMessages((current) => current.map((row) => (
            sameId(row.id, id) ? { ...row, reactions: saved.reactions } : row
          )));
          return;
        }
        applyOwnReaction(id, me, saved.emoji ? {
          userId: saved.userId || me,
          emoji: saved.emoji,
          ...(saved.emojiId ? { emojiId: saved.emojiId } : {}),
          at: saved.at,
        } : null);
      })
      .catch(() => applyOwnReaction(id, me, beforeMine));
  };

  const toggleReaction = (item, emoji) => {
    const char = String(emoji || '').trim();
    const id = item?.id;
    if (!id || !char) return;
    const live = messagesRef.current.find((row) => sameId(row.id, id)) || item;
    const mine = (live.reactions || []).find((row) => sameId(row.userId, selfId));
    if (mine?.emoji === char) {
      clearReaction(live);
      return;
    }
    reactToMessage(id, { char });
  };

  const confirmPin = (forAll) => {
    const item = hold;
    if (!item?.id || pinBusy || !groupId || !canPinHold) return;
    const live = messagesRef.current.find((row) => sameId(row.id, item.id)) || item;
    setPinBusy(true);
    setMessages((current) => current.map((row) => (
      sameId(row.id, item.id) ? { ...row, pinned: true, pinnedAt: new Date().toISOString() } : row
    )));
    pinGroupMessageRequest(groupId, item.id, forAll === true)
      .then(() => {
        setPinOpen(false);
        dismissHoldRef.current(releaseHold);
      })
      .catch(() => {
        setMessages((current) => current.map((row) => (
          sameId(row.id, item.id)
            ? { ...row, pinned: live.pinned === true, pinnedAt: live.pinnedAt }
            : row
        )));
      })
      .finally(() => setPinBusy(false));
  };

  const unpinHold = () => {
    const item = hold;
    if (!item?.id || !groupId || !canPinHold) return;
    const live = messagesRef.current.find((row) => sameId(row.id, item.id)) || item;
    setMessages((current) => current.map((row) => (
      sameId(row.id, item.id) ? { ...row, pinned: false, pinnedAt: undefined } : row
    )));
    unpinGroupMessageRequest(groupId, item.id).catch(() => {
      setMessages((current) => current.map((row) => (
        sameId(row.id, item.id) ? { ...row, pinned: true, pinnedAt: live.pinnedAt } : row
      )));
    });
    dismissHoldRef.current(releaseHold);
  };

  const confirmDelete = (forAll) => {
    const item = hold;
    if (!item?.id || deleteBusy || !groupId) return;
    const gone = item.id;
    const kept = messagesRef.current.find((row) => sameId(row.id, gone)) || item;
    const quoted = messagesRef.current.filter((row) => sameId(row?.replyTo?.id, gone));
    setDeleteBusy(true);
    setDeleteOpen(false);
    let failed = false;
    const request = deleteGroupMessageRequest(groupId, gone, forAll === true)
      .catch(() => {
        failed = true;
      })
      .finally(() => setDeleteBusy(false));
    if (forAll) flyQuotesAway(gone);
    flyMessageAwayRef.current(gone, () => {
      releaseHold();
      request.then(() => {
        if (!failed) {
          (kept?.photoLocal || []).forEach((url) => {
            if (String(url).startsWith('blob:')) URL.revokeObjectURL(url);
          });
          dropChatVideoFile(gone);
          photoHydrateRef.current.delete(gone);
          void dropChatPhotoFiles(gone);
          void dropChatClipFiles(gone);
          void dropChatVoiceFile(gone);
          if (kept) void evictUnusedContentShareMedia(kept, messagesRef.current.filter((row) => !sameId(row.id, gone)));
          return;
        }
        setMessages((current) => {
          const restored = current.some((row) => sameId(row.id, gone))
            ? current
            : [...current, kept].sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
          if (!forAll || !quoted.length) return restored;
          return restored.map((row) => {
            const previous = quoted.find((entry) => sameId(entry.id, row.id));
            return previous ? { ...row, replyTo: previous.replyTo } : row;
          });
        });
      });
    });
  };

  const confirmHideGroup = () => {
    if (!groupId || groupHideBusy) return;
    setGroupHideBusy(true);
    hideGroupRequest(groupId)
      .then(() => leaveHiddenGroup())
      .catch(() => setGroupHideBusy(false));
  };

  const applyGroupMenu = (action) => {
    if (action === 'profile') {
      setProfileClosing(false);
      setShowProfile(true);
      return;
    }
    if (action === 'background') setShowChatSettings(true);
    if (action === 'mute') {
      setMuteClosing(false);
      setShowMute(true);
    }
    if (action === 'media') {
      setMediaFadeClose(false);
      setMediaClosing(false);
      setShowMedia(true);
    }
    if (action === 'clear') setGroupHideOpen(true);
  };

  const openPhotoView = (item, index, origin, url) => {
    const href = String(url || '').trim();
    if (!item && href) {
      setPhotoView({
        id: '',
        index: 0,
        photos: [href],
        mine: false,
        sentAt: '',
        origin: origin || null,
        remotePhotos: [href],
      });
      return;
    }
    const photos = viewablePhotos(item);
    if (!photos.length) return;
    void attachSavedPhotos(item);
    setPhotoView({
      id: item.id,
      index: Math.min(Math.max(0, Number(index) || 0), photos.length - 1),
      photos,
      mine: sameId(item.senderId, selfId),
      sentAt: item.createdAt || '',
      origin: origin ? { ...origin, mediaIndex: Number(index) || 0 } : null,
      remotePhotos: (Array.isArray(item.photos) ? item.photos : [])
        .map((url) => String(url || '').trim())
        .filter((url) => url && !url.startsWith('blob:')),
      senderId: item.senderId,
    });
  };

  const openClipView = (item, index, origin) => {
    const clips = viewableClips(item);
    if (!clips.length) return;
    void attachSavedClips(item);
    const at = Math.min(Math.max(0, Number(index) || 0), clips.length - 1);
    setClipView({
      id: item.id,
      index: at,
      clips,
      mine: sameId(item.senderId, selfId),
      sentAt: item.createdAt || '',
      origin: origin ? { ...origin, mediaIndex: at } : null,
      senderId: item.senderId,
    });
  };

  const notice = !authReady || !ready
    ? ''
    : !isLoggedIn && joined
      ? (lang === 'ru' ? 'Войдите, чтобы открыть группу' : 'Guruhni ochish uchun hisobingizga kiring')
      : failed || !group
        ? (lang === 'ru' ? 'Группа не открылась' : 'Guruh ochilmadi')
        : '';

  const canCompose = Boolean(ready && isLoggedIn && group && !failed && joined);

  const joinThisGroup = async () => {
    const slug = String(inviteSlug || group?.username || group?.secretToken || '').trim().replace(/^@+/, '');
    if (!slug) return;
    try {
      const row = await joinGroupInvite(slug);
      if (!row?.id) return;
      setGroup(row);
      setFailed(false);
      navigate(`/groups/${encodeURIComponent(row.id)}`, { replace: true, state: { group: row } });
    } catch (err) {
      if (isGroupBlockedError(err)) {
        setBlockedNotice(true);
        return;
      }
      throw err;
    }
  };
  const gallery = Array.isArray(photoView?.gallery) && photoView.gallery.length ? photoView.gallery : null;
  const galleryAt = gallery
    ? Math.min(Math.max(0, Number(photoView.index) || 0), gallery.length - 1)
    : 0;
  const viewedPhoto = photoView
    ? messages.find((row) => sameId(row.id, gallery ? gallery[galleryAt].messageId : photoView.id))
    : null;
  const liveShots = gallery ? [] : viewablePhotos(viewedPhoto);
  const viewedShots = gallery
    ? gallery.map((shot) => shot.url)
    : (liveShots.length ? liveShots : (photoView?.photos || []));
  const viewedMine = viewedPhoto
    ? sameId(viewedPhoto.senderId, selfId)
    : (gallery ? gallery[galleryAt].mine === true : photoView?.mine === true);
  const viewedRemote = gallery
    ? (gallery[galleryAt].remotePhotos || [])
    : (Array.isArray(viewedPhoto?.photos) && viewedPhoto.photos.length
      ? viewedPhoto.photos
      : (photoView?.remotePhotos || []));
  const photoPerson = viewedMine
    ? { name: profile?.name || '', avatar: profile?.avatar || '' }
    : memberOf(viewedPhoto?.senderId || photoView?.senderId);
  const clipGallery = Array.isArray(clipView?.gallery) && clipView.gallery.length ? clipView.gallery : null;
  const clipGalleryAt = clipGallery
    ? Math.min(Math.max(0, Number(clipView.index) || 0), clipGallery.length - 1)
    : 0;
  const viewedClipRow = clipView
    ? messages.find((row) => sameId(row.id, clipGallery ? clipGallery[clipGalleryAt].messageId : clipView.id))
    : null;
  const viewedClips = clipGallery
    ? clipGallery.map((shot) => ({
      url: shot.url,
      poster: shot.poster || shot.preview || shot.url,
      duration: shot.duration,
      width: 0,
      height: 0,
    }))
    : viewableClips(viewedClipRow || clipView);
  const viewedClipMine = viewedClipRow
    ? sameId(viewedClipRow.senderId, selfId)
    : (clipGallery ? clipGallery[clipGalleryAt].mine === true : clipView?.mine === true);
  const clipPerson = viewedClipMine
    ? { name: profile?.name || '', avatar: profile?.avatar || '' }
    : memberOf(viewedClipRow?.senderId || clipView?.senderId);

  const pins = useMemo(
    () => messages
      .filter((row) => row.pinned === true && !String(row.id || '').startsWith('local-'))
      .map((row) => pinDraftOf(row, lang))
      .filter(Boolean)
      .sort((left, right) => new Date(right.at || 0) - new Date(left.at || 0)),
    [messages, lang]
  );

  const mediaViewers = (nested) => (
    <>
      {playing?.url ? (
        <ChatVideoPlayer
          url={playing.url}
          start={playing.start}
          duration={playing.duration}
          viewOnce={playing.viewOnce}
          mine={playing.mine}
          senderName={playing.senderName}
          senderAvatar={playing.senderAvatar}
          lang={lang}
          burst={videoBurst}
          nested={nested}
          onMarkReply={() => {
            if (!playing?.id || String(playing.id).startsWith('local-')) return;
            const source = messagesRef.current.find((row) => sameId(row.id, playing.id)) || {
              id: playing.id,
              senderId: playing.senderId,
              text: playing.text,
              video: { url: playing.url, start: playing.start, duration: playing.duration },
            };
            beginReply(source);
          }}
          onSendReply={(text) => {
            const body = String(text || '').trim();
            if (!body || !playing?.id || String(playing.id).startsWith('local-')) return;
            const source = messagesRef.current.find((row) => sameId(row.id, playing.id)) || {
              id: playing.id,
              senderId: playing.senderId,
              text: playing.text,
              video: { url: playing.url, start: playing.start, duration: playing.duration },
            };
            const reply = replyFrom(source);
            if (!reply) return;
            postMessage({ text: body, replyTo: reply });
            setReplyTarget(null);
          }}
          onReact={(emoji) => {
            if (!playing?.id) return;
            reactToMessage(playing.id, emoji);
            setVideoBurst({ char: String(emoji?.char || ''), token: Date.now() });
          }}
          onMoreEmoji={() => setVideoEmojiOpen(true)}
          leaving={videoOpen}
          onRecord={() => {
            if (playing?.id && !String(playing.id).startsWith('local-')) {
              const source = messagesRef.current.find((row) => sameId(row.id, playing.id)) || {
                id: playing.id,
                senderId: playing.senderId,
                text: playing.text,
                video: { url: playing.url, start: playing.start, duration: playing.duration },
              };
              beginReply(source);
            }
            setVideoEmojiOpen(false);
            setVideoOpen(true);
          }}
          coverOpen={videoEmojiOpen}
          onCoverBack={() => {
            if (reactionUiRef.current?.close) {
              reactionUiRef.current.close();
              return;
            }
            setVideoEmojiOpen(false);
          }}
          onClose={() => {
            setVideoEmojiOpen(false);
            setVideoBurst(null);
            setPlaying(null);
          }}
          onWatched={() => {
            const id = playing.id;
            if (!id || String(id).startsWith('local-') || playing.mine || !playing.viewOnce) return;
            viewGroupVideoRequest(groupId, id)
              .then(() => {
                dropChatVideoFile(id);
                setMessages((current) => current.filter((row) => row.id !== id));
                setPlaying(null);
              })
              .catch(() => setPlaying(null));
          }}
        />
      ) : null}
      {photoView && viewedShots.length ? (
        <ChatPhotoViewer
          nested={nested}
          photos={viewedShots}
          index={photoView.index}
          messageId={photoView.id}
          origin={photoView.origin || null}
          onIndex={(index) => setPhotoView((current) => {
            if (!current) return current;
            const shot = current.gallery?.[index];
            if (!shot) return { ...current, index };
            return {
              ...current,
              index,
              id: shot.messageId,
              mine: shot.mine === true,
              sentAt: shot.sentAt || '',
              remotePhotos: shot.remotePhotos || [],
              senderId: current.senderId,
            };
          })}
          mine={viewedMine}
          personName={photoPerson.name || ''}
          avatar={photoPerson.avatar || ''}
          sentAt={viewedPhoto?.createdAt || photoView.sentAt || gallery?.[galleryAt]?.sentAt || ''}
          selfId={profile?.id}
          remotePhotos={viewedRemote}
          lang={lang}
          onReply={() => {
            const item = messages.find((row) => sameId(row.id, photoView?.id));
            if (!item) return false;
            const ok = beginReply(item);
            if (ok) requestRevealChat();
            return ok;
          }}
          onClose={() => {
            setPhotoView(null);
            revealChatIfNeeded();
          }}
        />
      ) : null}
      {clipView && viewedClips.length ? (
        <ChatClipViewer
          nested={nested}
          clips={viewedClips}
          index={clipView.index}
          messageId={clipView.id}
          origin={clipView.origin || null}
          onIndex={(index) => setClipView((current) => {
            if (!current) return current;
            const next = current.gallery?.[index];
            return {
              ...current,
              index,
              id: next?.messageId || current.id,
              mine: next ? next.mine === true : current.mine,
            };
          })}
          mine={viewedClipMine}
          personName={clipPerson.name || ''}
          avatar={clipPerson.avatar || ''}
          sentAt={viewedClipRow?.createdAt || clipView.sentAt || ''}
          selfId={profile?.id}
          lang={lang}
          onReply={() => {
            const item = messages.find((row) => sameId(row.id, clipView?.id));
            if (!item) return false;
            const ok = beginReply(item);
            if (ok) requestRevealChat();
            return ok;
          }}
          onClose={() => {
            setClipView(null);
            revealChatIfNeeded();
          }}
        />
      ) : null}
    </>
  );

  return (
    <section
      ref={roomRef}
      className="chat group-chat"
      style={{
        backgroundColor: `rgb(${headerRgb.r}, ${headerRgb.g}, ${headerRgb.b})`,
        ...(wallpaper.image ? { backgroundImage: `url(${wallpaper.image})` } : {}),
        ...bubbleVars(bubbles),
        '--chat-header-rgb': `${headerRgb.r}, ${headerRgb.g}, ${headerRgb.b}`,
        '--chat-header-fill': `rgba(${headerRgb.r}, ${headerRgb.g}, ${headerRgb.b}, ${HEADER_ALPHA})`,
        '--chat-header-pill': `rgba(${headerRgb.r}, ${headerRgb.g}, ${headerRgb.b}, ${HEADER_PILL_ALPHA})`,
        '--chat-header-shadow': `rgba(${headerRgb.r}, ${headerRgb.g}, ${headerRgb.b}, ${HEADER_SHADOW_ALPHA})`,
        '--chat-header-ring': `rgb(${headerRgb.r}, ${headerRgb.g}, ${headerRgb.b})`,
      }}
      aria-label={group?.name || (lang === 'ru' ? 'Группа' : 'Guruh')}
    >
      <GroupChatHeader
        lang={lang}
        group={group}
        onBack={() => {
          if (showMedia) {
            closeMedia();
            return;
          }
          if (showMute) {
            releaseMute();
            return;
          }
          if (showChatSettings) {
            releaseChatSettings();
            return;
          }
          if (showProfile) {
            closeProfile();
            return;
          }
          if (groupHideOpen) {
            if (!groupHideBusy) {
              releaseGroupHide();
              setGroupHideOpen(false);
            }
            return;
          }
          navigate(-1);
        }}
        onOpenProfile={() => {
          setProfileClosing(false);
          setShowProfile(true);
        }}
        onMenuSelect={applyGroupMenu}
      />
      {showMedia ? (
        <ChatMediaModal
          lang={lang}
          peerName={group?.name || ''}
          peerUsername={group?.username || ''}
          selfId={profile?.id || ''}
          messages={messages}
          voiceFetchUrl={(id) => groupVoiceFetchUrl(groupId, id)}
          closing={mediaClosing}
          fadeClosing={mediaFadeClose}
          layer={
            viewedShots.length || (clipView && viewedClips.length) || playing?.url
              ? mediaViewers(true)
              : null
          }
          onClose={closeMedia}
          onOpenVideo={(item, origin, gallery) => {
            if (item?.variant === 'note') {
              const row = messages.find((message) => sameId(message.id, item.messageId));
              const source = row?.video?.playback || row?.video?.url || item.url;
              const local = String(source || '').startsWith('blob:');
              if (!source || row?.uploading || row?.downloadProgress != null) return;
              if (row && !sameId(row.senderId, profile?.id) && !row.video?.playback && !local) {
                void downloadVideo(row).then((url) => {
                  if (!url) return;
                  const sender = memberOf(row.senderId);
                  const mine = sameId(row.senderId, selfId);
                  setVideoBurst(null);
                  setPlaying({
                    id: row.id,
                    senderId: row.senderId,
                    text: row.text,
                    url,
                    start: Number(row.video?.start || item.start) || 0,
                    duration: Number(row.video?.duration || item.duration) || 0,
                    viewOnce: row.video?.viewOnce === true,
                    mine,
                    senderName: mine ? (profile?.name || '') : (sender.name || ''),
                    senderAvatar: mine ? (profile?.avatar || '') : (sender.avatar || ''),
                  });
                });
                return;
              }
              const sender = memberOf(row?.senderId);
              const mine = item.mine === true || sameId(row?.senderId, selfId);
              setVideoBurst(null);
              setPlaying({
                id: item.messageId,
                senderId: row?.senderId,
                text: row?.text || '',
                url: source,
                start: Number(row?.video?.start || item.start) || 0,
                duration: Number(row?.video?.duration || item.duration) || 0,
                viewOnce: row?.video?.viewOnce === true,
                mine,
                senderName: mine ? (profile?.name || '') : (sender.name || ''),
                senderAvatar: mine ? (profile?.avatar || '') : (sender.avatar || ''),
              });
              return;
            }
            const list = (Array.isArray(gallery) ? gallery : [])
              .filter((row) => row?.variant === 'clip' && (row.url || row.poster));
            if (!list.length) return;
            const at = Math.max(0, list.findIndex((row) => row.id === item.id));
            const shot = list[at] || list[0];
            setClipView({
              id: shot.messageId,
              index: at,
              clips: list.map((row) => ({
                url: row.url,
                poster: row.poster || row.preview || row.url,
                duration: row.duration,
              })),
              gallery: list,
              mine: shot.mine === true,
              sentAt: shot.createdAt || '',
              origin: origin ? {
                ...origin,
                mediaIndex: at,
                mediaKey: shot.id,
                mediaKeys: list.map((row) => row.id),
              } : null,
            });
          }}
          onOpenPhoto={(messageId, index, origin, url, shots) => {
            const list = Array.isArray(shots) ? shots.filter((shot) => shot?.url) : [];
            if (list.length) {
              const at = list.findIndex((shot) => sameId(shot.messageId, messageId) && Number(shot.photoIndex) === Number(index));
              const start = at >= 0 ? at : 0;
              const shot = list[start];
              setPhotoView({
                id: shot.messageId,
                index: start,
                photos: list.map((item) => item.url),
                gallery: list,
                mine: shot.mine === true,
                sentAt: shot.sentAt || '',
                origin: {
                  ...(origin || {}),
                  mediaKey: `${shot.messageId}:${shot.photoIndex}`,
                  mediaIndex: start,
                  mediaKeys: list.map((item) => `${item.messageId}:${item.photoIndex}`),
                },
                remotePhotos: shot.remotePhotos || [],
              });
              return;
            }
            const item = messages.find((row) => sameId(row.id, messageId));
            openPhotoView(item, index, origin, url);
          }}
          onExited={() => {
            setMediaFadeClose(false);
            setMediaClosing(false);
            setShowMedia(false);
          }}
        />
      ) : null}
      {showMute ? (
        <ChatMuteModal
          lang={lang}
          peerName={group?.name || ''}
          closing={muteClosing}
          onClose={releaseMute}
          onExited={() => {
            setMuteClosing(false);
            setShowMute(false);
          }}
        />
      ) : null}
      <ChatPinnedBar
        pins={pins}
        lang={lang}
        onJump={(id) => revealRepliedMessage(threadRef.current, id)}
      />
      <div
        ref={threadRef}
        className="group-chat-thread"
        onClick={(event) => {
          const quote = event.target.closest?.('.chat-reply-quote');
          if (!quote || !threadRef.current?.contains(quote)) return;
          revealRepliedMessage(threadRef.current, quote.getAttribute('data-reply-id'));
        }}
        onScroll={() => {
          if (pinningRef.current) return;
          const node = threadRef.current;
          if (!node) return;
          stickRef.current = node.scrollHeight - node.scrollTop - node.clientHeight < 64;
        }}
      >
        {notice ? <p className="group-chat-notice">{notice}</p> : (
          <GroupChatThread
            messages={messages}
            members={threadMembers}
            selfId={selfId}
            groupId={group?.id}
            lang={lang}
            heldId={hold?.id || ''}
            onHold={joined ? openHold : undefined}
            onOpenSender={(id) => navigate(`/user/${encodeURIComponent(id)}`)}
            onReply={joined ? beginReply : undefined}
            onRetry={retrySend}
            onToggleReaction={joined ? toggleReaction : undefined}
            onOpenReactions={(item) => setReactsId(item?.id || '')}
            onOpenVideo={async (item) => {
              if (!item?.video || item.uploading || item.downloadProgress != null) return;
              const mine = String(item.senderId || '').toLowerCase() === String(selfId).toLowerCase();
              let source = item.video.playback
                || (String(item.video.url || '').startsWith('blob:') ? item.video.url : '');
              if (!source) {
                source = await downloadVideo(item);
              }
              if (!source) return;
              const sender = memberOf(item.senderId);
              setVideoBurst(null);
              setVideoEmojiOpen(false);
              setPlaying({
                id: item.id,
                senderId: item.senderId,
                text: item.text,
                url: source,
                start: Number(item.video.start) || 0,
                duration: Number(item.video.duration) || 0,
                viewOnce: item.video.viewOnce === true,
                mine,
                senderName: mine ? (profile?.name || '') : (sender.name || ''),
                senderAvatar: mine ? (profile?.avatar || '') : (sender.avatar || ''),
              });
            }}
            onDownloadVideo={downloadVideo}
            onOpenPhoto={openPhotoView}
            onOpenLinkImage={(url, origin) => openPhotoView(null, 0, origin, url)}
            onOpenClip={openClipView}
            onCancelUpload={cancelVideoUpload}
          />
        )}
      </div>
      {isLoggedIn && !failed && joined ? (
        <ChatComposer
          key={groupId}
          lang={lang}
          disabled={!canCompose}
          writeBanUntil={writeUntilOf({ id: selfId }, group, selfId)}
          writeLocked={Boolean(selfId) && !groupCanWrite({ meId: selfId, group })}
          mediaLocked={Boolean(selfId) && !groupCanSendMedia({ meId: selfId, group })}
          selfId={selfId}
          peerName={group?.name || ''}
          reply={editTarget ? null : replyTarget}
          edit={editTarget}
          onCancelReply={() => setReplyTarget(null)}
          onCancelEdit={() => setEditTarget(null)}
          onCommitEdit={commitEdit}
          onSend={(text) => postMessage({ text })}
          onSendAnimation={(item) => {
            const animationId = String(item?.id || '').trim();
            const name = String(item?.name || '').trim();
            if (!/^[0-9]{1,12}$/.test(animationId) || !name) return;
            postMessage({ text: name, animationId, animated: true });
          }}
          onSendGif={(item) => {
            const file = gifId(item?.file);
            if (!file || !gifByFile(file)) return;
            postMessage({ gif: file });
          }}
          onSendSticker={(item) => {
            const file = stickerId(item?.file);
            if (!file || !stickerByFile(file)) return;
            postMessage({ sticker: file });
          }}
          onSendVoice={queueVoice}
          onPickPhotos={sendPhotos}
          onPickClips={sendClips}
          onOpenVideo={() => setVideoOpen(true)}
        />
      ) : !failed && !joined && (group || inviteSlug) ? (
        <GroupChatJoinBar
          lang={lang}
          loggedIn={isLoggedIn}
          onJoin={joinThisGroup}
        />
      ) : null}
      {videoOpen ? (
        <ChatVideoRecorder
          lang={lang}
          peerName={group?.name || ''}
          swapIn={Boolean(playing?.url)}
          onClose={() => setVideoOpen(false)}
          onSend={sendVideo}
        />
      ) : null}
      {showMedia ? null : mediaViewers(false)}
      {hold ? (
        <ChatMessageHold
          ref={holdUiRef}
          message={{
            ...hold,
            ...(messages.find((row) => row.id === hold.id)?.video ? { video: messages.find((row) => row.id === hold.id).video } : {}),
            ...(messages.find((row) => row.id === hold.id)?.photoLocal?.length ? { photos: messages.find((row) => row.id === hold.id).photoLocal } : {}),
            downloadProgress: messages.find((row) => row.id === hold.id)?.downloadProgress,
            pinned: messages.find((row) => row.id === hold.id)?.pinned === true,
          }}
          reads={(() => {
            if (!hold.mine) return [];
            const live = messages.find((row) => sameId(row.id, hold.id)) || hold;
            const byId = new Map(
              threadMembers.map((person) => [String(person.id || '').toLowerCase(), person])
            );
            return (Array.isArray(live.reads) ? live.reads : [])
              .filter((entry) => entry?.userId && !sameId(entry.userId, selfId))
              .sort((left, right) => new Date(left.at || 0) - new Date(right.at || 0))
              .map((entry) => {
                const person = byId.get(String(entry.userId || '').toLowerCase()) || {};
                return {
                  id: String(entry.userId),
                  name: person.name || entry.name || '',
                  avatar: person.avatar || entry.avatar || '',
                };
              });
          })()}
          anchor={hold.anchor}
          lang={lang}
          peerName={group?.name || ''}
          selfId={profile?.id}
          members={threadMembers}
          skipGroupId={groupId}
          shareUrl={(() => {
            const live = messages.find((row) => sameId(row.id, hold.id)) || hold;
            const photo = (Array.isArray(live.photos) ? live.photos : []).map((url) => remoteHttp(url?.url || url)).find(Boolean);
            if (photo) return photo;
            const clip = remoteHttp(clipCards(live.clips)[0]?.url);
            if (clip) return clip;
            return chatGifUrls(live.gif || '').find((url) => /^https?:\/\//i.test(url)) || '';
          })()}
          onSharePeople={shareHoldToPeople}
          onClose={releaseHold}
          onDownloadVideo={downloadVideo}
          onReply={() => {
            beginReply(hold);
            releaseHold();
          }}
          onCopy={copyHold}
          canPin={canPinHold}
          onPin={() => {
            if (!canPinHold) return;
            setPinOpen(true);
          }}
          onUnpin={unpinHold}
          onEdit={() => {
            beginEdit(hold);
            releaseHold();
          }}
          onDelete={() => {
            if (canWipeHold) {
              setDeleteOpen(true);
              return;
            }
            confirmDelete(false);
          }}
          onPick={(emoji) => {
            reactToHold(emoji);
            releaseHold();
          }}
          onMore={() => setReactionOpen(true)}
        />
      ) : null}
      {(hold && reactionOpen) || videoEmojiOpen ? (
        <ChatReactionModal
          ref={reactionUiRef}
          lang={lang}
          onClose={() => {
            setReactionOpen(false);
            setVideoEmojiOpen(false);
          }}
          onPick={(emoji) => {
            if (videoEmojiOpen && playing?.id) {
              reactToMessage(playing.id, emoji);
              setVideoBurst({ char: String(emoji?.char || ''), token: Date.now() });
              setVideoEmojiOpen(false);
              return;
            }
            reactToHold(emoji);
            dismissHoldRef.current(releaseHold);
          }}
        />
      ) : null}
      {hold && pinOpen && canPinHold ? (
        <ChatPinMessageModal
          peerName={group?.name}
          lang={lang}
          busy={pinBusy}
          onClose={() => setPinOpen(false)}
          onConfirm={confirmPin}
        />
      ) : null}
      {showChatSettings ? (
        <ChatSettingsModal
          closing={chatSettingsExiting}
          onClose={releaseChatSettings}
          onExited={() => {
            setChatSettingsExiting(false);
            setChatSettingsNested(false);
            setShowChatSettings(false);
            setWallTick((value) => value + 1);
            setBubbles(readBubbleChoice());
          }}
          onNestedChange={setChatSettingsNested}
          closeColorRef={closeChatColorRef}
        />
      ) : null}
      {showProfile ? (
        <GroupChatInfoModal
          group={group}
          avatarColor={groupAvatarColor}
          lang={lang}
          messages={messages}
          selfId={selfId}
          restoreMembers={restoreMembersRef.current}
          restored={restoredInfoRef.current}
          closing={profileClosing}
          closeMenuRef={closeProfileMenuRef}
          closeMembersRef={closeMembersSheetRef}
          closeManageRef={closeManageSheetRef}
          onMenuOpenChange={setProfileMenuOpen}
          onMembersOpenChange={setMembersSheetOpen}
          onManageOpenChange={setManageSheetOpen}
          onGroupChange={(row) => {
            if (row?.id) setGroup(row);
          }}
          onDeleted={() => leaveHiddenGroup()}
          onClose={closeProfile}
          onOpenPhoto={(messageId, index, origin, url, shots) => {
            const list = Array.isArray(shots) ? shots.filter((shot) => shot?.url) : [];
            if (list.length) {
              const at = list.findIndex((shot) => sameId(shot.messageId, messageId) && Number(shot.photoIndex) === Number(index));
              const start = at >= 0 ? at : 0;
              const shot = list[start];
              setPhotoView({
                id: shot.messageId,
                index: start,
                photos: list.map((item) => item.url),
                gallery: list,
                mine: shot.mine === true,
                sentAt: shot.sentAt || '',
                origin: {
                  ...(origin || {}),
                  mediaKey: `${shot.messageId}:${shot.photoIndex}`,
                  mediaIndex: start,
                  mediaKeys: list.map((item) => `${item.messageId}:${item.photoIndex}`),
                },
                remotePhotos: shot.remotePhotos || [],
              });
              return;
            }
            const item = messages.find((row) => sameId(row.id, messageId));
            openPhotoView(item, index, origin, url);
          }}
          onOpenVideo={(item, origin, gallery) => {
            if (item?.variant === 'note') {
              const row = messages.find((message) => sameId(message.id, item.messageId));
              const source = row?.video?.playback || row?.video?.url || item.url;
              const local = String(source || '').startsWith('blob:');
              if (!source || row?.uploading || row?.downloadProgress != null) return;
              if (row && !sameId(row.senderId, profile?.id) && !row.video?.playback && !local) {
                void downloadVideo(row).then((url) => {
                  if (!url) return;
                  const sender = memberOf(row.senderId);
                  const mine = sameId(row.senderId, selfId);
                  setVideoBurst(null);
                  setPlaying({
                    id: row.id,
                    senderId: row.senderId,
                    text: row.text,
                    url,
                    start: Number(row.video?.start || item.start) || 0,
                    duration: Number(row.video?.duration || item.duration) || 0,
                    viewOnce: row.video?.viewOnce === true,
                    mine,
                    senderName: mine ? (profile?.name || '') : (sender.name || ''),
                    senderAvatar: mine ? (profile?.avatar || '') : (sender.avatar || ''),
                  });
                });
                return;
              }
              const sender = memberOf(row?.senderId);
              const mine = item.mine === true || sameId(row?.senderId, selfId);
              setVideoBurst(null);
              setPlaying({
                id: item.messageId,
                senderId: row?.senderId,
                text: row?.text || '',
                url: source,
                start: Number(row?.video?.start || item.start) || 0,
                duration: Number(row?.video?.duration || item.duration) || 0,
                viewOnce: row?.video?.viewOnce === true,
                mine,
                senderName: mine ? (profile?.name || '') : (sender.name || ''),
                senderAvatar: mine ? (profile?.avatar || '') : (sender.avatar || ''),
              });
              return;
            }
            const list = (Array.isArray(gallery) ? gallery : [])
              .filter((row) => row?.variant === 'clip' && (row.url || row.poster));
            if (!list.length) return;
            const at = Math.max(0, list.findIndex((row) => row.id === item.id));
            const shot = list[at] || list[0];
            setClipView({
              id: shot.messageId,
              index: at,
              clips: list.map((row) => ({
                url: row.url,
                poster: row.poster || row.preview || row.url,
                duration: row.duration,
              })),
              gallery: list,
              mine: shot.mine === true,
              sentAt: shot.createdAt || '',
              origin: origin ? {
                ...origin,
                mediaIndex: at,
                mediaKey: shot.id,
                mediaKeys: list.map((row) => row.id),
              } : null,
            });
          }}
          onMenuSelect={(action) => {
            profileActionRef.current = action;
            closeProfile();
          }}
          onExited={() => {
            const memberId = profileMemberRef.current;
            const chatPeer = profileChatRef.current;
            const action = profileActionRef.current;
            profileMemberRef.current = '';
            profileChatRef.current = null;
            profileActionRef.current = '';
            restoredInfoRef.current = false;
            restoreMembersRef.current = false;
            setMembersSheetOpen(false);
            setProfileMenuOpen(false);
            setProfileClosing(false);
            setShowProfile(false);
            if (memberId) navigate(`/user/${encodeURIComponent(memberId)}`);
            else if (chatPeer?.id) {
              prefetchChatThread(chatPeer.id, selfId);
              navigate(`/chats/${encodeURIComponent(chatPeer.id)}`, { state: { peer: chatPeer } });
            } else if (action) applyGroupMenu(action);
          }}
          onOpenMember={(id) => {
            const memberId = String(id || '').trim();
            if (!memberId) return;
            leaveProfileTo({ memberId });
          }}
          onOpenChat={(person) => {
            const id = String(person?.id || '').trim();
            if (!id) return;
            prefetchChatThread(id, selfId);
            leaveProfileTo({
              chat: {
                id,
                name: String(person?.name || '').trim(),
                username: String(person?.username || '').trim(),
                avatar: String(person?.avatar || '').trim(),
              },
            });
          }}
          onVisitMember={(kind, person) => {
            const id = String(person?.id || '').trim();
            if (!id) return;
            if (kind === 'message') {
              prefetchChatThread(id, selfId);
              navigate(`/chats/${encodeURIComponent(id)}`, {
                state: {
                  peer: {
                    id,
                    name: String(person?.name || '').trim(),
                    username: String(person?.username || '').trim(),
                    avatar: String(person?.avatar || '').trim(),
                  },
                },
              });
              return;
            }
            navigate(`/user/${encodeURIComponent(id)}`);
          }}
        />
      ) : null}
      {hold && deleteOpen ? (
        <ChatDeleteMessageModal
          peerName={group?.name}
          lang={lang}
          busy={deleteBusy}
          onClose={() => setDeleteOpen(false)}
          onConfirm={confirmDelete}
        />
      ) : null}
      {groupHideOpen ? (
        <ChatDeleteMessageModal
          lang={lang}
          busy={groupHideBusy}
          hideCheck
          title={lang === 'ru' ? 'Удалить группу' : 'Guruhni o‘chirish'}
          question={lang === 'ru'
            ? 'Вы действительно хотите удалить эту группу?'
            : 'Chindan ham bu guruhni o‘chirishga aminmisiz?'}
          cancelLabel={lang === 'ru' ? 'Нет' : 'Yo‘q'}
          onClose={() => {
            if (groupHideBusy) return;
            releaseGroupHide();
            setGroupHideOpen(false);
          }}
          onConfirm={confirmHideGroup}
        />
      ) : null}
      {blockedNotice ? (
        <GroupChatBlockedNoticeModal
          lang={lang}
          onClose={() => setBlockedNotice(false)}
        />
      ) : null}
      {reactsId ? (
        <GroupChatReactionsModal
          reactions={(messages.find((row) => sameId(row.id, reactsId)) || {}).reactions || []}
          members={threadMembers}
          selfId={selfId}
          selfName={profile?.name || ''}
          selfAvatar={profile?.avatar || ''}
          lang={lang}
          onClose={() => setReactsId('')}
        />
      ) : null}
    </section>
  );
};

export default GroupChatRoom;
