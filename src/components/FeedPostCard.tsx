import React, { useEffect, useRef, useState } from 'react';
import {
  Heart,
  MessageCircle,
  Share2,
  Send,
  Loader2,
  AlertCircle,
  Film,
  ImageOff,
  Flag,
  X,
  CheckCircle2,
  Volume2,
  VolumeX,
  Pencil,
  Trash2,
  Check,
} from 'lucide-react';
import {
  CommentRecord,
  FeedItem,
  ProfileRecord,
  getTextPostClass,
  sanitizeUserError,
} from '../lib/supabase.ts';
import {
  REACTION_EMOJIS,
  REACTION_LABELS,
  ReactionCounts,
  ReactionEmoji,
  formatRelativeTime,
} from '../lib/engagement.ts';
import { useBasicMode } from '../lib/basicMode.tsx';
import { registerFeedVideo } from '../lib/feedVideoManager.ts';
import { Avatar } from './Avatar.tsx';

const REPORT_REASONS = [
  'Spam or misleading',
  'Harassment or hate speech',
  'Inappropriate content',
  'Violence or dangerous content',
];

interface FeedPostCardProps {
  item: FeedItem;
  creator?: ProfileRecord;
  currentUser: ProfileRecord;
  isAdmin?: boolean;
  profilesByUsername: Record<string, ProfileRecord>;
  comments: CommentRecord[];
  reacts: ReactionCounts;
  myReact: ReactionEmoji | null;
  onTapReact: () => void;
  onSelectReaction: (emoji: ReactionEmoji) => void;
  onAddComment: (text: string) => Promise<void>;
  onEditComment?: (comment: CommentRecord, nextText: string) => Promise<void>;
  onDeleteComment?: (comment: CommentRecord) => Promise<void>;
  onReportPost?: (reason: string, details?: string) => Promise<void>;
  onShare: () => void;
  onViewUserProfile?: (username: string, profile?: ProfileRecord) => void;
}

