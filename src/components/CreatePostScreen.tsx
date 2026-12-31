import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Film,
  Image as ImageIcon,
  Type,
  Upload,
  X,
  AlertCircle,
  Loader2,
  Send,
} from 'lucide-react';
import {
  FeedItem,
  ProfileRecord,
  TEXT_POST_STYLES,
  getTextPostClass,
  isImageFile,
  isVideoFile,
  sanitizeUserError,
  uploadAndSaveVideo,
  uploadAndSavePhotoPost,
  saveTextPost,
} from '../lib/supabase.ts';
import { Avatar } from './Avatar.tsx';

type CreateTab = 'video' | 'photo' | 'text';

interface CreatePostScreenProps {
  profile: ProfileRecord;
  isAdmin?: boolean;
  onBack: () => void;
  onCreated: (item: FeedItem) => void;
}

export const CreatePostScreen: React.FC<CreatePostScreenProps> = ({
  profile,
  isAdmin = false,
  onBack,
  onCreated,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [tab, setTab] = useState<CreateTab>('video');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [bgStyle, setBgStyle] = useState<string>(TEXT_POST_STYLES[0].id);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const clearMedia = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl(null);
    setError('');
  };

  const handleTabChange = (nextTab: CreateTab) => {
    if (submitting || nextTab === tab) return;
    setTab(nextTab);
    clearMedia();
    setError('');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError('');
    if (tab === 'video' && !isVideoFile(file)) {
      setError('Please pick a valid video file from your gallery.');
      return;
    }
    if (tab === 'photo' && !isImageFile(file)) {
      setError('Please pick a valid photo or meme image (JPG, PNG, WebP, or GIF).');
      return;
    }
    if (file.size === 0) {
      setError('The selected file is empty. Please choose another file.');
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');

    setSubmitting(true);
    try {
      let created: FeedItem;
      if (tab === 'video') {
        if (!selectedFile) throw new Error('Please choose a video first.');
        created = await uploadAndSaveVideo(selectedFile, caption, profile.username);
      } else if (tab === 'photo') {
        if (!selectedFile) throw new Error('Please choose a photo or meme first.');
        created = await uploadAndSavePhotoPost(
          selectedFile,
          caption,
          profile.username,
          profile.id,
          profile.full_name || profile.username
        );
      } else {
        if (!caption.trim()) throw new Error('Please write something for your post.');
        created = await saveTextPost(
          caption,
          bgStyle,
          profile.username,
          profile.id,
          profile.full_name || profile.username
        );
      }
      setCaption('');
      clearMedia();
      onCreated(created);
    } catch (err) {
      console.error('Failed to publish post:', err);
      const realMsg = err instanceof Error ? err.message : String(err);
      setError(realMsg || 'Could not publish your post right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const canSubmit =
    !submitting &&
    (tab === 'text' ? caption.trim().length > 0 : Boolean(selectedFile));

  return (
    <div className="min-h-dvh w-full bg-[#09090b] text-white flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-20 flex items-center justify-between gap-4 px-4 sm:px-6 h-14 border-b border-white/10 bg-[#09090b]/95 backdrop-blur-md">
        <button
          type="button"
          onClick={onBack}
          disabled={submitting}
          className="inline-flex items-center gap-2 min-h-[44px] px-2 -ml-2 text-sm font-medium text-zinc-300 hover:text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>Home</span>
        </button>

        <h1 className="text-base font-bold tracking-tight text-white whitespace-nowrap">
          Create Post
        </h1>

        <div className="w-16" aria-hidden="true" />
      </header>

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-5 pb-28 lg:pb-12">
        {/* Post Type Selector */}
        <div
          className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#141417] border border-white/10 mb-6"
          role="tablist"
          aria-label="Post type"
        >
          {(
            [
              { id: 'video', label: 'Video', icon: <Film className="w-4 h-4" /> },
              {
                id: 'photo',
                label: 'Photo',
                icon: <ImageIcon className="w-4 h-4" />,
              },
              { id: 'text', label: 'Text', icon: <Type className="w-4 h-4" /> },
            ] as { id: CreateTab; label: string; icon: React.ReactNode }[]
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleTabChange(item.id)}
                className={`min-h-[42px] rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white text-zinc-950'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Author Row */}
        <div className="flex items-center gap-3 mb-5">
          <Avatar src={profile.avatar_url} name={profile.full_name} />
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">
              {profile.full_name}
            </p>
            <p className="text-xs text-zinc-400 truncate">
              @{profile.username}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          {/* VIDEO OR PHOTO PICKER */}
          {tab !== 'text' && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept={tab === 'video' ? 'video/*' : 'image/*'}
                onChange={handleFileChange}
                disabled={submitting}
                className="hidden"
              />

              {previewUrl && selectedFile ? (
                <div className="relative rounded-2xl overflow-hidden bg-black border border-white/10">
                  {tab === 'video' ? (
                    <video
                      src={previewUrl}
                      controls
                      playsInline
                      className="w-full max-h-[55dvh] object-contain bg-black"
                    />
                  ) : (
                    <img
                      src={previewUrl}
                      alt="Selected photo preview"
                      className="w-full max-h-[55dvh] object-contain bg-black"
                    />
                  )}
                  {!submitting && (
                    <button
                      type="button"
                      onClick={clearMedia}
                      aria-label="Remove selected media"
                      className="absolute top-3 right-3 w-10 h-10 rounded-full bg-black/75 hover:bg-black text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  )}
                  <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-white/10 bg-[#141417]">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">
                        {selectedFile.name}
                      </p>
                      <p className="text-xs text-zinc-400 tabular-nums mt-0.5">
                        {(selectedFile.size / (1024 * 1024)).toFixed(1)} MB
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={submitting}
                      className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                    >
                      Change
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full min-h-[260px] rounded-2xl border border-dashed border-white/20 bg-[#141417] hover:border-white/40 hover:bg-[#1a1a1e] flex flex-col items-center justify-center gap-3 px-6 text-center transition-colors cursor-pointer"
                >
                  <div className="w-14 h-14 rounded-2xl bg-white/10 text-white flex items-center justify-center">
                    {tab === 'video' ? (
                      <Film className="w-7 h-7" />
                    ) : (
                      <ImageIcon className="w-7 h-7" />
                    )}
                  </div>
                  <div>
                    <p className="text-base font-semibold text-white">
                      {tab === 'video'
                        ? 'Choose a video from your gallery'
                        : 'Choose a photo or meme from your gallery'}
                    </p>
                    <p className="text-xs text-zinc-400 mt-1">
                      {tab === 'video'
                        ? 'MP4, MOV, or WebM'
                        : 'JPG, PNG, WebP, or GIF'}
                    </p>
                  </div>
                </button>
              )}

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="post-caption"
                    className="text-sm font-semibold text-zinc-200"
                  >
                    Caption
                  </label>
                  <span className="text-xs text-zinc-500 tabular-nums">
                    {caption.length}/500
                  </span>
                </div>
                <textarea
                  id="post-caption"
                  rows={3}
                  maxLength={500}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  disabled={submitting}
                  placeholder={
                    tab === 'video'
                      ? 'Write a caption for your video...'
                      : 'Say something about this photo or meme...'
                  }
                  className="w-full rounded-xl bg-[#141417] border border-white/10 px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#fe2c55] resize-none"
                />
              </div>
            </>
          )}

          {/* COLORED TEXT POST COMPOSER */}
          {tab === 'text' && (
            <>
              <div
                className={`w-full min-h-[280px] rounded-2xl p-6 flex items-center justify-center shadow-lg transition-colors ${getTextPostClass(
                  bgStyle
                )}`}
              >
                <textarea
                  rows={4}
                  maxLength={400}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  disabled={submitting}
                  placeholder="What's on your mind?"
                  aria-label="Text post content"
                  className="w-full bg-transparent text-center text-2xl sm:text-3xl font-bold text-white placeholder:text-white/60 focus:outline-none resize-none leading-snug"
                />
              </div>

              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2.5" aria-label="Background color">
                  {TEXT_POST_STYLES.map((style) => {
                    const active = bgStyle === style.id;
                    return (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() => setBgStyle(style.id)}
                        aria-label={`${style.label} background`}
                        className={`w-9 h-9 rounded-full cursor-pointer transition-transform ${
                          style.className
                        } ${
                          active
                            ? 'ring-2 ring-white ring-offset-2 ring-offset-[#09090b] scale-110'
                            : 'opacity-80 hover:opacity-100'
                        }`}
                      />
                    );
                  })}
                </div>
                <span className="text-xs text-zinc-500 tabular-nums">
                  {caption.length}/400
                </span>
              </div>
            </>
          )}

          {error && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-200 flex items-start gap-2.5 break-words">
              <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={!canSubmit}
              className="flex-1 min-h-[48px] px-6 py-3 rounded-xl bg-[#fe2c55] hover:bg-[#e11d48] disabled:bg-zinc-800 disabled:text-zinc-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Publishing...</span>
                </>
              ) : (
                <>
                  {tab === 'text' ? (
                    <Send className="w-4 h-4" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>
                    {tab === 'video'
                      ? 'Post Video'
                      : tab === 'photo'
                      ? 'Post Photo'
                      : 'Publish Post'}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
};
