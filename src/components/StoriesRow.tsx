import React from 'react';
import { Plus } from 'lucide-react';
import { ProfileRecord, StoryRecord } from '../lib/supabase.ts';
import { useBasicMode } from '../lib/basicMode.tsx';
import { Avatar } from './Avatar.tsx';

interface StoriesRowProps {
  currentUser: ProfileRecord;
  stories: StoryRecord[];
  profilesByUsername: Record<string, ProfileRecord>;
  onAddStory: () => void;
  onOpenStory: (index: number) => void;
}

export const StoriesRow: React.FC<StoriesRowProps> = ({
  currentUser,
  stories,
  profilesByUsername,
  onAddStory,
  onOpenStory,
}) => {
  const { basicMode } = useBasicMode();

  if (basicMode) {
    return (
      <div
        className="flex items-center gap-2 overflow-x-auto no-scrollbar px-3 py-2 border-b border-white/10"
        aria-label="Stories (text mode)"
      >
        <button
          type="button"
          onClick={onAddStory}
          className="px-3 py-1.5 rounded-lg bg-[#141417] border border-white/15 text-xs font-bold text-white inline-flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5 text-[#fe2c55]" />
          <span>Your Story</span>
        </button>
        {stories.length === 0 ? (
          <span className="text-xs text-zinc-500 whitespace-nowrap">
            Stories text-only in Basic Mode
          </span>
        ) : (
          stories.map((story, idx) => (
            <button
              key={story.id !== undefined ? String(story.id) : story.media_url}
              type="button"
              onClick={() => onOpenStory(idx)}
              className="px-3 py-1.5 rounded-lg bg-[#141417] border border-white/10 text-xs font-medium text-zinc-200 hover:text-white shrink-0 cursor-pointer whitespace-nowrap"
            >
              @{story.username}
            </button>
          ))
        )}
      </div>
    );
  }

  return (
    <div
      className="flex items-start gap-3.5 overflow-x-auto no-scrollbar px-4 py-3.5 border-b border-white/10"
      aria-label="Stories"
    >
      {/* + Your Story circle */}
      <button
        type="button"
        onClick={onAddStory}
        className="flex flex-col items-center gap-1.5 shrink-0 w-[68px] cursor-pointer group focus-visible:outline-none"
      >
        <div className="relative p-[2px] rounded-full">
          <Avatar
            src={currentUser.avatar_url}
            name={currentUser.full_name}
            sizeClass="w-15 h-15"
            textClass="text-lg"
            ringClass="border border-white/20"
          />
          <span className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-[#fe2c55] text-white border-2 border-[#09090b] flex items-center justify-center group-hover:scale-105 transition-transform">
            <Plus className="w-3.5 h-3.5 stroke-[3]" />
          </span>
        </div>
        <span className="text-[11px] font-medium text-zinc-300 truncate w-full text-center">
          Your Story
        </span>
      </button>

      {/* Active 24h stories */}
      {stories.map((story, idx) => {
        const creator = profilesByUsername[story.username.toLowerCase()];
        return (
          <button
            key={story.id !== undefined ? String(story.id) : story.media_url}
            type="button"
            onClick={() => onOpenStory(idx)}
            className="flex flex-col items-center gap-1.5 shrink-0 w-[68px] cursor-pointer group focus-visible:outline-none"
          >
            <div className="p-[2.5px] rounded-full bg-gradient-to-tr from-[#fe2c55] via-rose-500 to-amber-400 group-hover:scale-105 transition-transform">
              <div className="p-[2px] rounded-full bg-[#09090b]">
                <Avatar
                  src={creator?.avatar_url}
                  name={creator?.full_name || story.username}
                  sizeClass="w-[54px] h-[54px]"
                  textClass="text-base"
                  ringClass=""
                />
              </div>
            </div>
            <span className="text-[11px] font-medium text-zinc-200 truncate w-full text-center">
              {story.username}
            </span>
          </button>
        );
      })}
    </div>
  );
};
