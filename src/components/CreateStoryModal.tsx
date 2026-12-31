import React, { useEffect, useRef, useState } from 'react';
import { X, Upload, Loader2, AlertCircle, Music, Trash2 } from 'lucide-react';
import {
  StoryRecord,
  isImageFile,
  isVideoFile,
  sanitizeUserError,
  uploadAndSaveStory,
} from '../lib/supabase.ts';
import { StorySong } from '../lib/storyMusic.ts';
import { StoryMusicPickerModal } from './StoryMusicPickerModal.tsx';

interface CreateStoryModalProps {
  username: string;
  isAdmin?: boolean;
  onClose: () => void;
  onCreated: (story: StoryRecord) => void;
}

export const CreateStoryModal: React.FC<CreateStoryModalProps> = ({
  username,
  isAdmin = false,
  onClose,
  onCreated,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [selectedSong, setSelectedSong] = useState<StorySong | null>(null);
  const [musicPickerOpen, setMusicPickerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;

    setError('');
    if (!isImageFile(picked) && !isVideoFile(picked)) {
      setError('Please pick a photo or video from your gallery.');
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(picked);
    setPreviewUrl(URL.createObjectURL(picked));
  };

  const handleShare = async () => {
    if (!file || submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const musicPayload = selectedSong
        ? { name: selectedSong.shortName, url: selectedSong.url }
        : null;
      const created = await uploadAndSaveStory(file, username, caption, musicPayload);
      onCreated(created);
      onClose();
    } catch (err) {
      setError(
        sanitizeUserError(
          err,
          Boolean(isAdmin),
          'Could not share your story right now. Please try again.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const isVideo = file ? isVideoFile(file) : false;

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        onClick={() => !submitting && onClose()}
        role="dialog"
        aria-modal="true"
        aria-label="Create Story"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md rounded-3xl bg-[#141417] border border-white/10 p-5 text-white shadow-2xl flex flex-col gap-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-white">Add to Story</h2>
              <p className="text-xs text-zinc-400">Visible for 24 hours</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              aria-label="Close"
              className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-300 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <input
            ref={inputRef}
            type="file"
            accept="image/*,video/*"
            onChange={handleFile}
            disabled={submitting}
            className="hidden"
          />

          <div className="relative w-full h-72 rounded-2xl overflow-hidden bg-black border border-white/10 flex items-center justify-center">
            {previewUrl ? (
              isVideo ? (
                <video
                  src={previewUrl}
                  controls
                  playsInline
                  className="w-full h-full object-contain"
                />
              ) : (
                <img
                  src={previewUrl}
                  alt="Story preview"
                  className="w-full h-full object-cover"
                />
              )
            ) : (
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="w-full h-full flex flex-col items-center justify-center gap-2.5 text-zinc-400 hover:text-white transition-colors cursor-pointer px-4"
              >
                <Upload className="w-8 h-8" />
                <span className="text-sm font-semibold">
                  Choose a photo or video
                </span>
              </button>
            )}

            {/* Floating Music Sticker on preview */}
            {previewUrl && selectedSong && (
              <div
                onClick={() => setMusicPickerOpen(true)}
                title="Tap to change story music"
                className="absolute top-3 left-3 z-10 rounded-full bg-black/75 backdrop-blur-md border border-white/20 px-3 py-1 flex items-center gap-1.5 text-xs text-white font-bold shadow-xl cursor-pointer hover:bg-black/90 transition-transform active:scale-95"
              >
                <Music className="w-3.5 h-3.5 text-[#fe2c55] animate-pulse" />
                <span className="truncate max-w-[170px]">{selectedSong.shortName}</span>
              </div>
            )}
          </div>

          {/* Music Picker Button Row */}
          <div className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-zinc-900 border border-white/10">
            <button
              type="button"
              onClick={() => setMusicPickerOpen(true)}
              disabled={submitting}
              className="flex items-center gap-2.5 text-left cursor-pointer min-w-0 flex-1 group"
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                  selectedSong
                    ? 'bg-[#fe2c55] text-white'
                    : 'bg-white/10 text-zinc-300 group-hover:text-white group-hover:bg-white/15'
                }`}
              >
                <Music className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                  <span>{selectedSong ? `Music: ${selectedSong.shortName}` : 'Add Music to Story'}</span>
                  {!selectedSong && (
                    <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      3 Free Beats
                    </span>
                  )}
                </p>
                <p className="text-[11px] text-zinc-400 truncate">
                  {selectedSong
                    ? 'Plays on your story · Tap to change'
                    : 'Happy Vibes · Chill Day · Amapiano'}
                </p>
              </div>
            </button>

            {selectedSong ? (
              <button
                type="button"
                onClick={() => setSelectedSong(null)}
                aria-label="Remove music"
                title="Remove music"
                className="w-8 h-8 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-red-400 flex items-center justify-center cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setMusicPickerOpen(true)}
                className="min-h-[32px] px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
              >
                Pick Music
              </button>
            )}
          </div>

          <input
            type="text"
            maxLength={140}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            disabled={submitting}
            placeholder="Add a caption (optional)..."
            className="w-full rounded-xl bg-zinc-900 border border-white/10 px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#fe2c55]"
          />

          {error && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-200 flex items-start gap-2 break-words">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center gap-2.5">
            {previewUrl && (
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={submitting}
                className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-white cursor-pointer"
              >
                Change Media
              </button>
            )}
            <button
              type="button"
              onClick={handleShare}
              disabled={!file || submitting}
              className="flex-1 min-h-[44px] rounded-xl bg-[#fe2c55] hover:bg-[#e11d48] disabled:bg-zinc-800 disabled:text-zinc-500 text-sm font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Sharing...</span>
                </>
              ) : (
                <span>Share Story</span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Story Music Picker Modal */}
      <StoryMusicPickerModal
        isOpen={musicPickerOpen}
        selectedSong={selectedSong}
        onSelectSong={(song) => setSelectedSong(song)}
        onRemoveSong={() => setSelectedSong(null)}
        onClose={() => setMusicPickerOpen(false)}
      />
    </>
  );
};
