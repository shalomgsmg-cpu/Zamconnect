import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  UserPlus,
  UserCheck,
  UserX,
  MessageCircle,
  Clock,
  Check,
  X,
  RefreshCw,
  Loader2,
  Users,
  AlertCircle,
} from 'lucide-react';
import {
  FriendRequestRecord,
  ProfileRecord,
  fetchProfilesByIds,
  getFriendshipRelation,
  sanitizeUserError,
  searchProfiles,
} from '../lib/supabase.ts';
import { formatRelativeTime } from '../lib/engagement.ts';
import { useBasicMode } from '../lib/basicMode.tsx';
import { Avatar } from './Avatar.tsx';

type FriendsTab = 'discover' | 'friends' | 'requests';

interface FriendsScreenProps {
  currentUser: ProfileRecord;
  allProfiles: ProfileRecord[];
  friendRequests: FriendRequestRecord[];
  loading: boolean;
  onRefresh: () => void | Promise<void>;
  onRefreshRequests?: () => Promise<void>;
  onUsersReloaded?: (users: ProfileRecord[]) => void;
  onViewProfile: (user: ProfileRecord) => void;
  onMessageFriend: (friend: ProfileRecord) => void;
  onSendRequest: (receiver: ProfileRecord) => Promise<void>;
  onAcceptRequest: (request: FriendRequestRecord, sender?: ProfileRecord) => Promise<void>;
  onRejectRequest: (request: FriendRequestRecord) => Promise<void>;
  onCancelRequest: (request: FriendRequestRecord, label?: string) => Promise<void>;
}

