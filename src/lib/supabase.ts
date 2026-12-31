import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = 'https://xnuybwekgptruosoqwkh.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_2CQw2BOexbLOehAwHlz7PQ_UcwLISOj';
export const SUPABASE_BUCKET = 'zamconnect';
export const SUPABASE_VIDEOS_TABLE = 'videos';
export const SUPABASE_POSTS_TABLE = 'posts';
export const SUPABASE_PROFILES_TABLE = 'profiles';
export const SUPABASE_COMMENTS_TABLE = 'comments';
export const SUPABASE_STORIES_TABLE = 'stories';
export const SUPABASE_MESSAGES_TABLE = 'messages';
export const SUPABASE_REPORTS_TABLE = 'reports';
export const SUPABASE_BANNED_USERS_TABLE = 'banned_users';
export const SUPABASE_LOGIN_LOGS_TABLE = 'login_logs';
export const SUPABASE_FRIEND_REQUESTS_TABLE = 'friend_requests';
export const SUPABASE_SETTINGS_TABLE = 'app_settings';

export const ADMIN_EMAIL = 'shalomgsmg@gmail.com';
const MAINTENANCE_STORAGE_KEY = 'zamconnect_maintenance_mode_v1';

export function isAdminEmail(email?: string | null): boolean {
  return (email || '').trim().toLowerCase() === ADMIN_EMAIL;
}

const INTERNAL_ERROR_RE =
  /supabase|row-level security|\brls\b|\bpolicy\b|\bpolicies\b|\bsql\b|postgres|pg_|relation\s+"|schema\b|\bcolumn\b|permission denied|violates|constraint|\bbucket\b|auth\.uid|sender_id|receiver_id|post_id|xnuybwekgptruosoqwkh|friend_requests|login_logs|app_settings|'posts'|'stories'|'comments'|'reports'|'messages'|'videos'|'profiles'|profiles table|posts table|videos table|comments table|stories table|messages table|reports table|public\./i;

const UUID_RE =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

export function sanitizeUserError(
  rawMessage: unknown,
  isAdmin: boolean,
  fallback: string = 'Something went wrong. Please try again.'
): string {
  const msg =
    rawMessage instanceof Error
      ? rawMessage.message
      : typeof rawMessage === 'string'
      ? rawMessage
      : '';
  const trimmed = msg.trim();
  if (!trimmed) return fallback;
  if (isAdmin) return trimmed;
  if (INTERNAL_ERROR_RE.test(trimmed) || UUID_RE.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

export type PostType = 'video' | 'photo' | 'text';

export interface VideoRecord {
  id?: string | number;
  video_url: string;
  caption: string | null;
  username: string | null;
  created_at?: string;
}

export interface PostRecord {
  id?: string | number;
  user_id?: string;
  author_name?: string;
  content?: string;
  text?: string;
  image_url?: string | null;
  post_type: 'photo' | 'text';
  media_url?: string | null;
  caption: string;
  bg_style?: string | null;
  username: string;
  created_at?: string;
}

export interface FeedItem {
  key: string;
  postId: string;
  type: PostType;
  mediaUrl?: string | null;
  caption: string;
  bgStyle?: string | null;
  username: string;
  authorName?: string;
  userId?: string;
  createdAt?: string;
}

export interface CommentRecord {
  id?: string | number;
  post_id: string;
  user_id?: string;
  username: string;
  text: string;
  content?: string;
  avatar_url?: string | null;
  created_at?: string;
}

export interface StoryMusicMeta {
  name: string;
  url: string;
}

export interface StoryRecord {
  id?: string | number;
  media_url: string;
  media_type: 'image' | 'video';
  caption?: string | null;
  username: string;
  expires_at?: string;
  created_at?: string;
  music_name?: string | null;
  music_url?: string | null;
}

const STORY_MUSIC_PREFIX = '[[zm:music:';
const STORY_MUSIC_SUFFIX = ']]';

export function encodeStoryMusicInCaption(
  caption: string | null | undefined,
  music: StoryMusicMeta | null | undefined
): string | null {
  const cleanCap = (caption || '').trim();
  if (!music || !music.url) return cleanCap || null;
  const json = JSON.stringify({ name: music.name, url: music.url });
  const tag = `${STORY_MUSIC_PREFIX}${json}${STORY_MUSIC_SUFFIX}`;
  return cleanCap ? `${cleanCap}\n${tag}` : tag;
}

export function extractCaptionMusic(
  caption: string | null | undefined
): { cleanCaption: string; music: StoryMusicMeta | null } {
  const raw = caption || '';
  const startIdx = raw.indexOf(STORY_MUSIC_PREFIX);
  if (startIdx === -1) {
    return { cleanCaption: raw.trim(), music: null };
  }
  const endIdx = raw.indexOf(STORY_MUSIC_SUFFIX, startIdx);
  if (endIdx === -1) {
    return { cleanCaption: raw.trim(), music: null };
  }

  try {
    const jsonStr = raw.substring(startIdx + STORY_MUSIC_PREFIX.length, endIdx);
    const parsed = JSON.parse(jsonStr) as { name?: string; url?: string };
    const cleanCap = (
      raw.substring(0, startIdx) +
      raw.substring(endIdx + STORY_MUSIC_SUFFIX.length)
    ).trim();
    if (parsed.name && parsed.url) {
      return {
        cleanCaption: cleanCap,
        music: { name: parsed.name, url: parsed.url },
      };
    }
  } catch {
    // ignore parse error
  }

  return { cleanCaption: raw.trim(), music: null };
}

export function extractStoryMusic(
  story: StoryRecord
): { cleanCaption: string | null; music: StoryMusicMeta | null } {
  if (story.music_name && story.music_url) {
    return {
      cleanCaption: story.caption ?? null,
      music: { name: story.music_name, url: story.music_url },
    };
  }

  const parsed = extractCaptionMusic(story.caption);
  return {
    cleanCaption: parsed.cleanCaption || null,
    music: parsed.music,
  };
}

export interface MessageRecord {
  id?: string | number;
  sender_id: string;
  receiver_id: string;
  content?: string;
  text: string;
  image_url?: string | null;
  is_read?: boolean;
  created_at?: string;
}

export type FriendRequestStatus = 'pending' | 'accepted' | 'rejected';

export interface FriendRequestRecord {
  id: string;
  sender_id: string;
  receiver_id: string;
  status: FriendRequestStatus;
  created_at?: string;
}

export type FriendshipRelation =
  | { kind: 'self' }
  | { kind: 'friends'; request: FriendRequestRecord }
  | { kind: 'outgoing_pending'; request: FriendRequestRecord }
  | { kind: 'incoming_pending'; request: FriendRequestRecord }
  | { kind: 'outgoing_declined'; request: FriendRequestRecord }
  | { kind: 'none' };

export interface ReportRecord {
  id?: string | number;
  reporter_id?: string | null;
  reported_user_id?: string | null;
  post_id: string;
  post_type?: string | null;
  reporter_username?: string | null;
  reported_username?: string | null;
  reason: string;
  details?: string | null;
  status?: string | null;
  created_at?: string;
}

export interface LoginLogRecord {
  id?: string | number;
  user_email: string;
  device: string;
  user_agent?: string | null;
  login_time: string;
}

export interface ProfileRecord {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
  bio?: string | null;
  email?: string | null;
  is_admin?: boolean;
  is_banned?: boolean;
  created_at?: string | null;
  last_login_at?: string | null;
}

export const TEXT_POST_STYLES: { id: string; label: string; className: string }[] = [
  {
    id: 'crimson',
    label: 'Crimson',
    className: 'bg-gradient-to-br from-[#be123c] via-[#e11d48] to-[#9f1239] text-white',
  },
  {
    id: 'ocean',
    label: 'Ocean',
    className: 'bg-gradient-to-br from-[#0f4c81] via-[#1d4ed8] to-[#0e7490] text-white',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    className: 'bg-gradient-to-br from-[#065f46] via-[#047857] to-[#0f766e] text-white',
  },
  {
    id: 'amber',
    label: 'Amber',
    className: 'bg-gradient-to-br from-[#b45309] via-[#d97706] to-[#9a3412] text-white',
  },
  {
    id: 'plum',
    label: 'Plum',
    className: 'bg-gradient-to-br from-[#581c87] via-[#7e22ce] to-[#86198f] text-white',
  },
  {
    id: 'slate',
    label: 'Carbon',
    className: 'bg-gradient-to-br from-[#18181b] via-[#27272a] to-[#09090b] text-white',
  },
];

export function getTextPostClass(styleId?: string | null): string {
  const found = TEXT_POST_STYLES.find((s) => s.id === styleId);
  return found ? found.className : TEXT_POST_STYLES[0].className;
}

const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|mkv|ogg|3gp|avi)$/i;
const IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|heic|heif)$/i;
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export function isVideoFile(file: File): boolean {
  return file.type.startsWith('video/') || VIDEO_EXT_RE.test(file.name);
}

export function isImageFile(file: File): boolean {
  return file.type.startsWith('image/') || IMAGE_EXT_RE.test(file.name);
}

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9._]/g, '');
}

function formatStorageError(prefix: string, message: string): Error {
  if (message.toLowerCase().includes('bucket not found')) {
    return new Error(
      `${prefix}: Bucket 'zamconnect' was not found in Supabase Storage (xnuybwekgptruosoqwkh). Check that it exists, is spelled exactly 'zamconnect' (all lowercase), and is set to Public.`
    );
  }
  return new Error(`${prefix}: ${message}`);
}

async function uploadToZamconnectBucket(
  file: File,
  folder: string,
  upsert: boolean = false
): Promise<string> {
  const safeName = (file.name || 'media').replace(/[^a-zA-Z0-9._-]/g, '_');
  const fileName = `${folder ? `${folder}/` : ''}${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 8)}_${safeName}`;
  const contentType =
    file.type || (isVideoFile(file) ? 'video/mp4' : 'image/jpeg');

  const { error: uploadError } = await supabase.storage
    .from('zamconnect')
    .upload(fileName, file, {
      cacheControl: '3600',
      upsert,
      contentType,
    });

  if (uploadError) {
    throw formatStorageError('Storage upload failed', uploadError.message);
  }

  const { data: urlData } = supabase.storage
    .from('zamconnect')
    .getPublicUrl(fileName);

  const publicUrl = urlData?.publicUrl;
  if (!publicUrl) {
    throw new Error('Uploaded file, but could not generate a public URL.');
  }

  return publicUrl;
}

// ---- AUTH & PROFILES ----

