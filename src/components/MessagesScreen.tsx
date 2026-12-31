import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Send,
  Search,
  MessageCircle,
  Loader2,
  AlertCircle,
  Users,
  RefreshCw,
  Clock,
  Check,
  X,
  UserPlus,
  Lock,
  Phone,
  Video,
  Paperclip,
  Plus,
  Camera,
  Image as ImageIcon,
  SendHorizontal,
} from 'lucide-react';
import {
  FriendRequestRecord,
  FriendshipRelation,
  MessageRecord,
  ProfileRecord,
  SUPABASE_MESSAGES_TABLE,
  fetchConversation,
  fetchProfilesByIds,
  getFriendshipRelation,
  isImageFile,
  markConversationRead,
  normalizeMessageRow,
  sanitizeUserError,
  sendMessage,
  sendPhotoMessage,
  supabase,
} from '../lib/supabase.ts';
import { formatRelativeTime } from '../lib/engagement.ts';
import { useBasicMode } from '../lib/basicMode.tsx';
import { CallType } from '../lib/callSystem.ts';
import { Avatar } from './Avatar.tsx';

interface MessagesScreenProps {
  currentUser: ProfileRecord;
  isAdmin?: boolean;
  allProfiles: ProfileRecord[];
  friendRequests: FriendRequestRecord[];
  onlineUsers?: ProfileRecord[];
  initialSelectedUserId?: string | null;
  onClearInitialSelectedUser?: () => void;
  onRefreshProfiles: () => void;
  onOpenFriends: () => void;
  onViewProfile?: (user: ProfileRecord) => void;
  onSendRequest?: (receiver: ProfileRecord) => Promise<void>;
  onAcceptRequest: (request: FriendRequestRecord, sender?: ProfileRecord) => Promise<void>;
  onRejectRequest: (request: FriendRequestRecord) => Promise<void>;
  onCancelRequest: (request: FriendRequestRecord, label?: string) => Promise<void>;
  onStartCall?: (target: ProfileRecord, callType: CallType) => void;
}

interface AllowedContact {
  user: ProfileRecord;
  relation: FriendshipRelation;
}

type SmgTickStatus = 'offline' | 'delivered' | 'seen';

const SEEN_STORAGE_PREFIX = 'zamconnect_smg_seen_v1_';

function getSeenStorageKey(myId: string, otherId: string): string {
  return `${SEEN_STORAGE_PREFIX}${myId.trim().toLowerCase()}_${otherId.trim().toLowerCase()}`;
}

function readPeerSeenAt(myId: string, otherId: string): string | null {
  if (typeof window === 'undefined' || !myId || !otherId) return null;
  try {
    return window.localStorage.getItem(getSeenStorageKey(myId, otherId));
  } catch {
    return null;
  }
}

function writePeerSeenAt(myId: string, otherId: string, iso: string): void {
  if (typeof window === 'undefined' || !myId || !otherId || !iso) return;
  try {
    const key = getSeenStorageKey(myId, otherId);
    const existing = window.localStorage.getItem(key);
    if (existing && new Date(existing).getTime() >= new Date(iso).getTime()) {
      return;
    }
    window.localStorage.setItem(key, iso);
  } catch {
    // Ignore storage quota errors
  }
}