export const FeedPostCard: React.FC<FeedPostCardProps> = ({
  item,
  creator,
  currentUser,
  isAdmin = false,
  profilesByUsername,
  comments,
  reacts,
  myReact,
  onTapReact,
  onSelectReaction,
  onAddComment,
  onEditComment,
  onDeleteComment,
  onReportPost,
  onShare,
  onViewUserProfile,
}) => {
  const { basicMode } = useBasicMode();
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [visibleCommentLimit, setVisibleCommentLimit] = useState(2);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [commentError, setCommentError] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [confirmDeleteCommentId, setConfirmDeleteCommentId] = useState<string | null>(null);
  const [commentActionBusy, setCommentActionBusy] = useState(false);
  const commentInputRef = useRef<HTMLInputElement | null>(null);
  const [mediaError, setMediaError] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const videoContainerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [pickerOpen, setPickerOpen] = useState(false);
  const pressTimerRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);
  const reactionWrapRef = useRef<HTMLDivElement | null>(null);

  const [reportOpen, setReportOpen] = useState(false);
  const [selectedReason, setSelectedReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [reporting, setReporting] = useState(false);
  const [reportError, setReportError] = useState('');
  const [reportedDone, setReportedDone] = useState(false);

  useEffect(() => {
    setMediaError(false);
  }, [item.mediaUrl]);

  useEffect(() => {
    if (
      item.type !== 'video' ||
      basicMode ||
      !item.mediaUrl ||
      mediaError ||
      !videoContainerRef.current ||
      !videoRef.current
    ) {
      return;
    }
    return registerFeedVideo(videoContainerRef.current, videoRef.current);
  }, [item.type, item.mediaUrl, basicMode, mediaError]);

  const handleToggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !video.muted;
    video.muted = nextMuted;
    setIsMuted(nextMuted);
  };

  useEffect(() => {
    return () => {
      if (pressTimerRef.current !== null) {
        window.clearTimeout(pressTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!pickerOpen) return;
    const handleOutsidePointer = (e: PointerEvent) => {
      if (
        reactionWrapRef.current &&
        !reactionWrapRef.current.contains(e.target as Node)
      ) {
        setPickerOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPickerOpen(false);
    };
    document.addEventListener('pointerdown', handleOutsidePointer);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointer);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [pickerOpen]);

  const clearPressTimer = () => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  };

  const handleReactPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    clearPressTimer();
    longPressedRef.current = false;
    pressTimerRef.current = window.setTimeout(() => {
      longPressedRef.current = true;
      setPickerOpen(true);
    }, 500);
  };

  const handleReactPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    clearPressTimer();
    if (longPressedRef.current) {
      longPressedRef.current = false;
      return;
    }
    if (pickerOpen) {
      setPickerOpen(false);
      return;
    }
    onTapReact();
  };

  const handleReactPointerCancel = () => {
    clearPressTimer();
    longPressedRef.current = false;
  };

  const handlePickReaction = (emoji: ReactionEmoji) => {
    clearPressTimer();
    longPressedRef.current = false;
    setPickerOpen(false);
    onSelectReaction(emoji);
  };

  const activeReacts = REACTION_EMOJIS.filter((e) => (reacts[e] ?? 0) > 0);
  const totalReactCount = activeReacts.reduce(
    (sum, e) => sum + (reacts[e] ?? 0),
    0
  );

  const typeLabel =
    item.type === 'video' ? 'Video' : item.type === 'photo' ? 'Photo' : 'Post';

  const displayName = creator?.full_name || item.authorName || item.username;
  const visibleComments = comments.slice(-visibleCommentLimit);
  const hasMoreComments = comments.length > visibleCommentLimit;

  const handleToggleComments = () => {
    setCommentsOpen((prev) => {
      const next = !prev;
      if (!next) {
        setVisibleCommentLimit(2);
        setEditingCommentId(null);
        setConfirmDeleteCommentId(null);
      } else {
        setVisibleCommentLimit(2);
        window.setTimeout(() => {
          commentInputRef.current?.focus();
        }, 40);
      }
      return next;
    });
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !currentUser.id?.trim()) {
      setCommentError('Please login to comment');
      return;
    }

    const trimmed = commentText.trim();
    if (!trimmed || submittingComment) return;

    setCommentError('');
    setSubmittingComment(true);
    try {
      await onAddComment(trimmed);
      setCommentText('');
      setCommentsOpen(true);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      setCommentError(rawMsg || 'Could not post comment right now.');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleSaveCommentEdit = async (comment: CommentRecord) => {
    if (!onEditComment || commentActionBusy) return;
    const trimmed = editingCommentText.trim();
    if (!trimmed) {
      setCommentError('Comment cannot be empty.');
      return;
    }
    setCommentError('');
    setCommentActionBusy(true);
    try {
      await onEditComment(comment, trimmed);
      setEditingCommentId(null);
      setEditingCommentText('');
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      setCommentError(rawMsg || 'Could not update comment.');
    } finally {
      setCommentActionBusy(false);
    }
  };

  const handleConfirmDeleteComment = async (comment: CommentRecord) => {
    if (!onDeleteComment || commentActionBusy) return;
    setCommentError('');
    setCommentActionBusy(true);
    try {
      await onDeleteComment(comment);
      setConfirmDeleteCommentId(null);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      setCommentError(rawMsg || 'Could not delete comment.');
    } finally {
      setCommentActionBusy(false);
    }
  };

  const handleSubmitReport = async () => {
    if (!onReportPost || reporting) return;
    setReportError('');
    setReporting(true);
    try {
      await onReportPost(selectedReason, reportDetails);
      setReportedDone(true);
      window.setTimeout(() => {
        setReportOpen(false);
      }, 1100);
    } catch (err) {
      setReportError(
        sanitizeUserError(
          err,
          Boolean(isAdmin),
          'Could not submit report right now.'
        )
      );
    } finally {
      setReporting(false);
    }
  };

  return (
    <article
      id={`feed-item-${item.postId}`}
      className="bg-[#141417] sm:rounded-2xl border-y sm:border border-white/10 overflow-visible"
    >
      {/* Header */}
      <header className="flex items-center gap-3 px-4 py-3">
        <button
          type="button"
          onClick={() => onViewUserProfile?.(item.username, creator)}
          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
        >
          <Avatar
            src={creator?.avatar_url}
            name={displayName}
            sizeClass="w-10 h-10"
            textClass="text-sm"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-white truncate group-hover:underline">
              {displayName}
            </p>
            <div className="flex items-center gap-1.5 text-xs text-zinc-400 truncate">
              <span className="truncate">@{item.username}</span>
              <span aria-hidden="true">·</span>
              <span className="whitespace-nowrap">
                {formatRelativeTime(item.createdAt)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="whitespace-nowrap">{typeLabel}</span>
            </div>
          </div>
        </button>
        {onReportPost &&
          item.username.toLowerCase() !== currentUser.username.toLowerCase() && (
            <button
              type="button"
              onClick={() => {
                setReportError('');
                setReportDetails('');
                setReportedDone(false);
                setReportOpen(true);
              }}
              aria-label="Report post"
              title="Report post"
              className="w-9 h-9 rounded-full hover:bg-white/10 text-zinc-500 hover:text-zinc-200 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
            >
              <Flag className="w-4 h-4" />
            </button>
          )}
      </header>

      {/* Inline Report Modal */}
      {reportOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Report post"
          onClick={() => !reporting && setReportOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-[#141417] border border-white/10 p-5 text-white flex flex-col gap-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Report Post</h3>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                disabled={reporting}
                aria-label="Close"
                className="w-9 h-9 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {reportedDone ? (
              <div className="py-6 flex flex-col items-center gap-2 text-center">
                <CheckCircle2 className="w-8 h-8 text-emerald-400" />
                <p className="text-sm font-semibold text-white">
                  Report saved, we will review
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-2">
                  {REPORT_REASONS.map((reason) => {
                    const active = selectedReason === reason;
                    return (
                      <button
                        key={reason}
                        type="button"
                        onClick={() => setSelectedReason(reason)}
                        className={`w-full min-h-[42px] px-3.5 rounded-xl text-left text-sm font-medium border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#fe2c55]/15 border-[#fe2c55]/50 text-white'
                            : 'bg-zinc-900 border-white/10 text-zinc-300 hover:text-white'
                        }`}
                      >
                        {reason}
                      </button>
                    );
                  })}
                </div>

                <textarea
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  disabled={reporting}
                  rows={2}
                  maxLength={300}
                  placeholder="Additional details (optional)..."
                  aria-label="Additional report details"
                  className="w-full rounded-xl bg-zinc-900 border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#fe2c55] resize-none"
                />

                {reportError && (
                  <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs text-red-200 flex items-start gap-2 break-words">
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <span>{reportError}</span>
                  </div>
                )}

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={reporting}
                    onClick={() => setReportOpen(false)}
                    className="flex-1 min-h-[42px] rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={reporting}
                    onClick={handleSubmitReport}
                    className="flex-1 min-h-[42px] rounded-xl bg-[#fe2c55] hover:bg-[#e11d48] text-sm font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {reporting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Sending...</span>
                      </>
                    ) : (
                      <span>Submit Report</span>
                    )}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Caption above media for photo/video */}
      {item.type !== 'text' && item.caption && (
        <p className="px-4 pb-3 text-sm text-zinc-100 leading-relaxed whitespace-pre-line break-words">
          {item.caption}
        </p>
      )}

      {/* Body (Text-only compressed mode when Basic Mode is ON — zero images/videos loaded) */}
      {basicMode ? (
        item.type === 'text' ? (
          <div className="px-4 pb-3">
            <p className="text-base font-semibold leading-relaxed text-white whitespace-pre-line break-words">
              {item.caption}
            </p>
          </div>
        ) : (
          <div className="mx-4 mb-3 rounded-lg border border-white/10 bg-zinc-900 px-3 py-2 text-xs text-zinc-400">
            [{item.type === 'video' ? 'Video' : 'Photo'} hidden in Basic Mode —
            saves data]
          </div>
        )
      ) : (
        <>
          {item.type === 'video' && (
            <div
              ref={videoContainerRef}
              className="relative w-full min-h-[260px] bg-black flex items-center justify-center max-h-[70dvh] overflow-hidden"
            >
              {item.mediaUrl && !mediaError ? (
                <>
                  <video
                    ref={videoRef}
                    src={item.mediaUrl}
                    controls
                    muted={isMuted}
                    loop
                    playsInline
                    preload="metadata"
                    onVolumeChange={() => {
                      if (videoRef.current) {
                        setIsMuted(videoRef.current.muted);
                      }
                    }}
                    onError={() => setMediaError(true)}
                    className="w-full max-h-[70dvh] bg-black object-contain"
                  />
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    aria-label={isMuted ? 'Unmute video' : 'Mute video'}
                    title={isMuted ? 'Unmute video' : 'Mute video'}
                    className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-black/65 hover:bg-black/85 border border-white/15 text-white flex items-center justify-center cursor-pointer transition-colors backdrop-blur-sm"
                  >
                    {isMuted ? (
                      <VolumeX className="w-4 h-4 text-zinc-200" />
                    ) : (
                      <Volume2 className="w-4 h-4 text-white" />
                    )}
                  </button>
                </>
              ) : (
                <div className="w-full py-16 flex flex-col items-center justify-center gap-2 text-zinc-400 px-4 text-center">
                  <Film className="w-8 h-8" />
                  <p className="text-sm font-medium">
                    Video could not be loaded
                  </p>
                </div>
              )}
            </div>
          )}

          {item.type === 'photo' && (
            <div className="relative w-full bg-black flex items-center justify-center overflow-hidden">
              {item.mediaUrl && !mediaError ? (
                <img
                  src={item.mediaUrl}
                  alt={item.caption || `Photo by ${item.username}`}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  onError={() => setMediaError(true)}
                  className="w-full max-h-[70dvh] object-contain bg-black"
                />
              ) : (
                <div className="w-full py-16 flex flex-col items-center justify-center gap-2 text-zinc-400 px-4 text-center">
                  <ImageOff className="w-8 h-8" />
                  <p className="text-sm font-medium">
                    Image could not be loaded
                  </p>
                </div>
              )}
            </div>
          )}

          {item.type === 'text' && (
            <div
              className={`w-full min-h-[240px] px-7 py-10 flex items-center justify-center text-center ${getTextPostClass(
                item.bgStyle
              )}`}
            >
              <p className="text-2xl sm:text-3xl font-bold leading-snug tracking-tight text-white whitespace-pre-line break-words max-w-lg">
                {item.caption}
              </p>
            </div>
          )}
        </>
      )}

      {/* Reaction Summary Row (only when reactions exist) */}
      {totalReactCount > 0 && (
        <div className="px-4 py-2 border-t border-white/10 flex items-center justify-between gap-2 text-xs text-zinc-400">
          <div className="flex items-center gap-2.5 flex-wrap">
            {activeReacts.map((emoji) => (
              <span
                key={emoji}
                className="inline-flex items-center gap-1 tabular-nums text-zinc-300"
              >
                <span aria-hidden="true">{emoji}</span>
                <span>{reacts[emoji]}</span>
              </span>
            ))}
          </div>
          <span className="tabular-nums text-zinc-500 whitespace-nowrap">
            {totalReactCount} {totalReactCount === 1 ? 'reaction' : 'reactions'}
          </span>
        </div>
      )}

      {/* Action Bar */}
      <div className="grid grid-cols-3 border-t border-white/10 relative">
        <div ref={reactionWrapRef} className="relative flex">
          {pickerOpen && (
            <div
              role="toolbar"
              aria-label="Choose a reaction"
              className="absolute bottom-full left-2 mb-2 z-30 flex items-center gap-1 rounded-full bg-[#1b1b20] border border-white/15 px-2 py-1.5 shadow-2xl"
            >
              {REACTION_EMOJIS.map((emoji) => {
                const selected = myReact === emoji;
                return (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handlePickReaction(emoji)}
                    aria-label={REACTION_LABELS[emoji]}
                    title={REACTION_LABELS[emoji]}
                    className={`w-10 h-10 rounded-full text-xl flex items-center justify-center transition-transform hover:scale-125 active:scale-95 cursor-pointer ${
                      selected ? 'bg-[#fe2c55]/25 ring-1 ring-[#fe2c55]' : 'hover:bg-white/10'
                    }`}
                  >
                    {emoji}
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onPointerDown={handleReactPointerDown}
            onPointerUp={handleReactPointerUp}
            onPointerCancel={handleReactPointerCancel}
            onPointerLeave={handleReactPointerCancel}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onTapReact();
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setPickerOpen((prev) => !prev);
              }
            }}
            title={
              myReact
                ? `${REACTION_LABELS[myReact]} · Tap to unlike or hold for more`
                : 'Tap to like · Hold for more reactions'
            }
            aria-label={
              myReact
                ? `${REACTION_LABELS[myReact]} selected. Tap to unlike or hold for more reactions`
                : 'Like post. Hold for more reactions'
            }
            className={`w-full min-h-[46px] px-2 inline-flex items-center justify-center gap-1.5 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap select-none touch-none ${
              myReact
                ? 'text-[#fe2c55] bg-[#fe2c55]/[0.08]'
                : 'text-zinc-300 hover:text-white hover:bg-white/5'
            }`}
          >
            {myReact ? (
              <span className="text-base leading-none" aria-hidden="true">
                {myReact}
              </span>
            ) : (
              <Heart className="w-4 h-4 shrink-0" />
            )}
            <span className="truncate">
              {myReact ? REACTION_LABELS[myReact] : 'Like'}
            </span>
            {totalReactCount > 0 && (
              <span className="text-xs tabular-nums text-zinc-400">
                {totalReactCount}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={handleToggleComments}
          aria-expanded={commentsOpen}
          className={`min-h-[46px] px-1.5 inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap border-x border-white/10 ${
            commentsOpen
              ? 'text-white bg-white/5'
              : 'text-zinc-300 hover:text-white hover:bg-white/5'
          }`}
        >
          <MessageCircle className="w-4 h-4 shrink-0" />
          <span className="truncate">
            {commentsOpen ? 'Hide comments' : 'Comment'}
          </span>
          {comments.length > 0 && (
            <span className="text-xs tabular-nums text-zinc-400 shrink-0">
              {comments.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onShare}
          className="min-h-[46px] inline-flex items-center justify-center gap-2 text-sm font-semibold text-zinc-300 hover:text-white hover:bg-white/5 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Share2 className="w-4 h-4" />
          <span>Share</span>
        </button>
      </div>

      {/* Inline Facebook-style Comments Section (hidden by default until Comment is tapped) */}
      {commentsOpen && (
        <section
          aria-label="Comments"
          className="border-t border-white/10 px-4 py-3 bg-[#101013] sm:rounded-b-2xl flex flex-col gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            {hasMoreComments ? (
              <button
                type="button"
                onClick={() => setVisibleCommentLimit((prev) => prev + 10)}
                className="text-left text-xs font-semibold text-zinc-300 hover:text-white hover:underline transition-colors cursor-pointer"
              >
                View more comments ({comments.length - visibleCommentLimit})
              </button>
            ) : (
              <span className="text-xs font-medium text-zinc-400">
                {comments.length === 0
                  ? 'No comments yet'
                  : `${comments.length} ${comments.length === 1 ? 'comment' : 'comments'}`}
              </span>
            )}

            <button
              type="button"
              onClick={handleToggleComments}
              className="text-xs font-semibold text-zinc-400 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Hide comments
            </button>
          </div>

          {visibleComments.length > 0 && (
            <div className="flex flex-col gap-2.5">
            {visibleComments.map((comment, idx) => {
              const commenter =
                profilesByUsername[comment.username.toLowerCase()];
              const commentKey =
                comment.id !== undefined ? String(comment.id) : `idx_${idx}`;
              const loggedInUserId = (currentUser?.id || '').trim().toLowerCase();
              const loggedInUsername = (currentUser?.username || '')
                .trim()
                .toLowerCase();
              const isOwnComment = Boolean(
                loggedInUserId &&
                  comment.id !== undefined &&
                  (comment.user_id?.trim()
                    ? comment.user_id.trim().toLowerCase() === loggedInUserId
                    : comment.username.trim().toLowerCase() === loggedInUsername)
              );
              const isEditing = editingCommentId === commentKey;
              const isConfirmingDelete = confirmDeleteCommentId === commentKey;

              return (
                <div
                  key={commentKey}
                  className="flex items-start gap-2.5"
                >
                  <button
                    type="button"
                    onClick={() =>
                      onViewUserProfile?.(comment.username, commenter)
                    }
                    className="cursor-pointer shrink-0"
                    aria-label={`View @${comment.username} profile`}
                  >
                    <Avatar
                      src={commenter?.avatar_url || comment.avatar_url}
                      name={commenter?.full_name || comment.username}
                      sizeClass="w-7 h-7"
                      textClass="text-[11px]"
                    />
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="rounded-2xl bg-white/[0.06] px-3 py-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              onViewUserProfile?.(comment.username, commenter)
                            }
                            className="font-bold text-white truncate hover:underline cursor-pointer"
                          >
                            @{comment.username}
                          </button>
                          <span className="text-zinc-500" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-zinc-400 whitespace-nowrap">
                            {formatRelativeTime(comment.created_at)}
                          </span>
                        </div>

                        {isOwnComment && (onEditComment || onDeleteComment) && (
                          <div className="flex items-center gap-1 shrink-0">
                            {onEditComment && !isEditing && !isConfirmingDelete && (
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteCommentId(null);
                                  setEditingCommentId(commentKey);
                                  setEditingCommentText(comment.text);
                                  setCommentError('');
                                }}
                                aria-label="Edit comment"
                                title="Edit comment"
                                className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {onDeleteComment && !isEditing && !isConfirmingDelete && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCommentId(null);
                                  setConfirmDeleteCommentId(commentKey);
                                  setCommentError('');
                                }}
                                aria-label="Delete comment"
                                title="Delete comment"
                                className="p-1 rounded-md text-zinc-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {isEditing ? (
                        <div className="mt-1.5 flex items-center gap-1.5">
                          <input
                            type="text"
                            value={editingCommentText}
                            onChange={(e) => setEditingCommentText(e.target.value)}
                            disabled={commentActionBusy}
                            maxLength={300}
                            aria-label="Edit comment text"
                            className="flex-1 min-w-0 min-h-[34px] rounded-lg bg-zinc-900 border border-white/15 px-2.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-[#fe2c55]"
                          />
                          <button
                            type="button"
                            disabled={commentActionBusy || !editingCommentText.trim()}
                            onClick={() => handleSaveCommentEdit(comment)}
                            aria-label="Save comment"
                            className="px-2.5 min-h-[34px] rounded-lg bg-[#fe2c55] hover:bg-[#e11d48] disabled:opacity-50 text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                          >
                            {commentActionBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            )}
                            <span>Save</span>
                          </button>
                          <button
                            type="button"
                            disabled={commentActionBusy}
                            onClick={() => {
                              setEditingCommentId(null);
                              setEditingCommentText('');
                            }}
                            aria-label="Cancel editing"
                            className="px-2 min-h-[34px] rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-200 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : isConfirmingDelete ? (
                        <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg bg-red-500/10 border border-red-500/20 px-2.5 py-1.5">
                          <span className="text-xs text-red-200">
                            Delete this comment?
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={commentActionBusy}
                              onClick={() => setConfirmDeleteCommentId(null)}
                              className="px-2 py-1 rounded-md bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-white cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={commentActionBusy}
                              onClick={() => handleConfirmDeleteComment(comment)}
                              className="px-2 py-1 rounded-md bg-red-600 hover:bg-red-500 text-[11px] font-bold text-white inline-flex items-center gap-1 cursor-pointer"
                            >
                              {commentActionBusy && (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              )}
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-sm text-zinc-200 leading-snug mt-0.5 break-words">
                          {comment.text}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <form onSubmit={handleSubmitComment} className="flex items-center gap-2.5">
          <Avatar
            src={currentUser.avatar_url}
            name={currentUser.full_name}
            sizeClass="w-8 h-8"
            textClass="text-xs"
          />
          <input
            ref={commentInputRef}
            type="text"
            value={commentText}
            onChange={(e) => {
              setCommentText(e.target.value);
              if (commentError) setCommentError('');
            }}
            disabled={submittingComment}
            maxLength={300}
            placeholder="Write a comment..."
            aria-label="Write a comment"
            className="flex-1 min-w-0 min-h-[40px] rounded-full bg-zinc-900 border border-white/10 px-4 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#fe2c55]"
          />
          <button
            type="submit"
            disabled={!commentText.trim() || submittingComment}
            aria-label="Send comment"
            className="w-10 h-10 rounded-full bg-[#fe2c55] hover:bg-[#e11d48] disabled:bg-zinc-800 disabled:text-zinc-500 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            {submittingComment ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </button>
        </form>

        {commentError && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs text-red-200 flex items-start gap-2 break-words">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{commentError}</span>
          </div>
        )}
        </section>
      )}
    </article>
  );
};