export async function signUpWithProfile(params: {
  fullName: string;
  username: string;
  email: string;
  password: string;
}): Promise<{ profile: ProfileRecord | null; needsEmailConfirmation: boolean }> {
  const cleanFullName = params.fullName.trim();
  const cleanUsername = normalizeUsername(params.username);
  const cleanEmail = params.email.trim().toLowerCase();

  if (!cleanFullName) throw new Error('Please enter your full name.');
  if (!cleanUsername || cleanUsername.length < 3) {
    throw new Error(
      'Username must be at least 3 characters (letters, numbers, dot, or underscore).'
    );
  }
  if (!cleanEmail) throw new Error('Please enter your email address.');
  if (params.password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }

  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password: params.password,
    options: {
      data: {
        full_name: cleanFullName,
        display_name: cleanFullName,
        username: cleanUsername,
      },
    },
  });

  if (error) {
    throw new Error(error.message || 'Sign up failed.');
  }

  if (!data.user) {
    throw new Error('Account could not be created. Please try again.');
  }

  const profile: ProfileRecord = {
    id: data.user.id,
    username: cleanUsername,
    full_name: cleanFullName,
    email: cleanEmail,
    avatar_url: null,
    created_at: new Date().toISOString(),
  };

  if (data.session) {
    // Only insert if no profile row already exists (never overwrite existing data)
    const existing = await fetchProfile(data.user.id).catch(() => null);
    if (!existing) {
      const profileError = await insertProfileIfMissing(profile);
      if (profileError) {
        console.warn('Account created, but client profile insert failed:', profileError.message);
      }
    }
    await recordLoginLog(cleanEmail).catch(() => undefined);
    return { profile: existing ?? profile, needsEmailConfirmation: false };
  }

  await insertProfileIfMissing(profile).catch(() => null);
  return { profile: null, needsEmailConfirmation: true };
}

export function detectDevice(userAgent?: string): 'Android' | 'iPhone' | 'Web' {
  const ua = (
    userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '')
  ).toLowerCase();
  if (ua.includes('android')) return 'Android';
  if (ua.includes('iphone') || ua.includes('ipad') || ua.includes('ipod')) {
    return 'iPhone';
  }
  return 'Web';
}

export async function recordLoginLog(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return;

  const userAgent =
    typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const device = detectDevice(userAgent);
  const loginTime = new Date().toISOString();

  const { error } = await supabase.from(SUPABASE_LOGIN_LOGS_TABLE).insert({
    user_email: cleanEmail,
    device,
    user_agent: userAgent,
    login_time: loginTime,
  });

  if (error) {
    // Fallback if optional user_agent column isn't present
    const msg = (error.message || '').toLowerCase();
    if (msg.includes('user_agent')) {
      const retry = await supabase.from(SUPABASE_LOGIN_LOGS_TABLE).insert({
        user_email: cleanEmail,
        device,
        login_time: loginTime,
      });
      if (retry.error) {
        console.warn('Could not save login log:', retry.error.message);
      }
    } else {
      console.warn('Could not save login log:', error.message);
    }
  }
}

export async function signInWithEmail(email: string, password: string): Promise<string> {
  const cleanEmail = email.trim().toLowerCase();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });

  if (error) {
    throw new Error(error.message || 'Invalid email or password.');
  }
  if (!data.user) {
    throw new Error('Could not sign in. Please try again.');
  }

  // Record login event in login_logs (never blocks sign-in if table isn't ready yet)
  await recordLoginLog(data.user.email || cleanEmail).catch(() => undefined);

  return data.user.id;
}

export async function signOutUser(): Promise<void> {
  await supabase.auth.signOut();
}

function normalizeProfileRow(row: Record<string, unknown>): ProfileRecord {
  const username = String(row.username ?? '').trim();
  const email = typeof row.email === 'string' ? row.email : null;
  const fullName =
    typeof row.full_name === 'string' && row.full_name.trim()
      ? row.full_name.trim()
      : typeof row.display_name === 'string' && row.display_name.trim()
      ? row.display_name.trim()
      : username || (email ? email.split('@')[0] : '');
  return {
    id: String(row.id ?? '').trim(),
    username: username || (email ? email.split('@')[0] : ''),
    full_name: fullName,
    avatar_url: typeof row.avatar_url === 'string' && row.avatar_url.trim() ? row.avatar_url.trim() : null,
    bio: typeof row.bio === 'string' ? row.bio : null,
    email,
    is_admin: row.is_admin === true,
    is_banned: row.is_banned === true,
    created_at: typeof row.created_at === 'string' ? row.created_at : null,
    last_login_at: typeof row.last_login_at === 'string' ? row.last_login_at : null,
  };
}

async function insertProfileIfMissing(
  profile: ProfileRecord
): Promise<{ message: string } | null> {
  const candidates: Record<string, unknown>[] = [
    {
      id: profile.id,
      username: profile.username,
      full_name: profile.full_name,
      display_name: profile.full_name,
      email: profile.email ?? null,
      avatar_url: profile.avatar_url ?? null,
      bio: profile.bio ?? null,
    },
    {
      id: profile.id,
      username: profile.username,
      full_name: profile.full_name,
      display_name: profile.full_name,
      email: profile.email ?? null,
      avatar_url: profile.avatar_url ?? null,
    },
    {
      id: profile.id,
      username: profile.username,
      full_name: profile.full_name,
      email: profile.email ?? null,
      avatar_url: profile.avatar_url ?? null,
    },
    {
      id: profile.id,
      username: profile.username,
      display_name: profile.full_name,
      email: profile.email ?? null,
      avatar_url: profile.avatar_url ?? null,
    },
    {
      id: profile.id,
      username: profile.username,
      full_name: profile.full_name,
      avatar_url: profile.avatar_url ?? null,
    },
  ];

  let lastError: string | null = null;
  for (const payload of candidates) {
    // Use INSERT (never upsert) so an existing profile row can never be overwritten.
    const { error } = await supabase
      .from(SUPABASE_PROFILES_TABLE)
      .insert(payload);
    if (!error) return null;
    const code = (error.code || '').toUpperCase();
    const msg = (error.message || '').toLowerCase();
    // Duplicate key means a profile row already exists — keep it intact!
    if (code === '23505' || msg.includes('duplicate key') || msg.includes('already exists')) {
      return null;
    }
    lastError = error.message;
    // Only retry another shape when a column does not exist in schema
    if (
      !msg.includes('column') &&
      !msg.includes('display_name') &&
      !msg.includes('full_name') &&
      !msg.includes('email') &&
      !msg.includes('bio')
    ) {
      break;
    }
  }

  return lastError ? { message: lastError } : null;
}

export async function fetchProfileByEmail(email: string): Promise<ProfileRecord | null> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return null;

  const { data, error } = await supabase
    .from(SUPABASE_PROFILES_TABLE)
    .select('*')
    .ilike('email', cleanEmail)
    .maybeSingle();

  if (error) {
    const msg = (error.message || '').toLowerCase();
    if (msg.includes('email') || msg.includes('is_admin') || msg.includes('is_banned')) {
      console.warn('profiles email/admin lookup skipped:', error.message);
      return null;
    }
    throw new Error(error.message || 'Could not verify profile by email.');
  }

  return data ? normalizeProfileRow(data as Record<string, unknown>) : null;
}

export async function fetchProfile(userId: string): Promise<ProfileRecord | null> {
  const cleanId = (userId || '').trim();
  if (!cleanId) return null;

  const { data, error } = await supabase
    .from(SUPABASE_PROFILES_TABLE)
    .select('*')
    .eq('id', cleanId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message || 'Could not load user profile.');
  }

  return data ? normalizeProfileRow(data as Record<string, unknown>) : null;
}

export async function ensureProfile(user: {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
}): Promise<ProfileRecord> {
  let existing: ProfileRecord | null = null;
  let fetchFailed = false;

  // 1. Always check public.profiles where id = logged-in user id FIRST
  try {
    existing = await fetchProfile(user.id);
  } catch (firstErr) {
    console.warn('First profile fetch failed, retrying:', firstErr);
    try {
      existing = await fetchProfile(user.id);
    } catch (retryErr) {
      fetchFailed = true;
      console.warn('Profile fetch failed on login; refusing to overwrite:', retryErr);
    }
  }

  // 2. If profile exists, LOAD and return it immediately without overwriting anything
  if (existing) {
    return {
      ...existing,
      email: existing.email ?? user.email ?? null,
    };
  }

  const metaFullName =
    typeof user.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()
      ? user.user_metadata.full_name.trim()
      : user.email?.split('@')[0] || 'Member';
  const rawMetaUsername =
    typeof user.user_metadata?.username === 'string' && user.user_metadata.username.trim()
      ? user.user_metadata.username
      : user.email?.split('@')[0] || user.id.slice(0, 8);
  const metaUsername = normalizeUsername(rawMetaUsername) || `user_${user.id.slice(0, 6)}`;
  const metaBio =
    typeof user.user_metadata?.bio === 'string' ? user.user_metadata.bio : null;
  const metaAvatar =
    typeof user.user_metadata?.avatar_url === 'string' && user.user_metadata.avatar_url.trim()
      ? user.user_metadata.avatar_url.trim()
      : null;

  // 3. If the SELECT query failed transiently, DO NOT create/overwrite in Supabase
  if (fetchFailed) {
    return {
      id: user.id,
      username: metaUsername,
      full_name: metaFullName,
      avatar_url: metaAvatar,
      bio: metaBio,
      email: user.email ?? null,
      is_admin: isAdminEmail(user.email),
      is_banned: false,
    };
  }

  // 4. Double-check by email before inserting (in case an account row already exists)
  const byEmail = user.email
    ? await fetchProfileByEmail(user.email).catch(() => null)
    : null;
  if (byEmail) {
    return {
      ...byEmail,
      id: user.id,
      email: byEmail.email ?? user.email ?? null,
    };
  }

  // 5. Confirmed NO profile exists for this id — create one using INSERT only
  const newProfile: ProfileRecord = {
    id: user.id,
    username: metaUsername,
    full_name: metaFullName,
    avatar_url: metaAvatar,
    bio: metaBio,
    email: user.email ?? null,
    is_admin: false,
    is_banned: false,
  };

  const insertErr = await insertProfileIfMissing(newProfile);
  if (insertErr) {
    console.warn('Could not insert new profile row:', insertErr.message);
  }

  // Re-fetch from Supabase so we return the exact persisted database row
  const confirmed = await fetchProfile(user.id).catch(() => null);
  return confirmed ?? newProfile;
}

