import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Heart,
  MessageCircle,
  Share2,
  Music,
  Upload,
  Volume2,
  VolumeX,
  UserPlus,
  UserCheck,
  X,
  Film,
  Loader2,
  AlertCircle,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
import {
  CommentRecord,
  FeedItem,
  ProfileRecord,
  StoryMusicMeta,
  VideoRecord,
  extractCaptionMusic,
  isVideoFile,
  uploadAndSaveVideo,
} from '../lib/supabase.ts';
import {
  REACTION_EMOJIS,
  ReactionCounts,
  ReactionEmoji,
  getFollowState,
  toggleFollowState,
} from '../lib/engagement.ts';
import { ALL_STORY_SONGS } from '../lib/storyMusic.ts';
import { Avatar } from './Avatar.tsx';
import { CommentsBottomSheet } from './CommentsBottomSheet.tsx';

interface ZamPlayScreenProps {
  currentUser: ProfileRecord;
  videos: VideoRecord[];
  profilesByUsername: Record<string, ProfileRecord>;
  commentsByPost: Record<string, CommentRecord[]>;
  getItemReaction: (postId: string) => {
    reacts: ReactionCounts;
    myReact: ReactionEmoji | null;
  };
  onTapReact: (postId: string) => void;
  onAddComment: (postId: string, text: string) => Promise<void>;
  onEditComment: (
    postId: string,
    comment: CommentRecord,
    nextText: string
  ) => Promise<void>;
  onDeleteComment: (postId: string, comment: CommentRecord) => Promise<void>;
  onShare: (item: FeedItem) => void;
  onViewUserProfile: (username: string, profile?: ProfileRecord) => void;
  onVideoUploaded: (videoRow: VideoRecord, feedItem: FeedItem) => void;
}

interface ReelEntry {
  key: string;
  postId: string;
  videoUrl: string;
  caption: string;
  username: string;
  createdAt?: string;
  music: StoryMusicMeta | null;
  creator?: ProfileRecord;
}

