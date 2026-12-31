import React from 'react';
import { Plus, Sparkles, Play, Music } from 'lucide-react';
import { ProfileRecord, StoryRecord, extractStoryMusic } from '../lib/supabase.ts';
import { formatRelativeTime } from '../lib/engagement.ts';
import { useBasicMode } from '../lib/basicMode.tsx';
import { Avatar } from './Avatar.tsx';

interface StoriesPageProps {
  currentUser: ProfileRecord;
  stories: StoryRecord[];
  profilesByUsername: Record<string, ProfileRecord>;
  onAddStory: () => void;
  onOpenStory: (index: number) => void;
}

export const StoriesPage: React.FC<StoriesPageProps> = ({
  currentUser,
  stories,
  profilesByUsername,
  onAddStory,
  onOpenStory,
}) => {
  const { basicMode } = useBasicMode();

  return (
    <div className="min-h-dvh w-full bg-[#09090b] text-white pb-24 lg:pb-12">
      <header className="sticky top-0 z-20 flex items-center justify-between gap-4 px-4 sm:px-6 h-14 border-b border-white/10 bg-[#09090b]">
        <div>
          <h1 className="text-base font-bold tracking-tight text-white">
            Stories
          </h1>
        </div>
        <button
          type="button"
          onClick={onAddStory}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-lg bg-[#fe2c55] hover:bg-[#e11d48] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>Add Story</span>
        </button>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-6">
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm text-zinc-400">
            Active for 24 hours · {stories.length}{' '}
            {stories.length === 1 ? 'story' : 'stories'}
          </p>
        </div>

        {basicMode ? (
          <div className="flex flex-col gap-2">
            {stories.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#141417] px-4 py-8 text-center text-sm text-zinc-400">
                No stories loaded in Basic Mode. Turn off Basic Mode or tap
                Refresh on Home to check updates.
              </div>
            ) : (
              stories.map((story, idx) => {
                const { cleanCaption, music } = extractStoryMusic(story);
                return (
                  <button
                    key={story.id !== undefined ? String(story.id) : story.media_url}
                    type="button"
                    onClick={() => onOpenStory(idx)}
                    className="w-full rounded-xl border border-white/10 bg-[#141417] px-4 py-3 text-left flex items-center justify-between gap-3 cursor-pointer hover:bg-white/[0.04]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate flex items-center gap-1.5">
                        <span>@{story.username}</span>
                        {music && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-white/10 text-emerald-300 font-semibold inline-flex items-center gap-1">
                            <Music className="w-2.5 h-2.5" />
                            <span className="truncate max-w-[90px]">{music.name}</span>
                          </span>
                        )}
                        <span className="font-normal text-xs text-zinc-400">
                          · {formatRelativeTime(story.created_at)}
                        </span>
                      </p>
                      <p className="text-xs text-zinc-300 mt-0.5 truncate">
                        {cleanCaption ||
                          `[${story.media_type === 'video' ? 'Video' : 'Photo'} hidden in Basic Mode]`}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-zinc-400 shrink-0">
                      Read
                    </span>
                  </button>
                );
              })
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
            {/* + Your Story card */}
            <button
              type="button"
              onClick={onAddStory}
              className="group relative aspect-[9/16] rounded-2xl overflow-hidden bg-[#141417] border border-white/10 hover:border-white/25 transition-colors cursor-pointer flex flex-col justify-between text-left"
            >
              <div className="flex-1 w-full flex items-center justify-center bg-gradient-to-b from-zinc-800/60 to-[#141417]">
                <Avatar
                  src={currentUser.avatar_url}
                  name={currentUser.full_name}
                  sizeClass="w-16 h-16"
                  textClass="text-2xl"
                  ringClass="border-2 border-white/20"
                />
              </div>
              <div className="relative px-3.5 pb-4 pt-6 flex flex-col items-center text-center gap-2 border-t border-white/10 bg-[#18181b]">
                <span className="absolute -top-5 left-1/2 -translate-x-1/2 w-10 h-10 rounded-full bg-[#fe2c55] group-hover:scale-105 transition-transform border-4 border-[#18181b] flex items-center justify-center text-white">
                  <Plus className="w-5 h-5 stroke-[2.5]" />
                </span>
                <span className="text-sm font-bold text-white mt-1">
                  Create Story
                </span>
                <span className="text-xs text-zinc-400">Photo or video</span>
              </div>
            </button>

            {/* Active Stories */}
            {stories.map((story, idx) => {
              const creator = profilesByUsername[story.username.toLowerCase()];
              const { cleanCaption, music } = extractStoryMusic(story);

              return (
                <button
                  key={story.id !== undefined ? String(story.id) : story.media_url}
                  type="button"
                  onClick={() => onOpenStory(idx)}
                  className="group relative aspect-[9/16] rounded-2xl overflow-hidden bg-black border border-white/10 hover:border-[#fe2c55]/70 transition-colors cursor-pointer text-left"
                >
                  {story.media_type === 'video' ? (
                    <video
                      src={story.media_url}
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                    />
                  ) : (
                    <img
                      src={story.media_url}
                      alt={cleanCaption || `Story by ${story.username}`}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                    />
                  )}

                  <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/85" />

                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                    <div className="p-[2px] rounded-full bg-gradient-to-tr from-[#fe2c55] to-amber-400">
                      <div className="p-[1.5px] rounded-full bg-[#09090b]">
                        <Avatar
                          src={creator?.avatar_url}
                          name={creator?.full_name || story.username}
                          sizeClass="w-8 h-8"
                          textClass="text-xs"
                          ringClass=""
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {music && (
                        <span
                          title={`Song: ${music.name}`}
                          className="px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-sm text-[10px] text-white font-semibold flex items-center gap-1 border border-white/20"
                        >
                          <Music className="w-3 h-3 text-[#fe2c55]" />
                          <span className="max-w-[70px] truncate">{music.name}</span>
                        </span>
                      )}
                      {story.media_type === 'video' && (
                        <span className="w-7 h-7 rounded-full bg-black/60 backdrop-blur-sm flex items-center justify-center text-white">
                          <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="absolute inset-x-0 bottom-0 p-3">
                    <p className="text-sm font-bold text-white truncate drop-shadow">
                      @{story.username}
                    </p>
                    <p className="text-[11px] text-zinc-300 mt-0.5">
                      {formatRelativeTime(story.created_at)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {!basicMode && stories.length === 0 && (
          <div className="mt-8 rounded-2xl border border-white/10 bg-[#141417] px-6 py-10 text-center flex flex-col items-center gap-2.5">
            <Sparkles className="w-6 h-6 text-zinc-400" />
            <p className="text-sm font-semibold text-white">
              No active stories right now
            </p>
            <p className="text-xs text-zinc-400 max-w-xs">
              Share a photo or short video story — it disappears automatically
              after 24 hours.
            </p>
          </div>
        )}
      </main>
    </div>
  );
};