export async function fetchAllProfiles(): Promise<ProfileRecord[]> {
  const { data, error } = await supabase
    .from(SUPABASE_PROFILES_TABLE)
    .select('*')
    .order('username', { ascending: true });

  if (error) {
    // Fallback without order if username column order fails
    const unordered = await supabase.from(SUPABASE_PROFILES_TABLE).select('*');
    if (unordered.error || !unordered.data) {
      console.warn('Could not load profiles:', error.message);
      return [];
    }
    return unordered.data.map((r) =>
      normalizeProfileRow(r as Record<string, unknown>)
    );
  }

  return (data ?? []).map((r) =>
    normalizeProfileRow(r as Record<string, unknown>)
  );
}

export async function searchProfiles(query: string): Promise<ProfileRecord[]> {
  const trimmed = query.trim();
  if (!trimmed) {
    const { data, error } = await supabase
      .from(SUPABASE_PROFILES_TABLE)
      .select('*')
      .order('username', { ascending: true });

    if (error) {
      throw new Error(`Could not load users from profiles table: ${error.message}`);
    }
    return (data ?? []).map((r) =>
      normalizeProfileRow(r as Record<string, unknown>)
    );
  }

  // Strip PostgREST filter delimiters so user input can't break .or() syntax
  const safe = trimmed.replace(/[(),%]/g, ' ').trim();
  if (!safe) return [];
  const pattern = `%${safe}%`;

  const { data, error } = await supabase
    .from(SUPABASE_PROFILES_TABLE)
    .select('*')
    .or(`username.ilike.${pattern},full_name.ilike.${pattern},email.ilike.${pattern}`)
    .order('username', { ascending: true });

  if (error) {
    const msg = (error.message || '').toLowerCase();
    if (msg.includes('email') || msg.includes('full_name') || msg.includes('display_name')) {
      const retry = await supabase
        .from(SUPABASE_PROFILES_TABLE)
        .select('*')
        .or(`username.ilike.${pattern},display_name.ilike.${pattern},email.ilike.${pattern}`)
        .order('username', { ascending: true });
      if (!retry.error) {
        return (retry.data ?? []).map((r) =>
          normalizeProfileRow(r as Record<string, unknown>)
        );
      }
      const minimal = await supabase
        .from(SUPABASE_PROFILES_TABLE)
        .select('*')
        .ilike('username', pattern)
        .order('username', { ascending: true });
      if (minimal.error) {
        throw new Error(`Could not search profiles: ${minimal.error.message}`);
      }
      return (minimal.data ?? []).map((r) =>
        normalizeProfileRow(r as Record<string, unknown>)
      );
    }
    throw new Error(`Could not search profiles: ${error.message}`);
  }

  return (data ?? []).map((r) =>
    normalizeProfileRow(r as Record<string, unknown>)
  );
}

export async function uploadProfileAvatar(userId: string, file: File): Promise<string> {
  const { data: authData, error: authErr } = await supabase.auth.getUser();
  const editingUserId = (authData?.user?.id || '').trim().toLowerCase();
  const profileUserId = (userId || '').trim().toLowerCase();

  if (authErr || !editingUserId) {
    throw new Error('Please log in to update your profile photo.');
  }
  if (!profileUserId || editingUserId !== profileUserId) {
    throw new Error("You cannot edit someone else's profile");
  }

  if (!isImageFile(file)) {
    throw new Error('Please choose a valid image file (JPG, PNG, WebP, or GIF).');
  }
  if (file.size === 0 || file.size > 10 * 1024 * 1024) {
    throw new Error('Please choose an image smaller than 10 MB.');
  }

  const verifiedUserId = authData.user.id;
  const publicUrl = await uploadToZamconnectBucket(file, `avatars/${verifiedUserId}`, true);

  const { data: updatedRow, error: updateError } = await supabase
    .from(SUPABASE_PROFILES_TABLE)
    .update({ avatar_url: publicUrl })
    .eq('id', verifiedUserId)
    .select('*')
    .maybeSingle();

  if (updateError) {
    throw new Error(`Could not save avatar to profile: ${updateError.message}`);
  }

  // If no row existed yet in public.profiles, insert one with the uploaded avatar
  if (!updatedRow) {
    const email = authData.user.email || null;
    const rawUsername =
      typeof authData.user.user_metadata?.username === 'string'
        ? authData.user.user_metadata.username
        : email?.split('@')[0] || `user_${verifiedUserId.slice(0, 6)}`;
    const fullName =
      typeof authData.user.user_metadata?.full_name === 'string'
        ? authData.user.user_metadata.full_name
        : rawUsername;
    await insertProfileIfMissing({
      id: verifiedUserId,
      username: normalizeUsername(rawUsername) || `user_${verifiedUserId.slice(0, 6)}`,
      full_name: fullName,
      avatar_url: publicUrl,
      email,
    });
  }

  await supabase.auth
    .updateUser({
      data: {
        avatar_url: publicUrl,
      },
    })
    .catch(() => undefined);

  return publicUrl;
}

export async function updateProfileDetails(
  userId: string,
  updates: { fullName: string; username: string; bio?: string }
): Promise<{ fullName: string; username: string; bio: string; avatarUrl?: string | null }> {
  const { data: authData, error: authErr } = await supabase.auth.getUser();
  const editingUserId = (authData?.user?.id || '').trim().toLowerCase();
  const profileUserId = (userId || '').trim().toLowerCase();

  if (authErr || !editingUserId) {
    throw new Error('Please log in to edit your profile.');
  }
  if (!profileUserId || editingUserId !== profileUserId) {
    throw new Error("You cannot edit someone else's profile");
  }

  const cleanFullName = updates.fullName.trim();
  const cleanUsername = normalizeUsername(updates.username);
  const cleanBio = (updates.bio ?? '').trim();

  if (!cleanFullName) {
    throw new Error('Please enter your display name.');
  }
  if (!cleanUsername || cleanUsername.length < 3) {
    throw new Error(
      'Username must be at least 3 characters (letters, numbers, dot, or underscore).'
    );
  }

  const verifiedUserId = authData.user.id;
  const candidates: Record<string, unknown>[] = [
    {
      username: cleanUsername,
      full_name: cleanFullName,
      display_name: cleanFullName,
      bio: cleanBio,
    },
    {
      username: cleanUsername,
      full_name: cleanFullName,
      bio: cleanBio,
    },
    {
      username: cleanUsername,
      full_name: cleanFullName,
      display_name: cleanFullName,
    },
    {
      username: cleanUsername,
      full_name: cleanFullName,
    },
    {
      username: cleanUsername,
      display_name: cleanFullName,
    },
  ];

  let lastError: string | null = null;
  let savedRow: Record<string, unknown> | null = null;
  let bioSavedToDb = false;

  for (const payload of candidates) {
    const { data, error } = await supabase
      .from(SUPABASE_PROFILES_TABLE)
      .update(payload)
      .eq('id', verifiedUserId)
      .select('*')
      .maybeSingle();

    if (!error) {
      lastError = null;
      savedRow = (data as Record<string, unknown> | null) ?? null;
      bioSavedToDb = 'bio' in payload;
      break;
    }
    lastError = error.message;
    const msg = (error.message || '').toLowerCase();
    if (
      !msg.includes('column') &&
      !msg.includes('display_name') &&
      !msg.includes('full_name') &&
      !msg.includes('bio')
    ) {
      break;
    }
  }

  if (lastError) {
    throw new Error(`Could not update profile: ${lastError}`);
  }

  // If the profile row didn't exist yet in public.profiles, create it now with these details
  if (!savedRow) {
    await insertProfileIfMissing({
      id: verifiedUserId,
      username: cleanUsername,
      full_name: cleanFullName,
      bio: cleanBio,
      email: authData.user.email ?? null,
      avatar_url:
        typeof authData.user.user_metadata?.avatar_url === 'string'
          ? authData.user.user_metadata.avatar_url
          : null,
    });
    const refetched = await fetchProfile(verifiedUserId).catch(() => null);
    if (refetched) {
      savedRow = refetched as unknown as Record<string, unknown>;
    }
  }

  await supabase.auth
    .updateUser({
      data: {
        full_name: cleanFullName,
        display_name: cleanFullName,
        username: cleanUsername,
        bio: cleanBio,
      },
    })
    .catch(() => undefined);

  if (savedRow) {
    const normalized = normalizeProfileRow(savedRow);
    return {
      fullName: normalized.full_name || cleanFullName,
      username: normalized.username || cleanUsername,
      bio: bioSavedToDb ? (normalized.bio ?? cleanBio) : cleanBio,
      avatarUrl: normalized.avatar_url,
    };
  }

  return { fullName: cleanFullName, username: cleanUsername, bio: cleanBio };
}

// ---- VIDEOS (unchanged `videos` table + `zamconnect` bucket) ----

export async function fetchVideos(): Promise<VideoRecord[]> {
  const { data, error } = await supabase
    .from(SUPABASE_VIDEOS_TABLE)
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message || 'Could not load videos from Supabase.');
  }

  return (data ?? []) as VideoRecord[];
}

export async function uploadAndSaveVideo(
  file: File,
  caption: string,
  username: string,
  music?: StoryMusicMeta | null
): Promise<FeedItem> {
  const cleanUsername = username.trim();
  if (!cleanUsername) throw new Error('Please log in before uploading a video.');
  if (!isVideoFile(file)) {
    throw new Error('Please choose a valid video file from your gallery.');
  }
  if (file.size === 0) {
    throw new Error('The selected video file is empty. Please choose another video.');
  }

  const publicUrl = await uploadToZamconnectBucket(file, '');
  const encodedCaption = encodeStoryMusicInCaption(caption, music) ?? '';

  const payload = {
    video_url: publicUrl,
    caption: encodedCaption,
    username: cleanUsername,
  };

  const { data: inserted, error: insertError } = await supabase
    .from(SUPABASE_VIDEOS_TABLE)
    .insert(payload)
    .select('*')
    .single();

  if (insertError) {
    throw new Error(`Video uploaded, but saving to database failed: ${insertError.message}`);
  }

  const row = (inserted ?? { ...payload, created_at: new Date().toISOString() }) as VideoRecord;
  const postId = `video_${row.id !== undefined ? String(row.id) : row.video_url}`;
  const { cleanCaption } = extractCaptionMusic(row.caption);
  return {
    key: postId,
    postId,
    type: 'video',
    mediaUrl: row.video_url,
    caption: cleanCaption,
    username: row.username || cleanUsername,
    createdAt: row.created_at,
  };
}

// ---- PHOTO / MEME & TEXT POSTS (`posts` table) ----

