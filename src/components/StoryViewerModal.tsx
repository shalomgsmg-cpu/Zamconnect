import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Music,
  Volume2,
  VolumeX,
  Trash2,
  Loader2,
} from 'lucide-react';
import {
  ProfileRecord,
  StoryRecord,
  extractStoryMusic,
  sanitizeUserError,
} from '../lib/supabase.ts';
import { formatRelativeTime } from '../lib/engagement.ts';
import { useBasicMode } from '../lib/basicMode.tsx';
import { Avatar } from './Avatar.tsx';

interface StoryViewerModalProps {
  currentUser: ProfileRecord;
  isAdmin?: boolean;
  stories: StoryRecord[];
  initialIndex: number;
  profilesByUsername: Record<string, ProfileRecord>;
  onClose: () => void;
  onDeleteStory?: (story: StoryRecord) => Promise<void>;
}

export const StoryViewerModal: React.FC<StoryViewerModalProps> = ({
  currentUser,
  isAdmin = false,
  stories,
  initialIndex,
  profilesByUsername,
  onClose,
  onDeleteStory,
}) => {
  const { basicMode } = useBasicMode();
  const [index, setIndex] = useState(initialIndex);
  const [progress, setProgress] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const story = stories[index];
  const { cleanCaption, music } = story
    ? extractStoryMusic(story)
    : { cleanCaption: null, music: null };

  // Control story audio playback whenever story changes
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!music || basicMode || showDeleteConfirm || deleting) {
      audio.pause();
      if (!showDeleteConfirm && !deleting) {
        audio.currentTime = 0;
      }
      setAudioBlocked(false);
      return;
    }

    if (audio.src !== music.url) {
      audio.src = music.url;
      audio.currentTime = 0;
    }
    audio.muted = isMuted;

    audio
      .play()
      .then(() => {
        setAudioBlocked(false);
      })
      .catch(() => {
        // Autoplay policy prevented playback until user interaction
        setAudioBlocked(true);
      });

    return () => {
      audio.pause();
    };
  }, [index, music?.url, isMuted, basicMode, showDeleteConfirm, deleting]);

  // Clean up audio on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
    };
  }, []);

  const handleToggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = !isMuted;
    setIsMuted(next);
    if (audioRef.current) {
      audioRef.current.muted = next;
      if (!next && audioRef.current.paused && music) {
        audioRef.current.play().catch(() => undefined);
        setAudioBlocked(false);
      }
    }
  };

  const handleManualPlay = () => {
    if (audioRef.current && music) {
      audioRef.current.play().then(() => setAudioBlocked(false)).catch(() => undefined);
    }
  };

  // Pause timer when delete confirmation dialog is open
  useEffect(() => {
    if (showDeleteConfirm || deleting) return;

    setProgress(0);
    const durationMs = story?.media_type === 'video' ? 12000 : 5000;
    const stepMs = 80;
    const stepPct = (stepMs / durationMs) * 100;

    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev + stepPct >= 100) {
          if (index < stories.length - 1) {
            setIndex((i) => i + 1);
          } else {
            onClose();
          }
          return 0;
        }
        return prev + stepPct;
      });
    }, stepMs);

    return () => window.clearInterval(timer);
  }, [index, stories.length, story?.media_type, onClose, showDeleteConfirm, deleting]);

  if (!story) return null;

  const creator = profilesByUsername[story.username.toLowerCase()];
  const isOwnStory =
    story.username.trim().toLowerCase() === currentUser.username.trim().toLowerCase() ||
    Boolean(isAdmin);

  const goPrev = () => {
    if (index > 0) setIndex(index - 1);
  };

  const goNext = () => {
    if (index < stories.length - 1) setIndex(index + 1);
    else onClose();
  };

  const handleConfirmDelete = async () => {
    if (!story || !onDeleteStory || deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await onDeleteStory(story);
      setShowDeleteConfirm(false);
      if (stories.length <= 1) {
        onClose();
      } else if (index >= stories.length - 1) {
        setIndex((i) => Math.max(0, i - 1));
        setProgress(0);
      } else {
        setProgress(0);
      }
    } catch (err) {
      setDeleteError(
        sanitizeUserError(
          err,
          Boolean(isAdmin),
          'Could not delete story right now. Please try again.'
        )
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black flex items-center justify-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Story by ${story.username}`}
    >
      <div className="relative w-full h-dvh sm:h-[88dvh] sm:max-w-[440px] sm:rounded-3xl overflow-hidden bg-zinc-950 flex flex-col">
        {/* Top Progress Bars */}
        <div className="absolute top-3 inset-x-3 z-30 flex gap-1.5">
          {stories.map((s, idx) => (
            <div
              key={s.id !== undefined ? String(s.id) : idx}
              className="flex-1 h-1 rounded-full bg-white/30 overflow-hidden"
            >
              <div
                className="h-full bg-white transition-[width] duration-75 ease-linear"
                style={{
                  width:
                    idx < index ? '100%' : idx === index ? `${progress}%` : '0%',
                }}
              />
            </div>
          ))}
        </div>

        {/* Creator Header */}
        <div className="absolute top-6 inset-x-3 z-30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar
              src={creator?.avatar_url}
              name={creator?.full_name || story.username}
              sizeClass="w-9 h-9"
              textClass="text-xs"
              ringClass="border border-white/40"
            />
            <div className="flex items-center gap-2 min-w-0 text-white">
              <span className="font-bold text-sm truncate drop-shadow">
                @{story.username}
              </span>
              <span className="text-white/60" aria-hidden="true">
                ·
              </span>
              <span className="text-xs text-white/80 whitespace-nowrap drop-shadow">
                {formatRelativeTime(story.created_at)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {music && !basicMode && (
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={isMuted ? 'Unmute music' : 'Mute music'}
                title={isMuted ? 'Unmute music' : 'Mute music'}
                className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/70 text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                {isMuted ? (
                  <VolumeX className="w-5 h-5 text-zinc-400" />
                ) : (
                  <Volume2 className="w-5 h-5 text-[#fe2c55]" />
                )}
              </button>
            )}

            {isOwnStory && onDeleteStory && (
              <button
                type="button"
                onClick={() => {
                  setShowDeleteConfirm(true);
                  setDeleteError('');
                }}
                aria-label="Delete story"
                title="Delete story"
                className="w-10 h-10 rounded-full bg-black/45 hover:bg-red-500/25 text-zinc-200 hover:text-red-400 flex items-center justify-center cursor-pointer transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close story viewer"
              className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/70 text-white flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Delete Confirmation Modal */}
        {showDeleteConfirm && (
          <div
            className="absolute inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-5"
            role="dialog"
            aria-modal="true"
            aria-label="Delete Story Confirmation"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full max-w-xs rounded-2xl bg-[#141417] border border-white/10 p-5 text-white shadow-2xl flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-500/15 text-red-400 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Delete Story?</h3>
                  <p className="text-xs text-zinc-400">
                    Are you sure? This cannot be undone.
                  </p>
                </div>
              </div>

              {deleteError && (
                <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">
                  {deleteError}
                </p>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => {
                    setShowDeleteConfirm(false);
                    setDeleteError('');
                  }}
                  className="flex-1 min-h-[40px] rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="flex-1 min-h-[40px] rounded-xl bg-[#fe2c55] hover:bg-[#e11d48] disabled:bg-zinc-800 disabled:text-zinc-500 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {deleting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Deleting...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Music sticker on the story */}
        {music && (
          <div className="absolute top-18 left-3 z-30 max-w-[85%] rounded-full bg-black/70 backdrop-blur-md border border-white/20 px-3.5 py-1.5 flex items-center gap-2 text-white shadow-xl pointer-events-auto">
            <Music className="w-4 h-4 text-[#fe2c55] animate-pulse shrink-0" />
            <span className="text-xs font-bold truncate">🎵 {music.name}</span>
          </div>
        )}

        {/* Autoplay blocked prompt */}
        {audioBlocked && music && !basicMode && (
          <button
            type="button"
            onClick={handleManualPlay}
            className="absolute top-28 left-3 z-30 px-3 py-1 rounded-full bg-[#fe2c55] text-white text-xs font-bold shadow-lg animate-bounce inline-flex items-center gap-1 cursor-pointer pointer-events-auto"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>Tap to play music</span>
          </button>
        )}

        {/* Media */}
        <div className="relative flex-1 flex items-center justify-center bg-black px-6 text-center">
          {basicMode ? (
            <div className="flex flex-col items-center gap-2 max-w-xs">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                Free Mode - Low Data
              </p>
              <p className="text-sm text-zinc-300">
                {story.media_type === 'video' ? 'Video' : 'Photo'} hidden in
                Basic Mode to save your data bundle.
              </p>
              {music && (
                <div className="mt-2 rounded-xl bg-white/10 px-3 py-1.5 text-xs text-emerald-300 font-semibold inline-flex items-center gap-1.5">
                  <Music className="w-3.5 h-3.5" />
                  <span>Story Song: {music.name}</span>
                </div>
              )}
              {cleanCaption && (
                <p className="mt-2 text-base font-semibold text-white leading-relaxed">
                  {cleanCaption}
                </p>
              )}
            </div>
          ) : story.media_type === 'video' ? (
            <video
              key={story.media_url}
              src={story.media_url}
              autoPlay
              playsInline
              controls
              className="w-full h-full object-contain"
            />
          ) : (
            <img
              src={story.media_url}
              alt={cleanCaption || `Story by ${story.username}`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          )}

          {/* Tap zones for prev/next on images */}
          {story.media_type !== 'video' && (
            <>
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous story"
                className="absolute inset-y-16 left-0 w-1/3 cursor-pointer"
              />
              <button
                type="button"
                onClick={goNext}
                aria-label="Next story"
                className="absolute inset-y-16 right-0 w-1/3 cursor-pointer"
              />
            </>
          )}
        </div>

        {/* Audio element for music playback */}
        <audio
          ref={audioRef}
          loop
          playsInline
          preload="auto"
          className="hidden"
        />

        {/* Caption Overlay */}
        {cleanCaption && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 p-5 pt-16 bg-gradient-to-t from-black/85 via-black/40 to-transparent z-20">
            <p className="text-sm text-white leading-relaxed drop-shadow text-center">
              {cleanCaption}
            </p>
          </div>
        )}
      </div>

      {/* Desktop prev/next buttons */}
      {index > 0 && (
        <button
          type="button"
          onClick={goPrev}
          aria-label="Previous story"
          className="hidden sm:flex absolute left-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white items-center justify-center cursor-pointer"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
      )}
      {index < stories.length - 1 && (
        <button
          type="button"
          onClick={goNext}
          aria-label="Next story"
          className="hidden sm:flex absolute right-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white items-center justify-center cursor-pointer"
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      )}
    </div>
  );
};
