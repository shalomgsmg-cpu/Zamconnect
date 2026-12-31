import React, { useEffect, useRef, useState } from 'react';
import {
  Music,
  Play,
  Pause,
  Check,
  X,
  Volume2,
  Trash2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  ALL_STORY_SONGS,
  FEATURED_STORY_SONGS,
  StorySong,
} from '../lib/storyMusic.ts';

interface StoryMusicPickerModalProps {
  isOpen: boolean;
  selectedSong: StorySong | null;
  onSelectSong: (song: StorySong) => void;
  onRemoveSong: () => void;
  onClose: () => void;
}

export const StoryMusicPickerModal: React.FC<StoryMusicPickerModalProps> = ({
  isOpen,
  selectedSong,
  onSelectSong,
  onRemoveSong,
  onClose,
}) => {
  const [playingSongId, setPlayingSongId] = useState<string | null>(null);
  const [showAllSongs, setShowAllSongs] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen && audioRef.current) {
      audioRef.current.pause();
      setPlayingSongId(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handlePlayToggle = (song: StorySong) => {
    const audio = audioRef.current;
    if (!audio) return;

    if (playingSongId === song.id && !audio.paused) {
      audio.pause();
      setPlayingSongId(null);
      return;
    }

    if (audio.src !== song.url) {
      audio.src = song.url;
    }
    audio
      .play()
      .then(() => setPlayingSongId(song.id))
      .catch((err) => {
        console.warn('Playback error:', err);
        setPlayingSongId(null);
      });
  };

  const handlePickSong = (song: StorySong) => {
    onSelectSong(song);
    handlePlayToggle(song);
  };

  const displayList = showAllSongs ? ALL_STORY_SONGS : FEATURED_STORY_SONGS;
  const activePlayingSong = ALL_STORY_SONGS.find((s) => s.id === playingSongId);

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Add Music to Story"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl bg-[#141417] border border-white/10 p-5 text-white shadow-2xl flex flex-col gap-4 max-h-[90dvh] overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-2xl bg-[#fe2c55]/15 text-[#fe2c55] flex items-center justify-center shrink-0">
              <Music className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-1.5">
                <span>Add Music to Story</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-semibold border border-emerald-500/30">
                  Free
                </span>
              </h2>
              <p className="text-xs text-zinc-400">
                Pick a song, it will play on your story
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close music picker"
            className="w-9 h-9 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Featured Free Songs list */}
        <div className="flex-1 overflow-y-auto no-scrollbar flex flex-col gap-2 pr-0.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 px-1 pt-1 flex items-center justify-between">
            <span>Featured Free Beats</span>
            <span className="text-zinc-500 font-normal">Tap song to preview</span>
          </div>

          <div id="musicList" className="flex flex-col gap-1.5">
            {displayList.map((song) => {
              const isSelected = selectedSong?.id === song.id;
              const isPlaying = playingSongId === song.id;

              return (
                <div
                  key={song.id}
                  className={`w-full rounded-2xl border transition-all p-2.5 flex items-center justify-between gap-3 ${
                    isSelected
                      ? 'bg-[#fe2c55]/10 border-[#fe2c55]/50 ring-1 ring-[#fe2c55]/40'
                      : 'bg-zinc-900/90 border-white/10 hover:border-white/20 hover:bg-zinc-900'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handlePlayToggle(song)}
                    aria-label={isPlaying ? `Pause ${song.shortName}` : `Play ${song.shortName}`}
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                      isPlaying
                        ? 'bg-[#fe2c55] text-white'
                        : 'bg-white/10 text-zinc-300 hover:text-white hover:bg-white/15'
                    }`}
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handlePickSong(song)}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-white truncate">
                        {song.shortName}
                      </span>
                      {isSelected && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#fe2c55] text-white font-bold">
                          Selected
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-400 truncate">
                      {song.name} · <span className="text-zinc-500">{song.genre}</span>
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => handlePickSong(song)}
                    className={`min-h-[34px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors shrink-0 ${
                      isSelected
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white/10 hover:bg-white/20 text-zinc-200 hover:text-white'
                    }`}
                  >
                    {isSelected ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Added</span>
                      </>
                    ) : (
                      <span>Use Song</span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowAllSongs((prev) => !prev)}
            className="mt-1 py-2 text-xs font-semibold text-zinc-400 hover:text-white inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <span>{showAllSongs ? 'Show 3 Free Songs only' : 'View all 10 Free Beats'}</span>
            {showAllSongs ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        {/* Audio Player for direct preview */}
        <div className="shrink-0 pt-2 border-t border-white/10 flex flex-col gap-2">
          {activePlayingSong && (
            <div className="flex items-center justify-between text-xs text-zinc-300 px-1">
              <span className="flex items-center gap-1.5 truncate">
                <Volume2 className="w-3.5 h-3.5 text-[#fe2c55] animate-pulse shrink-0" />
                <span className="truncate">Previewing: <strong className="text-white">{activePlayingSong.shortName}</strong></span>
              </span>
            </div>
          )}

          <audio
            ref={audioRef}
            id="storyAudio"
            controls
            onEnded={() => setPlayingSongId(null)}
            className="w-full h-9 rounded-xl filter invert hue-rotate-180 brightness-95 opacity-90"
          />

          <div className="flex items-center gap-2 pt-1">
            {selectedSong && (
              <button
                type="button"
                onClick={() => {
                  onRemoveSong();
                  if (audioRef.current) {
                    audioRef.current.pause();
                    setPlayingSongId(null);
                  }
                }}
                className="min-h-[42px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-300 hover:text-red-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[42px] px-4 rounded-xl bg-[#fe2c55] hover:bg-[#e11d48] text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{selectedSong ? `Done (${selectedSong.shortName})` : 'Done'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