export function normalizePostRow(row: Record<string, unknown>): PostRecord {
  const content =
    typeof row.content === 'string' && row.content.trim()
      ? row.content.trim()
      : typeof row.text === 'string' && row.text.trim()
      ? row.text.trim()
      : typeof row.caption === 'string' && row.caption.trim()
      ? row.caption.trim()
      : '';

  const imageUrl =
    typeof row.image_url === 'string' && row.image_url.trim()
      ? row.image_url.trim()
      : typeof row.media_url === 'string' && row.media_url.trim()
      ? row.media_url.trim()
      : null;

  const authorName =
    typeof row.author_name === 'string' && row.author_name.trim()
      ? row.author_name.trim()
      : typeof row.username === 'string' && row.username.trim()
      ? row.username.trim()
      : 'User';

  const cleanUsername =
    typeof row.username === 'string' && row.username.trim()
      ? row.username.trim().replace(/^@/, '')
      : authorName.replace(/^@/, '');

  const postType: 'photo' | 'text' =
    row.post_type === 'photo' || Boolean(imageUrl) ? 'photo' : 'text';

  const createdAt =
    typeof row.created_at === 'string' && row.created_at.trim()
      ? row.created_at
      : new Date().toISOString();

  return {
    id: row.id as string | number | undefined,
    user_id: typeof row.user_id === 'string' ? row.user_id : undefined,
    author_name: authorName,
    content,
    text: content,
    image_url: imageUrl,
    post_type: postType,
    media_url: imageUrl,
    caption: content,
    bg_style: typeof row.bg_style === 'string' ? row.bg_style : null,
    username: cleanUsername,
    created_at: createdAt,
  };
}

export async function fetchPosts(options?: {
  textOnly?: boolean;
}): Promise<PostRecord[]> {
  let query = supabase
    .from(SUPABASE_POSTS_TABLE)
    .select('*')
    .order('created_at', { ascending: false });

  if (options?.textOnly) {
    query = query.is('image_url', null);
  }

  const { data, error } = await query;

  if (error) {
    console.warn('Could not load posts table:', error.message);
    return [];
  }

  return ((data ?? []) as Record<string, unknown>[]).map(normalizePostRow);
}

export async function uploadAndSavePhotoPost(
  file: File,
  caption: string,
  username: string,
  userId?: string,
  authorName?: string
): Promise<FeedItem> {
  const cleanUsername = username.trim().replace(/^@/, '');
  const cleanCaption = caption.trim();
  const cleanAuthorName =
    (authorName || '').trim() || cleanUsername || 'User';

  if (!cleanUsername) throw new Error('Please log in before posting.');
  if (!isImageFile(file)) {
    throw new Error('Please choose a valid image file (JPG, PNG, WebP, or GIF).');
  }
  if (file.size === 0) {
    throw new Error('The selected image file is empty. Please choose another image.');
  }

  let resolvedUserId = (userId || '').trim();
  if (!resolvedUserId) {
    try {
      const { data: authData } = await supabase.auth.getUser();
      resolvedUserId = authData?.user?.id || '';
    } catch {
      // ignore
    }
  }
  if (!resolvedUserId) {
    resolvedUserId = cleanUsername;
  }

  const publicUrl = await uploadToZamconnectBucket(file, 'photos');

  let inserted: Record<string, unknown> | null = null;
  let lastError: { message: string; details?: string | null; hint?: string | null } | null = null;

  // Insert matching posts table schema: id, user_id, author_name, content, text, image_url
  const { data: d1, error: e1 } = await supabase
    .from(SUPABASE_POSTS_TABLE)
    .insert({
      user_id: resolvedUserId,
      author_name: cleanAuthorName,
      content: cleanCaption,
      text: cleanCaption,
      image_url: publicUrl,
      media_url: publicUrl,
      username: cleanUsername,
      caption: cleanCaption,
    })
    .select('*')
    .single();

  if (!e1 && d1) {
    inserted = d1 as Record<string, unknown>;
  } else {
    if (e1) lastError = e1;
    const { data: d2, error: e2 } = await supabase
      .from(SUPABASE_POSTS_TABLE)
      .insert({
        user_id: resolvedUserId,
        author_name: cleanAuthorName,
        content: cleanCaption,
        text: cleanCaption,
        image_url: publicUrl,
      })
      .select('*')
      .single();

    if (!e2 && d2) {
      inserted = d2 as Record<string, unknown>;
    } else if (e2) {
      lastError = e2;
    }
  }

  if (!inserted) {
    const errorDetails = [lastError?.message, lastError?.details, lastError?.hint]
      .filter(Boolean)
      .join(' - ');
    throw new Error(`Photo uploaded, but saving to posts table failed: ${errorDetails || 'Unknown error'}`);
  }

  const row = normalizePostRow(inserted);
  const postId = `post_${row.id !== undefined ? String(row.id) : publicUrl}`;
  return {
    key: postId,
    postId,
    type: 'photo',
    mediaUrl: row.media_url || publicUrl,
    caption: row.caption || cleanCaption,
    username: row.username || cleanUsername,
    authorName: row.author_name || cleanAuthorName,
    userId: row.user_id || resolvedUserId,
    createdAt: row.created_at,
  };
}

export async function saveTextPost(
  caption: string,
  bgStyle: string,
  username: string,
  userId?: string,
  authorName?: string
): Promise<FeedItem> {
  const cleanUsername = username.trim().replace(/^@/, '');
  const cleanCaption = caption.trim();
  const cleanAuthorName =
    (authorName || '').trim() || cleanUsername || 'User';

  if (!cleanUsername) throw new Error('Please log in before posting.');
  if (!cleanCaption) throw new Error('Please write something for your post.');

  let resolvedUserId = (userId || '').trim();
  if (!resolvedUserId) {
    try {
      const { data: authData } = await supabase.auth.getUser();
      resolvedUserId = authData?.user?.id || '';
    } catch {
      // ignore
    }
  }
  if (!resolvedUserId) {
    resolvedUserId = cleanUsername;
  }

  let inserted: Record<string, unknown> | null = null;
  let lastError: { message: string; details?: string | null; hint?: string | null } | null = null;

  // Insert matching posts table schema: id, user_id, author_name, content, text, image_url
  const { data: d1, error: e1 } = await supabase
    .from(SUPABASE_POSTS_TABLE)
    .insert({
      user_id: resolvedUserId,
      author_name: cleanAuthorName,
      content: cleanCaption,
      text: cleanCaption,
      image_url: null,
      username: cleanUsername,
      caption: cleanCaption,
    })
    .select('*')
    .single();

  if (!e1 && d1) {
    inserted = d1 as Record<string, unknown>;
  } else {
    if (e1) lastError = e1;
    // Strict schema: user_id, author_name, content, text, image_url
    const { data: d2, error: e2 } = await supabase
      .from(SUPABASE_POSTS_TABLE)
      .insert({
        user_id: resolvedUserId,
        author_name: cleanAuthorName,
        content: cleanCaption,
        text: cleanCaption,
        image_url: null,
      })
      .select('*')
      .single();

    if (!e2 && d2) {
      inserted = d2 as Record<string, unknown>;
    } else {
      if (e2) lastError = e2;
      const { data: d3, error: e3 } = await supabase
        .from(SUPABASE_POSTS_TABLE)
        .insert({
          user_id: resolvedUserId,
          author_name: cleanAuthorName,
          content: cleanCaption,
          text: cleanCaption,
        })
        .select('*')
        .single();

      if (!e3 && d3) {
        inserted = d3 as Record<string, unknown>;
      } else if (e3) {
        lastError = e3;
      }
    }
  }

  if (!inserted) {
    const errorDetails = [lastError?.message, lastError?.details, lastError?.hint]
      .filter(Boolean)
      .join(' - ');
    throw new Error(`Failed to save post to 'posts' table: ${errorDetails || 'Unknown database error'}`);
  }

  const row = normalizePostRow(inserted);
  const postId = `post_${row.id !== undefined ? String(row.id) : Date.now()}`;
  return {
    key: postId,
    postId,
    type: 'text',
    caption: row.caption || cleanCaption,
    bgStyle: bgStyle,
    username: row.username || cleanUsername,
    authorName: row.author_name || cleanAuthorName,
    userId: row.user_id || resolvedUserId,
    createdAt: row.created_at,
  };
}

export function mergeFeedItems(videos: VideoRecord[], posts: PostRecord[]): FeedItem[] {
  const videoItems: FeedItem[] = videos.map((v) => {
    const postId = `video_${v.id !== undefined ? String(v.id) : v.video_url}`;
    const { cleanCaption } = extractCaptionMusic(v.caption);
    return {
      key: postId,
      postId,
      type: 'video',
      mediaUrl: v.video_url,
      caption: cleanCaption,
      username: v.username || 'User',
      createdAt: v.created_at,
    };
  });

  const postItems: FeedItem[] = posts.map((p) => {
    const postId = `post_${p.id !== undefined ? String(p.id) : `${p.created_at}_${p.username}`}`;
    const cleanContent = p.content || p.text || p.caption || '';
    const cleanMedia = p.image_url || p.media_url || null;
    const author = p.author_name || p.username || 'User';
    return {
      key: postId,
      postId,
      type: p.post_type === 'photo' || Boolean(cleanMedia) ? 'photo' : 'text',
      mediaUrl: cleanMedia,
      caption: cleanContent,
      bgStyle: p.bg_style,
      username: p.username || author,
      authorName: author,
      userId: p.user_id,
      createdAt: p.created_at,
    };
  });

  const combined = [...videoItems, ...postItems];
  combined.sort((a, b) => {
    const aMs = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const bMs = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return bMs - aMs;
  });
  return combined;
}

// ---- COMMENTS (`comments` table) ----

export function normalizeCommentRow(row: Record<string, unknown>): CommentRecord {
  const cleanText =
    typeof row.text === 'string' && row.text.trim()
      ? row.text.trim()
      : typeof row.content === 'string' && row.content.trim()
      ? row.content.trim()
      : '';

  return {
    id: row.id as string | number | undefined,
    post_id: String(row.post_id ?? ''),
    user_id: typeof row.user_id === 'string' && row.user_id.trim() ? row.user_id.trim() : undefined,
    username: String(row.username ?? '').trim() || 'User',
    text: cleanText,
    content: cleanText,
    avatar_url:
      typeof row.avatar_url === 'string' && row.avatar_url.trim()
        ? row.avatar_url.trim()
        : null,
    created_at:
      typeof row.created_at === 'string' && row.created_at.trim()
        ? row.created_at
        : undefined,
  };
}

async function resolveAuthenticatedCommentUserId(): Promise<string> {
  const [{ data: authData }, { data: sessionData }] = await Promise.all([
    supabase.auth.getUser().catch(() => ({ data: { user: null } })),
    supabase.auth.getSession().catch(() => ({ data: { session: null } })),
  ]);

  return (
    authData?.user?.id ||
    sessionData?.session?.user?.id ||
    ''
  ).trim();
}

