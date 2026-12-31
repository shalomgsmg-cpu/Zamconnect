export interface VideoComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export const REACTION_EMOJIS = ['❤️', '😂', '😮', '😢', '😡', '👍'] as const;
export type ReactionEmoji = (typeof REACTION_EMOJIS)[number];

export const REACTION_LABELS: Record<ReactionEmoji, string> = {
  '❤️': 'Like',
  '😂': 'Haha',
  '😮': 'Wow',
  '😢': 'Sad',
  '😡': 'Angry',
  '👍': 'Thumbs up',
};

export type ReactionCounts = Partial<Record<ReactionEmoji, number>>;

export interface PostReactionState {
  reacts: ReactionCounts;
  myReact: ReactionEmoji | null;
}

interface StoredReactionPost {
  reacts: ReactionCounts;
  byUser: Record<string, ReactionEmoji>;
}

interface EngagementStore {
  likes: Record<string, { liked: boolean; count: number }>;
  reactions?: Record<string, StoredReactionPost>;
  comments: Record<string, VideoComment[]>;
}

const STORAGE_KEY = 'zamconnect_video_engagement_v1';

function readStore(): EngagementStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { likes: {}, reactions: {}, comments: {} };
    const parsed = JSON.parse(raw) as Partial<EngagementStore>;
    return {
      likes: parsed.likes && typeof parsed.likes === 'object' ? parsed.likes : {},
      reactions:
        parsed.reactions && typeof parsed.reactions === 'object'
          ? parsed.reactions
          : {},
      comments:
        parsed.comments && typeof parsed.comments === 'object'
          ? parsed.comments
          : {},
    };
  } catch {
    return { likes: {}, reactions: {}, comments: {} };
  }
}

function writeStore(store: EngagementStore): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

export function getVideoKey(video: { id?: string | number; video_url: string }): string {
  return video.id !== undefined ? String(video.id) : video.video_url;
}

function getNormalizedUserKey(userId?: string): string {
  return (userId || 'anon').trim().toLowerCase() || 'anon';
}

function ensureReactionBucket(
  store: EngagementStore,
  postKey: string,
  userKey: string
): StoredReactionPost {
  if (!store.reactions) store.reactions = {};
  const existing = store.reactions[postKey];
  if (existing && typeof existing === 'object') {
    return {
      reacts: existing.reacts && typeof existing.reacts === 'object' ? { ...existing.reacts } : {},
      byUser: existing.byUser && typeof existing.byUser === 'object' ? { ...existing.byUser } : {},
    };
  }

  // Migrate legacy single-heart state if present
  const legacy = store.likes[postKey];
  const reacts: ReactionCounts = {};
  const byUser: Record<string, ReactionEmoji> = {};
  if (legacy && legacy.count > 0) {
    reacts['❤️'] = legacy.count;
  }
  if (legacy?.liked) {
    byUser[userKey] = '❤️';
    if (!reacts['❤️']) reacts['❤️'] = 1;
  }
  return { reacts, byUser };
}

export function getReactionState(
  postKey: string,
  userId?: string
): PostReactionState {
  const store = readStore();
  const userKey = getNormalizedUserKey(userId);
  const bucket = ensureReactionBucket(store, postKey, userKey);
  return {
    reacts: bucket.reacts,
    myReact: bucket.byUser[userKey] ?? null,
  };
}

export function applyReaction(
  postKey: string,
  emoji: ReactionEmoji,
  userId?: string
): PostReactionState {
  const store = readStore();
  const userKey = getNormalizedUserKey(userId);
  const bucket = ensureReactionBucket(store, postKey, userKey);
  const prev = bucket.byUser[userKey] ?? null;

  if (prev === emoji) {
    bucket.reacts[emoji] = Math.max(0, (bucket.reacts[emoji] ?? 0) - 1);
    delete bucket.byUser[userKey];
  } else {
    if (prev) {
      bucket.reacts[prev] = Math.max(0, (bucket.reacts[prev] ?? 0) - 1);
    }
    bucket.reacts[emoji] = (bucket.reacts[emoji] ?? 0) + 1;
    bucket.byUser[userKey] = emoji;
  }

  if (!store.reactions) store.reactions = {};
  store.reactions[postKey] = bucket;

  const totalCount = REACTION_EMOJIS.reduce(
    (sum, item) => sum + Math.max(0, bucket.reacts[item] ?? 0),
    0
  );
  store.likes[postKey] = {
    liked: Boolean(bucket.byUser[userKey]),
    count: totalCount,
  };

  writeStore(store);
  return {
    reacts: bucket.reacts,
    myReact: bucket.byUser[userKey] ?? null,
  };
}

