import React, { useEffect, useRef, useState } from 'react';
import {
  LogOut,
  Camera,
  Film,
  Loader2,
  AlertCircle,
  Play,
  PlusSquare,
  Image as ImageIcon,
  ShieldCheck,
  Users,
  UserPlus,
  UserCheck,
  Check,
  X,
  Phone,
  Video,
  Settings,
  RefreshCw,
} from 'lucide-react';
import {
  APP_VERSION_LABEL,
  applyAppUpdate,
  checkRemoteAppVersion,
  triggerManualServiceWorkerCheck,
} from '../lib/appVersion.ts';
import {
  FeedItem,
  FriendRequestRecord,
  ProfileRecord,
  SUPABASE_PROFILES_TABLE,
  fetchProfile,
  getFriendshipRelation,
  getTextPostClass,
  isAdminEmail,
  sanitizeUserError,
  supabase,
  updateProfileDetails,
  uploadProfileAvatar,
} from '../lib/supabase.ts';
import {
  getFollowState,
  getFollowersCount,
  getFollowingCount,
  toggleFollowState,
} from '../lib/engagement.ts';
import { useBasicMode } from '../lib/basicMode.tsx';
import { CallType } from '../lib/callSystem.ts';

interface ProfileScreenProps {
  currentUserId: string;
  profile: ProfileRecord;
  items: FeedItem[];
  friendsCount?: number;
  pendingRequestsCount?: number;
  pendingReportsCount?: number;
  isAdmin?: boolean;
  openEditInitially?: boolean;
  onClearOpenEditInitially?: () => void;
  onProfileUpdated: (updated: ProfileRecord, message?: string) => void;
  onShareProfile?: (profile: ProfileRecord) => void;
  onSelectItem: (item: FeedItem) => void;
  onGoToCreate: () => void;
  onOpenFriends?: () => void;
  onOpenAdmin?: () => void;
  onLogout: () => void;
  friendRequests?: FriendRequestRecord[];
  onMessageFriend?: (friend: ProfileRecord) => void;
  onSendRequest?: (receiver: ProfileRecord) => Promise<void>;
  onAcceptRequest?: (request: FriendRequestRecord, sender?: ProfileRecord) => Promise<void>;
  onCancelRequest?: (request: FriendRequestRecord, label?: string) => Promise<void>;
  onStartCall?: (target: ProfileRecord, callType: CallType) => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  currentUserId,
  profile,
  items,
  pendingRequestsCount = 0,
  pendingReportsCount = 0,
  isAdmin = false,
  openEditInitially = false,
  onClearOpenEditInitially,
  onProfileUpdated,
  onShareProfile,
  onSelectItem,
  onGoToCreate,
  onOpenFriends,
  onOpenAdmin,
  onLogout,
  friendRequests = [],
  onMessageFriend,
  onSendRequest,
  onAcceptRequest,
  onCancelRequest,
  onStartCall,
}) => {
  const { basicMode } = useBasicMode();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [freshProfile, setFreshProfile] = useState<ProfileRecord>(profile);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [editingProfile, setEditingProfile] = useState(false);
  const [editFullName, setEditFullName] = useState(profile.full_name || '');
  const [editUsername, setEditUsername] = useState(profile.username || '');
  const [editBio, setEditBio] = useState(profile.bio || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [editError, setEditError] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [error, setError] = useState('');
  const [copiedShare, setCopiedShare] = useState(false);
  const [busyFriend, setBusyFriend] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateCheckMessage, setUpdateCheckMessage] = useState('');
  const [manualUpdateReady, setManualUpdateReady] = useState(false);
  const [manualRemoteVersion, setManualRemoteVersion] = useState<string | null>(
    null
  );

  const handleCheckForUpdates = async () => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    setUpdateCheckMessage('');
    setManualUpdateReady(false);
    try {
      const [swReady, remote] = await Promise.all([
        triggerManualServiceWorkerCheck(),
        checkRemoteAppVersion(),
      ]);
      if (swReady || remote.hasUpdate) {
        setManualUpdateReady(true);
        setManualRemoteVersion(remote.remoteVersion);
        setUpdateCheckMessage(
          remote.remoteVersion
            ? `New version v${remote.remoteVersion} is ready. Tap Update Now.`
            : 'A new update is ready. Tap Update Now.'
        );
      } else {
        setUpdateCheckMessage(`You're on the latest version (${APP_VERSION_LABEL}).`);
      }
    } catch {
      setUpdateCheckMessage(`Could not check right now. Running ${APP_VERSION_LABEL}.`);
    } finally {
      setCheckingUpdate(false);
    }
  };

  const onProfileUpdatedRef = useRef(onProfileUpdated);
  useEffect(() => {
    onProfileUpdatedRef.current = onProfileUpdated;
  }, [onProfileUpdated]);

  const activeProfile = freshProfile.id === profile.id ? freshProfile : profile;

  const viewedProfileId = (profile.id || '').trim().toLowerCase();
  const loggedInUserId = (currentUserId || '').trim().toLowerCase();
  const isOwnProfile = Boolean(
    viewedProfileId && loggedInUserId && viewedProfileId === loggedInUserId
  );

  const [following, setFollowing] = useState(() =>
    isOwnProfile ? false : getFollowState(currentUserId, profile.id)
  );
  const [followersCount, setFollowersCount] = useState(() =>
    getFollowersCount(profile.id)
  );

  const [dbIsAdmin, setDbIsAdmin] = useState<boolean>(activeProfile.is_admin === true);
  const [authEmail, setAuthEmail] = useState<string>(activeProfile.email || '');

  // Always fetch fresh full profile from Supabase public.profiles whenever Profile page opens
  useEffect(() => {
    let active = true;
    const targetId = (profile.id || '').trim();
    if (!targetId) {
      setLoadingProfile(false);
      return;
    }

    setLoadingProfile(true);
    setAvatarFailed(false);
    setError('');

    const loadFreshProfile = async () => {
      try {
        let sessionEmail = '';
        if (isOwnProfile) {
          const { data: authData } = await supabase.auth.getUser().catch(() => ({
            data: { user: null },
          }));
          sessionEmail = authData.user?.email || profile.email || '';
          if (active && sessionEmail) {
            setAuthEmail(sessionEmail);
          }
        }

        const loaded = await fetchProfile(targetId);
        if (!active) return;

        if (loaded) {
          const merged: ProfileRecord = {
            ...loaded,
            email: loaded.email ?? (sessionEmail || profile.email || null),
          };
          setFreshProfile(merged);
          setEditFullName(merged.full_name || '');
          setEditUsername(merged.username || '');
          setEditBio(merged.bio || '');
          if (isOwnProfile) {
            setDbIsAdmin(merged.is_admin === true);
            if (merged.email) setAuthEmail(merged.email);
            onProfileUpdatedRef.current(merged);
          }
        } else if (isOwnProfile) {
          // Also check is_admin explicitly if row lookup returned null
          const { data: adminRow } = await supabase
            .from(SUPABASE_PROFILES_TABLE)
            .select('is_admin, email')
            .eq('id', currentUserId)
            .maybeSingle();
          if (active && adminRow) {
            const row = adminRow as { is_admin?: unknown; email?: unknown };
            setDbIsAdmin(row.is_admin === true);
            if (typeof row.email === 'string' && row.email.trim()) {
              setAuthEmail(row.email.trim());
            }
          }
        }
      } catch (err) {
        if (active) {
          console.warn('Could not refresh profile from Supabase:', err);
        }
      } finally {
        if (active) {
          setLoadingProfile(false);
        }
      }
    };

    loadFreshProfile();
    return () => {
      active = false;
    };
  }, [currentUserId, profile.id, isOwnProfile]);

  const canAccessCeoReports =
    Boolean(isAdmin) ||
    activeProfile.is_admin === true ||
    profile.is_admin === true ||
    dbIsAdmin ||
    isAdminEmail(activeProfile.email) ||
    isAdminEmail(profile.email) ||
    isAdminEmail(authEmail);

  useEffect(() => {
    setFollowing(
      isOwnProfile ? false : getFollowState(currentUserId, activeProfile.id)
    );
    setFollowersCount(getFollowersCount(activeProfile.id));
    if (!isOwnProfile) {
      setEditingProfile(false);
      setEditError('');
    }
  }, [currentUserId, activeProfile.id, isOwnProfile]);

  const displayedBio = activeProfile.bio || '';

  useEffect(() => {
    if (openEditInitially) {
      if (isOwnProfile) {
        setEditFullName(activeProfile.full_name || '');
        setEditUsername(activeProfile.username || '');
        setEditBio(activeProfile.bio || '');
        setEditError('');
        setEditingProfile(true);
      } else {
        setEditingProfile(false);
      }
      onClearOpenEditInitially?.();
    }
  }, [
    openEditInitially,
    isOwnProfile,
    onClearOpenEditInitially,
    activeProfile.id,
    activeProfile.full_name,
    activeProfile.username,
    activeProfile.bio,
  ]);

  const myItems = items.filter(
    (item) =>
      (item.username || '').toLowerCase() === profile.username.toLowerCase() ||
      (item.userId && profile.id && item.userId === profile.id)
  );

  const theyFollowMe = isOwnProfile
    ? false
    : getFollowState(profile.id, currentUserId);
  const followingCount = getFollowingCount(profile.id);
  const relation = getFriendshipRelation(
    currentUserId,
    profile.id,
    friendRequests
  );

  const initial = (activeProfile.full_name || activeProfile.username || 'U')
    .charAt(0)
    .toUpperCase();

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!isOwnProfile || loggedInUserId !== viewedProfileId) {
      setError("You cannot edit someone else's profile");
      return;
    }

    setError('');
    setUploadingAvatar(true);
    try {
      const publicUrl = await uploadProfileAvatar(activeProfile.id, file);
      const nextProfile: ProfileRecord = { ...activeProfile, avatar_url: publicUrl };
      setAvatarFailed(false);
      setFreshProfile(nextProfile);
      onProfileUpdated(nextProfile, 'Profile photo updated');
    } catch (err) {
      setError(
        sanitizeUserError(
          err,
          canAccessCeoReports,
          'Failed to upload profile photo. Please try again.'
        )
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const openEditModal = () => {
    if (!isOwnProfile || loggedInUserId !== viewedProfileId) {
      setError("You cannot edit someone else's profile");
      return;
    }
    setEditFullName(activeProfile.full_name || '');
    setEditUsername(activeProfile.username || '');
    setEditBio(activeProfile.bio || '');
    setEditError('');
    setEditingProfile(true);
  };

  const handleShareClick = async () => {
    if (onShareProfile) {
      onShareProfile(profile);
      return;
    }
    const shareText = `Check out @${profile.username} on ZamConnect`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `@${profile.username} · ZamConnect`,
          text: shareText,
          url: window.location.href,
        });
        return;
      }
      await navigator.clipboard.writeText(`${shareText} (${window.location.href})`);
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      // Ignore user cancel
    }
  };

  const handleToggleFollow = () => {
    if (isOwnProfile) return;
    const next = toggleFollowState(currentUserId, profile.id);
    setFollowing(next);
    setFollowersCount(getFollowersCount(profile.id));
  };

  const handleFriendIconClick = async () => {
    if (isOwnProfile || busyFriend) return;
    setError('');
    setBusyFriend(true);
    try {
      if (relation.kind === 'outgoing_pending' && onCancelRequest) {
        await onCancelRequest(
          relation.request,
          `Cancelled request to @${profile.username}`
        );
      } else if (relation.kind === 'incoming_pending' && onAcceptRequest) {
        await onAcceptRequest(relation.request, profile);
      } else if (
        (relation.kind === 'none' || relation.kind === 'outgoing_declined') &&
        onSendRequest
      ) {
        await onSendRequest(profile);
      }
    } catch (err) {
      setError(
        sanitizeUserError(
          err,
          Boolean(isAdmin),
          'Action failed. Please try again.'
        )
      );
    } finally {
      setBusyFriend(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfile) return;

    if (!isOwnProfile || loggedInUserId !== viewedProfileId) {
      setEditError("You cannot edit someone else's profile");
      return;
    }

    setEditError('');
    setSavingProfile(true);
    try {
      const updated = await updateProfileDetails(activeProfile.id, {
        fullName: editFullName,
        username: editUsername,
        bio: editBio,
      });
      const nextProfile: ProfileRecord = {
        ...activeProfile,
        full_name: updated.fullName,
        username: updated.username,
        bio: updated.bio,
        avatar_url: updated.avatarUrl ?? activeProfile.avatar_url,
      };
      setFreshProfile(nextProfile);
      onProfileUpdated(nextProfile, 'Profile updated');
      setEditingProfile(false);
    } catch (err) {
      setEditError(
        sanitizeUserError(
          err,
          canAccessCeoReports,
          'Could not save profile changes. Please try again.'
        )
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const followLabel = following
    ? 'Following'
    : theyFollowMe
    ? 'Follow back'
    : 'Follow';

  const friendButtonTitle =
    relation.kind === 'outgoing_pending'
      ? 'Friend request sent (tap to cancel)'
      : relation.kind === 'friends'
      ? 'Friends'
      : relation.kind === 'incoming_pending'
      ? 'Accept friend request'
      : 'Add Friend';

  return (
    <div className="min-h-dvh w-full bg-[#09090b] text-white pb-24 lg:pb-12">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 flex items-center justify-between gap-4 px-4 sm:px-6 h-14 border-b border-white/10 bg-[#09090b]/95 backdrop-blur-md">
        <h1 className="text-base font-bold tracking-tight text-white truncate">
          @{activeProfile.username}
        </h1>
        {isOwnProfile ? (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setUpdateCheckMessage('');
                setSettingsOpen(true);
              }}
              aria-label="Settings"
              title="Settings"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-2 min-h-[38px] px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" />
              <span>Log Out</span>
            </button>
          </div>
        ) : (
          onStartCall && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onStartCall(profile, 'video')}
                aria-label={`Video call ${profile.full_name || profile.username}`}
                title="Video Call"
                className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] active:bg-white/[0.16] text-zinc-200 hover:text-white flex items-center justify-center shadow-sm cursor-pointer transition-colors"
              >
                <Video className="w-[17px] h-[17px] stroke-[1.9]" />
              </button>
              <button
                type="button"
                onClick={() => onStartCall(profile, 'voice')}
                aria-label={`Voice call ${profile.full_name || profile.username}`}
                title="Voice Call"
                className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] active:bg-white/[0.16] text-zinc-200 hover:text-white flex items-center justify-center shadow-sm cursor-pointer transition-colors"
              >
                <Phone className="w-[16px] h-[16px] stroke-[1.9]" />
              </button>
            </div>
          )
        )}
      </header>

      <main className="max-w-2xl mx-auto px-4 sm:px-6 pt-6">
        {loadingProfile ? (
          <div className="min-h-[260px] flex flex-col items-center justify-center gap-3 text-zinc-400">
            <Loader2 className="w-8 h-8 animate-spin text-[#fe2c55]" />
            <p className="text-sm font-medium">Loading profile...</p>
          </div>
        ) : (
        <>
        {/* Instagram-style Profile Header */}
        <section className="pb-6 border-b border-white/10">
          {/* Row 1: Avatar Left + Posts / Followers / Following Counts Right */}
          <div className="flex items-center gap-5 sm:gap-8">
            <div className="relative w-20 h-20 sm:w-24 sm:h-24 shrink-0">
              {!basicMode && activeProfile.avatar_url && !avatarFailed ? (
                <img
                  src={activeProfile.avatar_url}
                  alt={activeProfile.full_name}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover border border-white/15 bg-zinc-800"
                />
              ) : (
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-zinc-800 border border-white/15 flex items-center justify-center text-2xl sm:text-3xl font-extrabold text-white">
                  {initial}
                </div>
              )}

              {isOwnProfile && !basicMode && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarChange}
                    disabled={uploadingAvatar}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingAvatar}
                    aria-label="Change profile photo"
                    className="absolute bottom-0 right-0 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#0095f6] hover:bg-[#1877f2] text-white border-2 border-[#09090b] flex items-center justify-center cursor-pointer transition-colors disabled:opacity-60"
                  >
                    {uploadingAvatar ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Camera className="w-3.5 h-3.5" />
                    )}
                  </button>
                </>
              )}
            </div>

            <div className="flex-1 grid grid-cols-3 text-center">
              <div className="flex flex-col items-center justify-center">
                <span className="text-base sm:text-lg font-extrabold text-white tabular-nums leading-tight">
                  {myItems.length}
                </span>
                <span className="text-xs text-zinc-400 mt-0.5">
                  {myItems.length === 1 ? 'post' : 'posts'}
                </span>
              </div>
              <div className="flex flex-col items-center justify-center">
                <span className="text-base sm:text-lg font-extrabold text-white tabular-nums leading-tight">
                  {followersCount}
                </span>
                <span className="text-xs text-zinc-400 mt-0.5">
                  {followersCount === 1 ? 'follower' : 'followers'}
                </span>
              </div>
              <div className="flex flex-col items-center justify-center">
                <span className="text-base sm:text-lg font-extrabold text-white tabular-nums leading-tight">
                  {followingCount}
                </span>
                <span className="text-xs text-zinc-400 mt-0.5">following</span>
              </div>
            </div>
          </div>

          {/* Row 2: Display Name, Handle & Bio */}
          <div className="mt-3.5">
            <h2 className="text-sm sm:text-base font-bold text-white truncate">
              {activeProfile.full_name}
            </h2>
            <p className="text-xs text-zinc-400 truncate">@{activeProfile.username}</p>
            {displayedBio ? (
              <p className="text-sm text-zinc-200 mt-1.5 whitespace-pre-line break-words leading-snug">
                {displayedBio}
              </p>
            ) : isOwnProfile ? (
              <button
                type="button"
                onClick={openEditModal}
                className="text-xs text-zinc-500 hover:text-zinc-300 mt-1.5 cursor-pointer"
              >
                + Add a bio
              </button>
            ) : null}
          </div>

          {/* Row 3: Own Profile -> Edit Profile + Share Profile + Create Post | Other User -> [Follow / Follow back] [Message] [+person] */}
          {isOwnProfile ? (
            <>
              <div className="flex items-center gap-2 w-full mt-4">
                <button
                  type="button"
                  onClick={openEditModal}
                  className="flex-1 h-9 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-sm font-semibold flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap"
                >
                  Edit Profile
                </button>
                <button
                  type="button"
                  onClick={handleShareClick}
                  className="flex-1 h-9 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-sm font-semibold flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copiedShare ? 'Link Copied' : 'Share Profile'}
                </button>
              </div>

              {canAccessCeoReports && onOpenAdmin && (
                <div className="w-full mt-2.5">
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="w-full min-h-[48px] px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 active:bg-red-700 text-white text-sm font-extrabold tracking-wide inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap shadow-lg"
                  >
                    <ShieldCheck className="w-5 h-5 text-white shrink-0" />
                    <span>CEO Reports</span>
                    {pendingReportsCount > 0 && (
                      <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-white text-red-700 text-[11px] font-extrabold tabular-nums inline-flex items-center justify-center shadow-sm">
                        {pendingReportsCount}
                      </span>
                    )}
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2 w-full mt-2">
                <button
                  type="button"
                  onClick={onGoToCreate}
                  className="flex-1 h-9 rounded-lg bg-white text-zinc-950 hover:bg-zinc-200 text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <PlusSquare className="w-4 h-4" />
                  <span>Create Post</span>
                </button>
                {onOpenFriends && (
                  <button
                    type="button"
                    onClick={onOpenFriends}
                    className="flex-1 h-9 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Users className="w-4 h-4" />
                    <span>Friends</span>
                    {pendingRequestsCount > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#fe2c55] text-white text-[10px] font-extrabold tabular-nums inline-flex items-center justify-center">
                        {pendingRequestsCount}
                      </span>
                    )}
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2 w-full mt-4">
              <button
                type="button"
                onClick={handleToggleFollow}
                className={`flex-1 h-9 rounded-lg text-sm font-semibold flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap ${
                  following
                    ? 'bg-zinc-800 hover:bg-zinc-700 text-white'
                    : 'bg-[#0095f6] hover:bg-[#1877f2] text-white'
                }`}
              >
                {followLabel}
              </button>

              <button
                type="button"
                onClick={() => onMessageFriend?.(profile)}
                className="flex-1 h-9 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-sm font-semibold flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap"
              >
                Message
              </button>

              <button
                type="button"
                disabled={busyFriend || relation.kind === 'friends'}
                onClick={handleFriendIconClick}
                aria-label={friendButtonTitle}
                title={friendButtonTitle}
                className="w-9 h-9 rounded-lg shrink-0 bg-zinc-800 hover:bg-zinc-700 text-white flex items-center justify-center transition-colors cursor-pointer disabled:cursor-default"
              >
                {busyFriend ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : relation.kind === 'outgoing_pending' ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : relation.kind === 'friends' ? (
                  <UserCheck className="w-4 h-4 text-emerald-400" />
                ) : relation.kind === 'incoming_pending' ? (
                  <UserPlus className="w-4 h-4 text-[#0095f6]" />
                ) : (
                  <UserPlus className="w-4 h-4 text-white" />
                )}
              </button>
            </div>
          )}
        </section>

        {error && (
          <div className="mt-5 rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-200 flex items-start gap-2.5 break-words">
            <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Posts Grid (Videos, Photos, Text Posts) */}
        <section className="mt-8">
          <h3 className="text-base font-bold text-white mb-4">
            {isOwnProfile ? 'My posts' : `Posts by @${profile.username}`}
          </h3>

          {myItems.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#141417] px-6 py-14 text-center flex flex-col items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-white/10 text-zinc-300 flex items-center justify-center">
                <Film className="w-6 h-6" />
              </div>
              <p className="text-base font-semibold text-white">
                No posts yet
              </p>
              {isOwnProfile && (
                <>
                  <p className="text-sm text-zinc-400 max-w-xs">
                    Share a video, photo, or colored text post and it will appear
                    right here on your profile.
                  </p>
                  <button
                    type="button"
                    onClick={onGoToCreate}
                    className="mt-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#fe2c55] hover:bg-[#e11d48] text-white text-sm font-bold cursor-pointer"
                  >
                    Create Post
                  </button>
                </>
              )}
            </div>
          ) : basicMode ? (
            <div className="flex flex-col gap-2">
              {myItems.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onSelectItem(item)}
                  className="w-full rounded-xl border border-white/10 bg-[#141417] px-4 py-3 text-left flex items-center justify-between gap-3 cursor-pointer hover:bg-white/[0.04]"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                      {item.type}
                    </p>
                    <p className="text-sm font-medium text-white truncate mt-0.5">
                      {item.caption || `[${item.type} post]`}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-zinc-400 shrink-0">
                    Open
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
              {myItems.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onSelectItem(item)}
                  className="group relative aspect-square rounded-xl overflow-hidden bg-black border border-white/10 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fe2c55]"
                >
                  {item.type === 'video' && item.mediaUrl && (
                    <>
                      <video
                        src={item.mediaUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                      <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/60 flex items-center justify-center text-white">
                        <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                      </span>
                      <div className="absolute inset-x-0 bottom-0 p-3">
                        <p className="text-xs font-medium text-white line-clamp-2 leading-snug">
                          {item.caption || 'Video'}
                        </p>
                      </div>
                    </>
                  )}

                  {item.type === 'photo' && item.mediaUrl && (
                    <>
                      <img
                        src={item.mediaUrl}
                        alt={item.caption || 'Photo post'}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                      <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/60 flex items-center justify-center text-white">
                        <ImageIcon className="w-3.5 h-3.5" />
                      </span>
                      {item.caption && (
                        <div className="absolute inset-x-0 bottom-0 p-3">
                          <p className="text-xs font-medium text-white line-clamp-2 leading-snug">
                            {item.caption}
                          </p>
                        </div>
                      )}
                    </>
                  )}

                  {item.type === 'text' && (
                    <div
                      className={`w-full h-full p-4 flex items-center justify-center text-center ${getTextPostClass(
                        item.bgStyle
                      )} group-hover:scale-[1.02] transition-transform duration-200`}
                    >
                      <p className="text-sm font-bold text-white line-clamp-5 leading-snug break-words">
                        {item.caption}
                      </p>
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}
        </section>

        {isOwnProfile && (
          <div className="mt-8 pb-2 text-center">
            <button
              type="button"
              onClick={() => {
                setUpdateCheckMessage('');
                setSettingsOpen(true);
              }}
              className="text-xs font-semibold text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer"
            >
              {APP_VERSION_LABEL}
            </button>
          </div>
        )}
        </>
        )}
      </main>

      {/* Edit Profile Modal */}
      {isOwnProfile && editingProfile && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Profile"
          onClick={() => !savingProfile && setEditingProfile(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#141417] border border-white/10 p-5 text-white shadow-2xl flex flex-col gap-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Edit Profile</h2>
              <button
                type="button"
                onClick={() => setEditingProfile(false)}
                disabled={savingProfile}
                aria-label="Close"
                className="w-9 h-9 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="edit-full-name"
                  className="text-xs font-bold uppercase tracking-wider text-zinc-400"
                >
                  Display Name
                </label>
                <input
                  id="edit-full-name"
                  type="text"
                  required
                  maxLength={60}
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  disabled={savingProfile}
                  className="w-full min-h-[44px] rounded-xl bg-zinc-900 border border-white/10 px-4 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#fe2c55]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="edit-username"
                  className="text-xs font-bold uppercase tracking-wider text-zinc-400"
                >
                  Username
                </label>
                <input
                  id="edit-username"
                  type="text"
                  required
                  maxLength={32}
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  disabled={savingProfile}
                  autoCapitalize="none"
                  autoCorrect="off"
                  className="w-full min-h-[44px] rounded-xl bg-zinc-900 border border-white/10 px-4 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#fe2c55]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="edit-bio"
                  className="text-xs font-bold uppercase tracking-wider text-zinc-400"
                >
                  Bio
                </label>
                <textarea
                  id="edit-bio"
                  rows={3}
                  maxLength={150}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  disabled={savingProfile}
                  placeholder="Tell people about yourself..."
                  className="w-full rounded-xl bg-zinc-900 border border-white/10 px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#fe2c55] resize-none"
                />
                <span className="text-[11px] text-zinc-500 text-right tabular-nums">
                  {editBio.length}/150
                </span>
              </div>

              {editError && (
                <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-200 flex items-start gap-2 break-words">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{editError}</span>
                </div>
              )}

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={savingProfile}
                  onClick={() => setEditingProfile(false)}
                  className="flex-1 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#fe2c55] hover:bg-[#e11d48] text-sm font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {savingProfile ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save Changes</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Settings Modal (shows current version ZamConnect v1.2 + manual update check) */}
      {isOwnProfile && settingsOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Settings"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-[#141417] border border-white/10 p-5 text-white shadow-2xl flex flex-col gap-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Settings className="w-5 h-5 text-[#fe2c55]" />
                <h2 className="text-lg font-bold text-white">Settings</h2>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label="Close settings"
                className="w-9 h-9 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl bg-zinc-900 border border-white/10 p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  App Version
                </span>
                <span className="text-xs font-extrabold text-emerald-400">
                  {APP_VERSION_LABEL}
                </span>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Updates install automatically in place without signing you out or losing your profile and chats.
              </p>
            </div>

            {updateCheckMessage && (
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
                  manualUpdateReady
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                    : 'bg-white/5 border-white/10 text-zinc-200'
                }`}
              >
                {updateCheckMessage}
              </div>
            )}

            <div className="flex flex-col gap-2">
              {manualUpdateReady ? (
                <button
                  type="button"
                  onClick={() => applyAppUpdate()}
                  className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#fe2c55] to-[#9333ea] hover:opacity-95 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>
                    Update Now{manualRemoteVersion ? ` (v${manualRemoteVersion})` : ''}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={checkingUpdate}
                  onClick={handleCheckForUpdates}
                  className="w-full min-h-[44px] rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {checkingUpdate ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Checking...</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-4 h-4" />
                      <span>Check for Updates</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="w-full min-h-[42px] rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-white cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