export async function fetchAllComments(): Promise<Record<string, CommentRecord[]>> {
  const { data, error } = await supabase
    .from(SUPABASE_COMMENTS_TABLE)
    .select('*')
    .order('created_at', { ascending: true });

  if (error || !data) {
    if (error) console.warn('Could not load comments table:', error.message);
    return {};
  }

  const map: Record<string, CommentRecord[]> = {};
  for (const rawRow of data as Record<string, unknown>[]) {
    const row = normalizeCommentRow(rawRow);
    if (!row.post_id) continue;
    if (!map[row.post_id]) map[row.post_id] = [];
    map[row.post_id].push(row);
  }
  return map;
}

export async function createComment(
  postId: string,
  username: string,
  text: string,
  _userId?: string,
  avatarUrl?: string | null
): Promise<CommentRecord> {
  const cleanText = text.trim();
  if (!cleanText) throw new Error('Comment cannot be empty.');

  const authUserId = await resolveAuthenticatedCommentUserId();
  if (!authUserId) {
    throw new Error('Please login to comment');
  }

  const cleanUsername = username.trim().replace(/^@/, '') || 'User';

  const payload = {
    post_id: postId,
    user_id: authUserId,
    username: cleanUsername,
    content: cleanText,
    text: cleanText,
    avatar_url: avatarUrl ?? null,
  };

  const { data, error } = await supabase
    .from(SUPABASE_COMMENTS_TABLE)
    .insert(payload)
    .select('*')
    .single();

  if (error) {
    throw new Error(`Could not save comment to 'comments' table: ${error.message}`);
  }

  return normalizeCommentRow(
    (data ?? { ...payload, created_at: new Date().toISOString() }) as Record<string, unknown>
  );
}

export async function updateComment(
  commentId: string | number,
  text: string
): Promise<CommentRecord> {
  const cleanText = text.trim();
  if (!cleanText) throw new Error('Comment cannot be empty.');

  const authUserId = await resolveAuthenticatedCommentUserId();
  if (!authUserId) {
    throw new Error('Please login to comment');
  }

  const { data, error } = await supabase
    .from(SUPABASE_COMMENTS_TABLE)
    .update({
      content: cleanText,
      text: cleanText,
    })
    .eq('id', commentId)
    .eq('user_id', authUserId)
    .select('*')
    .single();

  if (error) {
    throw new Error(`Could not update comment: ${error.message}`);
  }
  if (!data) {
    throw new Error('You can only edit your own comments.');
  }

  return normalizeCommentRow(data as Record<string, unknown>);
}

export async function deleteComment(commentId: string | number): Promise<void> {
  const authUserId = await resolveAuthenticatedCommentUserId();
  if (!authUserId) {
    throw new Error('Please login to comment');
  }

  const { data, error } = await supabase
    .from(SUPABASE_COMMENTS_TABLE)
    .delete()
    .eq('id', commentId)
    .eq('user_id', authUserId)
    .select('id');

  if (error) {
    throw new Error(`Could not delete comment: ${error.message}`);
  }
  if (!data || data.length === 0) {
    throw new Error('You can only delete your own comments.');
  }
}

// ---- STORIES (`stories` table, 24h expiry) ----

export async function fetchActiveStories(): Promise<StoryRecord[]> {
  const { data, error } = await supabase
    .from(SUPABASE_STORIES_TABLE)
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.warn('Could not load stories table:', error.message);
    return [];
  }

  const now = Date.now();
  return ((data ?? []) as StoryRecord[]).filter((s) => {
    if (s.expires_at) {
      return new Date(s.expires_at).getTime() > now;
    }
    if (s.created_at) {
      return new Date(s.created_at).getTime() + TWENTY_FOUR_HOURS_MS > now;
    }
    return true;
  });
}

export async function uploadAndSaveStory(
  file: File,
  username: string,
  caption?: string,
  music?: StoryMusicMeta | null
): Promise<StoryRecord> {
  const cleanUsername = username.trim();
  if (!cleanUsername) throw new Error('Please log in before posting a story.');

  const isVideo = isVideoFile(file);
  const isImage = isImageFile(file);
  if (!isVideo && !isImage) {
    throw new Error('Please choose a photo or video from your gallery.');
  }
  if (file.size === 0) {
    throw new Error('The selected file is empty. Please choose another file.');
  }

  const publicUrl = await uploadToZamconnectBucket(file, 'stories');
  const now = Date.now();
  const expiresAt = new Date(now + TWENTY_FOUR_HOURS_MS).toISOString();
  const encodedCaption = encodeStoryMusicInCaption(caption, music);

  // Attempt direct columns if music_name / music_url exist on the table
  if (music?.url) {
    const fullPayload = {
      media_url: publicUrl,
      media_type: (isVideo ? 'video' : 'image') as 'video' | 'image',
      caption: encodedCaption,
      username: cleanUsername,
      expires_at: expiresAt,
      music_name: music.name,
      music_url: music.url,
    };

    const { data, error } = await supabase
      .from(SUPABASE_STORIES_TABLE)
      .insert(fullPayload)
      .select('*')
      .single();

    if (!error && data) {
      return {
        ...(data as Record<string, unknown>),
        music_name: music.name,
        music_url: music.url,
      } as StoryRecord;
    }

    const msg = (error?.message || '').toLowerCase();
    if (
      !msg.includes('column') &&
      !msg.includes('music_name') &&
      !msg.includes('music_url')
    ) {
      throw new Error(`Story uploaded, but saving to 'stories' table failed: ${error?.message}`);
    }
  }

  // Fallback payload using encoded caption metadata
  const payload = {
    media_url: publicUrl,
    media_type: (isVideo ? 'video' : 'image') as 'video' | 'image',
    caption: encodedCaption,
    username: cleanUsername,
    expires_at: expiresAt,
  };

  const { data, error } = await supabase
    .from(SUPABASE_STORIES_TABLE)
    .insert(payload)
    .select('*')
    .single();

  if (error) {
    throw new Error(`Story uploaded, but saving to 'stories' table failed: ${error.message}`);
  }

  return (data ?? {
    ...payload,
    created_at: new Date(now).toISOString(),
    music_name: music?.name ?? null,
    music_url: music?.url ?? null,
  }) as StoryRecord;
}

export async function deleteStory(story: StoryRecord): Promise<void> {
  if (story.id !== undefined && story.id !== null) {
    const { error } = await supabase
      .from(SUPABASE_STORIES_TABLE)
      .delete()
      .eq('id', story.id);
    if (error) {
      throw new Error(`Could not delete story: ${error.message}`);
    }
    return;
  }

  if (story.media_url) {
    const { error } = await supabase
      .from(SUPABASE_STORIES_TABLE)
      .delete()
      .eq('media_url', story.media_url);
    if (error) {
      throw new Error(`Could not delete story: ${error.message}`);
    }
  }
}

// ---- MESSAGES (`messages` table) ----

const CHAT_PHOTO_PREFIX = '[[zm:img:';
const CHAT_PHOTO_SUFFIX = ']]';

export function encodeChatPhotoContent(
  imageUrl: string,
  caption?: string | null
): string {
  const cleanUrl = imageUrl.trim();
  const cleanCaption = (caption || '').trim();
  const tag = `${CHAT_PHOTO_PREFIX}${JSON.stringify({ url: cleanUrl })}${CHAT_PHOTO_SUFFIX}`;
  return cleanCaption ? `${tag}\n${cleanCaption}` : tag;
}

export function extractChatPhotoContent(
  rawBody: string | null | undefined
): { imageUrl: string | null; caption: string } {
  const raw = rawBody || '';
  const startIdx = raw.indexOf(CHAT_PHOTO_PREFIX);
  if (startIdx === -1) {
    return { imageUrl: null, caption: raw };
  }
  const endIdx = raw.indexOf(CHAT_PHOTO_SUFFIX, startIdx);
  if (endIdx === -1) {
    return { imageUrl: null, caption: raw };
  }

  try {
    const jsonStr = raw.substring(startIdx + CHAT_PHOTO_PREFIX.length, endIdx);
    const parsed = JSON.parse(jsonStr) as { url?: string };
    const cleanCaption = (
      raw.substring(0, startIdx) +
      raw.substring(endIdx + CHAT_PHOTO_SUFFIX.length)
    ).trim();
    if (parsed.url && typeof parsed.url === 'string') {
      return {
        imageUrl: parsed.url.trim(),
        caption: cleanCaption,
      };
    }
  } catch {
    // ignore malformed tag
  }

  return { imageUrl: null, caption: raw };
}

export function normalizeMessageRow(row: Record<string, unknown>): MessageRecord {
  const rawBody =
    typeof row.content === 'string'
      ? row.content
      : typeof row.text === 'string'
      ? row.text
      : '';
  const columnImageUrl =
    typeof row.image_url === 'string' && row.image_url.trim()
      ? row.image_url.trim()
      : typeof row.media_url === 'string' && row.media_url.trim()
      ? row.media_url.trim()
      : null;

  const parsed = extractChatPhotoContent(rawBody);
  const resolvedImageUrl = columnImageUrl || parsed.imageUrl;
  const cleanBody = parsed.imageUrl ? parsed.caption : rawBody;

  return {
    id: row.id as string | number | undefined,
    sender_id: String(row.sender_id ?? ''),
    receiver_id: String(row.receiver_id ?? ''),
    content: cleanBody,
    text: cleanBody,
    image_url: resolvedImageUrl,
    is_read: typeof row.is_read === 'boolean' ? row.is_read : undefined,
    created_at: typeof row.created_at === 'string' ? row.created_at : undefined,
  };
}

export async function fetchConversation(
  userId: string,
  otherUserId: string
): Promise<MessageRecord[]> {
  const { data: authData } = await supabase.auth.getUser();
  const activeUserId = authData.user?.id || userId;

  const { data, error } = await supabase
    .from(SUPABASE_MESSAGES_TABLE)
    .select('*')
    .or(
      `and(sender_id.eq.${activeUserId},receiver_id.eq.${otherUserId}),and(sender_id.eq.${otherUserId},receiver_id.eq.${activeUserId})`
    )
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(`Could not load messages: ${error.message}`);
  }

  return (data ?? []).map((row) =>
    normalizeMessageRow(row as Record<string, unknown>)
  );
}