export const ZamPlayScreen: React.FC<ZamPlayScreenProps> = ({
  currentUser,
  videos,
  profilesByUsername,
  commentsByPost,
  getItemReaction,
  onTapReact,
  onAddComment,
  onEditComment,
  onDeleteComment,
  onShare,
  onViewUserProfile,
  onVideoUploaded,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);

  const [activeKey, setActiveKey] = useState<string>('');
  const [pausedByTap, setPausedByTap] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [followVersion, setFollowVersion] = useState(0);
  const [expandedCaptions, setExpandedCaptions] = useState<
    Record<string, boolean>
  >({});

  // Comments Bottom Sheet state
  const [commentsReel, setCommentsReel] = useState<ReelEntry | null>(null);

  // Upload Reel Modal state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadPreviewUrl, setUploadPreviewUrl] = useState<string | null>(null);
  const [uploadCaption, setUploadCaption] = useState('');
  const [selectedSongId, setSelectedSongId] = useState<string>('original');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const reels: ReelEntry[] = useMemo(() => {
    return videos
      .filter((v) => Boolean(v.video_url))
      .map((v) => {
        const postId = `video_${v.id !== undefined ? String(v.id) : v.video_url}`;
        const { cleanCaption, music } = extractCaptionMusic(v.caption);
        const username = (v.username || 'User').trim();
        const creator = profilesByUsername[username.toLowerCase()];
        return {
          key: postId,
          postId,
          videoUrl: v.video_url,
          caption: cleanCaption,
          username,
          createdAt: v.created_at,
          music,
          creator,
        };
      });
  }, [videos, profilesByUsername]);

  // Default activeKey to first reel
  useEffect(() => {
    if (reels.length === 0) {
      setActiveKey('');
      return;
    }
    if (!activeKey || !reels.some((r) => r.key === activeKey)) {
      setActiveKey(reels[0].key);
      setPausedByTap(false);
    }
  }, [reels, activeKey]);

  // Observe visible reel via IntersectionObserver so only 1 plays at a time
  useEffect(() => {
    const root = scrollContainerRef.current;
    if (!root || reels.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        let bestKey: string | null = null;
        let bestRatio = 0;

        for (const entry of entries) {
          const k = (entry.target as HTMLElement).dataset.reelKey;
          if (!k) continue;
          if (entry.isIntersecting && entry.intersectionRatio >= bestRatio) {
            bestRatio = entry.intersectionRatio;
            bestKey = k;
          }
        }

        if (bestKey && bestRatio >= 0.55) {
          setActiveKey((prev) => {
            if (prev !== bestKey) {
              setPausedByTap(false);
            }
            return bestKey as string;
          });
        }
      },
      {
        root,
        threshold: [0.25, 0.55, 0.8],
      }
    );

    for (const r of reels) {
      const el = slideRefs.current[r.key];
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [reels]);

  // Sync active video play/pause & mute state + optional attached song
  useEffect(() => {
    const activeReel = reels.find((r) => r.key === activeKey) ?? null;

    for (const r of reels) {
      const vid = videoRefs.current[r.key];
      if (!vid) continue;
      if (
        r.key === activeKey &&
        !pausedByTap &&
        !showUploadModal
      ) {
        vid.muted = isMuted || Boolean(r.music?.url);
        vid.play().catch(() => undefined);
      } else {
        vid.pause();
      }
    }

    const audio = musicAudioRef.current;
    if (!audio) return;

    if (
      activeReel?.music?.url &&
      !pausedByTap &&
      !isMuted &&
      !showUploadModal
    ) {
      if (audio.src !== activeReel.music.url) {
        audio.src = activeReel.music.url;
      }
      audio.loop = true;
      audio.play().catch(() => undefined);
    } else {
      audio.pause();
    }
  }, [activeKey, pausedByTap, isMuted, reels, showUploadModal]);

  // Pause audio on unmount
  useEffect(() => {
    return () => {
      musicAudioRef.current?.pause();
    };
  }, []);

  // Revoke preview URL on unmount
  useEffect(() => {
    return () => {
      if (uploadPreviewUrl) URL.revokeObjectURL(uploadPreviewUrl);
    };
  }, [uploadPreviewUrl]);

  const scrollToReelIndex = (index: number) => {
    if (index < 0 || index >= reels.length) return;
    const target = slideRefs.current[reels[index].key];
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const activeIndex = reels.findIndex((r) => r.key === activeKey);

  const handleToggleFollow = (reel: ReelEntry) => {
    const targetId = reel.creator?.id || reel.username;
    const nowFollowing = toggleFollowState(currentUser.id, targetId);
    setFollowVersion((v) => v + 1);
    void nowFollowing;
  };

  const handlePickUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError('');
    if (!isVideoFile(file)) {
      setUploadError('Please choose a valid video file from your phone.');
      return;
    }
    if (file.size === 0) {
      setUploadError('The selected video file is empty.');
      return;
    }
    if (uploadPreviewUrl) URL.revokeObjectURL(uploadPreviewUrl);
    setUploadFile(file);
    setUploadPreviewUrl(URL.createObjectURL(file));
  };

  const closeUploadModal = () => {
    if (uploading) return;
    if (uploadPreviewUrl) URL.revokeObjectURL(uploadPreviewUrl);
    setUploadFile(null);
    setUploadPreviewUrl(null);
    setUploadCaption('');
    setSelectedSongId('original');
    setUploadError('');
    setShowUploadModal(false);
  };

  const handleSubmitUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading) return;
    if (!uploadFile) {
      setUploadError('Please pick a short video from your phone first.');
      return;
    }

    setUploadError('');
    setUploading(true);
    try {
      const pickedSong =
        selectedSongId === 'original'
          ? null
          : ALL_STORY_SONGS.find((s) => s.id === selectedSongId) ?? null;

      const musicMeta: StoryMusicMeta | null = pickedSong
        ? { name: pickedSong.shortName, url: pickedSong.url }
        : null;

      const createdItem = await uploadAndSaveVideo(
        uploadFile,
        uploadCaption,
        currentUser.username,
        musicMeta
      );

      const rawId = createdItem.postId.replace(/^video_/, '');
      const fullCaption = uploadCaption.trim();
      const newVideoRow: VideoRecord = {
        id: rawId,
        video_url: createdItem.mediaUrl || '',
        caption: musicMeta
          ? `${fullCaption ? `${fullCaption}\n` : ''}[[zm:music:${JSON.stringify(
              musicMeta
            )}]]`
          : fullCaption,
        username: createdItem.username,
        created_at: createdItem.createdAt || new Date().toISOString(),
      };

      onVideoUploaded(newVideoRow, createdItem);
      closeUploadModal();
      setActiveKey(createdItem.postId);
      setPausedByTap(false);
      window.setTimeout(() => {
        scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      }, 60);
    } catch (err) {
      console.error('ZamPlay upload failed:', err);
      const msg = err instanceof Error ? err.message : String(err);
      setUploadError(msg || 'Could not upload your video right now.');
    } finally {
      setUploading(false);
    }
  };

  const drawerComments = commentsReel
    ? commentsByPost[commentsReel.postId] ?? []
    : [];

  return (
    <div className="relative w-full h-[calc(100dvh-4rem)] lg:h-dvh bg-black text-white overflow-hidden select-none">
      {/* Hidden audio player for reel songs */}
      <audio
        ref={musicAudioRef}
        playsInline
        className="w-0 h-0 opacity-0 pointer-events-none absolute"
      />

      {/* Top Overlay Header: Title "ZamPlay" + Sound + Upload Button */}
      <header className="absolute top-0 inset-x-0 z-30 h-14 px-4 sm:px-6 flex items-center justify-between bg-gradient-to-b from-black/85 via-black/45 to-transparent pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          <span className="w-8 h-8 rounded-lg bg-[#fe2c55] flex items-center justify-center shadow-md">
            <Play className="w-4 h-4 fill-white text-white ml-0.5" />
          </span>
          <h1 className="text-lg font-extrabold tracking-tight text-white drop-shadow">
            ZamPlay
          </h1>
        </div>

        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={() => setIsMuted((prev) => !prev)}
            aria-label={isMuted ? 'Unmute reels' : 'Mute reels'}
            className="w-9 h-9 rounded-full bg-black/55 hover:bg-black/75 border border-white/15 text-white flex items-center justify-center cursor-pointer backdrop-blur-sm"
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4 text-zinc-300" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#25D366]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowUploadModal(true)}
            className="min-h-[36px] px-3.5 rounded-full bg-[#fe2c55] hover:bg-[#e11d48] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-lg cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload</span>
          </button>
        </div>
      </header>

      {/* Desktop Up/Down Reel Arrows */}
      {reels.length > 1 && (
        <div className="hidden lg:flex flex-col gap-2 absolute right-6 top-1/2 -translate-y-1/2 z-30">
          <button
            type="button"
            disabled={activeIndex <= 0}
            onClick={() => scrollToReelIndex(activeIndex - 1)}
            aria-label="Previous video"
            className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 text-white flex items-center justify-center cursor-pointer"
          >
            <ChevronUp className="w-5 h-5" />
          </button>
          <button
            type="button"
            disabled={activeIndex >= reels.length - 1}
            onClick={() => scrollToReelIndex(activeIndex + 1)}
            aria-label="Next video"
            className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 text-white flex items-center justify-center cursor-pointer"
          >
            <ChevronDown className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Full-Screen Vertical Snap-Scroll Reels Feed */}
      {reels.length === 0 ? (
        <div className="h-full w-full flex flex-col items-center justify-center px-6 text-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-[#fe2c55]/15 text-[#fe2c55] flex items-center justify-center">
            <Film className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-white">
              No ZamPlay Reels yet
            </h2>
            <p className="text-sm text-zinc-400 mt-1 max-w-xs">
              Be the first to upload a short vertical video with music and a
              caption!
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowUploadModal(true)}
            className="min-h-[44px] px-5 rounded-full bg-[#fe2c55] hover:bg-[#e11d48] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Upload Short Video</span>
          </button>
        </div>
      ) : (
        <div
          ref={scrollContainerRef}
          className="h-full w-full overflow-y-scroll snap-y snap-mandatory no-scrollbar"
        >
          {reels.map((reel) => {
            const isActive = reel.key === activeKey;
            const reaction = getItemReaction(reel.postId);
            const totalLikes = REACTION_EMOJIS.reduce(
              (sum, em) => sum + Math.max(0, reaction.reacts[em] ?? 0),
              0
            );
            const isLiked = Boolean(reaction.myReact);
            const reelComments = commentsByPost[reel.postId] ?? [];
            const creatorName = reel.creator?.full_name || reel.username;
            const creatorAvatar = reel.creator?.avatar_url ?? null;
            const isOwnVideo =
              reel.username.toLowerCase() ===
              currentUser.username.trim().toLowerCase();
            void followVersion;
            const isFollowing = !isOwnVideo
              ? getFollowState(
                  currentUser.id,
                  reel.creator?.id || reel.username
                )
              : false;
            const musicTitle =
              reel.music?.name || `Original Sound · @${reel.username}`;
            const isCaptionExpanded = Boolean(expandedCaptions[reel.key]);

            return (
              <section
                key={reel.key}
                ref={(el) => {
                  slideRefs.current[reel.key] = el as HTMLDivElement | null;
                }}
                data-reel-key={reel.key}
                className="relative h-full w-full snap-start snap-always flex items-center justify-center bg-black overflow-hidden"
              >
                <div className="relative w-full h-full lg:max-w-[440px] lg:mx-auto bg-black overflow-hidden">
                  {/* Video Player */}
                  <video
                    ref={(el) => {
                      videoRefs.current[reel.key] = el;
                    }}
                    src={reel.videoUrl}
                    loop
                    playsInline
                    muted={isMuted || Boolean(reel.music?.url)}
                    preload={isActive ? 'auto' : 'metadata'}
                    onClick={() => {
                      if (!isActive) return;
                      setPausedByTap((prev) => !prev);
                    }}
                    className="w-full h-full object-cover cursor-pointer"
                  />

                  {/* Bottom gradient for crisp text contrast */}
                  <div className="absolute inset-x-0 bottom-0 h-60 bg-gradient-to-t from-black/90 via-black/45 to-transparent pointer-events-none" />

                  {/* Center Paused Indicator */}
                  {isActive && pausedByTap && (
                    <button
                      type="button"
                      onClick={() => setPausedByTap(false)}
                      aria-label="Play video"
                      className="absolute inset-0 m-auto w-16 h-16 rounded-full bg-black/55 border border-white/25 text-white flex items-center justify-center shadow-2xl cursor-pointer"
                    >
                      <Play className="w-8 h-8 fill-white ml-1" />
                    </button>
                  )}

                  {/* Right Side Action Rail: Like, Comment, Share, Sound */}
                  <div className="absolute right-3 bottom-6 z-20 flex flex-col items-center gap-4">
                    {/* Like (Heart) */}
                    <button
                      type="button"
                      onClick={() => onTapReact(reel.postId)}
                      aria-label={isLiked ? 'Unlike video' : 'Like video'}
                      className="flex flex-col items-center gap-1 cursor-pointer group"
                    >
                      <span
                        className={`w-12 h-12 rounded-full flex items-center justify-center backdrop-blur-sm transition-transform active:scale-90 ${
                          isLiked
                            ? 'bg-[#fe2c55]/25 text-[#fe2c55]'
                            : 'bg-black/45 hover:bg-black/65 text-white'
                        }`}
                      >
                        <Heart
                          className={`w-6 h-6 ${
                            isLiked ? 'fill-[#fe2c55] text-[#fe2c55]' : ''
                          }`}
                        />
                      </span>
                      <span className="text-xs font-bold text-white drop-shadow tabular-nums">
                        {totalLikes}
                      </span>
                    </button>

                    {/* Comment */}
                    <button
                      type="button"
                      onClick={() => setCommentsReel(reel)}
                      aria-label="Open comments"
                      className="flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="w-12 h-12 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center backdrop-blur-sm transition-transform active:scale-90">
                        <MessageCircle className="w-6 h-6" />
                      </span>
                      <span className="text-xs font-bold text-white drop-shadow tabular-nums">
                        {reelComments.length}
                      </span>
                    </button>

                    {/* Share */}
                    <button
                      type="button"
                      onClick={() =>
                        onShare({
                          key: reel.key,
                          postId: reel.postId,
                          type: 'video',
                          mediaUrl: reel.videoUrl,
                          caption: reel.caption,
                          username: reel.username,
                          createdAt: reel.createdAt,
                        })
                      }
                      aria-label="Share video"
                      className="flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="w-12 h-12 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center backdrop-blur-sm transition-transform active:scale-90">
                        <Share2 className="w-6 h-6" />
                      </span>
                      <span className="text-xs font-bold text-white drop-shadow">
                        Share
                      </span>
                    </button>

                    {/* Mute / Unmute */}
                    <button
                      type="button"
                      onClick={() => setIsMuted((prev) => !prev)}
                      aria-label={isMuted ? 'Unmute video' : 'Mute video'}
                      className="flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center backdrop-blur-sm">
                        {isMuted ? (
                          <VolumeX className="w-4 h-4 text-zinc-300" />
                        ) : (
                          <Volume2 className="w-4 h-4 text-[#25D366]" />
                        )}
                      </span>
                    </button>
                  </div>

                  {/* Bottom Left Overlay: Creator Photo + Name + Follow + Caption + Music */}
                  <div className="absolute left-4 right-20 bottom-6 z-20 flex flex-col items-start gap-2.5">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() =>
                          onViewUserProfile(reel.username, reel.creator)
                        }
                        className="flex items-center gap-2.5 text-left cursor-pointer group"
                      >
                        <Avatar
                          src={creatorAvatar}
                          name={creatorName}
                          sizeClass="w-10 h-10"
                          textClass="text-xs"
                          ringClass="border-2 border-white/60 shadow"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-white drop-shadow leading-tight group-hover:underline truncate max-w-[170px]">
                            {creatorName}
                          </p>
                          <p className="text-[11px] text-zinc-300 drop-shadow truncate max-w-[170px]">
                            @{reel.username}
                          </p>
                        </div>
                      </button>

                      {!isOwnVideo && (
                        <button
                          type="button"
                          onClick={() => handleToggleFollow(reel)}
                          className={`min-h-[30px] px-3 rounded-full text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors shadow ${
                            isFollowing
                              ? 'bg-white/20 text-white border border-white/30'
                              : 'bg-[#fe2c55] hover:bg-[#e11d48] text-white'
                          }`}
                        >
                          {isFollowing ? (
                            <>
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Following</span>
                            </>
                          ) : (
                            <>
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>Follow</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {reel.caption && (
                      <p
                        onClick={() =>
                          setExpandedCaptions((prev) => ({
                            ...prev,
                            [reel.key]: !prev[reel.key],
                          }))
                        }
                        className={`text-sm text-white/95 drop-shadow leading-snug cursor-pointer ${
                          isCaptionExpanded ? '' : 'line-clamp-2'
                        }`}
                      >
                        {reel.caption}
                      </p>
                    )}

                    {/* Music Pill */}
                    <div className="inline-flex items-center gap-2 rounded-full bg-black/55 border border-white/15 px-3 py-1.5 max-w-full backdrop-blur-sm">
                      <Music className="w-3.5 h-3.5 text-[#fe2c55] shrink-0" />
                      <span className="text-xs font-semibold text-white truncate">
                        {musicTitle}
                      </span>
                    </div>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Smooth Facebook-style Comments Bottom Sheet */}
      {commentsReel && (
        <CommentsBottomSheet
          isOpen={Boolean(commentsReel)}
          postId={commentsReel.postId}
          authorUsername={commentsReel.username}
          comments={drawerComments}
          currentUser={currentUser}
          profilesByUsername={profilesByUsername}
          onClose={() => setCommentsReel(null)}
          onAddComment={onAddComment}
          onEditComment={onEditComment}
          onDeleteComment={onDeleteComment}
        />
      )}

      {/* Upload Short Video Modal inside ZamPlay */}
      {showUploadModal && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Upload ZamPlay Reel"
        >
          <form
            onSubmit={handleSubmitUpload}
            className="w-full max-w-md max-h-[90dvh] rounded-3xl bg-[#141417] border border-white/15 text-white flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-[#fe2c55] flex items-center justify-center">
                  <Play className="w-3.5 h-3.5 fill-white text-white ml-0.5" />
                </span>
                <h2 className="text-base font-extrabold text-white">
                  Upload to ZamPlay
                </h2>
              </div>
              <button
                type="button"
                disabled={uploading}
                onClick={closeUploadModal}
                aria-label="Close upload modal"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                onChange={handlePickUploadFile}
                disabled={uploading}
                className="hidden"
              />

              {uploadPreviewUrl && uploadFile ? (
                <div className="relative rounded-2xl overflow-hidden bg-black border border-white/15">
                  <video
                    src={uploadPreviewUrl}
                    controls
                    playsInline
                    className="w-full max-h-[38dvh] object-contain bg-black"
                  />
                  {!uploading && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-2 w-full py-2 text-xs font-semibold text-zinc-300 hover:text-white bg-zinc-900 border-t border-white/10 cursor-pointer"
                    >
                      Change Video ({(uploadFile.size / (1024 * 1024)).toFixed(1)} MB)
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full min-h-[170px] rounded-2xl border border-dashed border-white/25 bg-zinc-900/70 hover:bg-zinc-900 hover:border-white/45 flex flex-col items-center justify-center gap-2.5 p-5 text-center cursor-pointer"
                >
                  <div className="w-12 h-12 rounded-2xl bg-[#fe2c55]/15 text-[#fe2c55] flex items-center justify-center">
                    <Film className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">
                      Choose a short video from phone
                    </p>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      MP4, MOV, or WebM
                    </p>
                  </div>
                </button>
              )}

              <div>
                <label
                  htmlFor="zamplay-caption"
                  className="block text-xs font-bold text-zinc-300 mb-1.5"
                >
                  Caption
                </label>
                <textarea
                  id="zamplay-caption"
                  rows={2}
                  maxLength={300}
                  value={uploadCaption}
                  onChange={(e) => setUploadCaption(e.target.value)}
                  disabled={uploading}
                  placeholder="Write a caption for your reel..."
                  className="w-full rounded-xl bg-zinc-900 border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#fe2c55] resize-none"
                />
              </div>

              <div>
                <p className="text-xs font-bold text-zinc-300 mb-2 flex items-center gap-1.5">
                  <Music className="w-3.5 h-3.5 text-[#fe2c55]" />
                  <span>Add Music</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => setSelectedSongId('original')}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer border ${
                      selectedSongId === 'original'
                        ? 'bg-white text-zinc-950 border-white'
                        : 'bg-zinc-900 text-zinc-300 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    Original Sound
                  </button>
                  {ALL_STORY_SONGS.slice(0, 5).map((song) => {
                    const active = selectedSongId === song.id;
                    return (
                      <button
                        key={song.id}
                        type="button"
                        disabled={uploading}
                        onClick={() => setSelectedSongId(song.id)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer border inline-flex items-center gap-1 ${
                          active
                            ? 'bg-[#fe2c55] text-white border-[#fe2c55]'
                            : 'bg-zinc-900 text-zinc-300 border-white/10 hover:bg-white/10'
                        }`}
                      >
                        <Music className="w-3 h-3" />
                        <span>{song.shortName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {uploadError && (
                <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{uploadError}</span>
                </div>
              )}
            </div>

            <div className="px-5 py-4 border-t border-white/10 bg-zinc-950 flex items-center gap-3">
              <button
                type="button"
                disabled={uploading}
                onClick={closeUploadModal}
                className="flex-1 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-zinc-200 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploading || !uploadFile}
                className="flex-1 min-h-[44px] rounded-xl bg-[#fe2c55] hover:bg-[#e11d48] disabled:bg-zinc-800 disabled:text-zinc-500 text-sm font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {uploading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Uploading...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    <span>Post Reel</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
