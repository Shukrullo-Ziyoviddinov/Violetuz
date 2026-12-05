import React, { useState, useEffect, useRef, useImperativeHandle, forwardRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import ScrollTouch from '../ScrollTouch/ScrollTouch';
import * as shortsCommentsApi from '../../api/shortsCommentsApi';
import { COMMENT_REPLIES_PAGE_SIZE } from '../../api/commentsApi';
import { useAuth } from '../../context/AuthContext';
import { requestOpenAuthModal } from '../../authModalBridge';
import { formatActionCount, formatCommentTimeAgo } from '../../utils/utils';
import { sortCommentListByLikes, formatReplyMention } from '../../algo/commentLikeSortAlgo';
import {
  isCommentsSheetViewport,
  useCommentsSheetViewport,
} from '../../hooks/useCommentsSheetViewport';
import { useModalHardwareBack } from '../../useModalHardwareBack';
import './ShortsComments.css';

const migrateShortsComment = (c) => ({
  ...c,
  likes: c.likes ?? 0,
  replyCount: Number(c.replyCount) || 0,
  replies: Array.isArray(c.replies) ? c.replies.map(migrateShortsComment) : [],
});

const resolveCommentAvatar = (comment, profile) => {
  if (
    profile?.id != null &&
    comment?.authorId != null &&
    String(comment.authorId) === String(profile.id)
  ) {
    return profile.avatar || '';
  }
  return comment?.authorAvatar || '';
};

const collectLikedIds = (list, acc = new Set()) => {
  if (!Array.isArray(list)) return acc;
  for (const c of list) {
    if (c?.likedByMe) acc.add(String(c.id));
    if (c?.replies?.length) collectLikedIds(c.replies, acc);
  }
  return acc;
};

const updateLikesInTree = (list, commentId, likes, likedByMe) =>
  list.map((c) => {
    if (String(c.id) === String(commentId)) {
      return { ...c, likes, likedByMe };
    }
    if (c.replies?.length) {
      return {
        ...c,
        replies: updateLikesInTree(c.replies, commentId, likes, likedByMe),
      };
    }
    return c;
  });

const toggleLikeOptimisticInTree = (list, commentId, nextLiked) =>
  list.map((c) => {
    if (String(c.id) === String(commentId)) {
      const likes = Math.max(0, (Number(c.likes) || 0) + (nextLiked ? 1 : -1));
      return { ...c, likes, likedByMe: nextLiked };
    }
    if (c.replies?.length) {
      return {
        ...c,
        replies: toggleLikeOptimisticInTree(c.replies, commentId, nextLiked),
      };
    }
    return c;
  });

const remainingRepliesOf = (c) =>
  Math.max(0, (Number(c.replyCount) || 0) - (Array.isArray(c.replies) ? c.replies.length : 0));

const getThreadRootId = (comment) => {
  if (!comment) return null;
  if (comment.threadRootId) return String(comment.threadRootId);
  if (!comment.parentId) return String(comment.id);
  return String(comment.parentId);
};

const PREVIEW_LIMIT = 4;

const countTotalShortsComments = (comments) =>
  comments.reduce((sum, c) => sum + 1 + (Number(c.replyCount) || 0), 0);

const getDisplayedShortsComments = (comments) => comments.slice(0, PREVIEW_LIMIT);

const EMOJI_LIST = [
  '👍', '❤️', '😂', '😮', '😢', '😡', '🔥', '👏',
  '😍', '😎', '🤔', '😊', '🎉', '💪', '😋', '🙏',
  '✨', '😘', '😱', '👀', '😇', '😈', '🥰', '🤩',
  '💯', '🌟', '💕', '😤', '🤣', '😭', '🥺', '👋',
];

const VL_EMOJI_IMG = '/img/photo_2026-02-16_20-30-31_preview_rev_1.png';

const ShortsComments = forwardRef(({ shortsId, targetType, onCountChange, onCommentPosted, compact }, ref) => {
  const { i18n } = useTranslation();
  const { profile, isLoggedIn } = useAuth();
  const [shortsComments, setShortsComments] = useState([]);
  const [likedShortsIds, setLikedShortsIds] = useState(() => new Set());
  const [showShortsCommentsModal, setShowShortsCommentsModal] = useState(false);
  const [shortsModalOpen, setShortsModalOpen] = useState(false);
  const [shortsInputValue, setShortsInputValue] = useState('');
  const [replyingToShorts, setReplyingToShorts] = useState(null);
  const [dragY, setDragY] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [loadingRepliesIds, setLoadingRepliesIds] = useState(() => new Set());
  const startYRef = useRef(0);
  const dragYRef = useRef(0);
  const shortsCommentsListRef = useRef(null);
  const modalInputRef = useRef(null);
  const modalClosingRef = useRef(false);
  const likeBusyRef = useRef(new Set());
  const [isDraggingModal, setIsDraggingModal] = useState(false);
  const [isDismissingModal, setIsDismissingModal] = useState(false);

  const { sheetTop, sheetBottom, keyboardOpen, onModalInputFocus, onModalInputBlur, canCloseFromOverlay } =
    useCommentsSheetViewport(showShortsCommentsModal, '.shorts-comments-modal-body');

  const requireAuth = useCallback(() => {
    if (isLoggedIn) return true;
    requestOpenAuthModal('register');
    return false;
  }, [isLoggedIn]);

  const reloadComments = useCallback(async () => {
    if (shortsId == null) {
      setShortsComments([]);
      setLikedShortsIds(new Set());
      return;
    }
    try {
      const raw = await shortsCommentsApi.getComments(shortsId, targetType);
      const tree = sortCommentListByLikes(raw.map(migrateShortsComment));
      setShortsComments(tree);
      setLikedShortsIds(collectLikedIds(tree));
    } catch {
      /* listni o‘chirmaymiz */
    }
  }, [shortsId, targetType]);

  useEffect(() => {
    setReplyingToShorts(null);
    setShortsInputValue('');
    modalClosingRef.current = false;
    setShortsModalOpen(false);
    setShowShortsCommentsModal(false);
    dragYRef.current = 0;
    setDragY(0);
    setIsDraggingModal(false);
    setIsDismissingModal(false);
    setSubmitError('');
    reloadComments();
  }, [shortsId, targetType, reloadComments]);

  useEffect(() => {
    const sid = shortsCommentsApi.toShortsKey(shortsId);
    const onRemote = (e) => {
      if (e.detail?.shortsId !== sid) return;
      if (e.detail?.skipReload) return;
      reloadComments();
    };
    window.addEventListener(shortsCommentsApi.SHORTS_COMMENTS_CHANGED_EVENT, onRemote);
    return () =>
      window.removeEventListener(shortsCommentsApi.SHORTS_COMMENTS_CHANGED_EVENT, onRemote);
  }, [shortsId, reloadComments]);

  useEffect(() => {
    if (!showShortsCommentsModal) return undefined;
    if (isCommentsSheetViewport()) return undefined;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, [showShortsCommentsModal]);

  useEffect(() => {
    if (!showShortsCommentsModal) return undefined;
    modalClosingRef.current = false;
    const id = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setShortsModalOpen(true));
    });
    return () => window.cancelAnimationFrame(id);
  }, [showShortsCommentsModal]);

  useEffect(() => {
    if (!showShortsCommentsModal || !modalClosingRef.current) return undefined;
    if (shortsModalOpen && !isDismissingModal) return undefined;
    const t = window.setTimeout(() => {
      modalClosingRef.current = false;
      setShowShortsCommentsModal(false);
      setShortsModalOpen(false);
      dragYRef.current = 0;
      setDragY(0);
      setIsDraggingModal(false);
      setIsDismissingModal(false);
    }, 500);
    return () => window.clearTimeout(t);
  }, [showShortsCommentsModal, shortsModalOpen, isDismissingModal]);

  useEffect(() => {
    if (!showShortsCommentsModal || !shortsModalOpen) return;
    if (isCommentsSheetViewport()) return;
    modalInputRef.current?.focus({ preventScroll: true });
  }, [showShortsCommentsModal, shortsModalOpen]);

  const handleToggleLike = async (commentId) => {
    if (!requireAuth()) return;
    const id = String(commentId);
    if (likeBusyRef.current.has(id)) return;
    likeBusyRef.current.add(id);

    const wasLiked = likedShortsIds.has(id);
    const nextLiked = !wasLiked;
    setShortsComments((prev) =>
      sortCommentListByLikes(toggleLikeOptimisticInTree(prev, id, nextLiked))
    );
    setLikedShortsIds((prev) => {
      const next = new Set(prev);
      if (nextLiked) next.add(id);
      else next.delete(id);
      return next;
    });

    try {
      const data = await shortsCommentsApi.toggleShortsCommentLikeRequest(id);
      const likes = data?.likes ?? 0;
      const liked = Boolean(data?.liked);
      setShortsComments((prev) =>
        sortCommentListByLikes(updateLikesInTree(prev, id, likes, liked))
      );
      setLikedShortsIds((prev) => {
        const next = new Set(prev);
        if (liked) next.add(id);
        else next.delete(id);
        return next;
      });
      shortsCommentsApi.dispatchShortsCommentsChanged(shortsId, { skipReload: true });
    } catch {
      setShortsComments((prev) =>
        sortCommentListByLikes(toggleLikeOptimisticInTree(prev, id, wasLiked))
      );
      setLikedShortsIds((prev) => {
        const next = new Set(prev);
        if (wasLiked) next.add(id);
        else next.delete(id);
        return next;
      });
    } finally {
      likeBusyRef.current.delete(id);
    }
  };

  const handleSubmitShortsComment = async (e) => {
    e?.preventDefault();
    const text = shortsInputValue.trim();
    if (!text || submitting) return;
    if (!requireAuth()) return;

    setSubmitting(true);
    setSubmitError('');
    try {
      const data = await shortsCommentsApi.createShortsCommentRequest({
        shortsId,
        text,
        parentId: replyingToShorts ? replyingToShorts.id : null,
        targetTypeHint: targetType,
      });
      const item = data?.item ? migrateShortsComment(data.item) : null;
      if (item) {
        if (replyingToShorts) {
          const rootId = getThreadRootId(replyingToShorts);
          const loaded =
            shortsComments.find((c) => String(c.id) === String(rootId))?.replies?.length || 0;
          if (loaded > 0) {
            const page = await shortsCommentsApi.fetchShortsCommentReplies(rootId, {
              skip: 0,
              limit: loaded,
            });
            setShortsComments((prev) =>
              sortCommentListByLikes(
                prev.map((c) =>
                  String(c.id) === String(rootId)
                    ? {
                        ...c,
                        replies: (page.replies || []).map(migrateShortsComment),
                        replyCount: page.replyCount ?? (Number(c.replyCount) || 0) + 1,
                      }
                    : c
                )
              )
            );
          } else {
            setShortsComments((prev) =>
              sortCommentListByLikes(
                prev.map((c) =>
                  String(c.id) === String(rootId)
                    ? { ...c, replyCount: (Number(c.replyCount) || 0) + 1 }
                    : c
                )
              )
            );
          }
          setReplyingToShorts(null);
        } else {
          setShortsComments((prev) => sortCommentListByLikes([item, ...prev]));
        }
      } else {
        await reloadComments();
      }
      setShortsInputValue('');
      shortsCommentsApi.dispatchShortsCommentsChanged(shortsId, { skipReload: true });
      onCommentPosted?.();
    } catch (err) {
      setSubmitError(
        err?.message ||
          (i18n.language === 'uz'
            ? 'Komment yuborilmadi. Qayta urinib ko‘ring.'
            : 'Не удалось отправить комментарий.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleReplyShortsClick = (comment) => {
    if (!requireAuth()) return;
    setReplyingToShorts(comment);
  };

  const handleEmojiShortsClick = (emoji) => {
    setShortsInputValue((prev) => prev + emoji);
  };

  const handleImageEmojiShortsClick = () => {
    setShortsInputValue((prev) => prev + ' VL');
  };

  const openShortsModal = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    modalClosingRef.current = false;
    dragYRef.current = 0;
    setDragY(0);
    setIsDraggingModal(false);
    setIsDismissingModal(false);
    if (showShortsCommentsModal) {
      setShortsModalOpen(true);
      return;
    }
    setShortsModalOpen(false);
    setShowShortsCommentsModal(true);
  }, [showShortsCommentsModal]);

  const beginCloseShortsModal = useCallback(() => {
    if (!showShortsCommentsModal || modalClosingRef.current) return;
    modalClosingRef.current = true;
    setIsDraggingModal(false);
    setIsDismissingModal(true);
    setShortsModalOpen(false);
  }, [showShortsCommentsModal]);

  const { releaseHistory: releaseShortsCommentsHistory } = useModalHardwareBack({
    historyKey: 'violetShortsComments',
    isOpen: showShortsCommentsModal && !isDismissingModal,
    onCloseFromHardware: beginCloseShortsModal,
  });

  const closeShortsModal = useCallback(() => {
    if (!showShortsCommentsModal || modalClosingRef.current) return;
    releaseShortsCommentsHistory();
    beginCloseShortsModal();
  }, [showShortsCommentsModal, releaseShortsCommentsHistory, beginCloseShortsModal]);

  const finishCloseShortsModal = () => {
    if (!modalClosingRef.current) return;
    modalClosingRef.current = false;
    setShowShortsCommentsModal(false);
    setShortsModalOpen(false);
    dragYRef.current = 0;
    setDragY(0);
    setIsDraggingModal(false);
    setIsDismissingModal(false);
  };

  const handleModalTransitionEnd = (e) => {
    if (e.target !== e.currentTarget) return;
    if (e.propertyName !== 'transform' && e.propertyName !== 'opacity') return;
    finishCloseShortsModal();
  };

  const handleShortsInputClick = () => {
    openShortsModal();
  };

  const handleLoadMoreShortsReplies = async (rootComment, isPreview = false) => {
    if (isPreview) {
      openShortsModal();
      return;
    }
    const rootId = String(rootComment.id);
    if (loadingRepliesIds.has(rootId)) return;
    if (remainingRepliesOf(rootComment) <= 0) return;
    const skip = Array.isArray(rootComment.replies) ? rootComment.replies.length : 0;
    setLoadingRepliesIds((prev) => {
      const next = new Set(prev);
      next.add(rootId);
      return next;
    });
    try {
      const data = await shortsCommentsApi.fetchShortsCommentReplies(rootId, {
        skip,
        limit: COMMENT_REPLIES_PAGE_SIZE,
      });
      const page = (data.replies || []).map(migrateShortsComment);
      setShortsComments((prev) =>
        sortCommentListByLikes(
          prev.map((c) => {
            if (String(c.id) !== rootId) return c;
            const seen = new Set((c.replies || []).map((r) => String(r.id)));
            const appended = page.filter((r) => !seen.has(String(r.id)));
            return {
              ...c,
              replies: [...(c.replies || []), ...appended],
              replyCount: data.replyCount ?? c.replyCount,
            };
          })
        )
      );
      setLikedShortsIds((prev) => {
        const next = new Set(prev);
        page.forEach((r) => {
          if (r.likedByMe) next.add(String(r.id));
        });
        return next;
      });
    } catch {
      /* tugma qayta bosilishi mumkin */
    } finally {
      setLoadingRepliesIds((prev) => {
        const next = new Set(prev);
        next.delete(rootId);
        return next;
      });
    }
  };

  const handleTouchStart = (e) => {
    if (modalClosingRef.current) return;
    startYRef.current = e.touches[0].clientY;
    dragYRef.current = 0;
    setIsDraggingModal(true);
  };

  const handleTouchMove = (e) => {
    if (window.innerWidth > 768 || modalClosingRef.current) return;
    const diff = Math.max(0, e.touches[0].clientY - startYRef.current);
    dragYRef.current = diff;
    setDragY(diff);
  };

  const handleTouchEnd = () => {
    if (window.innerWidth > 768 || modalClosingRef.current) return;
    const y = dragYRef.current;
    setIsDraggingModal(false);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        if (y > 80) {
          closeShortsModal();
          const dismissY = Math.max(window.innerHeight, y + 24);
          dragYRef.current = dismissY;
          setDragY(dismissY);
        } else {
          dragYRef.current = 0;
          setDragY(0);
        }
      });
    });
  };

  const displayedShortsComments = getDisplayedShortsComments(shortsComments);
  const totalShortsCount = countTotalShortsComments(shortsComments);
  const hasMoreShorts = totalShortsCount > PREVIEW_LIMIT;

  useImperativeHandle(
    ref,
    () => ({
      openShortsModal,
    }),
    [openShortsModal]
  );

  useEffect(() => {
    onCountChange?.(totalShortsCount);
  }, [totalShortsCount, onCountChange]);

  const moreShortsBtnText =
    i18n.language === 'uz'
      ? `Ko'proq (${totalShortsCount})`
      : `Ещё (${totalShortsCount})`;

  const renderShortsComment = (c, isReply = false, isPreview = false) => {
    const mention = formatReplyMention(c.replyTo);
    const loadedReplies = !isReply && Array.isArray(c.replies) ? c.replies : [];
    const remaining = !isReply ? remainingRepliesOf(c) : 0;
    const repliesLoading = !isReply && loadingRepliesIds.has(String(c.id));
    const avatarSrc = resolveCommentAvatar(c, profile);
    return (
    <div
      key={c.id}
      className={`shorts-comment-item ${isReply ? 'shorts-comment-reply' : ''} ${
        !isPreview ? 'shorts-comment-item-modal' : ''
      }`}
    >
      <div className="shorts-comment-main">
        <div className="shorts-comment-avatar">
          {avatarSrc ? (
            <img src={avatarSrc} alt="" className="profile-avatar-img" />
          ) : (
            <div className="shorts-comment-avatar-placeholder">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
            </div>
          )}
        </div>
        <div className="shorts-comment-body">
          <div className="shorts-comment-meta">
            <span className="shorts-comment-author">{c.authorName}</span>
            {c.createdAt ? (
              <span className="shorts-comment-time">
                {formatCommentTimeAgo(c.createdAt, i18n.language)}
              </span>
            ) : null}
          </div>
          <p className="shorts-comment-text">
            {mention ? (
              <span className="shorts-comment-mention">{mention} </span>
            ) : null}
            {c.text}
          </p>
          <div className="shorts-comment-tag-row">
            <button
              type="button"
              className="shorts-comment-reply-btn"
              onClick={(e) => {
                e.stopPropagation();
                handleReplyShortsClick(c);
                if (isPreview) handleShortsInputClick();
              }}
              aria-label="Javob"
            >
              {i18n.language === 'uz' ? 'Javob' : 'Ответить'}
            </button>
          </div>
        </div>
        <div
          className={`shorts-comment-like-wrap ${likedShortsIds.has(String(c.id)) ? 'active' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            handleToggleLike(String(c.id));
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(ev) => ev.key === 'Enter' && handleToggleLike(String(c.id))}
          aria-label="Like"
        >
          <button type="button" className="shorts-comment-like-btn">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill={likedShortsIds.has(String(c.id)) ? 'currentColor' : 'none'}
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
            </svg>
          </button>
          {(c.likes || 0) > 0 && (
            <span className="shorts-comment-like-count">{formatActionCount(c.likes)}</span>
          )}
        </div>
      </div>
      {loadedReplies.length > 0 && (
        <div className="shorts-comment-replies">
          {loadedReplies.map((r) => renderShortsComment(r, true, isPreview))}
        </div>
      )}
      {remaining > 0 && (
        <button
          type="button"
          className="shorts-comment-more-replies"
          disabled={repliesLoading}
          onClick={(e) => {
            e.stopPropagation();
            handleLoadMoreShortsReplies(c, isPreview);
          }}
        >
          {repliesLoading
            ? i18n.language === 'uz'
              ? 'Javoblar yuklanmoqda...'
              : 'Загрузка ответов...'
            : i18n.language === 'uz'
              ? `Ko'proq javoblar (${remaining})`
              : `Ещё ответы (${remaining})`}
        </button>
      )}
    </div>
    );
  };

  return (
    <>
      {!compact && (
        <div className="shorts-comments">
          <h3 className="shorts-comments-title">
            {i18n.language === 'uz' ? 'Izohlar' : 'Комментарии'}
          </h3>

          <div
            className="shorts-comments-input-wrap"
            onClick={handleShortsInputClick}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && handleShortsInputClick()}
          >
            <input
              type="text"
              className="shorts-comments-input"
              placeholder={i18n.language === 'uz' ? 'Izoh yozing...' : 'Написать комментарий...'}
              value={shortsInputValue}
              onChange={(e) => setShortsInputValue(e.target.value)}
              onClick={(e) => {
                e.stopPropagation();
                handleShortsInputClick();
              }}
              onFocus={(e) => {
                e.target.blur();
                handleShortsInputClick();
              }}
              readOnly
              inputMode="none"
              tabIndex={-1}
            />
            <button
              type="button"
              className="shorts-comments-send-btn"
              onClick={(e) => {
                e.stopPropagation();
                handleShortsInputClick();
              }}
              aria-label="Yuborish"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
            </button>
          </div>

          <div className="shorts-comments-list">
            {displayedShortsComments.length === 0 ? (
              <p className="shorts-comments-empty">
                {i18n.language === 'uz' ? "Komment bo'sh" : 'Комментариев нет'}
              </p>
            ) : (
              displayedShortsComments.map((c) => renderShortsComment(c, false, true))
            )}
          </div>

          {hasMoreShorts && (
            <button
              type="button"
              className="shorts-comments-more-btn"
              onClick={openShortsModal}
            >
              {moreShortsBtnText}
            </button>
          )}
        </div>
      )}

      {showShortsCommentsModal &&
        createPortal(
          <>
            <div
              className={`shorts-comments-modal-overlay${
                shortsModalOpen && !isDismissingModal ? ' is-open' : ''
              }`}
              onClick={() => {
                if (!canCloseFromOverlay()) return;
                closeShortsModal();
              }}
            />
            <div
              className={`shorts-comments-modal${shortsModalOpen ? ' is-open' : ''}${
                isDraggingModal ? ' shorts-comments-modal-dragging' : ''
              }${keyboardOpen ? ' shorts-comments-modal--keyboard' : ''}`}
              style={{
                '--drag-y': `${dragY}px`,
                '--sheet-top': `${sheetTop}px`,
                '--sheet-bottom': `${sheetBottom}px`,
              }}
              onClick={(e) => e.stopPropagation()}
              onTransitionEnd={handleModalTransitionEnd}
            >
              <div
                className="shorts-comments-modal-header-wrap"
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
              >
                <div className="shorts-comments-modal-drag-handle" />
              </div>

              <div className="shorts-comments-modal-body" ref={shortsCommentsListRef}>
                {shortsComments.length === 0 ? (
                  <p className="shorts-comments-modal-empty">
                    {i18n.language === 'uz' ? "Komment bo'sh" : 'Комментариев нет'}
                  </p>
                ) : (
                  shortsComments.map((c) => renderShortsComment(c, false, false))
                )}
              </div>

              <div className="shorts-comments-modal-footer">
                {replyingToShorts && (
                  <div className="shorts-comments-replying-bar">
                    <span>
                      {i18n.language === 'uz' ? 'Javob:' : 'Ответ:'} {replyingToShorts.authorName}
                    </span>
                    <button
                      type="button"
                      className="shorts-comments-reply-cancel"
                      onClick={() => setReplyingToShorts(null)}
                      aria-label="Bekor qilish"
                    >
                      ×
                    </button>
                  </div>
                )}
                <ScrollTouch className="shorts-comments-modal-emoji-row">
                  <button
                    type="button"
                    className="shorts-comments-emoji-btn shorts-comments-emoji-btn-img"
                    onClick={handleImageEmojiShortsClick}
                    aria-label="VL"
                  >
                    <img src={VL_EMOJI_IMG} alt="VL" />
                  </button>
                  {EMOJI_LIST.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      className="shorts-comments-emoji-btn"
                      onClick={() => handleEmojiShortsClick(emoji)}
                    >
                      {emoji}
                    </button>
                  ))}
                </ScrollTouch>
                <form className="shorts-comments-modal-input-wrap" onSubmit={handleSubmitShortsComment}>
                  <div className="shorts-comments-modal-avatar">
                    {profile?.avatar ? (
                      <img src={profile.avatar} alt="" className="profile-avatar-img" />
                    ) : (
                      <div className="shorts-comment-avatar-placeholder">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                          <circle cx="12" cy="7" r="4" />
                        </svg>
                      </div>
                    )}
                  </div>
                  <input
                    ref={modalInputRef}
                    type="text"
                    className="shorts-comments-modal-input"
                    placeholder={
                      replyingToShorts
                        ? i18n.language === 'uz'
                          ? `${replyingToShorts.authorName} ga javob...`
                          : `Ответ ${replyingToShorts.authorName}...`
                        : i18n.language === 'uz'
                          ? 'Izoh yozing...'
                          : 'Написать комментарий...'
                    }
                    value={shortsInputValue}
                    onChange={(e) => setShortsInputValue(e.target.value)}
                    onFocus={(e) => {
                      onModalInputFocus();
                      try {
                        e.target.focus({ preventScroll: true });
                      } catch {
                        /* ignore */
                      }
                    }}
                    onBlur={() => {
                      onModalInputBlur();
                    }}
                  />
                  <button
                    type="submit"
                    className={`shorts-comments-modal-send-btn${
                      submitting ? ' is-loading' : ''
                    }`}
                    aria-label="Yuborish"
                    disabled={submitting}
                    aria-busy={submitting || undefined}
                  >
                    {submitting ? (
                      <span className="shorts-comments-modal-send-loader" aria-hidden />
                    ) : (
                      <svg
                        width="22"
                        height="22"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <line x1="22" y1="2" x2="11" y2="13" />
                        <polygon points="22 2 15 22 11 13 2 9 22 2" />
                      </svg>
                    )}
                  </button>
                </form>
                {submitError ? (
                  <p className="shorts-comments-modal-submit-error">{submitError}</p>
                ) : null}
              </div>
            </div>
          </>,
          document.body
        )}
    </>
  );
});

ShortsComments.displayName = 'ShortsComments';

export default ShortsComments;