export async function sendMessage(
  senderId: string,
  receiverId: string,
  body: string
): Promise<MessageRecord> {
  const cleanContent = body.trim();
  if (!cleanContent) throw new Error('Message cannot be empty.');

  const { data: authData } = await supabase.auth.getUser();
  const activeSenderId = authData.user?.id || senderId;

  const payload = {
    sender_id: activeSenderId,
    receiver_id: receiverId,
    content: cleanContent,
  };

  const { data, error } = await supabase
    .from(SUPABASE_MESSAGES_TABLE)
    .insert(payload)
    .select('*')
    .single();

  if (error) {
    const msg = (error.message || '').toLowerCase();
    // Fallback to `text` column only if table uses `text` instead of `content`
    if (msg.includes('content') && msg.includes('column')) {
      const retry = await supabase
        .from(SUPABASE_MESSAGES_TABLE)
        .insert({
          sender_id: activeSenderId,
          receiver_id: receiverId,
          text: cleanContent,
        })
        .select('*')
        .single();
      if (retry.error) {
        throw new Error(`Could not send message: ${retry.error.message}`);
      }
      return retry.data
        ? normalizeMessageRow(retry.data as Record<string, unknown>)
        : { ...payload, text: cleanContent, created_at: new Date().toISOString() };
    }
    throw new Error(`Could not send message: ${error.message}`);
  }

  return data
    ? normalizeMessageRow(data as Record<string, unknown>)
    : { ...payload, text: cleanContent, created_at: new Date().toISOString() };
}

export async function sendPhotoMessage(
  senderId: string,
  receiverId: string,
  file: File,
  caption?: string
): Promise<MessageRecord> {
  if (!isImageFile(file)) {
    throw new Error('Please choose a valid picture (JPG, PNG, WebP, or GIF).');
  }
  if (file.size === 0) {
    throw new Error('The selected picture is empty. Please choose another one.');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Please choose a picture smaller than 15 MB.');
  }

  const { data: authData } = await supabase.auth.getUser();
  const activeSenderId = authData.user?.id || senderId;

  const publicUrl = await uploadToZamconnectBucket(
    file,
    `chat/${activeSenderId}`
  );
  const cleanCaption = (caption || '').trim();
  const encodedContent = encodeChatPhotoContent(publicUrl, cleanCaption);

  const payload = {
    sender_id: activeSenderId,
    receiver_id: receiverId,
    content: encodedContent,
  };

  const { data, error } = await supabase
    .from(SUPABASE_MESSAGES_TABLE)
    .insert(payload)
    .select('*')
    .single();

  if (error) {
    const msg = (error.message || '').toLowerCase();
    if (msg.includes('content') && msg.includes('column')) {
      const retry = await supabase
        .from(SUPABASE_MESSAGES_TABLE)
        .insert({
          sender_id: activeSenderId,
          receiver_id: receiverId,
          text: encodedContent,
        })
        .select('*')
        .single();
      if (retry.error) {
        throw new Error(`Picture uploaded, but could not send message: ${retry.error.message}`);
      }
      return retry.data
        ? normalizeMessageRow(retry.data as Record<string, unknown>)
        : {
            sender_id: activeSenderId,
            receiver_id: receiverId,
            content: cleanCaption,
            text: cleanCaption,
            image_url: publicUrl,
            created_at: new Date().toISOString(),
          };
    }
    throw new Error(`Picture uploaded, but could not send message: ${error.message}`);
  }

  return data
    ? normalizeMessageRow(data as Record<string, unknown>)
    : {
        sender_id: activeSenderId,
        receiver_id: receiverId,
        content: cleanCaption,
        text: cleanCaption,
        image_url: publicUrl,
        created_at: new Date().toISOString(),
      };
}

export async function markConversationRead(
  userId: string,
  otherUserId: string
): Promise<void> {
  const { data: authData } = await supabase.auth.getUser();
  const activeUserId = authData.user?.id || userId;

  const { error } = await supabase
    .from(SUPABASE_MESSAGES_TABLE)
    .update({ is_read: true })
    .eq('sender_id', otherUserId)
    .eq('receiver_id', activeUserId)
    .eq('is_read', false);

  if (error) {
    // Ignore if optional is_read column isn't present yet
    const msg = (error.message || '').toLowerCase();
    if (!msg.includes('is_read')) {
      console.warn('Could not mark messages as read:', error.message);
    }
  }
}

// ---- ADMIN MODERATION & REPORTS ----

export async function setUserBanned(userId: string, banned: boolean): Promise<void> {
  const { error } = await supabase
    .from(SUPABASE_PROFILES_TABLE)
    .update({ is_banned: banned })
    .eq('id', userId);

  if (error) {
    throw new Error(
      `Could not update user status: ${error.message}`
    );
  }
}

export type SuspendDuration = '1 Day' | '7 Days' | '30 Days' | 'Permanent';

export interface BannedUserRecord {
  id?: string | number;
  user_id?: string | null;
  username?: string | null;
  reason: string;
  duration: SuspendDuration;
  banned_until?: string | null;
  banned_by?: string | null;
  created_at?: string;
}

const LOCAL_BANNED_USERS_KEY = 'zamconnect_banned_users_v1';

export function computeBannedUntil(duration: SuspendDuration): string | null {
  if (duration === 'Permanent') return null;
  const days = duration === '1 Day' ? 1 : duration === '7 Days' ? 7 : 30;
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

export function readLocalBannedUsers(): BannedUserRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_BANNED_USERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BannedUserRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalBannedUsers(records: BannedUserRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      LOCAL_BANNED_USERS_KEY,
      JSON.stringify(records.slice(0, 200))
    );
  } catch {
    // Ignore storage quota errors
  }
}

function isMissingTableOrColumnError(error: {
  message?: string;
  code?: string;
}): boolean {
  const msg = (error.message || '').toLowerCase();
  const code = (error.code || '').toUpperCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    code === '42703' ||
    code === 'PGRST204' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist') ||
    msg.includes('schema cache') ||
    msg.includes('column')
  );
}

export async function suspendUser(params: {
  userId?: string | null;
  username?: string | null;
  reason: string;
  duration: SuspendDuration;
  bannedBy?: string | null;
}): Promise<BannedUserRecord> {
  const cleanReason = params.reason.trim() || 'Violated ZamConnect community rules';
  const cleanUserId = (params.userId || '').trim() || null;
  const cleanUsername = (params.username || '').trim().replace(/^@+/, '') || 'unknown';
  const bannedUntil = computeBannedUntil(params.duration);
  const createdAt = new Date().toISOString();

  const fullPayload = {
    user_id: cleanUserId,
    username: cleanUsername,
    reason: cleanReason,
    duration: params.duration,
    banned_until: bannedUntil,
    banned_by: (params.bannedBy || '').trim() || null,
    created_at: createdAt,
  };

  let savedRecord: BannedUserRecord = {
    id: `local_ban_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    ...fullPayload,
  };

  const { data, error } = await supabase
    .from(SUPABASE_BANNED_USERS_TABLE)
    .insert(fullPayload)
    .select('*')
    .single();

  if (!error && data) {
    savedRecord = data as BannedUserRecord;
  } else if (error) {
    if (isMissingTableOrColumnError(error)) {
      // Retry with a minimal payload in case banned_users has a simpler schema
      const minimalPayload: {
        user_id: string | null;
        reason: string;
        banned_until?: string;
      } = {
        user_id: cleanUserId,
        reason: `${cleanReason} (${params.duration})`,
      };
      if (bannedUntil) {
        minimalPayload.banned_until = bannedUntil;
      }
      const { data: minData, error: minError } = await supabase
        .from(SUPABASE_BANNED_USERS_TABLE)
        .insert(minimalPayload)
        .select('*')
        .single();

      if (!minError && minData) {
        savedRecord = {
          ...fullPayload,
          ...(minData as BannedUserRecord),
        };
      } else {
        console.warn(
          'banned_users table unavailable or different schema, saved locally:',
          minError?.message || error.message
        );
      }
    } else {
      console.warn('Could not insert into banned_users:', error.message);
    }
  }

  // Best-effort also mark profile banned when we have a userId
  if (cleanUserId && UUID_RE.test(cleanUserId)) {
    try {
      await setUserBanned(cleanUserId, true);
    } catch {
      // Do not fail suspension if profile update is blocked by RLS or missing row
    }
  }

  const existing = readLocalBannedUsers();
  writeLocalBannedUsers([savedRecord, ...existing]);

  return savedRecord;
}

export async function deleteFeedItem(item: FeedItem): Promise<void> {
  if (item.type === 'video') {
    const rawId = item.postId.replace(/^video_/, '');
    const query = supabase.from(SUPABASE_VIDEOS_TABLE).delete();
    const { error } =
      rawId && rawId !== item.mediaUrl
        ? await query.eq('id', rawId)
        : await query.eq('video_url', item.mediaUrl || '');

    if (error) {
      throw new Error(`Could not delete video: ${error.message}`);
    }
  } else {
    const rawId = item.postId.replace(/^post_/, '');
    if (!rawId) {
      throw new Error('Could not determine post ID to delete.');
    }
    const { error } = await supabase
      .from(SUPABASE_POSTS_TABLE)
      .delete()
      .eq('id', rawId);

    if (error) {
      throw new Error(`Could not delete post: ${error.message}`);
    }
  }

  // Best-effort cleanup of related comments & reports
  await supabase
    .from(SUPABASE_COMMENTS_TABLE)
    .delete()
    .eq('post_id', item.postId);
  await supabase
    .from(SUPABASE_REPORTS_TABLE)
    .delete()
    .eq('post_id', item.postId);
}

const LOCAL_REPORTS_KEY = 'zamconnect_local_reports_v1';

function readLocalReports(): ReportRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_REPORTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ReportRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalReports(reports: ReportRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      LOCAL_REPORTS_KEY,
      JSON.stringify(reports.slice(0, 100))
    );
  } catch {
    // Ignore storage quota errors
  }
}

function isMissingReportsTableError(error: {
  message?: string;
  code?: string;
}): boolean {
  const msg = (error.message || '').toLowerCase();
  const code = (error.code || '').toUpperCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

export async function fetchReports(): Promise<ReportRecord[]> {
  const local = readLocalReports();
  const { data, error } = await supabase
    .from(SUPABASE_REPORTS_TABLE)
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.warn('Could not load reports table:', error.message);
    return local;
  }

  const remote = (data ?? []) as ReportRecord[];
  if (local.length === 0) return remote;

  const seenIds = new Set(
    remote.map((r) => (r.id !== undefined ? String(r.id) : ''))
  );
  return [
    ...remote,
    ...local.filter((r) => !r.id || !seenIds.has(String(r.id))),
  ];
}

export async function createReport(
  postId: string,
  postType: PostType,
  reporterUsername: string,
  reason: string,
  reporterId?: string,
  details?: string
): Promise<ReportRecord> {
  const cleanReason = reason.trim();
  if (!cleanReason) {
    throw new Error('Please choose or enter a reason for reporting.');
  }

  const { data: authData } = await supabase.auth.getUser();
  const activeReporterId = (reporterId || authData.user?.id || '').trim();
  const cleanDetails =
    (details || '').trim() ||
    `Reported ${postType} post by @${reporterUsername}`;

  const payload = {
    reporter_id: activeReporterId || null,
    post_id: postId,
    reason: cleanReason,
    details: cleanDetails,
    status: 'pending',
  };

  const { data, error } = await supabase
    .from(SUPABASE_REPORTS_TABLE)
    .insert(payload)
    .select('*')
    .single();

  if (error) {
    // If the reports table does not exist (or isn't exposed yet), save gracefully locally without failing the user
    if (isMissingReportsTableError(error)) {
      console.warn('Reports table unavailable, saved locally:', error.message);
      const localRecord: ReportRecord = {
        id: `local_report_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        reporter_id: activeReporterId || null,
        post_id: postId,
        post_type: postType,
        reporter_username: reporterUsername,
        reason: cleanReason,
        details: cleanDetails,
        status: 'pending',
        created_at: new Date().toISOString(),
      };
      const existing = readLocalReports();
      writeLocalReports([localRecord, ...existing]);
      return localRecord;
    }

    throw new Error(
      `Could not submit report to 'reports' table: ${error.message}`
    );
  }

  return (
    (data as ReportRecord) ?? {
      ...payload,
      post_type: postType,
      reporter_username: reporterUsername,
      created_at: new Date().toISOString(),
    }
  );
}