export const FriendsScreen: React.FC<FriendsScreenProps> = ({
  currentUser,
  allProfiles,
  friendRequests,
  loading,
  onRefresh,
  onRefreshRequests,
  onUsersReloaded,
  onViewProfile,
  onMessageFriend,
  onSendRequest,
  onAcceptRequest,
  onRejectRequest,
  onCancelRequest,
}) => {
  const { basicMode } = useBasicMode();
  const [tab, setTab] = useState<FriendsTab>('discover');
  const [search, setSearch] = useState('');
  const [remoteMatches, setRemoteMatches] = useState<ProfileRecord[] | null>(null);
  const [resolvedProfiles, setResolvedProfiles] = useState<ProfileRecord[]>([]);
  const [searchingRemote, setSearchingRemote] = useState(false);
  const [refreshingRequests, setRefreshingRequests] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  const myId = currentUser.id.trim().toLowerCase();

  // Log current user ID to console to compare with receiver_id on friend requests
  useEffect(() => {
    console.log(
      '[FriendsScreen] currentUser.id:',
      currentUser.id,
      '| friendRequests:',
      friendRequests.map((r) => ({
        id: r.id,
        sender_id: r.sender_id,
        receiver_id: r.receiver_id,
        status: r.status,
        isIncomingForMe:
          r.status === 'pending' &&
          r.receiver_id.trim().toLowerCase() === myId,
      }))
    );
  }, [currentUser.id, myId, friendRequests]);

  // Build map of profiles by lowercase id for fast lookups
  const profilesById = useMemo(() => {
    const map: Record<string, ProfileRecord> = {};
    for (const p of allProfiles) {
      map[p.id.trim().toLowerCase()] = p;
    }
    for (const p of resolvedProfiles) {
      map[p.id.trim().toLowerCase()] = p;
    }
    if (remoteMatches) {
      for (const p of remoteMatches) {
        map[p.id.trim().toLowerCase()] = p;
      }
    }
    return map;
  }, [allProfiles, resolvedProfiles, remoteMatches]);

  // Fetch missing sender / receiver profiles directly from `profiles` table by ID
  useEffect(() => {
    const missingIds = Array.from(
      new Set(
        friendRequests
          .flatMap((r) => [r.sender_id, r.receiver_id])
          .map((id) => id.trim())
          .filter(
            (id) =>
              id &&
              id.toLowerCase() !== myId &&
              !profilesById[id.toLowerCase()]
          )
      )
    );
    if (missingIds.length === 0) return;

    let cancelled = false;
    fetchProfilesByIds(missingIds)
      .then((rows) => {
        if (!cancelled && rows.length > 0) {
          setResolvedProfiles((prev) => {
            const byId = new Map<string, ProfileRecord>();
            for (const p of prev) byId.set(p.id.trim().toLowerCase(), p);
            for (const p of rows) byId.set(p.id.trim().toLowerCase(), p);
            return Array.from(byId.values());
          });
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [friendRequests, myId, profilesById]);

  const triggerRequestsRefresh = async () => {
    setActionError('');
    setRefreshingRequests(true);
    console.log('[FriendsScreen] Refresh Requests clicked for user:', currentUser.id);
    try {
      if (onRefreshRequests) {
        await onRefreshRequests();
      } else {
        await onRefresh();
      }
    } catch (err) {
      setActionError(
        sanitizeUserError(
          err,
          false,
          'Could not refresh friend requests. Please try again.'
        )
      );
    } finally {
      setRefreshingRequests(false);
    }
  };

  // Auto-refresh friend requests when opening Friend Requests tab (unless Basic Mode)
  useEffect(() => {
    if (tab === 'requests' && !basicMode && onRefreshRequests) {
      onRefreshRequests().catch(() => undefined);
    }
  }, [tab, basicMode, onRefreshRequests]);

  // Debounced server-side search by username or email (skipped automatically in Basic Mode unless user hits Enter/Search)
  useEffect(() => {
    const trimmed = search.trim();
    if (!trimmed) {
      setRemoteMatches(null);
      return;
    }
    if (basicMode) return;

    const timer = window.setTimeout(async () => {
      setSearchingRemote(true);
      try {
        const rows = await searchProfiles(trimmed);
        setRemoteMatches(rows);
      } catch {
        // Keep local allProfiles matches if search query hits network issue
      } finally {
        setSearchingRemote(false);
      }
    }, 280);

    return () => window.clearTimeout(timer);
  }, [search, basicMode]);

  const handleManualSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearchingRemote(true);
    setActionError('');
    try {
      const rows = await searchProfiles(search);
      setRemoteMatches(rows);
      if (!search.trim() && onUsersReloaded) {
        onUsersReloaded(rows);
      }
    } catch (err) {
      setActionError(
        sanitizeUserError(
          err,
          false,
          'Could not search users right now. Please try again.'
        )
      );
    } finally {
      setSearchingRemote(false);
    }
  };

  // 1. Incoming Requests: ALL rows where receiver_id = currentUser.id AND status = 'pending'
  const incomingPending = useMemo(
    () =>
      friendRequests.filter(
        (r) =>
          r.status === 'pending' &&
          r.receiver_id.trim().toLowerCase() === myId
      ),
    [friendRequests, myId]
  );

  // 2. Outgoing Requests: rows where sender_id = currentUser.id AND status = 'pending'
  const outgoingPending = useMemo(
    () =>
      friendRequests.filter(
        (r) =>
          r.status === 'pending' &&
          r.sender_id.trim().toLowerCase() === myId
      ),
    [friendRequests, myId]
  );

  const outgoingDeclined = useMemo(
    () =>
      friendRequests.filter(
        (r) =>
          r.status === 'rejected' &&
          r.sender_id.trim().toLowerCase() === myId
      ),
    [friendRequests, myId]
  );

  // Accepted friends list
  const acceptedFriends = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list: { user: ProfileRecord; request: FriendRequestRecord }[] = [];
    const seenIds = new Set<string>();

    for (const r of friendRequests) {
      if (r.status !== 'accepted') continue;
      const senderLower = r.sender_id.trim().toLowerCase();
      const receiverLower = r.receiver_id.trim().toLowerCase();
      const otherId =
        senderLower === myId
          ? r.receiver_id
          : receiverLower === myId
          ? r.sender_id
          : '';
      if (!otherId) continue;
      const otherLower = otherId.trim().toLowerCase();
      if (otherLower === myId || seenIds.has(otherLower)) continue;
      seenIds.add(otherLower);
      const user = profilesById[otherLower] ?? {
        id: otherId,
        username: 'member',
        full_name: 'ZamConnect User',
        avatar_url: null,
      };
      if (q) {
        const matches =
          user.username.toLowerCase().includes(q) ||
          user.full_name.toLowerCase().includes(q) ||
          (user.email || '').toLowerCase().includes(q);
        if (!matches) continue;
      }
      list.push({ user, request: r });
    }

    return list.sort((a, b) =>
      a.user.username.localeCompare(b.user.username)
    );
  }, [friendRequests, myId, profilesById, search]);

  // Discover / Search users list (shows "You" label on own card instead of Add Friend)
  const discoverUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const source = remoteMatches ?? allProfiles;
    const matched = source.filter((p) => {
      if (!q) return true;
      return (
        p.username.toLowerCase().includes(q) ||
        p.full_name.toLowerCase().includes(q) ||
        (p.email || '').toLowerCase().includes(q)
      );
    });
    // Show other users first, with your own card marked "You"
    return [...matched].sort((a, b) => {
      const aSelf = a.id.trim().toLowerCase() === myId ? 1 : 0;
      const bSelf = b.id.trim().toLowerCase() === myId ? 1 : 0;
      return aSelf - bSelf;
    });
  }, [allProfiles, remoteMatches, myId, search]);

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setActionError('');
    setBusyKey(key);
    try {
      await fn();
    } catch (err) {
      setActionError(
        sanitizeUserError(
          err,
          false,
          'Action failed. Please try again.'
        )
      );
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="min-h-dvh w-full bg-[#09090b] text-white pb-24 lg:pb-12">
      {/* Top Bar */}
      <header
        className={`sticky top-0 z-20 flex items-center justify-between gap-3 px-4 sm:px-6 h-14 border-b border-white/10 ${
          basicMode ? 'bg-[#09090b]' : 'bg-[#09090b]/95 backdrop-blur-md'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Users className="w-5 h-5 text-[#fe2c55] shrink-0" />
          <h1 className="text-base font-bold tracking-tight text-white truncate">
            Friends & Explore
          </h1>
        </div>

        <button
          type="button"
          onClick={triggerRequestsRefresh}
          disabled={loading || refreshingRequests}
          aria-label="Refresh Requests"
          className="min-h-[36px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${
              loading || refreshingRequests ? 'animate-spin' : ''
            }`}
          />
          <span>Refresh Requests</span>
        </button>
      </header>

      <main className="max-w-3xl mx-auto px-3 sm:px-6 pt-4 flex flex-col gap-4">
        {/* Search Bar at Top of Friends / Explore */}
        <form onSubmit={handleManualSearchSubmit} className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                if (tab === 'requests') setTab('discover');
              }}
              placeholder="Search users by username or email..."
              aria-label="Search users by username or email"
              className="w-full min-h-[44px] rounded-xl bg-[#141417] border border-white/10 pl-10 pr-9 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#fe2c55]"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setRemoteMatches(null);
                }}
                aria-label="Clear search"
                className="w-7 h-7 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={searchingRemote}
            className="min-h-[44px] px-4 rounded-xl bg-[#fe2c55] hover:bg-[#e11d48] text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {searchingRemote ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Search className="w-4 h-4" />
            )}
            <span className="hidden sm:inline">Search</span>
          </button>
        </form>

        {/* Sub-Navigation Tabs: Discover / Friends / Friend Requests (with Badge Count) */}
        <div
          role="tablist"
          aria-label="Friends sections"
          className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#141417] border border-white/10"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'discover'}
            onClick={() => setTab('discover')}
            className={`min-h-[42px] px-2 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 ${
              tab === 'discover'
                ? 'bg-white text-zinc-950'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <span>Explore</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'friends'}
            onClick={() => setTab('friends')}
            className={`min-h-[42px] px-2 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 ${
              tab === 'friends'
                ? 'bg-white text-zinc-950'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <span>Friends</span>
            {acceptedFriends.length > 0 && (
              <span
                className={`text-[11px] tabular-nums ${
                  tab === 'friends' ? 'text-zinc-700' : 'text-zinc-400'
                }`}
              >
                ({acceptedFriends.length})
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'requests'}
            onClick={() => setTab('requests')}
            className={`min-h-[42px] px-2 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 ${
              tab === 'requests'
                ? 'bg-white text-zinc-950'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <span>Friend Requests</span>
            {incomingPending.length > 0 && (
              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#fe2c55] text-white text-[11px] font-extrabold tabular-nums inline-flex items-center justify-center">
                {incomingPending.length}
              </span>
            )}
          </button>
        </div>

        {actionError && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-200 flex items-start gap-2.5 break-words">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{actionError}</span>
          </div>
        )}

        {/* TAB 1: DISCOVER / SEARCH USERS */}
        {tab === 'discover' && (
          <section aria-label="Search results and people on ZamConnect">
            {discoverUsers.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#141417] px-6 py-12 text-center flex flex-col items-center gap-2.5">
                <Users className="w-7 h-7 text-zinc-400" />
                <p className="text-sm font-bold text-white">
                  {search.trim() ? 'No matching users found' : 'No other users yet'}
                </p>
                <p className="text-xs text-zinc-400 max-w-xs">
                  {search.trim()
                    ? 'Check the spelling of the username or email and try again.'
                    : 'When more people join ZamConnect, you can search and add them here.'}
                </p>
              </div>
            ) : (
              <ul className="flex flex-col gap-2">
                {discoverUsers.map((person) => {
                  const relation = getFriendshipRelation(
                    currentUser.id,
                    person.id,
                    friendRequests
                  );
                  const isBusy =
                    busyKey === `send_${person.id}` ||
                    busyKey === `cancel_${person.id}` ||
                    busyKey === `accept_${person.id}` ||
                    busyKey === `reject_${person.id}`;

                  return (
                    <li
                      key={person.id}
                      className="rounded-2xl border border-white/10 bg-[#141417] px-3.5 py-3 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => onViewProfile(person)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                      >
                        <Avatar
                          src={person.avatar_url}
                          name={person.full_name || person.username}
                          sizeClass="w-11 h-11"
                          textClass="text-sm"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate group-hover:underline">
                            {person.full_name || person.username}
                          </p>
                          <p className="text-xs text-zinc-400 truncate mt-0.5">
                            @{person.username}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        {(relation.kind === 'self' ||
                          person.id.trim().toLowerCase() === myId) && (
                          <span className="min-h-[34px] px-3 rounded-xl bg-white/10 text-zinc-300 text-xs font-bold inline-flex items-center whitespace-nowrap">
                            You
                          </span>
                        )}

                        {relation.kind === 'friends' && (
                          <>
                            <span className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 whitespace-nowrap">
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Friends</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => onMessageFriend(person)}
                              className="min-h-[40px] px-3.5 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>Message</span>
                            </button>
                          </>
                        )}

                        {relation.kind === 'outgoing_pending' && (
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400 whitespace-nowrap">
                              <Clock className="w-3.5 h-3.5" />
                              <span>Request Sent</span>
                            </span>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                runAction(`cancel_${person.id}`, () =>
                                  onCancelRequest(
                                    relation.request,
                                    `Cancelled request to @${person.username}`
                                  )
                                )
                              }
                              className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50"
                            >
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <X className="w-3.5 h-3.5" />
                              )}
                              <span>Cancel</span>
                            </button>
                          </div>
                        )}

                        {relation.kind === 'incoming_pending' && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                runAction(`accept_${person.id}`, () =>
                                  onAcceptRequest(relation.request, person)
                                )
                              }
                              className="min-h-[40px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Accept</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                runAction(`reject_${person.id}`, () =>
                                  onRejectRequest(relation.request)
                                )
                              }
                              className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>
                          </>
                        )}

                        {relation.kind === 'outgoing_declined' && (
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-amber-400 whitespace-nowrap">
                              Request Declined
                            </span>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                runAction(`send_${person.id}`, () =>
                                  onSendRequest(person)
                                )
                              }
                              className="min-h-[40px] px-3 rounded-xl bg-[#fe2c55] hover:bg-[#e11d48] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                            >
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <UserPlus className="w-3.5 h-3.5" />
                              )}
                              <span>Add Friend</span>
                            </button>
                          </div>
                        )}

                        {relation.kind === 'none' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              runAction(`send_${person.id}`, () =>
                                onSendRequest(person)
                              )
                            }
                            className="min-h-[40px] px-3.5 rounded-xl bg-[#fe2c55] hover:bg-[#e11d48] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <UserPlus className="w-3.5 h-3.5" />
                            )}
                            <span>Add Friend</span>
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {/* TAB 2: ACCEPTED FRIENDS LIST */}
        {tab === 'friends' && (
          <section aria-label="Friends list">
            {acceptedFriends.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#141417] px-6 py-12 text-center flex flex-col items-center gap-2.5">
                <UserCheck className="w-7 h-7 text-zinc-400" />
                <p className="text-sm font-bold text-white">
                  {search.trim() ? 'No friends match your search' : 'No friends yet'}
                </p>
                <p className="text-xs text-zinc-400 max-w-xs">
                  Search for people in Explore and send a friend request to start
                  messaging.
                </p>
                <button
                  type="button"
                  onClick={() => setTab('discover')}
                  className="mt-1 min-h-[40px] px-4 rounded-xl bg-[#fe2c55] hover:bg-[#e11d48] text-white text-xs font-bold cursor-pointer"
                >
                  Find Friends
                </button>
              </div>
            ) : (
              <ul className="flex flex-col gap-2">
                {acceptedFriends.map(({ user }) => (
                  <li
                    key={user.id}
                    className="rounded-2xl border border-white/10 bg-[#141417] px-3.5 py-3 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onViewProfile(user)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                    >
                      <Avatar
                        src={user.avatar_url}
                        name={user.full_name || user.username}
                        sizeClass="w-11 h-11"
                        textClass="text-sm"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate group-hover:underline">
                          {user.full_name || user.username}
                        </p>
                        <p className="text-xs text-zinc-400 truncate mt-0.5">
                          @{user.username} · Friends
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onMessageFriend(user)}
                      className="min-h-[42px] px-4 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Message</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* TAB 3: FRIEND REQUESTS (INCOMING + OUTGOING + DECLINED) */}
        {tab === 'requests' && (
          <div className="flex flex-col gap-6">
            {/* Dedicated Friend Requests Header + Refresh Button */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#141417] px-4 py-2.5">
              <div className="text-xs text-zinc-300">
                <span className="font-bold text-white">Friend Requests</span> ·{' '}
                <span className="tabular-nums">
                  {incomingPending.length} incoming, {outgoingPending.length}{' '}
                  outgoing
                </span>
              </div>
              <button
                type="button"
                onClick={triggerRequestsRefresh}
                disabled={loading || refreshingRequests}
                className="min-h-[36px] px-3 rounded-lg bg-[#fe2c55] hover:bg-[#e11d48] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    loading || refreshingRequests ? 'animate-spin' : ''
                  }`}
                />
                <span>Refresh Requests</span>
              </button>
            </div>

            {/* Incoming Requests (receiver_id = current user AND status = 'pending') */}
            <section aria-label="Incoming friend requests">
              <div className="flex items-center justify-between mb-2.5 px-1">
                <h2 className="text-sm font-bold text-white">
                  Incoming Requests ({incomingPending.length})
                </h2>
              </div>

              {incomingPending.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#141417] px-5 py-7 text-center text-xs text-zinc-400">
                  No incoming pending friend requests right now.
                </div>
              ) : (
                <ul className="flex flex-col gap-2">
                  {incomingPending.map((req) => {
                    const sender =
                      profilesById[req.sender_id.trim().toLowerCase()] ?? {
                        id: req.sender_id,
                        username: 'member',
                        full_name: 'ZamConnect User',
                        avatar_url: null,
                      };
                    const busy = busyKey === `req_${req.id}`;
                    return (
                      <li
                        key={req.id}
                        className="rounded-2xl border border-white/10 bg-[#141417] px-3.5 py-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => onViewProfile(sender)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                        >
                          <Avatar
                            src={sender.avatar_url}
                            name={sender.full_name || sender.username}
                            sizeClass="w-11 h-11"
                            textClass="text-sm"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate group-hover:underline">
                              {sender.full_name || sender.username}
                            </p>
                            <p className="text-xs text-zinc-400 truncate mt-0.5">
                              @{sender.username} ·{' '}
                              {formatRelativeTime(req.created_at)}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runAction(`req_${req.id}`, () =>
                                onAcceptRequest(req, sender)
                              )
                            }
                            className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            {busy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            )}
                            <span>Accept</span>
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runAction(`req_${req.id}`, () =>
                                onRejectRequest(req)
                              )
                            }
                            className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            <UserX className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Outgoing Requests (sender_id = current user AND status = 'pending') */}
            <section aria-label="Outgoing friend requests">
              <h2 className="text-sm font-bold text-white mb-2.5 px-1">
                Outgoing Requests ({outgoingPending.length})
              </h2>

              {outgoingPending.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#141417] px-5 py-6 text-center text-xs text-zinc-400">
                  No outgoing pending requests.
                </div>
              ) : (
                <ul className="flex flex-col gap-2">
                  {outgoingPending.map((req) => {
                    const receiver =
                      profilesById[req.receiver_id.trim().toLowerCase()] ?? {
                        id: req.receiver_id,
                        username: 'member',
                        full_name: 'ZamConnect User',
                        avatar_url: null,
                      };
                    const busy = busyKey === `out_${req.id}`;
                    return (
                      <li
                        key={req.id}
                        className="rounded-2xl border border-white/10 bg-[#141417] px-3.5 py-3 flex items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => onViewProfile(receiver)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                        >
                          <Avatar
                            src={receiver.avatar_url}
                            name={receiver.full_name || receiver.username}
                            sizeClass="w-10 h-10"
                            textClass="text-xs"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate group-hover:underline">
                              {receiver.full_name || receiver.username}
                            </p>
                            <p className="text-xs text-emerald-400 font-semibold truncate mt-0.5">
                              @{receiver.username} · Request Sent
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAction(`out_${req.id}`, () =>
                              onCancelRequest(
                                req,
                                `Cancelled request to @${receiver.username}`
                              )
                            )
                          }
                          className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                        >
                          {busy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <X className="w-3.5 h-3.5" />
                          )}
                          <span>Cancel Request</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Declined Outgoing Notifications */}
            {outgoingDeclined.length > 0 && (
              <section aria-label="Declined friend requests">
                <h2 className="text-sm font-bold text-amber-300 mb-2.5 px-1">
                  Declined ({outgoingDeclined.length})
                </h2>
                <ul className="flex flex-col gap-2">
                  {outgoingDeclined.map((req) => {
                    const receiver =
                      profilesById[req.receiver_id.trim().toLowerCase()] ?? {
                        id: req.receiver_id,
                        username: 'member',
                        full_name: 'ZamConnect User',
                        avatar_url: null,
                      };
                    const busy = busyKey === `dec_${req.id}`;
                    return (
                      <li
                        key={req.id}
                        className="rounded-2xl border border-amber-500/25 bg-[#141417] px-3.5 py-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => onViewProfile(receiver)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                        >
                          <Avatar
                            src={receiver.avatar_url}
                            name={receiver.full_name || receiver.username}
                            sizeClass="w-10 h-10"
                            textClass="text-xs"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate group-hover:underline">
                              {receiver.full_name || receiver.username}
                            </p>
                            <p className="text-xs text-amber-400 truncate mt-0.5 font-semibold">
                              @{receiver.username} · Request Declined
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runAction(`dec_${req.id}`, () =>
                                onSendRequest(receiver)
                              )
                            }
                            className="min-h-[38px] px-3 rounded-xl bg-[#fe2c55] hover:bg-[#e11d48] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>Add Friend</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runAction(`dec_${req.id}`, () =>
                                onCancelRequest(req, 'Dismissed notification')
                              )
                            }
                            aria-label="Dismiss"
                            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-300 flex items-center justify-center cursor-pointer disabled:opacity-50"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