function formatBubbleTime(iso?: string): string {
  if (!iso) return 'Now';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Now';
  return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const SmgMessageTicks: React.FC<{ status: SmgTickStatus }> = ({ status }) => {
  if (status === 'offline') {
    return (
      <span
        className="inline-flex items-center shrink-0"
        title="Receiver offline · Sent"
        aria-label="Sent, receiver offline"
      >
        <svg
          viewBox="0 0 14 11"
          className="w-[14px] h-[11px] drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M2.2 6.1L5.4 9.3L12.1 2.2"
            stroke="#ff2e3b"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }

  if (status === 'seen') {
    return (
      <span
        className="inline-flex items-center shrink-0 drop-shadow-[0_0_5px_rgba(57,255,20,0.95)]"
        title="Seen"
        aria-label="Seen"
      >
        <svg
          viewBox="0 0 18 11"
          className="w-[17px] h-[11px] drop-shadow-[0_0_2px_rgba(57,255,20,0.9)]"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M1.4 6.1L4.5 9.2L10.8 2.2"
            stroke="#39ff14"
            strokeWidth="2.05"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M5.9 6.1L9.0 9.2L15.8 2.2"
            stroke="#39ff14"
            strokeWidth="2.05"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center shrink-0 drop-shadow-[0_0_1px_rgba(255,255,255,0.5)]"
      title="Online & delivered"
      aria-label="Delivered, receiver online"
    >
      <svg
        viewBox="0 0 18 11"
        className="w-[17px] h-[11px]"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M1.4 6.1L4.5 9.2L10.8 2.2"
          stroke="#050505"
          strokeWidth="2.15"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M5.9 6.1L9.0 9.2L15.8 2.2"
          stroke="#050505"
          strokeWidth="2.15"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
};

export const MessagesScreen: React.FC<MessagesScreenProps> = ({
  currentUser,
  isAdmin = false,
  allProfiles,
  friendRequests,
  onlineUsers = [],
  initialSelectedUserId,
  onClearInitialSelectedUser,
  onRefreshProfiles,
  onOpenFriends,
  onViewProfile,
  onSendRequest,
  onAcceptRequest,
  onRejectRequest,
  onCancelRequest,
  onStartCall,
}) => {
  const { basicMode } = useBasicMode();
  const [search, setSearch] = useState('');
  const [selectedUser, setSelectedUser] = useState<ProfileRecord | null>(null);
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [loadingChat, setLoadingChat] = useState(false);
  const [chatError, setChatError] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [pendingPhoto, setPendingPhoto] = useState<{
    file: File;
    previewUrl: string;
  } | null>(null);
  const [photoCaption, setPhotoCaption] = useState('');
  const [sendingPhoto, setSendingPhoto] = useState(false);
  const [fullscreenImage, setFullscreenImage] = useState<{
    url: string;
    caption?: string;
    senderName: string;
    createdAt?: string;
  } | null>(null);
  const [peerSeenAt, setPeerSeenAt] = useState<string | null>(null);
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);
  const [resolvedProfiles, setResolvedProfiles] = useState<ProfileRecord[]>([]);
  const attemptedProfileIdsRef = useRef<Set<string>>(new Set());
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const attachContainerRef = useRef<HTMLDivElement | null>(null);
  const activeChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const myId = currentUser.id.trim().toLowerCase();

  const onlineUserIds = useMemo(() => {
    const set = new Set<string>();
    for (const u of onlineUsers) {
      if (u.id) set.add(u.id.trim().toLowerCase());
    }
    return set;
  }, [onlineUsers]);

  useEffect(() => {
    return () => {
      if (pendingPhoto?.previewUrl) {
        URL.revokeObjectURL(pendingPhoto.previewUrl);
      }
    };
  }, [pendingPhoto?.previewUrl]);

  useEffect(() => {
    if (!attachMenuOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (
        attachContainerRef.current &&
        !attachContainerRef.current.contains(e.target as Node)
      ) {
        setAttachMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [attachMenuOpen]);

  const profilesById = useMemo(() => {
    const map: Record<string, ProfileRecord> = {};
    for (const p of allProfiles) {
      if (p.id) map[p.id.trim().toLowerCase()] = p;
    }
    for (const p of resolvedProfiles) {
      if (p.id) map[p.id.trim().toLowerCase()] = p;
    }
    return map;
  }, [allProfiles, resolvedProfiles]);

  // Fetch any missing contact or selected chat profiles directly from `profiles` table
  useEffect(() => {
    const idsToCheck = new Set<string>();
    for (const req of friendRequests) {
      if (req.status === 'rejected') continue;
      if (req.sender_id && req.sender_id.trim().toLowerCase() !== myId) {
        idsToCheck.add(req.sender_id.trim());
      }
      if (req.receiver_id && req.receiver_id.trim().toLowerCase() !== myId) {
        idsToCheck.add(req.receiver_id.trim());
      }
    }
    if (selectedUser?.id) {
      idsToCheck.add(selectedUser.id.trim());
    }
    if (initialSelectedUserId) {
      idsToCheck.add(initialSelectedUserId.trim());
    }

    const missingIds = Array.from(idsToCheck).filter((id) => {
      const key = id.toLowerCase();
      if (attemptedProfileIdsRef.current.has(key)) return false;
      const existing = profilesById[key];
      return !existing || existing.username === 'member' || !existing.username;
    });

    if (missingIds.length === 0) return;
    for (const id of missingIds) {
      attemptedProfileIdsRef.current.add(id.toLowerCase());
    }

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
  }, [friendRequests, selectedUser?.id, initialSelectedUserId, myId, profilesById]);

  // ONLY show friends + pending requests (NEVER strangers or rejected requests)
  const { friendContacts, pendingContacts } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const friends: AllowedContact[] = [];
    const pending: AllowedContact[] = [];

    const candidateIds = new Set<string>();
    for (const req of friendRequests) {
      if (req.status === 'rejected') continue;
      const s = req.sender_id.trim();
      const rec = req.receiver_id.trim();
      if (s.toLowerCase() === myId && rec) {
        candidateIds.add(rec);
      } else if (rec.toLowerCase() === myId && s) {
        candidateIds.add(s);
      }
    }

    for (const otherId of candidateIds) {
      if (otherId.trim().toLowerCase() === myId) continue;
      const relation = getFriendshipRelation(
        currentUser.id,
        otherId,
        friendRequests
      );
      if (
        relation.kind !== 'friends' &&
        relation.kind !== 'incoming_pending' &&
        relation.kind !== 'outgoing_pending'
      ) {
        continue;
      }

      const person = profilesById[otherId.trim().toLowerCase()] ?? {
        id: otherId,
        username: 'member',
        full_name: 'ZamConnect User',
        avatar_url: null,
      };

      if (q) {
        const matches =
          person.username.toLowerCase().includes(q) ||
          person.full_name.toLowerCase().includes(q) ||
          (person.email || '').toLowerCase().includes(q);
        if (!matches) continue;
      }

      if (relation.kind === 'friends') {
        friends.push({ user: person, relation });
      } else {
        pending.push({ user: person, relation });
      }
    }

    friends.sort((a, b) => a.user.username.localeCompare(b.user.username));
    pending.sort((a, b) => a.user.username.localeCompare(b.user.username));
    return { friendContacts: friends, pendingContacts: pending };
  }, [friendRequests, currentUser.id, myId, profilesById, search]);

  // Select friend when navigated from "Message" button
  useEffect(() => {
    if (!initialSelectedUserId) return;
    const key = initialSelectedUserId.trim().toLowerCase();
    const match = profilesById[key];
    if (match) {
      setSelectedUser(match);
      onClearInitialSelectedUser?.();
      return;
    }
    let cancelled = false;
    fetchProfilesByIds([initialSelectedUserId])
      .then((rows) => {
        if (cancelled) return;
        if (rows[0]) {
          setResolvedProfiles((prev) => {
            const byId = new Map<string, ProfileRecord>();
            for (const p of prev) byId.set(p.id.trim().toLowerCase(), p);
            byId.set(rows[0].id.trim().toLowerCase(), rows[0]);
            return Array.from(byId.values());
          });
          setSelectedUser(rows[0]);
        }
      })
      .finally(() => {
        if (!cancelled) onClearInitialSelectedUser?.();
      });
    return () => {
      cancelled = true;
    };
  }, [initialSelectedUserId, profilesById, onClearInitialSelectedUser]);

  const activeSelectedUser = useMemo<ProfileRecord | null>(() => {
    if (!selectedUser) return null;
    return profilesById[selectedUser.id.trim().toLowerCase()] ?? selectedUser;
  }, [selectedUser, profilesById]);

  const selectedRelation = useMemo<FriendshipRelation>(() => {
    if (!activeSelectedUser) return { kind: 'none' };
    return getFriendshipRelation(
      currentUser.id,
      activeSelectedUser.id,
      friendRequests
    );
  }, [activeSelectedUser, currentUser.id, friendRequests]);

  const canMessageSelected = selectedRelation.kind === 'friends';

  const activeSelectedOnline = Boolean(
    activeSelectedUser?.id &&
      onlineUserIds.has(activeSelectedUser.id.trim().toLowerCase())
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeSelectedUser?.id]);

  useEffect(() => {
    if (!activeSelectedUser || !canMessageSelected) {
      setMessages([]);
      setChatError('');
      setPeerSeenAt(null);
      activeChannelRef.current = null;
      return;
    }

    const otherId = activeSelectedUser.id;
    const otherIdLower = otherId.trim().toLowerCase();
    let cancelled = false;
    setLoadingChat(true);
    setChatError('');
    setPeerSeenAt(readPeerSeenAt(currentUser.id, otherId));

    const sendSeenBroadcast = (
      ch: ReturnType<typeof supabase.channel> | null,
      seenIso: string
    ) => {
      if (!ch) return;
      ch.send({
        type: 'broadcast',
        event: 'messages_seen',
        payload: {
          viewerId: currentUser.id,
          senderId: otherId,
          seenAt: seenIso,
        },
      }).catch(() => undefined);
    };

    fetchConversation(currentUser.id, otherId)
      .then((rows) => {
        if (!cancelled) {
          setMessages(rows);
          markConversationRead(currentUser.id, otherId).catch(() => undefined);
          sendSeenBroadcast(activeChannelRef.current, new Date().toISOString());
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setChatError(
            sanitizeUserError(
              err,
              Boolean(isAdmin),
              'Could not load messages right now. Please try again.'
            )
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingChat(false);
      });

    if (basicMode) {
      activeChannelRef.current = null;
      return () => {
        cancelled = true;
      };
    }

    const channelName = `chat_${[currentUser.id, otherId].sort().join('_')}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: SUPABASE_MESSAGES_TABLE },
        (payload) => {
          const incoming = normalizeMessageRow(
            payload.new as Record<string, unknown>
          );
          const sId = incoming.sender_id.trim().toLowerCase();
          const rId = incoming.receiver_id.trim().toLowerCase();
          const isRelevant =
            (sId === myId && rId === otherIdLower) ||
            (sId === otherIdLower && rId === myId);
          if (!isRelevant) return;

          if (sId === otherIdLower) {
            markConversationRead(currentUser.id, otherId).catch(() => undefined);
            sendSeenBroadcast(channel, new Date().toISOString());
          }

          setMessages((prev) => {
            if (
              incoming.id !== undefined &&
              prev.some((m) => String(m.id) === String(incoming.id))
            ) {
              return prev;
            }
            return [...prev, incoming];
          });
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: SUPABASE_MESSAGES_TABLE },
        (payload) => {
          const updated = normalizeMessageRow(
            payload.new as Record<string, unknown>
          );
          const sId = updated.sender_id.trim().toLowerCase();
          const rId = updated.receiver_id.trim().toLowerCase();
          const isRelevant =
            (sId === myId && rId === otherIdLower) ||
            (sId === otherIdLower && rId === myId);
          if (!isRelevant) return;

          setMessages((prev) =>
            prev.map((m) =>
              m.id !== undefined &&
              updated.id !== undefined &&
              String(m.id) === String(updated.id)
                ? { ...m, ...updated }
                : m
            )
          );
        }
      )
      .on('broadcast', { event: 'messages_seen' }, ({ payload }) => {
        const data = payload as {
          viewerId?: string;
          senderId?: string;
          seenAt?: string;
        } | null;
        if (!data?.viewerId || !data.seenAt) return;
        if (data.viewerId.trim().toLowerCase() !== otherIdLower) return;

        writePeerSeenAt(currentUser.id, otherId, data.seenAt);
        setPeerSeenAt((prev) => {
          if (prev && new Date(prev).getTime() >= new Date(data.seenAt!).getTime()) {
            return prev;
          }
          return data.seenAt!;
        });

        const seenCutoff = new Date(data.seenAt).getTime();
        setMessages((prev) =>
          prev.map((m) => {
            if (m.sender_id.trim().toLowerCase() !== myId) return m;
            const msgTime = m.created_at ? new Date(m.created_at).getTime() : 0;
            if (!m.created_at || msgTime <= seenCutoff) {
              return { ...m, is_read: true };
            }
            return m;
          })
        );
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          activeChannelRef.current = channel;
          markConversationRead(currentUser.id, otherId).catch(() => undefined);
          sendSeenBroadcast(channel, new Date().toISOString());
        }
      });

    return () => {
      cancelled = true;
      if (activeChannelRef.current === channel) {
        activeChannelRef.current = null;
      }
      supabase.removeChannel(channel);
    };
  }, [basicMode, canMessageSelected, currentUser.id, myId, activeSelectedUser?.id, isAdmin]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSelectedUser || !canMessageSelected || !draft.trim() || sending) return;

    setChatError('');
    setSending(true);
    try {
      const saved = await sendMessage(currentUser.id, activeSelectedUser.id, draft);
      setDraft('');
      setMessages((prev) => {
        if (
          saved.id !== undefined &&
          prev.some((m) => String(m.id) === String(saved.id))
        ) {
          return prev;
        }
        return [...prev, saved];
      });
    } catch (err) {
      setChatError(
        sanitizeUserError(
          err,
          Boolean(isAdmin),
          'Could not send message. Please try again.'
        )
      );
    } finally {
      setSending(false);
    }
  };

  const handlePhotoFileChosen = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setAttachMenuOpen(false);
    if (!file) return;

    if (!isImageFile(file)) {
      setChatError('Please choose a valid picture (JPG, PNG, WebP, or GIF).');
      return;
    }
    if (file.size === 0) {
      setChatError('The selected picture is empty. Please choose another one.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setChatError('Please choose a picture smaller than 15 MB.');
      return;
    }

    setChatError('');
    const previewUrl = URL.createObjectURL(file);
    setPendingPhoto({ file, previewUrl });
    setPhotoCaption('');
  };

  const handleCancelPendingPhoto = () => {
    if (sendingPhoto) return;
    setPendingPhoto(null);
    setPhotoCaption('');
  };

  const handleSendPendingPhoto = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (
      !activeSelectedUser ||
      !canMessageSelected ||
      !pendingPhoto ||
      sendingPhoto
    ) {
      return;
    }

    setChatError('');
    setSendingPhoto(true);
    try {
      const saved = await sendPhotoMessage(
        currentUser.id,
        activeSelectedUser.id,
        pendingPhoto.file,
        photoCaption
      );
      setPendingPhoto(null);
      setPhotoCaption('');
      setMessages((prev) => {
        if (
          saved.id !== undefined &&
          prev.some((m) => String(m.id) === String(saved.id))
        ) {
          return prev;
        }
        return [...prev, saved];
      });
    } catch (err) {
      setChatError(
        sanitizeUserError(
          err,
          Boolean(isAdmin),
          'Could not send picture. Please try again.'
        )
      );
      setPendingPhoto(null);
    } finally {
      setSendingPhoto(false);
    }
  };

  const handleRequestAction = async (reqId: string, fn: () => Promise<void>) => {
    setChatError('');
    setBusyRequestId(reqId);
    try {
      await fn();
    } catch (err) {
      setChatError(
        sanitizeUserError(
          err,
          Boolean(isAdmin),
          'Could not update friend request. Please try again.'
        )
      );
    } finally {
      setBusyRequestId(null);
    }
  };

  const hasAnyContacts =
    friendContacts.length > 0 || pendingContacts.length > 0;

  return (
    <div className="h-dvh w-full bg-[#09090b] text-white flex flex-col lg:flex-row pb-16 lg:pb-0">
      {/* Friends & Pending Requests List Pane */}
      <section
        className={`w-full lg:w-80 xl:w-96 border-r border-white/10 flex flex-col bg-[#09090b] ${
          activeSelectedUser ? 'hidden lg:flex' : 'flex'
        } h-full`}
      >
        <header className="flex items-center justify-between gap-3 px-4 h-14 border-b border-white/10 shrink-0">
          <h1 className="text-base font-bold tracking-tight text-white">
            Messages
          </h1>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenFriends}
              className="text-xs font-bold text-[#fe2c55] hover:text-[#ff4d73] cursor-pointer whitespace-nowrap px-2 py-1.5 inline-flex items-center gap-1"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add Friends</span>
            </button>
            <button
              type="button"
              onClick={() => {
                attemptedProfileIdsRef.current.clear();
                onRefreshProfiles();
              }}
              className="text-xs font-semibold text-zinc-400 hover:text-white cursor-pointer whitespace-nowrap px-2 py-1.5"
            >
              Refresh
            </button>
          </div>
        </header>

        <div className="p-3 border-b border-white/10 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search friends & requests..."
              className="w-full min-h-[40px] rounded-xl bg-[#141417] border border-white/10 pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#fe2c55]"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {!hasAnyContacts ? (
            <div className="px-6 py-14 text-center flex flex-col items-center gap-3 text-zinc-400">
              <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center text-zinc-300">
                <Users className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-white">
                {search.trim()
                  ? 'No matching friends or requests'
                  : 'No friends to message yet'}
              </p>
              <p className="text-xs text-zinc-400 max-w-xs">
                {search.trim()
                  ? 'Messages only shows your friends and pending requests.'
                  : 'Send a friend request and wait for them to accept before chatting.'}
              </p>
              {!search.trim() && (
                <button
                  type="button"
                  onClick={onOpenFriends}
                  className="mt-1 min-h-[40px] px-4 rounded-xl bg-[#fe2c55] hover:bg-[#e11d48] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Find Friends</span>
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-white/10">
              {/* Accepted Friends */}
              {friendContacts.length > 0 && (
                <div>
                  <p className="px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-zinc-500 bg-[#0d0d10]">
                    Friends ({friendContacts.length})
                  </p>
                  <ul className="divide-y divide-white/5">
                    {friendContacts.map(({ user }) => {
                      const active = activeSelectedUser?.id === user.id;
                      const displayName = user.full_name || user.username;
                      return (
                        <li key={user.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedUser(user)}
                            className={`w-full flex items-center gap-3 px-4 py-3.5 text-left transition-colors cursor-pointer ${
                              active ? 'bg-white/10' : 'hover:bg-white/[0.04]'
                            }`}
                          >
                            <Avatar
                              src={user.avatar_url}
                              name={displayName}
                              sizeClass="w-11 h-11"
                              textClass="text-sm"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-bold text-white truncate">
                                {displayName}
                              </p>
                              <p className="text-xs text-zinc-400 truncate mt-0.5">
                                @{user.username}
                              </p>
                            </div>
                            <MessageCircle className="w-4 h-4 text-zinc-500 shrink-0" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {/* Pending Requests (No Strangers) */}
              {pendingContacts.length > 0 && (
                <div>
                  <p className="px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-zinc-500 bg-[#0d0d10]">
                    Pending Requests ({pendingContacts.length})
                  </p>
                  <ul className="divide-y divide-white/5">
                    {pendingContacts.map(({ user, relation }) => {
                      const active = activeSelectedUser?.id === user.id;
                      const displayName = user.full_name || user.username;
                      const req =
                        relation.kind === 'incoming_pending' ||
                        relation.kind === 'outgoing_pending'
                          ? relation.request
                          : null;
                      const busy = req ? busyRequestId === req.id : false;

                      return (
                        <li
                          key={user.id}
                          className={`px-4 py-3 transition-colors ${
                            active ? 'bg-white/10' : 'hover:bg-white/[0.03]'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => setSelectedUser(user)}
                              className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <Avatar
                                src={user.avatar_url}
                                name={displayName}
                                sizeClass="w-10 h-10"
                                textClass="text-xs"
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-white truncate">
                                  {displayName}
                                </p>
                                <p className="text-xs text-zinc-400 truncate mt-0.5">
                                  @{user.username} ·{' '}
                                  {relation.kind === 'incoming_pending'
                                    ? 'Wants to connect'
                                    : 'Request Sent'}
                                </p>
                              </div>
                            </button>

                            {relation.kind === 'incoming_pending' && req && (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    handleRequestAction(req.id, () =>
                                      onAcceptRequest(req, user)
                                    )
                                  }
                                  aria-label={`Accept @${user.username}`}
                                  className="min-h-[34px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Accept</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    handleRequestAction(req.id, () =>
                                      onRejectRequest(req)
                                    )
                                  }
                                  aria-label={`Reject @${user.username}`}
                                  className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/15 text-zinc-300 flex items-center justify-center cursor-pointer disabled:opacity-50"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}

                            {relation.kind === 'outgoing_pending' && req && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleRequestAction(req.id, () =>
                                    onCancelRequest(
                                      req,
                                      `Cancelled request to @${user.username}`
                                    )
                                  )
                                }
                                className="min-h-[32px] px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-zinc-300 text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Active Chat Pane */}
      <section
        className={`flex-1 flex flex-col bg-[#0c0c0f] h-full ${
          activeSelectedUser ? 'flex' : 'hidden lg:flex'
        }`}
      >
        {!activeSelectedUser ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 px-6 text-center">
            <div className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center text-zinc-300">
              <MessageCircle className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-bold text-white">Your Messages</h2>
            <p className="text-sm text-zinc-400 max-w-xs">
              Select an accepted friend to start chatting, or manage pending
              friend requests.
            </p>
          </div>
        ) : (
          <>
            <header className="flex items-center gap-3 px-3 sm:px-5 h-14 border-b border-white/10 bg-[#09090b] shrink-0">
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                aria-label="Back to messages list"
                className="lg:hidden w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-200 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => onViewProfile?.(activeSelectedUser)}
                className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
              >
                <Avatar
                  src={activeSelectedUser.avatar_url}
                  name={activeSelectedUser.full_name || activeSelectedUser.username}
                  sizeClass="w-9 h-9"
                  textClass="text-xs"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-white truncate group-hover:underline">
                    {activeSelectedUser.full_name || activeSelectedUser.username}
                  </p>
                  <p className="text-xs text-zinc-400 truncate flex items-center gap-1.5">
                    <span>@{activeSelectedUser.username}</span>
                    {canMessageSelected && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            activeSelectedOnline
                              ? 'text-emerald-400 font-medium'
                              : 'text-zinc-500'
                          }
                        >
                          {activeSelectedOnline ? 'Online' : 'Offline'}
                        </span>
                      </>
                    )}
                  </p>
                </div>
              </button>
              {canMessageSelected && (
                <div className="flex items-center gap-2 shrink-0">
                  {onStartCall && (
                    <>
                      <button
                        type="button"
                        onClick={() => onStartCall(activeSelectedUser, 'video')}
                        aria-label={`Video call ${activeSelectedUser.full_name || activeSelectedUser.username}`}
                        title="Video Call"
                        className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] active:bg-white/[0.16] text-zinc-200 hover:text-white flex items-center justify-center shadow-sm cursor-pointer transition-colors"
                      >
                        <Video className="w-[17px] h-[17px] stroke-[1.9]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartCall(activeSelectedUser, 'voice')}
                        aria-label={`Voice call ${activeSelectedUser.full_name || activeSelectedUser.username}`}
                        title="Voice Call"
                        className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] active:bg-white/[0.16] text-zinc-200 hover:text-white flex items-center justify-center shadow-sm cursor-pointer transition-colors"
                      >
                        <Phone className="w-[16px] h-[16px] stroke-[1.9]" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={loadingChat}
                    onClick={() => {
                      setLoadingChat(true);
                      fetchConversation(currentUser.id, activeSelectedUser.id)
                        .then((rows) => setMessages(rows))
                        .catch((err) =>
                          setChatError(
                            sanitizeUserError(
                              err,
                              Boolean(isAdmin),
                              'Could not refresh messages right now.'
                            )
                          )
                        )
                        .finally(() => setLoadingChat(false));
                    }}
                    aria-label="Refresh chat"
                    className="w-9 h-9 rounded-full hover:bg-white/10 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-4 h-4 ${loadingChat ? 'animate-spin' : ''}`}
                    />
                  </button>
                </div>
              )}
            </header>

            {!canMessageSelected ? (
              <div className="flex-1 flex flex-col items-center justify-center px-6 text-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-white/10 text-zinc-300 flex items-center justify-center">
                  {selectedRelation.kind === 'incoming_pending' ? (
                    <UserPlus className="w-6 h-6 text-[#fe2c55]" />
                  ) : (
                    <Lock className="w-6 h-6 text-zinc-400" />
                  )}
                </div>

                {selectedRelation.kind === 'incoming_pending' ? (
                  <>
                    <div>
                      <p className="text-base font-bold text-white">
                        @{activeSelectedUser.username} sent you a friend request
                      </p>
                      <p className="text-xs text-zinc-400 mt-1 max-w-xs">
                        Accept the request to unlock direct messaging between
                        you both.
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        disabled={busyRequestId === selectedRelation.request.id}
                        onClick={() =>
                          handleRequestAction(selectedRelation.request.id, () =>
                            onAcceptRequest(selectedRelation.request, activeSelectedUser)
                          )
                        }
                        className="min-h-[42px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-4 h-4" />
                        <span>Accept</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyRequestId === selectedRelation.request.id}
                        onClick={() =>
                          handleRequestAction(selectedRelation.request.id, () =>
                            onRejectRequest(selectedRelation.request)
                          )
                        }
                        className="min-h-[42px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-200 text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <X className="w-4 h-4" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </>
                ) : selectedRelation.kind === 'outgoing_pending' ? (
                  <>
                    <div>
                      <p className="text-base font-bold text-white inline-flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-zinc-400" />
                        <span>Friend Request Pending</span>
                      </p>
                      <p className="text-xs text-zinc-400 mt-1 max-w-xs">
                        Once @{activeSelectedUser.username} accepts your friend
                        request, you can message each other here.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyRequestId === selectedRelation.request.id}
                      onClick={() =>
                        handleRequestAction(selectedRelation.request.id, () =>
                          onCancelRequest(
                            selectedRelation.request,
                            `Cancelled request to @${activeSelectedUser.username}`
                          )
                        )
                      }
                      className="min-h-[42px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-200 text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <X className="w-4 h-4" />
                      <span>Cancel Request</span>
                    </button>
                  </>
                ) : (
                  <>
                    <div>
                      <p className="text-base font-bold text-white">
                        Connect with @{activeSelectedUser.username} to message
                      </p>
                      <p className="text-xs text-zinc-400 mt-1 max-w-xs">
                        Send a friend request first. Once accepted, you can
                        message each other here.
                      </p>
                    </div>
                    {onSendRequest && (
                      <button
                        type="button"
                        disabled={busyRequestId === `send_${activeSelectedUser.id}`}
                        onClick={() =>
                          handleRequestAction(`send_${activeSelectedUser.id}`, () =>
                            onSendRequest(activeSelectedUser)
                          )
                        }
                        className="min-h-[42px] px-5 rounded-xl bg-[#0095f6] hover:bg-[#1877f2] text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <UserPlus className="w-4 h-4" />
                        <span>Add Friend</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3">
                  {loadingChat ? (
                    <div className="flex-1 flex items-center justify-center">
                      <Loader2 className="w-6 h-6 text-zinc-400 animate-spin" />
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 text-zinc-400">
                      <p className="text-sm font-medium text-zinc-300">
                        Say hello to @{activeSelectedUser.username}
                      </p>
                      <p className="text-xs text-zinc-500">
                        You are friends! Send a message to start chatting.
                      </p>
                    </div>
                  ) : (
                    messages.map((msg, idx) => {
                      const mine = msg.sender_id.trim().toLowerCase() === myId;
                      const hasImage = Boolean(msg.image_url);
                      const bodyText = (msg.content || msg.text || '').trim();
                      const senderDisplay = mine
                        ? currentUser.full_name || currentUser.username || 'You'
                        : activeSelectedUser.full_name || activeSelectedUser.username;

                      const msgTimestamp = msg.created_at
                        ? new Date(msg.created_at).getTime()
                        : 0;
                      const seenCutoff = peerSeenAt
                        ? new Date(peerSeenAt).getTime()
                        : 0;
                      const isSeen =
                        msg.is_read === true ||
                        (seenCutoff > 0 && msgTimestamp > 0 && msgTimestamp <= seenCutoff);

                      const tickStatus: SmgTickStatus = isSeen
                        ? 'seen'
                        : activeSelectedOnline
                        ? 'delivered'
                        : 'offline';

                      const timeLabel = formatBubbleTime(msg.created_at);

                      return (
                        <div
                          key={msg.id !== undefined ? String(msg.id) : idx}
                          className={`flex flex-col ${
                            mine ? 'items-end' : 'items-start'
                          }`}
                        >
                          {hasImage && msg.image_url ? (
                            <div
                              className={`relative max-w-[82%] sm:max-w-[320px] rounded-2xl p-1.5 overflow-hidden shadow-sm ${
                                mine
                                  ? 'bg-[#475569] text-white rounded-br-sm'
                                  : 'bg-[#1c1c21] text-zinc-100 rounded-bl-sm'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setFullscreenImage({
                                    url: msg.image_url!,
                                    caption: bodyText || undefined,
                                    senderName: senderDisplay,
                                    createdAt: msg.created_at,
                                  })
                                }
                                aria-label="View full screen photo"
                                className="block w-full overflow-hidden rounded-xl bg-black/35 cursor-pointer group focus:outline-none focus:ring-2 focus:ring-white/40"
                              >
                                <img
                                  src={msg.image_url}
                                  alt={bodyText || 'Chat picture'}
                                  referrerPolicy="no-referrer"
                                  loading="lazy"
                                  className="w-full max-h-[320px] min-w-[160px] object-cover group-hover:scale-[1.01] transition-transform duration-150"
                                />
                              </button>
                              {bodyText ? (
                                <div className="px-2 pt-1.5 pb-0.5">
                                  <p className="text-sm leading-relaxed break-words">
                                    {bodyText}
                                  </p>
                                  <div className="mt-1 flex items-center justify-end gap-1 select-none">
                                    <span
                                      className={`text-[10px] leading-none tabular-nums ${
                                        mine ? 'text-zinc-200/80' : 'text-zinc-400'
                                      }`}
                                    >
                                      {timeLabel}
                                    </span>
                                    {mine && <SmgMessageTicks status={tickStatus} />}
                                  </div>
                                </div>
                              ) : (
                                <div className="absolute bottom-3 right-3 flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-600/85 backdrop-blur-[3px] shadow-sm select-none pointer-events-none">
                                  <span className="text-[10px] leading-none text-white/95 tabular-nums font-medium">
                                    {timeLabel}
                                  </span>
                                  {mine && <SmgMessageTicks status={tickStatus} />}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div
                              className={`max-w-[82%] sm:max-w-[68%] rounded-2xl px-3.5 pt-2 pb-1.5 text-sm leading-relaxed break-words shadow-sm ${
                                mine
                                  ? 'bg-[#475569] text-white rounded-br-sm'
                                  : 'bg-[#1c1c21] text-zinc-100 rounded-bl-sm'
                              }`}
                            >
                              <p className="whitespace-pre-wrap break-words">
                                {bodyText}
                              </p>
                              <div className="mt-1 flex items-center justify-end gap-1 select-none">
                                <span
                                  className={`text-[10px] leading-none tabular-nums ${
                                    mine ? 'text-zinc-200/80' : 'text-zinc-400'
                                  }`}
                                >
                                  {timeLabel}
                                </span>
                                {mine && <SmgMessageTicks status={tickStatus} />}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                  <div ref={bottomRef} />
                </div>

                {chatError && (
                  <div className="mx-4 mb-2 rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-200 flex items-start gap-2 break-words shrink-0">
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <span>{chatError}</span>
                  </div>
                )}

                {/* Hidden File Inputs for WhatsApp Camera & Gallery */}
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoFileChosen}
                  className="hidden"
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoFileChosen}
                  className="hidden"
                />

                <form
                  onSubmit={handleSend}
                  className="relative flex items-center gap-2 px-3 sm:px-4 py-3 border-t border-white/10 bg-[#09090b] shrink-0"
                >
                  {/* Left Attachment (+ / Paperclip) Button + WhatsApp Menu */}
                  <div ref={attachContainerRef} className="relative shrink-0">
                    {attachMenuOpen && (
                      <div
                        role="menu"
                        aria-label="Send attachment options"
                        className="absolute bottom-14 left-0 z-30 w-52 rounded-2xl bg-[#1f2c34] border border-white/10 p-2 shadow-2xl flex flex-col gap-1"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            cameraInputRef.current?.click();
                          }}
                          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left text-sm font-semibold text-white cursor-pointer transition-colors"
                        >
                          <span className="w-9 h-9 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
                            <Camera className="w-4 h-4" />
                          </span>
                          <span>Camera</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            galleryInputRef.current?.click();
                          }}
                          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left text-sm font-semibold text-white cursor-pointer transition-colors"
                        >
                          <span className="w-9 h-9 rounded-full bg-indigo-500/20 text-indigo-400 flex items-center justify-center shrink-0">
                            <ImageIcon className="w-4 h-4" />
                          </span>
                          <span>Gallery</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            galleryInputRef.current?.click();
                          }}
                          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left text-sm font-semibold text-white cursor-pointer transition-colors"
                        >
                          <span className="w-9 h-9 rounded-full bg-[#25D366]/20 text-[#25D366] flex items-center justify-center shrink-0">
                            <SendHorizontal className="w-4 h-4" />
                          </span>
                          <span>Send Photo</span>
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={sending || sendingPhoto}
                      onClick={() => setAttachMenuOpen((open) => !open)}
                      aria-label="Attach photo"
                      aria-expanded={attachMenuOpen}
                      title="Camera, Gallery, Send Photo"
                      className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 ${
                        attachMenuOpen
                          ? 'bg-white/15 text-white'
                          : 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 hover:text-white'
                      }`}
                    >
                      {attachMenuOpen ? (
                        <Plus className="w-5 h-5 rotate-45 transition-transform" />
                      ) : (
                        <Paperclip className="w-[18px] h-[18px]" />
                      )}
                    </button>
                  </div>

                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    disabled={sending || sendingPhoto}
                    maxLength={1000}
                    placeholder={`Message @${activeSelectedUser.username}...`}
                    className="flex-1 min-w-0 min-h-[44px] rounded-full bg-[#141417] border border-white/10 px-4 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#fe2c55]"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim() || sending || sendingPhoto}
                    aria-label="Send message"
                    className="w-11 h-11 rounded-full bg-[#fe2c55] hover:bg-[#e11d48] disabled:bg-zinc-800 disabled:text-zinc-500 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  >
                    {sending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </button>
                </form>
              </>
            )}
          </>
        )}
      </section>

      {/* WhatsApp-Style Photo Preview + Caption Modal Before Sending */}
      {pendingPhoto && activeSelectedUser && (
        <div
          className="fixed inset-0 z-[75] bg-[#0b141a] text-white flex flex-col"
          role="dialog"
          aria-modal="true"
          aria-label="Preview picture before sending"
        >
          <header className="flex items-center justify-between gap-3 px-4 h-14 border-b border-white/10 bg-[#0b141a] shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                disabled={sendingPhoto}
                onClick={handleCancelPendingPhoto}
                aria-label="Cancel sending photo"
                className="w-10 h-10 rounded-full hover:bg-white/10 text-zinc-200 hover:text-white flex items-center justify-center cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate">
                  Send Photo
                </p>
                <p className="text-xs text-zinc-400 truncate">
                  To {activeSelectedUser.full_name || `@${activeSelectedUser.username}`}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={sendingPhoto}
              onClick={() => galleryInputRef.current?.click()}
              className="min-h-[34px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-200 cursor-pointer disabled:opacity-50"
            >
              Change
            </button>
          </header>

          <div className="flex-1 min-h-0 flex items-center justify-center p-4 bg-black/70 overflow-hidden">
            <img
              src={pendingPhoto.previewUrl}
              alt="Selected preview"
              className="max-w-full max-h-full object-contain rounded-xl shadow-2xl"
            />
          </div>

          <form
            onSubmit={handleSendPendingPhoto}
            className="px-4 py-3.5 bg-[#0b141a] border-t border-white/10 flex items-center gap-2.5 shrink-0"
          >
            <input
              type="text"
              value={photoCaption}
              onChange={(e) => setPhotoCaption(e.target.value)}
              disabled={sendingPhoto}
              maxLength={400}
              placeholder="Add a caption..."
              className="flex-1 min-w-0 min-h-[46px] rounded-full bg-[#1f2c34] border border-white/10 px-4 text-sm text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#25D366]"
            />
            <button
              type="submit"
              disabled={sendingPhoto}
              aria-label="Send photo"
              className="w-12 h-12 rounded-full bg-[#25D366] hover:bg-[#1ebe5b] disabled:opacity-60 text-white flex items-center justify-center shrink-0 shadow-lg cursor-pointer transition-colors"
            >
              {sendingPhoto ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Send className="w-5 h-5" />
              )}
            </button>
          </form>
        </div>
      )}

      {/* Full-Screen Photo Lightbox */}
      {fullscreenImage && (
        <div
          className="fixed inset-0 z-[80] bg-black/95 text-white flex flex-col"
          role="dialog"
          aria-modal="true"
          aria-label="Full screen chat photo"
          onClick={() => setFullscreenImage(null)}
        >
          <header
            onClick={(e) => e.stopPropagation()}
            className="flex items-center justify-between gap-3 px-4 h-14 border-b border-white/10 bg-black/60 shrink-0"
          >
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">
                {fullscreenImage.senderName}
              </p>
              {fullscreenImage.createdAt && (
                <p className="text-xs text-zinc-400">
                  {formatRelativeTime(fullscreenImage.createdAt)}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setFullscreenImage(null)}
              aria-label="Close full screen photo"
              className="w-10 h-10 rounded-full hover:bg-white/10 text-zinc-200 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </header>

          <div className="flex-1 min-h-0 flex items-center justify-center p-4">
            <img
              src={fullscreenImage.url}
              alt={fullscreenImage.caption || 'Chat picture'}
              referrerPolicy="no-referrer"
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-full object-contain rounded-lg"
            />
          </div>

          {fullscreenImage.caption && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="px-6 py-4 bg-black/75 border-t border-white/10 text-center shrink-0"
            >
              <p className="text-sm text-zinc-100 max-w-2xl mx-auto break-words">
                {fullscreenImage.caption}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