export async function resolveReport(reportId: string | number): Promise<void> {
  const idStr = String(reportId);
  const updateLocal = () => {
    const existing = readLocalReports();
    const next = existing.map((r) =>
      String(r.id) === idStr ? { ...r, status: 'resolved' } : r
    );
    writeLocalReports(next);
  };

  if (idStr.startsWith('local_report_')) {
    updateLocal();
    return;
  }

  const { error } = await supabase
    .from(SUPABASE_REPORTS_TABLE)
    .update({ status: 'resolved' })
    .eq('id', reportId);

  if (error) {
    if (isMissingReportsTableError(error)) {
      updateLocal();
      return;
    }
    throw new Error(`Could not mark report resolved: ${error.message}`);
  }
}

export async function dismissReport(reportId: string | number): Promise<void> {
  const idStr = String(reportId);
  if (idStr.startsWith('local_report_')) {
    const remaining = readLocalReports().filter(
      (r) => String(r.id) !== idStr
    );
    writeLocalReports(remaining);
    return;
  }

  const { error } = await supabase
    .from(SUPABASE_REPORTS_TABLE)
    .delete()
    .eq('id', reportId);

  if (error) {
    if (isMissingReportsTableError(error)) {
      const remaining = readLocalReports().filter(
        (r) => String(r.id) !== idStr
      );
      writeLocalReports(remaining);
      return;
    }
    throw new Error(`Could not dismiss report: ${error.message}`);
  }
}

const LOCAL_WARNINGS_KEY = 'zamconnect_user_warnings_v1';

export interface UserWarningRecord {
  id: string;
  user_id: string;
  username: string;
  reason: string;
  issued_by: string;
  created_at: string;
}

export function readUserWarnings(): UserWarningRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_WARNINGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as UserWarningRecord[]) : [];
  } catch {
    return [];
  }
}

