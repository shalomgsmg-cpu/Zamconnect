import React, { useEffect, useState } from 'react';
import {
  X,
  UserPlus,
  UserCheck,
  Check,
  Loader2,
  AlertCircle,
  Play,
  Image as ImageIcon,
  Film,
  Phone,
  Video,
} from 'lucide-react';
import {
  FeedItem,
  FriendRequestRecord,
  ProfileRecord,
  getFriendshipRelation,
  getTextPostClass,
  sanitizeUserError,
} from '../lib/supabase.ts';
import {
  getFollowState,
  getFollowersCount,
  getFollowingCount,
  getLocalBio,
  toggleFollowState,
} from '../lib/engagement.ts';
import { useBasicMode } from '../lib/basicMode.tsx';
import { CallType } from '../lib/callSystem.ts';
import { Avatar } from './Avatar.tsx';

interface UserProfileModalProps {
  currentUser: ProfileRecord;
  isAdmin?: boolean;
  targetUser: ProfileRecord;
  items: FeedItem[];
  friendRequests: FriendRequestRecord[];
  onClose: () => void;
  onEditProfile?: () => void;
  onShareProfile?: (profile: ProfileRecord) => void;
  onSelectPost: (item: FeedItem) => void;
  onMessageFriend: (friend: ProfileRecord) => void;
  onSendRequest: (receiver: ProfileRecord) => Promise<void>;
  onAcceptRequest: (request: FriendRequestRecord, sender?: ProfileRecord) => Promise<void>;
  onRejectRequest: (request: FriendRequestRecord) => Promise<void>;
  onCancelRequest: (request: FriendRequestRecord, label?: string) => Promise<void>;
  onStartCall?: (target: ProfileRecord, callType: CallType) => void;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  currentUser,
  isAdmin = false,
  targetUser,
  items,
  friendRequests,
  onClose,
  onEditProfile,
  onShareProfile,
  onSelectPost,
  onMessageFriend,
  onSendRequest,
  onAcceptRequest,
  onCancelRequest,
  onStartCall,
}) => {
  const { basicMode } = useBasicMode();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copiedShare, setCopiedShare] = useState(false);
  const [following, setFollowing] = useState(() =>
    getFollowState(currentUser.id, targetUser.id)
  );
  const [followersCount, setFollowersCount] = useState(() =>
    getFollowersCount(targetUser.id)
  );

  useEffect(() => {
    setFollowing(getFollowState(currentUser.id, targetUser.id));
    setFollowersCount(getFollowersCount(targetUser.id));
  }, [currentUser.id, targetUser.id]);

  const theyFollowMe = getFollowState(targetUser.id, currentUser.id);
  const followingCount = getFollowingCount(targetUser.id);
  const displayedBio = targetUser.bio || getLocalBio(targetUser.id) || '';

  const relation = getFriendshipRelation(
    currentUser.id,
    targetUser.id,
    friendRequests
  );

  const viewedProfileId = (targetUser.id || '').trim().toLowerCase();
  const loggedInUserId = (currentUser.id || '').trim().toLowerCase();
  const isOwnProfile = Boolean(
    viewedProfileId && loggedInUserId && viewedProfileId === loggedInUserId
  );

  const userPosts = items.filter(
    (item) =>
      (item.username || '').toLowerCase() === targetUser.username.toLowerCase() ||
      (item.userId && targetUser.id && item.userId === targetUser.id)
  );

  const runAction = async (fn: () => Promise<void>) => {
    setError('');
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setError(
        sanitizeUserError(
          err,
          Boolean(isAdmin),
          'Action failed. Please try again.'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const handleToggleFollow = () => {
    const next = toggleFollowState(currentUser.id, targetUser.id);
    setFollowing(next);
    setFollowersCount(getFollowersCount(targetUser.id));
  };

  const handleShareClick = async () => {
    if (onShareProfile) {
      onShareProfile(targetUser);
      return;
    }
    const shareText = `Check out @${targetUser.username} on ZamConnect`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `@${targetUser.username} · ZamConnect`,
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

  const handleFriendIconClick = () => {
    if (busy) return;
    if (relation.kind === 'outgoing_pending') {
      runAction(() =>
        onCancelRequest(
          relation.request,
          `Cancelled request to @${targetUser.username}`
        )
      );
      return;
    }
    if (relation.kind === 'incoming_pending') {
      runAction(() => onAcceptRequest(relation.request, targetUser));
      return;
    }
    if (relation.kind === 'none' || relation.kind === 'outgoing_declined') {
      runAction(() => onSendRequest(targetUser));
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
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${targetUser.username} profile`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full h-full sm:h-auto sm:max-h-[88dvh] sm:max-w-2xl bg-[#09090b] sm:rounded-2xl border border-white/10 text-white flex flex-col overflow-hidden shadow-2xl"
      >
        {/* Header */}
        <header className="flex items-center justify-between gap-3 px-4 sm:px-5 h-14 border-b border-white/10 shrink-0">
          <h2 className="text-base font-bold text-white truncate">
            @{targetUser.username}
          </h2>
          <div className="flex items-center gap-2 shrink-0">
            {!isOwnProfile && onStartCall && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartCall(targetUser, 'video');
                  }}
                  aria-label={`Video call ${targetUser.full_name || targetUser.username}`}
                  title="Video Call"
                  className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] active:bg-white/[0.16] text-zinc-200 hover:text-white flex items-center justify-center shadow-sm cursor-pointer transition-colors"
                >
                  <Video className="w-[17px] h-[17px] stroke-[1.9]" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartCall(targetUser, 'voice');
                  }}
                  aria-label={`Voice call ${targetUser.full_name || targetUser.username}`}
                  title="Voice Call"
                  className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] active:bg-white/[0.16] text-zinc-200 hover:text-white flex items-center justify-center shadow-sm cursor-pointer transition-colors"
                >
                  <Phone className="w-[16px] h-[16px] stroke-[1.9]" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close profile"
              className="w-9 h-9 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 flex flex-col gap-6">
          {/* Instagram-style Top Section */}
          <section className="pb-6 border-b border-white/10">
            {/* Avatar Left + Posts / Followers / Following Right */}
            <div className="flex items-center gap-5 sm:gap-8">
              <Avatar
                src={targetUser.avatar_url}
                name={targetUser.full_name || targetUser.username}
                sizeClass="w-20 h-20 sm:w-24 sm:h-24"
                textClass="text-2xl sm:text-3xl"
              />

              <div className="flex-1 grid grid-cols-3 text-center">
                <div className="flex flex-col items-center justify-center">
                  <span className="text-base sm:text-lg font-extrabold text-white tabular-nums leading-tight">
                    {userPosts.length}
                  </span>
                  <span className="text-xs text-zinc-400 mt-0.5">
                    {userPosts.length === 1 ? 'post' : 'posts'}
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

            {/* Name, Username & Bio */}
            <div className="mt-3.5">
              <h3 className="text-sm sm:text-base font-bold text-white truncate">
                {targetUser.full_name || targetUser.username}
              </h3>
              <p className="text-xs text-zinc-400 truncate">
                @{targetUser.username}
              </p>
              {displayedBio && (
                <p className="text-sm text-zinc-200 mt-1.5 whitespace-pre-line break-words leading-snug">
                  {displayedBio}
                </p>
              )}
            </div>

            {/* Single Horizontal Row of Instagram Action Buttons */}
            {isOwnProfile ? (
              <div className="flex items-center gap-2 w-full mt-4">
                <button
                  type="button"
                  onClick={() => {
                    if (!isOwnProfile) {
                      setError("You cannot edit someone else's profile");
                      return;
                    }
                    onClose();
                    onEditProfile?.();
                  }}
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
                  onClick={() => {
                    onClose();
                    onMessageFriend(targetUser);
                  }}
                  className="flex-1 h-9 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-sm font-semibold flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap"
                >
                  Message
                </button>

                <button
                  type="button"
                  disabled={busy || relation.kind === 'friends'}
                  onClick={handleFriendIconClick}
                  aria-label={friendButtonTitle}
                  title={friendButtonTitle}
                  className="w-9 h-9 rounded-lg shrink-0 bg-zinc-800 hover:bg-zinc-700 text-white flex items-center justify-center transition-colors cursor-pointer disabled:cursor-default"
                >
                  {busy ? (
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
            <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-200 flex items-start gap-2.5 break-words">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* User's Posts */}
          <section>
            <h4 className="text-sm font-bold text-white mb-3">
              Posts by @{targetUser.username}
            </h4>

            {userPosts.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#141417] px-6 py-10 text-center flex flex-col items-center gap-2 text-zinc-400">
                <Film className="w-6 h-6" />
                <p className="text-sm font-semibold text-white">No posts yet</p>
              </div>
            ) : basicMode ? (
              <div className="flex flex-col gap-2">
                {userPosts.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectPost(item);
                    }}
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
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {userPosts.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectPost(item);
                    }}
                    className="group relative aspect-square rounded-xl overflow-hidden bg-black border border-white/10 text-left cursor-pointer"
                  >
                    {item.type === 'video' && item.mediaUrl && (
                      <>
                        <video
                          src={item.mediaUrl}
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 flex items-center justify-center text-white">
                          <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                        </span>
                      </>
                    )}
                    {item.type === 'photo' && item.mediaUrl && (
                      <>
                        <img
                          src={item.mediaUrl}
                          alt={item.caption || 'Photo'}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 flex items-center justify-center text-white">
                          <ImageIcon className="w-3.5 h-3.5" />
                        </span>
                      </>
                    )}
                    {item.type === 'text' && (
                      <div
                        className={`w-full h-full p-3 flex items-center justify-center text-center ${getTextPostClass(
                          item.bgStyle
                        )}`}
                      >
                        <p className="text-xs font-bold text-white line-clamp-5 leading-snug break-words">
                          {item.caption}
                        </p>
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
