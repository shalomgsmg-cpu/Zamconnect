import React, { useMemo, useState } from 'react';
import {
  Phone,
  Video,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  Trash2,
  Users,
} from 'lucide-react';
import { FriendRequestRecord, ProfileRecord, getFriendshipRelation } from '../lib/supabase.ts';
import {
  CallHistoryRecord,
  CallType,
  formatCallDuration,
} from '../lib/callSystem.ts';
import { formatRelativeTime } from '../lib/engagement.ts';
import { Avatar } from './Avatar.tsx';

type CallsFilter = 'all' | 'missed';

interface CallsScreenProps {
  currentUser: ProfileRecord;
  allProfiles: ProfileRecord[];
  friendRequests: FriendRequestRecord[];
  callHistory: CallHistoryRecord[];
  onStartCall: (target: ProfileRecord, callType: CallType) => void;
  onClearHistory: () => void;
  onViewProfile: (user: ProfileRecord) => void;
  onOpenFriends: () => void;
}

export const CallsScreen: React.FC<CallsScreenProps> = ({
  currentUser,
  allProfiles,
  friendRequests,
  callHistory,
  onStartCall,
  onClearHistory,
  onViewProfile,
  onOpenFriends,
}) => {
  const [filter, setFilter] = useState<CallsFilter>('all');

  const myId = currentUser.id.trim().toLowerCase();

  const profilesById = useMemo(() => {
    const map: Record<string, ProfileRecord> = {};
    for (const p of allProfiles) {
      if (p.id) map[p.id.trim().toLowerCase()] = p;
    }
    return map;
  }, [allProfiles]);

  const friendsList = useMemo(() => {
    const seen = new Set<string>();
    const list: ProfileRecord[] = [];
    for (const req of friendRequests) {
      if (req.status !== 'accepted') continue;
      const s = req.sender_id.trim();
      const r = req.receiver_id.trim();
      const otherId =
        s.toLowerCase() === myId ? r : r.toLowerCase() === myId ? s : '';
      if (!otherId || seen.has(otherId.toLowerCase())) continue;
      const rel = getFriendshipRelation(currentUser.id, otherId, friendRequests);
      if (rel.kind !== 'friends') continue;
      seen.add(otherId.toLowerCase());
      const prof = profilesById[otherId.toLowerCase()];
      if (prof) list.push(prof);
    }
    return list.sort((a, b) => a.full_name.localeCompare(b.full_name));
  }, [friendRequests, currentUser.id, myId, profilesById]);

  const missedCalls = useMemo(
    () =>
      callHistory.filter(
        (c) => c.status === 'missed' || c.status === 'declined'
      ),
    [callHistory]
  );

  const visibleCalls = filter === 'missed' ? missedCalls : callHistory;

  const resolvePeerProfile = (record: CallHistoryRecord): ProfileRecord => {
    return (
      profilesById[record.peerId.trim().toLowerCase()] ?? {
        id: record.peerId,
        username: record.peerUsername,
        full_name: record.peerName,
        avatar_url: record.peerAvatar ?? null,
      }
    );
  };

  return (
    <div className="min-h-dvh w-full bg-[#09090b] text-white pb-24 lg:pb-12">
      {/* Header */}
      <header className="sticky top-0 z-20 flex items-center justify-between gap-4 px-4 sm:px-6 h-14 border-b border-white/10 bg-[#09090b]/95 backdrop-blur-md">
        <h1 className="text-base font-bold tracking-tight text-white">Calls</h1>

        {callHistory.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            aria-label="Clear call history"
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-200 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        )}
      </header>

      <main className="max-w-3xl mx-auto px-3 sm:px-6 pt-4 flex flex-col gap-5">
        {/* All / Missed Filter Tabs */}
        <div
          role="tablist"
          aria-label="Call history filter"
          className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#141417] border border-white/10"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            onClick={() => setFilter('all')}
            className={`min-h-[40px] px-3 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 ${
              filter === 'all'
                ? 'bg-white text-zinc-950'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <span>All</span>
            <span className="text-[11px] opacity-75 tabular-nums">
              ({callHistory.length})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={filter === 'missed'}
            onClick={() => setFilter('missed')}
            className={`min-h-[40px] px-3 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 ${
              filter === 'missed'
                ? 'bg-white text-zinc-950'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <span>Missed</span>
            {missedCalls.length > 0 && (
              <span
                className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-extrabold tabular-nums inline-flex items-center justify-center ${
                  filter === 'missed'
                    ? 'bg-red-600 text-white'
                    : 'bg-red-500/20 text-red-400'
                }`}
              >
                {missedCalls.length}
              </span>
            )}
          </button>
        </div>

        {/* Call History List */}
        {visibleCalls.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#141417] px-6 py-10 text-center flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#25D366]/15 text-[#25D366] flex items-center justify-center">
              {filter === 'missed' ? (
                <PhoneMissed className="w-6 h-6" />
              ) : (
                <Phone className="w-6 h-6" />
              )}
            </div>
            <div>
              <p className="text-sm font-bold text-white">
                {filter === 'missed' ? 'No missed calls' : 'No recent calls'}
              </p>
              <p className="text-xs text-zinc-400 mt-1 max-w-xs">
                {filter === 'missed'
                  ? 'You have not missed any voice or video calls.'
                  : 'Tap the green phone or video icon on any friend to start a WhatsApp-style call.'}
              </p>
            </div>
          </div>
        ) : (
          <section aria-label="Call history" className="flex flex-col gap-2">
            {visibleCalls.map((call) => {
              const peer = resolvePeerProfile(call);
              const isMissed =
                call.status === 'missed' || call.status === 'declined';

              return (
                <div
                  key={call.id}
                  className="rounded-2xl border border-white/10 bg-[#141417] px-3.5 py-3 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onViewProfile(peer)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                  >
                    <Avatar
                      src={peer.avatar_url}
                      name={peer.full_name || peer.username}
                      sizeClass="w-11 h-11"
                      textClass="text-sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-bold truncate group-hover:underline ${
                          isMissed ? 'text-red-400' : 'text-white'
                        }`}
                      >
                        {peer.full_name || peer.username}
                      </p>
                      <div className="flex items-center gap-1.5 text-xs text-zinc-400 mt-0.5 truncate">
                        {call.status === 'outgoing' ? (
                          <PhoneOutgoing className="w-3.5 h-3.5 text-[#25D366] shrink-0" />
                        ) : call.status === 'incoming' ? (
                          <PhoneIncoming className="w-3.5 h-3.5 text-[#25D366] shrink-0" />
                        ) : (
                          <PhoneMissed className="w-3.5 h-3.5 text-red-400 shrink-0" />
                        )}
                        <span className="capitalize">
                          {call.status === 'declined' ? 'Declined' : call.status}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {call.callType === 'video' ? 'Video' : 'Voice'}
                        </span>
                        {call.durationSeconds > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {formatCallDuration(call.durationSeconds)}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="whitespace-nowrap">
                          {formatRelativeTime(call.createdAt)}
                        </span>
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onStartCall(peer, 'video')}
                      aria-label={`Video call ${peer.full_name}`}
                      title="Video Call"
                      className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] active:bg-white/[0.16] text-zinc-200 hover:text-white flex items-center justify-center shadow-sm cursor-pointer transition-colors"
                    >
                      <Video className="w-[17px] h-[17px] stroke-[1.9]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartCall(peer, 'voice')}
                      aria-label={`Voice call ${peer.full_name}`}
                      title="Voice Call"
                      className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] active:bg-white/[0.16] text-zinc-200 hover:text-white flex items-center justify-center shadow-sm cursor-pointer transition-colors"
                    >
                      <Phone className="w-[16px] h-[16px] stroke-[1.9]" />
                    </button>
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {/* Quick Call Friends Section */}
        <section className="pt-2">
          <div className="flex items-center justify-between mb-2.5 px-1">
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              Start a Call
            </h2>
            {friendsList.length === 0 && (
              <button
                type="button"
                onClick={onOpenFriends}
                className="text-xs font-semibold text-[#fe2c55] hover:underline cursor-pointer"
              >
                Find Friends
              </button>
            )}
          </div>

          {friendsList.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#141417] px-5 py-6 text-center flex flex-col items-center gap-2">
              <Users className="w-6 h-6 text-zinc-500" />
              <p className="text-xs text-zinc-400">
                Add friends first so you can voice or video call them here.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {friendsList.map((friend) => (
                <div
                  key={friend.id}
                  className="rounded-2xl border border-white/10 bg-[#141417] px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onViewProfile(friend)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                  >
                    <Avatar
                      src={friend.avatar_url}
                      name={friend.full_name || friend.username}
                      sizeClass="w-10 h-10"
                      textClass="text-sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-white truncate group-hover:underline">
                        {friend.full_name || friend.username}
                      </p>
                      <p className="text-xs text-zinc-400 truncate">
                        @{friend.username}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onStartCall(friend, 'video')}
                      aria-label={`Video call ${friend.full_name}`}
                      title="Video Call"
                      className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] active:bg-white/[0.16] text-zinc-200 hover:text-white flex items-center justify-center shadow-sm cursor-pointer transition-colors"
                    >
                      <Video className="w-[17px] h-[17px] stroke-[1.9]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartCall(friend, 'voice')}
                      aria-label={`Voice call ${friend.full_name}`}
                      title="Voice Call"
                      className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] active:bg-white/[0.16] text-zinc-200 hover:text-white flex items-center justify-center shadow-sm cursor-pointer transition-colors"
                    >
                      <Phone className="w-[16px] h-[16px] stroke-[1.9]" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