export function recordUserWarning(
  userId: string,
  username: string,
  reason: string,
  issuedBy: string
): UserWarningRecord {
  const entry: UserWarningRecord = {
    id: `warn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    user_id: userId,
    username,
    reason,
    issued_by: issuedBy,
    created_at: new Date().toISOString(),
  };
  if (typeof window !== 'undefined') {
    try {
      const existing = readUserWarnings();
      window.localStorage.setItem(
        LOCAL_WARNINGS_KEY,
        JSON.stringify([entry, ...existing].slice(0, 200))
      );
    } catch {
      // Ignore storage quota errors
    }
  }
  return entry;
}

export async function fetchLoginLogs(): Promise<LoginLogRecord[]> {
  const { data, error } = await supabase
    .from(SUPABASE_LOGIN_LOGS_TABLE)
    .select('*')
    .order('login_time', { ascending: false })
    .limit(500);

  if (error) {
    console.warn('Could not load login_logs table:', error.message);
    return [];
  }

  return (data ?? []) as LoginLogRecord[];
}

export async function sendPasswordReset(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) {
    throw new Error('Please enter your email address first.');
  }

  const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
    redirectTo: window.location.origin,
  });

  if (error) {
    throw new Error(`Could not send password reset email: ${error.message}`);
  }
}

export async function updateUserPassword(newPassword: string): Promise<void> {
  const trimmed = newPassword.trim();
  if (trimmed.length < 6) {
    throw new Error('New password must be at least 6 characters.');
  }

  const { error } = await supabase.auth.updateUser({
    password: trimmed,
  });

  if (error) {
    throw new Error(`Could not update password: ${error.message}`);
  }
}

export async function deleteUserProfile(user: ProfileRecord): Promise<void> {
  const { error } = await supabase
    .from(SUPABASE_PROFILES_TABLE)
    .delete()
    .eq('id', user.id);

  if (error) {
    throw new Error(`Could not delete user profile: ${error.message}`);
  }

  // Best-effort cleanup of related content
  if (user.username) {
    await supabase.from(SUPABASE_VIDEOS_TABLE).delete().eq('username', user.username);
    await supabase.from(SUPABASE_POSTS_TABLE).delete().eq('username', user.username);
    await supabase.from(SUPABASE_COMMENTS_TABLE).delete().eq('username', user.username);
    await supabase.from(SUPABASE_STORIES_TABLE).delete().eq('username', user.username);
  }
  if (user.email) {
    await supabase
      .from(SUPABASE_LOGIN_LOGS_TABLE)
      .delete()
      .eq('user_email', user.email.toLowerCase());
  }
}

// ---- FRIEND REQUESTS (`friend_requests` table) ----

export const FRIEND_REQUESTS_SETUP_SQL = `CREATE TABLE IF NOT EXISTS public.friend_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  receiver_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.friend_requests ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.friend_requests TO authenticated;

DROP POLICY IF EXISTS "Users can view their own friend requests" ON public.friend_requests;
CREATE POLICY "Users can view their own friend requests"
  ON public.friend_requests FOR SELECT TO authenticated
  USING (auth.uid() = sender_id OR auth.uid() = receiver_id);

DROP POLICY IF EXISTS "Users can send friend requests" ON public.friend_requests;
CREATE POLICY "Users can send friend requests"
  ON public.friend_requests FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = sender_id AND sender_id <> receiver_id);

DROP POLICY IF EXISTS "Users can update received friend requests" ON public.friend_requests;
CREATE POLICY "Users can update received friend requests"
  ON public.friend_requests FOR UPDATE TO authenticated
  USING (auth.uid() = receiver_id OR auth.uid() = sender_id)
  WITH CHECK (auth.uid() = receiver_id OR auth.uid() = sender_id);

DROP POLICY IF EXISTS "Users can delete their own friend requests" ON public.friend_requests;
CREATE POLICY "Users can delete their own friend requests"
  ON public.friend_requests FOR DELETE TO authenticated
  USING (auth.uid() = sender_id OR auth.uid() = receiver_id);`;

export function normalizeFriendRequestRow(
  row: Record<string, unknown>
): FriendRequestRecord {
  const rawStatus = String(row.status ?? 'pending').trim().toLowerCase();
  const status: FriendRequestStatus =
    rawStatus === 'accepted'
      ? 'accepted'
      : rawStatus === 'rejected'
      ? 'rejected'
      : 'pending';
  return {
    id: String(row.id ?? '').trim(),
    sender_id: String(row.sender_id ?? '').trim(),
    receiver_id: String(row.receiver_id ?? '').trim(),
    status,
    created_at: typeof row.created_at === 'string' ? row.created_at : undefined,
  };
}

export function getFriendshipRelation(
  currentUserId: string,
  otherUserId: string,
  requests: FriendRequestRecord[]
): FriendshipRelation {
  const me = currentUserId.trim().toLowerCase();
  const other = otherUserId.trim().toLowerCase();
  if (!me || !other) return { kind: 'none' };
  if (me === other) return { kind: 'self' };

  const pairRows = requests
    .filter((r) => {
      const s = r.sender_id.trim().toLowerCase();
      const rec = r.receiver_id.trim().toLowerCase();
      return (s === me && rec === other) || (s === other && rec === me);
    })
    .sort((a, b) => {
      const aMs = a.created_at ? new Date(a.created_at).getTime() : 0;
      const bMs = b.created_at ? new Date(b.created_at).getTime() : 0;
      return bMs - aMs;
    });

  const accepted = pairRows.find((r) => r.status === 'accepted');
  if (accepted) return { kind: 'friends', request: accepted };

  const pending = pairRows.find((r) => r.status === 'pending');
  if (pending) {
    return pending.sender_id.trim().toLowerCase() === me
      ? { kind: 'outgoing_pending', request: pending }
      : { kind: 'incoming_pending', request: pending };
  }

  const latest = pairRows[0];
  if (
    latest &&
    latest.status === 'rejected' &&
    latest.sender_id.trim().toLowerCase() === me
  ) {
    return { kind: 'outgoing_declined', request: latest };
  }

  return { kind: 'none' };
}

export async function fetchProfilesByIds(ids: string[]): Promise<ProfileRecord[]> {
  const uniqueIds = Array.from(
    new Set(ids.map((id) => id.trim()).filter(Boolean))
  );
  if (uniqueIds.length === 0) return [];

  const { data, error } = await supabase
    .from(SUPABASE_PROFILES_TABLE)
    .select('*')
    .in('id', uniqueIds);

  if (error || !data) {
    if (error) {
      console.warn('Could not load profiles by IDs:', error.message);
    }
    return [];
  }

  return data.map((r) => normalizeProfileRow(r as Record<string, unknown>));
}

export async function fetchFriendRequests(userId: string): Promise<{
  requests: FriendRequestRecord[];
  profiles: ProfileRecord[];
  authUserId: string;
  setupError?: string;
}> {
  const [{ data: authData }, { data: sessionData }] = await Promise.all([
    supabase.auth.getUser().catch(() => ({ data: { user: null } })),
    supabase.auth.getSession().catch(() => ({ data: { session: null } })),
  ]);

  const authUid = (
    authData?.user?.id ||
    sessionData?.session?.user?.id ||
    ''
  ).trim();
  const activeUserId = (authUid || userId || '').trim();

  console.log('[FriendRequests] Current user auth.uid():', authUid, '| app currentUser.id:', userId);

  if (!activeUserId) {
    return { requests: [], profiles: [], authUserId: '' };
  }

  // 1. Incoming query: select * from friend_requests where receiver_id = auth.uid() and status = 'pending'
  // Do NOT join profiles in the query and do NOT filter by sender_id.
  let incomingPendingRes = await supabase
    .from(SUPABASE_FRIEND_REQUESTS_TABLE)
    .select('*')
    .eq('receiver_id', activeUserId)
    .eq('status', 'pending')
    .order('created_at', { ascending: false });

  if (
    incomingPendingRes.error &&
    (incomingPendingRes.error.message || '').toLowerCase().includes('created_at')
  ) {
    incomingPendingRes = await supabase
      .from(SUPABASE_FRIEND_REQUESTS_TABLE)
      .select('*')
      .eq('receiver_id', activeUserId)
      .eq('status', 'pending');
  }

  const [incomingAcceptedRes, outgoingAllRes] = await Promise.all([
    supabase
      .from(SUPABASE_FRIEND_REQUESTS_TABLE)
      .select('*')
      .eq('receiver_id', activeUserId)
      .eq('status', 'accepted'),
    supabase
      .from(SUPABASE_FRIEND_REQUESTS_TABLE)
      .select('*')
      .eq('sender_id', activeUserId),
  ]);

  console.log(
    '[FriendRequests] Incoming query rows:',
    incomingPendingRes.data?.length ?? 0,
    (incomingPendingRes.data ?? []).map((r) => {
      const row = r as Record<string, unknown>;
      return {
        id: row.id,
        sender_id: row.sender_id,
        receiver_id: row.receiver_id,
        status: row.status,
        matchesCurrentUserId:
          String(row.receiver_id ?? '').trim().toLowerCase() ===
          activeUserId.toLowerCase(),
      };
    }),
    'error:',
    incomingPendingRes.error?.message ?? null
  );

  const firstError =
    incomingPendingRes.error ||
    incomingAcceptedRes.error ||
    outgoingAllRes.error;

  const byId = new Map<string, FriendRequestRecord>();
  const allRows = [
    ...(incomingPendingRes.data ?? []),
    ...(incomingAcceptedRes.data ?? []),
    ...(outgoingAllRes.data ?? []),
  ];

  for (const raw of allRows) {
    const normalized = normalizeFriendRequestRow(raw as Record<string, unknown>);
    if (normalized.id) {
      byId.set(normalized.id, normalized);
    }
  }

  const requests = Array.from(byId.values()).sort((a, b) => {
    const aMs = a.created_at ? new Date(a.created_at).getTime() : 0;
    const bMs = b.created_at ? new Date(b.created_at).getTime() : 0;
    return bMs - aMs;
  });

  // 3. After fetching, load sender & receiver profiles separately from profiles table
  const profileIdsToFetch = Array.from(
    new Set(
      requests
        .flatMap((r) => [r.sender_id, r.receiver_id])
        .map((id) => id.trim())
        .filter((id) => id && id.toLowerCase() !== activeUserId.toLowerCase())
    )
  );
  const profiles =
    profileIdsToFetch.length > 0
      ? await fetchProfilesByIds(profileIdsToFetch)
      : [];

  if (firstError && requests.length === 0) {
    console.warn('Could not load friend_requests:', firstError.message);
    return {
      requests: [],
      profiles: [],
      authUserId: activeUserId,
      setupError: firstError.message,
    };
  }

  return { requests, profiles, authUserId: activeUserId };
}

export async function sendFriendRequest(
  senderId: string,
  receiverId: string
): Promise<FriendRequestRecord> {
  const { data: sessionData } = await supabase.auth.getSession();
  const activeSenderId = (sessionData.session?.user?.id || senderId).trim();
  const cleanReceiverId = receiverId.trim();

  if (!activeSenderId) {
    throw new Error('Please log in to send friend requests.');
  }
  if (
    !cleanReceiverId ||
    activeSenderId.toLowerCase() === cleanReceiverId.toLowerCase()
  ) {
    throw new Error('You cannot send a friend request to yourself.');
  }

  // Check existing rows between sender & receiver
  const [sentRes, receivedRes] = await Promise.all([
    supabase
      .from(SUPABASE_FRIEND_REQUESTS_TABLE)
      .select('*')
      .eq('sender_id', activeSenderId)
      .eq('receiver_id', cleanReceiverId),
    supabase
      .from(SUPABASE_FRIEND_REQUESTS_TABLE)
      .select('*')
      .eq('sender_id', cleanReceiverId)
      .eq('receiver_id', activeSenderId),
  ]);

  if (sentRes.error || receivedRes.error) {
    const err = sentRes.error || receivedRes.error;
    throw new Error(`Could not check friend status: ${err?.message}`);
  }

  const normalized = [
    ...(sentRes.data ?? []),
    ...(receivedRes.data ?? []),
  ].map((r) => normalizeFriendRequestRow(r as Record<string, unknown>));

  const accepted = normalized.find((r) => r.status === 'accepted');
  if (accepted) return accepted;

  const outgoingPending = normalized.find(
    (r) =>
      r.status === 'pending' &&
      r.sender_id.toLowerCase() === activeSenderId.toLowerCase()
  );
  if (outgoingPending) return outgoingPending;

  const incomingPending = normalized.find(
    (r) =>
      r.status === 'pending' &&
      r.receiver_id.toLowerCase() === activeSenderId.toLowerCase()
  );
  if (incomingPending) {
    return acceptFriendRequest(incomingPending.id);
  }

  // Clean up any previously rejected requests so a fresh request can be sent
  const rejectedIds = normalized
    .filter((r) => r.status === 'rejected')
    .map((r) => r.id)
    .filter(Boolean);

  if (rejectedIds.length > 0) {
    await supabase
      .from(SUPABASE_FRIEND_REQUESTS_TABLE)
      .delete()
      .in('id', rejectedIds);
  }

  const { data, error } = await supabase
    .from(SUPABASE_FRIEND_REQUESTS_TABLE)
    .insert({
      sender_id: activeSenderId,
      receiver_id: cleanReceiverId,
      status: 'pending',
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(`Could not send friend request: ${error.message}`);
  }

  return normalizeFriendRequestRow(
    (data ?? {
      id: `${activeSenderId}_${cleanReceiverId}_${Date.now()}`,
      sender_id: activeSenderId,
      receiver_id: cleanReceiverId,
      status: 'pending',
      created_at: new Date().toISOString(),
    }) as Record<string, unknown>
  );
}

export async function acceptFriendRequest(
  requestId: string
): Promise<FriendRequestRecord> {
  const { data, error } = await supabase
    .from(SUPABASE_FRIEND_REQUESTS_TABLE)
    .update({ status: 'accepted' })
    .eq('id', requestId)
    .select('*')
    .single();

  if (error) {
    throw new Error(`Could not accept friend request: ${error.message}`);
  }

  return normalizeFriendRequestRow(data as Record<string, unknown>);
}

export async function rejectFriendRequest(
  requestId: string
): Promise<FriendRequestRecord> {
  const { data, error } = await supabase
    .from(SUPABASE_FRIEND_REQUESTS_TABLE)
    .update({ status: 'rejected' })
    .eq('id', requestId)
    .select('*')
    .single();

  if (error) {
    throw new Error(`Could not reject friend request: ${error.message}`);
  }

  return normalizeFriendRequestRow(data as Record<string, unknown>);
}

export async function cancelFriendRequest(requestId: string): Promise<void> {
  const { error } = await supabase
    .from(SUPABASE_FRIEND_REQUESTS_TABLE)
    .delete()
    .eq('id', requestId);

  if (error) {
    throw new Error(`Could not cancel friend request: ${error.message}`);
  }
}

// ---- MAINTENANCE MODE (`app_settings` table + localStorage fallback) ----

export const APP_SETTINGS_SETUP_SQL = `CREATE TABLE IF NOT EXISTS public.app_settings (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.app_settings TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.app_settings TO authenticated;

DROP POLICY IF EXISTS "Anyone can read app settings" ON public.app_settings;
CREATE POLICY "Anyone can read app settings"
  ON public.app_settings FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admin can manage app settings" ON public.app_settings;
CREATE POLICY "Admin can manage app settings"
  ON public.app_settings FOR ALL TO authenticated
  USING (lower(coalesce(auth.jwt() ->> 'email', '')) = 'shalomgsmg@gmail.com')
  WITH CHECK (lower(coalesce(auth.jwt() ->> 'email', '')) = 'shalomgsmg@gmail.com');`;

const MAINTENANCE_RESET_KEY = 'zamconnect_maintenance_reset_v2';

export function readLocalMaintenanceMode(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    // Clear any stuck maintenance flag from before this fix so everyone starts unlocked
    if (!window.localStorage.getItem(MAINTENANCE_RESET_KEY)) {
      window.localStorage.setItem(MAINTENANCE_STORAGE_KEY, 'false');
      window.localStorage.setItem(MAINTENANCE_RESET_KEY, '1');
      return false;
    }
    return window.localStorage.getItem(MAINTENANCE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeLocalMaintenanceMode(enabled: boolean): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(
      MAINTENANCE_STORAGE_KEY,
      enabled ? 'true' : 'false'
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export async function fetchMaintenanceMode(): Promise<{
  enabled: boolean;
  setupError?: string;
}> {
  const local = readLocalMaintenanceMode();
  const { data, error } = await supabase
    .from(SUPABASE_SETTINGS_TABLE)
    .select('value')
    .eq('key', 'maintenance_mode')
    .maybeSingle();

  if (error) {
    return { enabled: false, setupError: error.message };
  }

  if (data && typeof (data as { value?: unknown }).value === 'string') {
    const enabled = (data as { value: string }).value.trim().toLowerCase() === 'true';
    writeLocalMaintenanceMode(enabled);
    return { enabled };
  }

  // No row in app_settings means maintenance mode is OFF for everyone
  if (local) {
    writeLocalMaintenanceMode(false);
  }
  return { enabled: false };
}

export async function setMaintenanceModeSetting(enabled: boolean): Promise<{
  enabled: boolean;
  setupError?: string;
}> {
  writeLocalMaintenanceMode(enabled);

  const { error } = await supabase.from(SUPABASE_SETTINGS_TABLE).upsert(
    {
      key: 'maintenance_mode',
      value: enabled ? 'true' : 'false',
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'key' }
  );

  if (error) {
    return { enabled, setupError: error.message };
  }

  return { enabled };
}