export function tapReactButton(
  postKey: string,
  userId?: string
): PostReactionState {
  const current = getReactionState(postKey, userId);
  // Tap to unlike if already reacted; otherwise quick-like with ❤️
  const targetEmoji: ReactionEmoji = current.myReact ?? '❤️';
  return applyReaction(postKey, targetEmoji, userId);
}

export function getLikeState(videoKey: string): { liked: boolean; count: number } {
  const state = getReactionState(videoKey);
  const count = REACTION_EMOJIS.reduce(
    (sum, emoji) => sum + Math.max(0, state.reacts[emoji] ?? 0),
    0
  );
  return { liked: Boolean(state.myReact), count };
}

export function toggleLikeState(videoKey: string): { liked: boolean; count: number } {
  const next = tapReactButton(videoKey);
  const count = REACTION_EMOJIS.reduce(
    (sum, emoji) => sum + Math.max(0, next.reacts[emoji] ?? 0),
    0
  );
  return { liked: Boolean(next.myReact), count };
}

export function getComments(videoKey: string): VideoComment[] {
  const store = readStore();
  return store.comments[videoKey] ?? [];
}

export function addComment(
  videoKey: string,
  text: string,
  author: string = 'User'
): VideoComment[] {
  const store = readStore();
  const existing = store.comments[videoKey] ?? [];
  const nextComment: VideoComment = {
    id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    author: author.trim() || 'User',
    text: text.trim(),
    createdAt: new Date().toISOString(),
  };
  const updated = [nextComment, ...existing];
  store.comments[videoKey] = updated;
  writeStore(store);
  return updated;
}

export function formatRelativeTime(isoString?: string): string {
  if (!isoString) return 'Just now';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

const FOLLOWS_STORAGE_KEY = 'zamconnect_follows_v1';

function readFollowsStore(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(FOLLOWS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (Array.isArray(v)) {
        clean[k] = v.filter((id): id is string => typeof id === 'string');
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function getFollowState(
  currentUserId: string,
  targetUserId: string
): boolean {
  const me = currentUserId.trim().toLowerCase();
  const target = targetUserId.trim().toLowerCase();
  if (!me || !target || me === target) return false;
  const store = readFollowsStore();
  return (store[me] ?? []).includes(target);
}

export function toggleFollowState(
  currentUserId: string,
  targetUserId: string
): boolean {
  const me = currentUserId.trim().toLowerCase();
  const target = targetUserId.trim().toLowerCase();
  if (!me || !target || me === target) return false;
  const store = readFollowsStore();
  const current = new Set(store[me] ?? []);
  let nextFollowing: boolean;
  if (current.has(target)) {
    current.delete(target);
    nextFollowing = false;
  } else {
    current.add(target);
    nextFollowing = true;
  }
  store[me] = Array.from(current);
  try {
    localStorage.setItem(FOLLOWS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
  return nextFollowing;
}

export function getFollowingCount(userId: string): number {
  const me = userId.trim().toLowerCase();
  if (!me) return 0;
  const store = readFollowsStore();
  return (store[me] ?? []).length;
}

export function getFollowersCount(userId: string): number {
  const target = userId.trim().toLowerCase();
  if (!target) return 0;
  const store = readFollowsStore();
  let count = 0;
  for (const [follower, list] of Object.entries(store)) {
    if (follower !== target && list.includes(target)) {
      count += 1;
    }
  }
  return count;
}

const BIOS_STORAGE_KEY = 'zamconnect_bios_v1';

export function getLocalBio(userId: string): string {
  const key = userId.trim().toLowerCase();
  if (!key) return '';
  try {
    const raw = localStorage.getItem(BIOS_STORAGE_KEY);
    if (!raw) return '';
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return typeof parsed[key] === 'string' ? parsed[key] : '';
  } catch {
    return '';
  }
}

export function setLocalBio(userId: string, bio: string): void {
  const key = userId.trim().toLowerCase();
  if (!key) return;
  try {
    const raw = localStorage.getItem(BIOS_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    parsed[key] = bio.trim();
    localStorage.setItem(BIOS_STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage quota errors
  }
}

