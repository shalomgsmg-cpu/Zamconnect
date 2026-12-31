import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Loader2,
  Pencil,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { CommentRecord, ProfileRecord } from '../lib/supabase.ts';
import { formatRelativeTime } from '../lib/engagement.ts';
import { Avatar } from './Avatar.tsx';

interface CommentsBottomSheetProps {
  isOpen: boolean;
  postId: string;
  authorUsername: string;
  comments: CommentRecord[];
  currentUser: ProfileRecord;
  profilesByUsername: Record<string, ProfileRecord>;
  onClose: () => void;
  onAddComment: (postId: string, text: string) => Promise<void>;
  onEditComment: (
    postId: string,
    comment: CommentRecord,
    nextText: string
  ) => Promise<void>;
  onDeleteComment: (postId: string, comment: CommentRecord) => Promise<void>;
}

export const CommentsBottomSheet: React.FC<CommentsBottomSheetProps> = ({
  isOpen,
  postId,
  authorUsername,
  comments,
  currentUser,
  profilesByUsername,
  onClose,
  onAddComment,
  onEditComment,
  onDeleteComment,
}) => {
  const [entered, setEntered] = useState(false);
  const [closing, setClosing] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const [commentText, setCommentText] = useState('');
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [commentError, setCommentError] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [savingEditId, setSavingEditId] = useState<string | null>(null);

  const listRef = useRef<HTMLDivElement | null>(null);
  const dragStartYRef = useRef<number | null>(null);
  const dragStartTimeRef = useRef<number>(0);
  const dragLastYRef = useRef<number>(0);
  const dragPointerIdRef = useRef<number | null>(null);
  const dragFromScrollBodyRef = useRef<boolean>(false);
  const closeTimerRef = useRef<number | null>(null);

  // Smooth slide-up & backdrop fade-in on mount
  useEffect(() => {
    if (!isOpen) return;
    setClosing(false);
    setDragOffsetY(0);
    setIsDragging(false);
    setCommentError('');
    setEditingCommentId(null);

    const frame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setEntered(true);
      });
    });

    return () => {
      window.cancelAnimationFrame(frame);
    };
  }, [isOpen, postId]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const triggerClose = useCallback(() => {
    if (closing) return;
    setClosing(true);
    setEntered(false);
    setIsDragging(false);
    setDragOffsetY(0);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onClose();
    }, 280);
  }, [closing, onClose]);

  // Escape key closes sheet
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') triggerClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, triggerClose]);

  const beginDrag = (
    clientY: number,
    pointerId: number | null,
    fromScrollBody: boolean
  ) => {
    if (closing) return;
    // When swiping inside the comments list, only hijack drag if scrolled to top
    if (fromScrollBody && listRef.current && listRef.current.scrollTop > 2) {
      return;
    }
    dragStartYRef.current = clientY;
    dragLastYRef.current = clientY;
    dragStartTimeRef.current = Date.now();
    dragPointerIdRef.current = pointerId;
    dragFromScrollBodyRef.current = fromScrollBody;
    setIsDragging(true);
  };

  const moveDrag = (clientY: number) => {
    if (dragStartYRef.current === null) return;
    const delta = clientY - dragStartYRef.current;

    if (dragFromScrollBodyRef.current && delta < 0) {
      // User is scrolling down inside comments; cancel sheet drag
      dragStartYRef.current = null;
      setIsDragging(false);
      setDragOffsetY(0);
      return;
    }

    if (delta > 0) {
      dragLastYRef.current = clientY;
      setDragOffsetY(delta);
    } else {
      setDragOffsetY(0);
    }
  };

  const endDrag = () => {
    if (dragStartYRef.current === null) return;
    const totalDelta = dragLastYRef.current - dragStartYRef.current;
    const elapsedMs = Math.max(1, Date.now() - dragStartTimeRef.current);
    const velocity = totalDelta / elapsedMs;

    dragStartYRef.current = null;
    dragPointerIdRef.current = null;
    setIsDragging(false);

    if (totalDelta > 95 || (velocity > 0.45 && totalDelta > 30)) {
      triggerClose();
    } else {
      setDragOffsetY(0);
    }
  };

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    beginDrag(e.clientY, e.pointerId, false);
  };

  const handleHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragPointerIdRef.current !== e.pointerId) return;
    moveDrag(e.clientY);
  };

  const handleHeaderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragPointerIdRef.current !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    endDrag();
  };

  // Touch handlers for swipe-down anywhere on the panel (especially comments body when scrollTop === 0)
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const targetInsideList = Boolean(
      listRef.current && listRef.current.contains(e.target as Node)
    );
    const targetInsideForm = Boolean(
      (e.target as HTMLElement).closest('form')
    );
    if (targetInsideForm) return;
    beginDrag(e.touches[0].clientY, null, targetInsideList);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null || e.touches.length !== 1) return;
    moveDrag(e.touches[0].clientY);
  };

  const handleTouchEnd = () => {
    endDrag();
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (commentSubmitting) return;
    const trimmed = commentText.trim();
    if (!trimmed) return;
    if (!currentUser.id?.trim()) {
      setCommentError('Please login to comment');
      return;
    }

    setCommentError('');
    setCommentSubmitting(true);
    try {
      await onAddComment(postId, trimmed);
      setCommentText('');
      window.setTimeout(() => {
        if (listRef.current) {
          listRef.current.scrollTop = listRef.current.scrollHeight;
        }
      }, 60);
    } catch (err) {
      setCommentError(
        err instanceof Error ? err.message : 'Please login to comment'
      );
    } finally {
      setCommentSubmitting(false);
    }
  };

  const isCommentOwner = (comment: CommentRecord): boolean => {
    if (!currentUser.id?.trim()) return false;
    if (comment.user_id?.trim()) {
      return (
        comment.user_id.trim().toLowerCase() ===
        currentUser.id.trim().toLowerCase()
      );
    }
    return (
      comment.username.trim().toLowerCase() ===
      currentUser.username.trim().toLowerCase()
    );
  };

  if (!isOpen) return null;

  const dragProgress = Math.min(1, dragOffsetY / 320);
  const backdropOpacity = entered && !closing ? Math.max(0, 1 - dragProgress) : 0;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Comments"
    >
      {/* Fading dark backdrop — tap to close */}
      <div
        onClick={triggerClose}
        style={{ opacity: backdropOpacity }}
        className="absolute inset-0 bg-black/75 transition-opacity duration-300 ease-out"
        aria-hidden="true"
      />

      {/* 75% screen height Facebook-style bottom sheet */}
      <div
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{
          transform:
            entered && !closing
              ? `translateY(${dragOffsetY}px)`
              : 'translateY(100%)',
        }}
        className={`relative z-10 w-full sm:max-w-lg h-[75dvh] rounded-t-3xl bg-[#18191c] border-t border-x border-white/15 text-white flex flex-col overflow-hidden shadow-2xl ${
          isDragging
            ? 'transition-none'
            : 'transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
        }`}
      >
        {/* Top Drag Handle + Header */}
        <div
          onPointerDown={handleHeaderPointerDown}
          onPointerMove={handleHeaderPointerMove}
          onPointerUp={handleHeaderPointerUp}
          onPointerCancel={handleHeaderPointerUp}
          className="shrink-0 touch-none select-none cursor-grab active:cursor-grabbing border-b border-white/10"
        >
          {/* Small grey drag handle line at top center */}
          <div className="pt-2.5 pb-1 flex justify-center">
            <span
              className="w-10 h-1.5 rounded-full bg-zinc-500/80"
              aria-hidden="true"
            />
          </div>

          <div className="flex items-center justify-between px-4 pb-3 pt-1">
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-white">
                Comments ({comments.length})
              </h2>
              <p className="text-[11px] text-zinc-400 truncate">
                @{authorUsername}
              </p>
            </div>
            <button
              type="button"
              onClick={triggerClose}
              aria-label="Close comments"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-zinc-200 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Comments List */}
        <div
          ref={listRef}
          className="flex-1 overflow-y-auto px-4 py-3.5 flex flex-col gap-3"
        >
          {comments.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10">
              <p className="text-sm font-semibold text-zinc-300">
                No comments yet
              </p>
              <p className="text-xs text-zinc-500 mt-1">
                Be the first to comment on this video!
              </p>
            </div>
          ) : (
            comments.map((c, idx) => {
              const commentKey =
                c.id !== undefined ? String(c.id) : `idx_${idx}`;
              const canManage = isCommentOwner(c) && c.id !== undefined;
              const isEditing = editingCommentId === commentKey;
              const commenter = profilesByUsername[c.username.toLowerCase()];

              return (
                <div key={commentKey} className="flex items-start gap-2.5">
                  <Avatar
                    src={c.avatar_url ?? commenter?.avatar_url}
                    name={commenter?.full_name || c.username}
                    sizeClass="w-8 h-8"
                    textClass="text-[10px]"
                  />
                  <div className="flex-1 min-w-0 rounded-2xl bg-zinc-900 border border-white/10 px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white truncate">
                        {commenter?.full_name || `@${c.username}`}
                      </span>
                      <span className="text-[10px] text-zinc-500 shrink-0">
                        {formatRelativeTime(c.created_at)}
                      </span>
                    </div>

                    {isEditing ? (
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editingCommentText}
                          onChange={(e) =>
                            setEditingCommentText(e.target.value)
                          }
                          className="flex-1 min-w-0 rounded-lg bg-zinc-800 border border-white/15 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-[#fe2c55]"
                        />
                        <button
                          type="button"
                          disabled={
                            savingEditId === commentKey ||
                            !editingCommentText.trim()
                          }
                          onClick={async () => {
                            setSavingEditId(commentKey);
                            try {
                              await onEditComment(
                                postId,
                                c,
                                editingCommentText.trim()
                              );
                              setEditingCommentId(null);
                            } catch (err) {
                              setCommentError(
                                err instanceof Error
                                  ? err.message
                                  : 'Could not update comment'
                              );
                            } finally {
                              setSavingEditId(null);
                            }
                          }}
                          aria-label="Save comment"
                          className="w-7 h-7 rounded-lg bg-[#25D366] text-white flex items-center justify-center cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCommentId(null)}
                          aria-label="Cancel edit"
                          className="w-7 h-7 rounded-lg bg-white/10 text-zinc-300 flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs text-zinc-200 mt-1 break-words leading-relaxed">
                        {c.text}
                      </p>
                    )}

                    {canManage && !isEditing && (
                      <div className="mt-1.5 flex items-center gap-3 text-[11px] text-zinc-400">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCommentId(commentKey);
                            setEditingCommentText(c.text);
                          }}
                          className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onDeleteComment(postId, c).catch((err) =>
                              setCommentError(
                                err instanceof Error
                                  ? err.message
                                  : 'Could not delete comment'
                              )
                            )
                          }
                          className="inline-flex items-center gap-1 hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {commentError && (
          <p className="px-4 py-1.5 text-xs text-red-300 bg-red-500/10 border-t border-red-500/20">
            {commentError}
          </p>
        )}

        {/* Bottom Comment Input */}
        <form
          onSubmit={handleCommentSubmit}
          className="shrink-0 p-3 pb-4 border-t border-white/10 bg-[#121316] flex items-center gap-2"
        >
          <Avatar
            src={currentUser.avatar_url}
            name={currentUser.full_name}
            sizeClass="w-8 h-8"
            textClass="text-[10px]"
          />
          <input
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            disabled={commentSubmitting}
            placeholder="Write a comment..."
            aria-label="Write a comment"
            className="flex-1 min-w-0 min-h-[42px] rounded-full bg-zinc-900 border border-white/10 px-4 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#fe2c55]"
          />
          <button
            type="submit"
            disabled={commentSubmitting || !commentText.trim()}
            aria-label="Send comment"
            className="w-10 h-10 rounded-full bg-[#fe2c55] hover:bg-[#e11d48] disabled:bg-zinc-800 disabled:text-zinc-500 text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
          >
            {commentSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
