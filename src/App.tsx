import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Home,
  Sparkles,
  Plus,
  MessageCircle,
  User,
  RefreshCw,
  AlertCircle,
  Loader2,
  PlusSquare,
  Ban,
  LogOut,
  Wifi,
  HelpCircle,
  Users,
  Wrench,
  ShieldCheck,
  KeyRound,
  Phone,
  Mic,
  Camera,
  Settings,
  RotateCw,
  Play,
} from 'lucide-react';
import {
  CommentRecord,
  FeedItem,
  FriendRequestRecord,
  LoginLogRecord,
  PostRecord,
  ProfileRecord,
  ReportRecord,
  SUPABASE_FRIEND_REQUESTS_TABLE,
  SUPABASE_SETTINGS_TABLE,
  StoryRecord,
  TEXT_POST_STYLES,
  VideoRecord,
  acceptFriendRequest,
  cancelFriendRequest,
  createComment,
  createReport,
  deleteComment,
  deleteFeedItem,
  deleteStory,
  deleteUserProfile,
  dismissReport,
  ensureProfile,
  fetchActiveStories,
  fetchAllComments,
  fetchAllProfiles,
  fetchFriendRequests,
  fetchLoginLogs,
  fetchMaintenanceMode,
  fetchPosts,
  fetchProfilesByIds,
  fetchReports,
  fetchVideos,
  isAdminEmail,
  mergeFeedItems,
  normalizeFriendRequestRow,
  readLocalMaintenanceMode,
  readUserWarnings,
  recordLoginLog,
  recordUserWarning,
  rejectFriendRequest,
  resolveReport,
  sanitizeUserError,
  saveTextPost,
  sendFriendRequest,
  sendMessage,
  sendPasswordReset,
  setMaintenanceModeSetting,
  setUserBanned,
  signOutUser,
  supabase,
  suspendUser,
  type SuspendDuration,
  updateComment,
  updateUserPassword,
} from './lib/supabase.ts';
import {
  ReactionEmoji,
  applyReaction,
  getReactionState,
  tapReactButton,
} from './lib/engagement.ts';
import { AuthScreen } from './components/AuthScreen.tsx';
import { StoriesRow } from './components/StoriesRow.tsx';
import { StoriesPage } from './components/StoriesPage.tsx';
import { CreateStoryModal } from './components/CreateStoryModal.tsx';
import { StoryViewerModal } from './components/StoryViewerModal.tsx';
import { FeedPostCard } from './components/FeedPostCard.tsx';
import { CreatePostScreen } from './components/CreatePostScreen.tsx';
import { FriendsScreen } from './components/FriendsScreen.tsx';
import { MessagesScreen } from './components/MessagesScreen.tsx';
import { ProfileScreen } from './components/ProfileScreen.tsx';
import { UserProfileModal } from './components/UserProfileModal.tsx';
import { AdminPanel } from './components/AdminPanel.tsx';
import { CallsScreen } from './components/CallsScreen.tsx';
import { ZamPlayScreen } from './components/ZamPlayScreen.tsx';
import { ShalomgAssistantScreen } from './components/ShalomgAssistantScreen.tsx';
import { FloatingAssistantPill } from './components/FloatingAssistantPill.tsx';
import { ActiveCallSession, CallOverlay } from './components/CallOverlay.tsx';
import { SkeletonTab, TabSkeleton } from './components/TabSkeleton.tsx';
import { LogoutAnimationScreen } from './components/LogoutAnimationScreen.tsx';
import { UpdateBanner } from './components/UpdateBanner.tsx';
import { Avatar } from './components/Avatar.tsx';
import {
  checkRemoteAppVersion,
  registerAppServiceWorker,
} from './lib/appVersion.ts';
import {
  CallHistoryRecord,
  CallType,
  appendCallHistory,
  clearCallHistory,
  loadCallHistory,
  requestMicAndCameraAccess,
  sendGlobalCallBusEvent,
  stopCallTones,
  subscribeToIncomingCalls,
} from './lib/callSystem.ts';
import {
  BasicModeProvider,
  WhyBasicModeModal,
  useBasicMode,
} from './lib/basicMode.tsx';

type ViewMode =
  | 'home'
  | 'stories'
  | 'friends'
  | 'zamplay'
  | 'create'
  | 'messages'
  | 'calls'
  | 'profile'
  | 'admin';

function AppContent() {
  const { basicMode, toggleBasicMode } = useBasicMode();
  const basicModeRef = useRef(basicMode);
  basicModeRef.current = basicMode;

  const [authChecking, setAuthChecking] = useState(true);
  const [sessionEmail, setSessionEmail] = useState('');
  const [currentUser, setCurrentUser] = useState<ProfileRecord | null>(null);
  const [logoutOverlayUsername, setLogoutOverlayUsername] = useState<string | null>(null);
  const [maintenanceMode, setMaintenanceMode] = useState<boolean>(() =>
    readLocalMaintenanceMode()
  );
  const [maintenanceSetupError, setMaintenanceSetupError] = useState('');
  const [checkingMaintenance, setCheckingMaintenance] = useState(false);

  const [view, setView] = useState<ViewMode>('home');
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [posts, setPosts] = useState<PostRecord[]>([]);
  const [stories, setStories] = useState<StoryRecord[]>([]);
  const [commentsByPost, setCommentsByPost] = useState<
    Record<string, CommentRecord[]>
  >({});
  const [allProfiles, setAllProfiles] = useState<ProfileRecord[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequestRecord[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [warnedUserIds, setWarnedUserIds] = useState<string[]>(() =>
    readUserWarnings().map((w) => w.user_id)
  );
  const [loginLogs, setLoginLogs] = useState<LoginLogRecord[]>([]);
  const [likesVersion, setLikesVersion] = useState(0);
  const [onlineUsers, setOnlineUsers] = useState<ProfileRecord[]>([]);
  const [quickPostText, setQuickPostText] = useState('');
  const [quickPosting, setQuickPosting] = useState(false);
  const [quickPostError, setQuickPostError] = useState('');

  const [loadingData, setLoadingData] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const [showCreateStory, setShowCreateStory] = useState(false);
  const [activeStoryIndex, setActiveStoryIndex] = useState<number | null>(null);
  const [showWhyBasicMode, setShowWhyBasicMode] = useState(false);
  const [viewingProfile, setViewingProfile] = useState<ProfileRecord | null>(null);
  const [openEditProfile, setOpenEditProfile] = useState(false);
  const [messageTargetUserId, setMessageTargetUserId] = useState<string | null>(null);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryPassword, setRecoveryPassword] = useState('');
  const [recoverySaving, setRecoverySaving] = useState(false);
  const [recoveryError, setRecoveryError] = useState('');
  const [activeCall, setActiveCall] = useState<ActiveCallSession | null>(null);
  const activeCallRef = useRef<ActiveCallSession | null>(null);
  activeCallRef.current = activeCall;
  const handledCallIdsRef = useRef<Set<string>>(new Set());
  const [callHistory, setCallHistory] = useState<CallHistoryRecord[]>([]);
  const [unseenMissedCalls, setUnseenMissedCalls] = useState(0);
  const [checkingMicForCall, setCheckingMicForCall] = useState(false);
  const [checkingCallTarget, setCheckingCallTarget] =
    useState<ProfileRecord | null>(null);
  const [showCallSettingsHelp, setShowCallSettingsHelp] = useState(false);
  const [pendingMicCall, setPendingMicCall] = useState<{
    target: ProfileRecord;
    callType: CallType;
    errorTitle: string;
    errorReason: string;
    permanentlyDenied?: boolean;
  } | null>(null);
  const [tabSkeleton, setTabSkeleton] = useState<SkeletonTab | null>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [waitingSW, setWaitingSW] = useState<ServiceWorker | null>(null);
  const [remoteUpdateVersion, setRemoteUpdateVersion] = useState<string | null>(
    null
  );
  const tabSkeletonTimerRef = useRef<number | null>(null);

  // Register ONE stable Service Worker & check Supabase `app_config` version on every app open
  useEffect(() => {
    const unregister = registerAppServiceWorker((waiting) => {
      if (waiting) setWaitingSW(waiting);
    });

    let active = true;
    const checkVersion = async () => {
      const result = await checkRemoteAppVersion();
      if (!active) return;
      if (result.hasUpdate) {
        setRemoteUpdateVersion(result.remoteVersion);
      } else {
        setRemoteUpdateVersion(null);
      }
    };

    checkVersion();

    const handleVisible = () => {
      if (document.visibilityState === 'visible') {
        checkVersion();
      }
    };
    document.addEventListener('visibilitychange', handleVisible);

    return () => {
      active = false;
      unregister();
      document.removeEventListener('visibilitychange', handleVisible);
    };
  }, []);

  const hasAppUpdate = Boolean(waitingSW || remoteUpdateVersion);

  useEffect(() => {
    return () => {
      if (tabSkeletonTimerRef.current !== null) {
        window.clearTimeout(tabSkeletonTimerRef.current);
      }
    };
  }, []);

  const handleSelectTab = useCallback((nextView: ViewMode) => {
    if (tabSkeletonTimerRef.current !== null) {
      window.clearTimeout(tabSkeletonTimerRef.current);
      tabSkeletonTimerRef.current = null;
    }
    if (nextView === 'calls') {
      setUnseenMissedCalls(0);
    }
    setView(nextView);
    if (
      nextView === 'home' ||
      nextView === 'friends' ||
      nextView === 'calls' ||
      nextView === 'profile'
    ) {
      setTabSkeleton(nextView);
      window.scrollTo({ top: 0, behavior: 'auto' });
      tabSkeletonTimerRef.current = window.setTimeout(() => {
        setTabSkeleton(null);
        tabSkeletonTimerRef.current = null;
      }, 800);
    } else {
      setTabSkeleton(null);
    }
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2600);
  }, []);

  // Auth session bootstrap & listener
  useEffect(() => {
    let active = true;

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!active) return;
        if (data.session?.user) {
          const email = data.session.user.email || '';
          setSessionEmail(email);
          const prof = await ensureProfile(data.session.user);
          if (active) setCurrentUser(prof);
          // Log session once per browser session (explicit login also logs in signInWithEmail)
          const logKey = `zam_logged_${data.session.user.id}`;
          if (email && !sessionStorage.getItem(logKey)) {
            sessionStorage.setItem(logKey, '1');
            recordLoginLog(email).catch(() => undefined);
          }
        } else {
          setSessionEmail('');
          setCurrentUser(null);
        }
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });

    const { data: authSub } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (!active) return;
        if (event === 'SIGNED_OUT' || !session?.user) {
          setSessionEmail('');
          setCurrentUser(null);
          return;
        }
        if (event === 'PASSWORD_RECOVERY') {
          setRecoveryPassword('');
          setRecoveryError('');
          setRecoveryOpen(true);
        }
        setSessionEmail(session.user.email || '');
        const prof = await ensureProfile(session.user);
        if (active) setCurrentUser(prof);
      }
    );

    return () => {
      active = false;
      authSub.subscription.unsubscribe();
    };
  }, []);

  const isCeoEmail = isAdminEmail(sessionEmail || currentUser?.email);
  const isAdmin = currentUser?.is_admin === true || isCeoEmail;
  const canBypassMaintenance = isAdmin;

  const syncMaintenanceStatus = useCallback(async () => {
    const res = await fetchMaintenanceMode();
    setMaintenanceMode(res.enabled);
    setMaintenanceSetupError(res.setupError || '');
    return res.enabled;
  }, []);

  // Load initial maintenance mode on startup & listen for realtime changes
  useEffect(() => {
    syncMaintenanceStatus().catch(() => undefined);

    if (basicMode) return;
    const channel = supabase
      .channel('app_settings_maintenance')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: SUPABASE_SETTINGS_TABLE,
        },
        (payload) => {
          const row = payload.new as Record<string, unknown> | undefined;
          if (row?.key === 'maintenance_mode') {
            const enabled =
              String(row.value ?? '').trim().toLowerCase() === 'true';
            setMaintenanceMode(enabled);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [basicMode, syncMaintenanceStatus]);

  const loadAppData = useCallback(
    async (showSpinner: boolean = true, forceFull: boolean = false) => {
      if (showSpinner) setLoadingData(true);
      setError('');
      const lowDataFetch = basicModeRef.current && !forceFull;
      try {
        await syncMaintenanceStatus().catch(() => undefined);
        const activeUserId = currentUser?.id || '';
        if (lowDataFetch) {
          // Basic Mode / 2G: skip video & story payloads and fetch only text posts
          const [postRows, commentMap, profileRows, friendRes] =
            await Promise.all([
              fetchPosts({ textOnly: true }),
              fetchAllComments(),
              fetchAllProfiles(),
              fetchFriendRequests(activeUserId),
            ]);
          const mergedProfilesMap = new Map<string, ProfileRecord>();
          for (const p of profileRows) {
            mergedProfilesMap.set(p.id.trim().toLowerCase(), p);
          }
          for (const p of friendRes.profiles) {
            mergedProfilesMap.set(p.id.trim().toLowerCase(), p);
          }
          setVideos([]);
          setPosts(postRows);
          setStories([]);
          setCommentsByPost(commentMap);
          setAllProfiles(Array.from(mergedProfilesMap.values()));
          setFriendRequests(friendRes.requests);
          if (
            friendRes.authUserId &&
            currentUser &&
            friendRes.authUserId.toLowerCase() !== currentUser.id.trim().toLowerCase()
          ) {
            console.warn(
              '[App] Reconciling currentUser.id with auth.uid():',
              currentUser.id,
              '->',
              friendRes.authUserId
            );
            setCurrentUser((prev) =>
              prev ? { ...prev, id: friendRes.authUserId } : prev
            );
          }
        } else {
          const [
            videoRows,
            postRows,
            storyRows,
            commentMap,
            profileRows,
            friendRes,
          ] = await Promise.all([
            fetchVideos(),
            fetchPosts(),
            fetchActiveStories(),
            fetchAllComments(),
            fetchAllProfiles(),
            fetchFriendRequests(activeUserId),
          ]);

          const mergedProfilesMap = new Map<string, ProfileRecord>();
          for (const p of profileRows) {
            mergedProfilesMap.set(p.id.trim().toLowerCase(), p);
          }
          for (const p of friendRes.profiles) {
            mergedProfilesMap.set(p.id.trim().toLowerCase(), p);
          }
          setVideos(videoRows);
          setPosts(postRows);
          setStories(storyRows);
          setCommentsByPost(commentMap);
          setAllProfiles(Array.from(mergedProfilesMap.values()));
          setFriendRequests(friendRes.requests);
          if (
            friendRes.authUserId &&
            currentUser &&
            friendRes.authUserId.toLowerCase() !== currentUser.id.trim().toLowerCase()
          ) {
            console.warn(
              '[App] Reconciling currentUser.id with auth.uid():',
              currentUser.id,
              '->',
              friendRes.authUserId
            );
            setCurrentUser((prev) =>
              prev ? { ...prev, id: friendRes.authUserId } : prev
            );
          }
        }

        if (isAdmin) {
          const [reportRows, logRows] = await Promise.all([
            fetchReports(),
            fetchLoginLogs(),
          ]);
          setReports(reportRows);
          setLoginLogs(logRows);
        } else {
          setReports([]);
          setLoginLogs([]);
        }
      } catch (err) {
        setError(
          sanitizeUserError(
            err,
            isAdmin,
            'Could not load feed right now. Please tap Refresh.'
          )
        );
      } finally {
        if (showSpinner) setLoadingData(false);
      }
    },
    [isAdmin, currentUser?.id, syncMaintenanceStatus]
  );

  const refreshProfilesAndFriends = useCallback(async () => {
    const [rows, friendRes] = await Promise.all([
      fetchAllProfiles(),
      fetchFriendRequests(currentUser?.id || ''),
    ]);
    const map = new Map<string, ProfileRecord>();
    for (const p of rows) map.set(p.id.trim().toLowerCase(), p);
    for (const p of friendRes.profiles) map.set(p.id.trim().toLowerCase(), p);

    setAllProfiles(Array.from(map.values()));
    setFriendRequests(friendRes.requests);
    if (
      friendRes.authUserId &&
      currentUser?.id &&
      friendRes.authUserId.toLowerCase() !== currentUser.id.trim().toLowerCase()
    ) {
      setCurrentUser((prev) =>
        prev ? { ...prev, id: friendRes.authUserId } : prev
      );
    }
  }, [currentUser?.id]);

  // Auto-refresh friend requests whenever user switches to Friends or Messages (skipped in Basic Mode)
  useEffect(() => {
    if (!currentUser?.id || basicMode) return;
    if (view === 'friends' || view === 'messages') {
      refreshProfilesAndFriends().catch(() => undefined);
    }
  }, [view, currentUser?.id, basicMode, refreshProfilesAndFriends]);

  // Refresh is_admin from public.profiles and reports every time Profile or CEO Reports loads
  useEffect(() => {
    if (!currentUser?.id) return;
    if (view !== 'profile' && view !== 'admin') return;
    let active = true;

    supabase
      .from('profiles')
      .select('is_admin, email')
      .eq('id', currentUser.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!active || !data) return;
        const row = data as { is_admin?: unknown; email?: unknown };
        const nextIsAdmin = row.is_admin === true;
        setCurrentUser((prev) => {
          if (!prev) return prev;
          const nextEmail =
            typeof row.email === 'string' && row.email.trim()
              ? row.email.trim()
              : prev.email;
          if (prev.is_admin === nextIsAdmin && prev.email === nextEmail) {
            return prev;
          }
          return { ...prev, is_admin: nextIsAdmin, email: nextEmail };
        });
      });

    if (isAdmin) {
      fetchReports()
        .then((rows) => {
          if (active) setReports(rows);
        })
        .catch(() => undefined);
    }

    return () => {
      active = false;
    };
  }, [view, currentUser?.id, isAdmin]);

  const loadedUserIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!currentUser?.id) {
      loadedUserIdRef.current = null;
      return;
    }
    if (loadedUserIdRef.current !== currentUser.id) {
      loadedUserIdRef.current = currentUser.id;
      loadAppData(true);
    }
  }, [currentUser?.id, loadAppData]);

  // Realtime friend request listener (disabled when Basic Mode is ON)
  const allProfilesRef = useRef(allProfiles);
  allProfilesRef.current = allProfiles;

  // Live Online Now presence channel (skipped in Basic Mode to save mobile data)
  useEffect(() => {
    if (!currentUser?.id) {
      setOnlineUsers([]);
      return;
    }

    if (basicMode) {
      setOnlineUsers([currentUser]);
      return;
    }

    const myId = currentUser.id.trim().toLowerCase();
    const channel = supabase.channel('zamconnect_online_users', {
      config: { presence: { key: myId } },
    });

    const syncPresence = () => {
      const state = channel.presenceState<{
        id?: string;
        username?: string;
        full_name?: string;
        avatar_url?: string | null;
      }>();
      const map = new Map<string, ProfileRecord>();
      map.set(myId, currentUser);
      for (const entries of Object.values(state)) {
        for (const entry of entries) {
          const id = (entry.id || '').trim();
          const key = id.toLowerCase();
          if (!id || key === myId) continue;
          const known = allProfilesRef.current.find(
            (p) => p.id.trim().toLowerCase() === key
          );
          map.set(
            key,
            known ?? {
              id,
              username: entry.username || 'member',
              full_name: entry.full_name || entry.username || 'ZamConnect User',
              avatar_url: entry.avatar_url ?? null,
            }
          );
        }
      }
      setOnlineUsers(Array.from(map.values()));
    };

    channel
      .on('presence', { event: 'sync' }, syncPresence)
      .on('presence', { event: 'join' }, syncPresence)
      .on('presence', { event: 'leave' }, syncPresence)
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({
            id: currentUser.id,
            username: currentUser.username,
            full_name: currentUser.full_name,
            avatar_url: currentUser.avatar_url ?? null,
          });
        }
      });

    setOnlineUsers([currentUser]);

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUser, basicMode]);

  useEffect(() => {
    if (!currentUser?.id || basicMode) return;

    const channel = supabase
      .channel(`friend_requests_${currentUser.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: SUPABASE_FRIEND_REQUESTS_TABLE,
        },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldId = String(
              (payload.old as Record<string, unknown>)?.id ?? ''
            );
            if (!oldId) return;
            setFriendRequests((prev) => prev.filter((r) => r.id !== oldId));
            return;
          }

          const row = normalizeFriendRequestRow(
            payload.new as Record<string, unknown>
          );
          if (
            row.sender_id !== currentUser.id &&
            row.receiver_id !== currentUser.id
          ) {
            return;
          }

          setFriendRequests((prev) => {
            const exists = prev.some((r) => r.id === row.id);
            if (exists) {
              return prev.map((r) => (r.id === row.id ? row : r));
            }
            return [row, ...prev];
          });

          if (
            payload.eventType === 'INSERT' &&
            row.status === 'pending' &&
            row.receiver_id === currentUser.id
          ) {
            const sender = allProfilesRef.current.find(
              (p) => p.id === row.sender_id
            );
            showToast(
              sender
                ? `New friend request from @${sender.username}`
                : 'You received a new friend request'
            );
          } else if (
            payload.eventType === 'UPDATE' &&
            row.status === 'accepted' &&
            row.sender_id === currentUser.id
          ) {
            const receiver = allProfilesRef.current.find(
              (p) => p.id === row.receiver_id
            );
            showToast(
              receiver
                ? `@${receiver.username} accepted your friend request`
                : 'Friend request accepted'
            );
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUser?.id, basicMode, showToast]);

  // Load local call history & subscribe to incoming WhatsApp-style calls
  useEffect(() => {
    if (!currentUser?.id) {
      setCallHistory([]);
      return;
    }
    setCallHistory(loadCallHistory(currentUser.id));

    const unsubscribe = subscribeToIncomingCalls(
      currentUser.id,
      currentUser.username || '',
      {
        onIncomingCall: (incoming) => {
          if (
            incoming.callerId.trim().toLowerCase() ===
            currentUser.id.trim().toLowerCase()
          ) {
            return;
          }
          // Ignore calls already finished/declined or currently active
          if (handledCallIdsRef.current.has(incoming.callId)) return;
          if (activeCallRef.current?.callId === incoming.callId) return;
          // If already on another call, ignore incoming
          if (activeCallRef.current) {
            handledCallIdsRef.current.add(incoming.callId);
            const missedRecord: CallHistoryRecord = {
              id: incoming.callId,
              peerId: incoming.callerId,
              peerName: incoming.callerName,
              peerUsername: incoming.callerUsername,
              peerAvatar: incoming.callerAvatar ?? null,
              callType: incoming.callType,
              status: 'missed',
              durationSeconds: 0,
              createdAt: incoming.createdAt,
            };
            setCallHistory(appendCallHistory(currentUser.id, missedRecord));
            setUnseenMissedCalls((c) => c + 1);
            return;
          }

          // Acknowledge receipt immediately so caller switches to "Ringing..."
          sendGlobalCallBusEvent('call_ringing', {
            callId: incoming.callId,
            senderId: currentUser.id,
          }).catch(() => undefined);

          setActiveCall({
            callId: incoming.callId,
            direction: 'incoming',
            callType: incoming.callType,
            peer: {
              id: incoming.callerId,
              fullName: incoming.callerName,
              username: incoming.callerUsername,
              avatarUrl: incoming.callerAvatar ?? null,
            },
            startedAt: incoming.createdAt,
          });
        },
        onCallCancelled: (callId) => {
          handledCallIdsRef.current.add(callId);
          const current = activeCallRef.current;
          if (!current || current.callId !== callId) return;
          stopCallTones();
          const missedRecord: CallHistoryRecord = {
            id: current.callId,
            peerId: current.peer.id,
            peerName: current.peer.fullName,
            peerUsername: current.peer.username,
            peerAvatar: current.peer.avatarUrl ?? null,
            callType: current.callType,
            status: 'missed',
            durationSeconds: 0,
            createdAt: current.startedAt,
          };
          setCallHistory(appendCallHistory(currentUser.id, missedRecord));
          setUnseenMissedCalls((c) => c + 1);
          setActiveCall(null);
          showToast(
            `Missed ${current.callType} call from @${current.peer.username}`
          );
        },
      }
    );

    return () => {
      unsubscribe();
    };
  }, [currentUser?.id, currentUser?.username, showToast]);

  const handleToggleBasicMode = useCallback(() => {
    const next = !basicModeRef.current;
    basicModeRef.current = next;
    toggleBasicMode();
    if (next) {
      showToast('Basic Mode ON · Free Mode - Low Data');
    } else {
      showToast('Basic Mode OFF · Loading full media');
      loadAppData(true, true);
    }
  }, [toggleBasicMode, showToast, loadAppData]);

  const profilesByUsername = useMemo(() => {
    const map: Record<string, ProfileRecord> = {};
    for (const p of allProfiles) {
      if (p.username) {
        map[p.username.toLowerCase()] = p;
      }
    }
    if (currentUser?.username) {
      map[currentUser.username.toLowerCase()] = currentUser;
    }
    return map;
  }, [allProfiles, currentUser]);

  const feedItems = useMemo(
    () => mergeFeedItems(videos, posts),
    [videos, posts]
  );

  const displayedFeedItems = useMemo(
    () =>
      basicMode
        ? feedItems.filter((item) => item.type === 'text')
        : feedItems,
    [basicMode, feedItems]
  );

  const incomingFriendRequestsCount = useMemo(() => {
    if (!currentUser?.id) return 0;
    const myId = currentUser.id.trim().toLowerCase();
    return friendRequests.filter(
      (r) =>
        r.status === 'pending' && r.receiver_id.trim().toLowerCase() === myId
    ).length;
  }, [friendRequests, currentUser?.id]);

  const pendingReportsCount = useMemo(() => {
    if (!isAdmin) return 0;
    return reports.filter(
      (r) => (r.status || 'pending').trim().toLowerCase() !== 'resolved'
    ).length;
  }, [isAdmin, reports]);

  const acceptedFriendsCount = useMemo(() => {
    if (!currentUser?.id) return 0;
    const myId = currentUser.id.trim().toLowerCase();
    const ids = new Set<string>();
    for (const r of friendRequests) {
      if (r.status !== 'accepted') continue;
      const s = r.sender_id.trim().toLowerCase();
      const rec = r.receiver_id.trim().toLowerCase();
      if (s === myId) ids.add(rec);
      else if (rec === myId) ids.add(s);
    }
    return ids.size;
  }, [friendRequests, currentUser?.id]);

  const handleSendFriendRequest = useCallback(
    async (receiver: ProfileRecord) => {
      if (!currentUser) throw new Error('Please log in first.');
      const created = await sendFriendRequest(currentUser.id, receiver.id);
      setFriendRequests((prev) => {
        const filtered = prev.filter(
          (r) =>
            !(
              r.status === 'rejected' &&
              ((r.sender_id === currentUser.id && r.receiver_id === receiver.id) ||
                (r.sender_id === receiver.id && r.receiver_id === currentUser.id))
            ) && r.id !== created.id
        );
        return [created, ...filtered];
      });
      showToast(
        created.status === 'accepted'
          ? `You and @${receiver.username} are now friends`
          : `Friend request sent to @${receiver.username}`
      );
    },
    [currentUser, showToast]
  );

  const handleAcceptFriendRequest = useCallback(
    async (req: FriendRequestRecord, sender?: ProfileRecord) => {
      const updated = await acceptFriendRequest(req.id);
      setFriendRequests((prev) =>
        prev.map((r) => (r.id === updated.id ? updated : r))
      );
      showToast(
        sender
          ? `You and @${sender.username} are now friends`
          : 'Friend request accepted'
      );
    },
    [showToast]
  );

  const handleRejectFriendRequest = useCallback(
    async (req: FriendRequestRecord) => {
      const updated = await rejectFriendRequest(req.id);
      setFriendRequests((prev) =>
        prev.map((r) => (r.id === updated.id ? updated : r))
      );
      showToast('Friend request declined');
    },
    [showToast]
  );

  const handleCancelFriendRequest = useCallback(
    async (req: FriendRequestRecord, label?: string) => {
      await cancelFriendRequest(req.id);
      setFriendRequests((prev) => prev.filter((r) => r.id !== req.id));
      showToast(label || 'Friend request cancelled');
    },
    [showToast]
  );

  const handleOpenMessageForFriend = useCallback((friend: ProfileRecord) => {
    setMessageTargetUserId(friend.id);
    setView('messages');
  }, []);

  const handleOpenUserProfile = useCallback(
    (username: string, profile?: ProfileRecord) => {
      if (!currentUser) return;
      const target =
        profile ?? profilesByUsername[username.trim().toLowerCase()] ?? null;
      const targetId = (target?.id || '').trim().toLowerCase();
      const myId = (currentUser.id || '').trim().toLowerCase();
      if (
        (targetId && myId && targetId === myId) ||
        (!target && username.trim().toLowerCase() === currentUser.username.toLowerCase())
      ) {
        setView('profile');
        return;
      }
      if (!target) {
        showToast(`Profile for @${username} is not available yet`);
        return;
      }
      setViewingProfile(target);
    },
    [currentUser, profilesByUsername, showToast]
  );

  // Multi-emoji reactions lookup & handlers keyed by version + user
  const getItemReaction = useCallback(
    (postId: string) => {
      void likesVersion;
      return getReactionState(postId, currentUser?.id);
    },
    [likesVersion, currentUser?.id]
  );

  const handleTapReact = (postId: string) => {
    tapReactButton(postId, currentUser?.id);
    setLikesVersion((v) => v + 1);
  };

  const handleSelectReaction = (postId: string, emoji: ReactionEmoji) => {
    applyReaction(postId, emoji, currentUser?.id);
    setLikesVersion((v) => v + 1);
  };

  const handleQuickPostSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || quickPosting) return;
    const trimmed = quickPostText.trim();
    if (!trimmed) {
      setQuickPostError('Write something first to post.');
      return;
    }

    setQuickPostError('');
    setQuickPosting(true);
    try {
      const created = await saveTextPost(
        trimmed,
        TEXT_POST_STYLES[0].id,
        currentUser.username,
        currentUser.id,
        currentUser.full_name || currentUser.username
      );
      const postRow: PostRecord = {
        id: created.postId.replace(/^post_/, ''),
        user_id: created.userId || currentUser.id,
        author_name: created.authorName || currentUser.full_name || currentUser.username,
        content: created.caption,
        text: created.caption,
        image_url: null,
        post_type: 'text',
        media_url: null,
        caption: created.caption,
        bg_style: created.bgStyle,
        username: created.username,
        created_at: created.createdAt || new Date().toISOString(),
      };
      setPosts((prev) => [postRow, ...prev]);
      setQuickPostText('');
      showToast('Posted to feed');
    } catch (err) {
      console.error('Failed to post to feed:', err);
      const msg = err instanceof Error ? err.message : String(err);
      setQuickPostError(msg || 'Could not post right now. Please try again.');
    } finally {
      setQuickPosting(false);
    }
  };

  const handleAddComment = async (postId: string, text: string) => {
    if (!currentUser || !currentUser.id?.trim()) {
      throw new Error('Please login to comment');
    }
    const created = await createComment(
      postId,
      currentUser.username,
      text,
      currentUser.id,
      currentUser.avatar_url
    );
    setCommentsByPost((prev) => ({
      ...prev,
      [postId]: [...(prev[postId] ?? []), created],
    }));
  };

  const isCommentOwner = (comment: CommentRecord): boolean => {
    if (!currentUser?.id?.trim()) return false;
    if (comment.user_id?.trim()) {
      return (
        comment.user_id.trim().toLowerCase() ===
        currentUser.id.trim().toLowerCase()
      );
    }
    return (
      comment.username.trim().toLowerCase() ===
      currentUser.username.trim().toLowerCase()
    );
  };

  const handleEditComment = async (
    postId: string,
    comment: CommentRecord,
    nextText: string
  ) => {
    if (!currentUser || !currentUser.id?.trim()) {
      throw new Error('Please login to comment');
    }
    if (!isCommentOwner(comment) || comment.id === undefined) {
      throw new Error('You can only edit your own comments.');
    }
    const updated = await updateComment(comment.id, nextText);
    setCommentsByPost((prev) => ({
      ...prev,
      [postId]: (prev[postId] ?? []).map((c) =>
        c.id !== undefined && String(c.id) === String(comment.id)
          ? updated
          : c
      ),
    }));
    showToast('Comment updated');
  };

  const handleDeleteComment = async (
    postId: string,
    comment: CommentRecord
  ) => {
    if (!currentUser || !currentUser.id?.trim()) {
      throw new Error('Please login to comment');
    }
    if (!isCommentOwner(comment) || comment.id === undefined) {
      throw new Error('You can only delete your own comments.');
    }
    await deleteComment(comment.id);
    setCommentsByPost((prev) => ({
      ...prev,
      [postId]: (prev[postId] ?? []).filter(
        (c) => c.id === undefined || String(c.id) !== String(comment.id)
      ),
    }));
    showToast('Comment deleted');
  };

  const handleReportPost = async (
    item: FeedItem,
    reason: string,
    details?: string
  ) => {
    if (!currentUser) throw new Error('Please log in to report posts.');
    const created = await createReport(
      item.postId,
      item.type,
      currentUser.username,
      reason,
      currentUser.id,
      details
    );
    if (isAdmin) {
      setReports((prev) => [created, ...prev]);
    }
    showToast('Report saved, we will review');
  };

  const handleToggleBan = async (target: ProfileRecord) => {
    if (!isAdmin) throw new Error('Admin access required.');
    const nextBanned = !(target.is_banned === true);
    await setUserBanned(target.id, nextBanned);
    setAllProfiles((prev) =>
      prev.map((p) => (p.id === target.id ? { ...p, is_banned: nextBanned } : p))
    );
    showToast(nextBanned ? `Banned @${target.username}` : `Unbanned @${target.username}`);
  };

  const handleSuspendUser = async (params: {
    userId?: string | null;
    username: string;
    reason: string;
    duration: SuspendDuration;
    report: ReportRecord;
  }) => {
    if (!isAdmin || !currentUser) throw new Error('Admin access required.');
    await suspendUser({
      userId: params.userId,
      username: params.username,
      reason: params.reason,
      duration: params.duration,
      bannedBy: currentUser.id,
    });
    if (params.userId) {
      const targetId = params.userId.trim().toLowerCase();
      setAllProfiles((prev) =>
        prev.map((p) =>
          p.id.trim().toLowerCase() === targetId ? { ...p, is_banned: true } : p
        )
      );
    }
    try {
      const refreshedReports = await fetchReports();
      setReports(refreshedReports);
    } catch {
      // Keep current reports list if refresh fails
    }
    showToast(`Suspended @${params.username} (${params.duration})`);
  };

  const handleDeleteItem = async (item: FeedItem) => {
    if (!isAdmin) throw new Error('Admin access required.');
    await deleteFeedItem(item);
    if (item.type === 'video') {
      const rawId = item.postId.replace(/^video_/, '');
      setVideos((prev) =>
        prev.filter((v) =>
          v.id !== undefined ? String(v.id) !== rawId : v.video_url !== item.mediaUrl
        )
      );
    } else {
      const rawId = item.postId.replace(/^post_/, '');
      setPosts((prev) => prev.filter((p) => String(p.id) !== rawId));
    }
    setReports((prev) =>
      prev.map((r) =>
        r.post_id === item.postId ? { ...r, status: 'resolved' } : r
      )
    );
    showToast('Post deleted');
  };

  const handleResolveReport = async (report: ReportRecord) => {
    if (!isAdmin) throw new Error('Admin access required.');
    if (report.id === undefined) return;
    await resolveReport(report.id);
    setReports((prev) =>
      prev.map((r) =>
        String(r.id) === String(report.id) ? { ...r, status: 'resolved' } : r
      )
    );
    showToast('Report marked as resolved');
  };

  const handleWarnUser = async (
    target: ProfileRecord,
    report: ReportRecord
  ) => {
    if (!isAdmin || !currentUser) throw new Error('Admin access required.');
    recordUserWarning(
      target.id,
      target.username,
      report.reason,
      currentUser.username
    );
    setWarnedUserIds((prev) =>
      prev.includes(target.id) ? prev : [target.id, ...prev]
    );
    try {
      await sendMessage(
        currentUser.id,
        target.id,
        `Official CEO Warning: Your post was reported for "${report.reason}". Please follow ZamConnect community rules.`
      );
    } catch {
      // Keep local warning record even if DM insert is restricted by policy
    }
    showToast(`Warning sent to @${target.username}`);
  };

  const handleDismissReport = async (report: ReportRecord) => {
    if (!isAdmin) throw new Error('Admin access required.');
    if (report.id === undefined) return;
    await dismissReport(report.id);
    setReports((prev) =>
      prev.filter((r) => String(r.id) !== String(report.id))
    );
    showToast('Report removed');
  };

  const handleDeleteUser = async (target: ProfileRecord) => {
    if (!isAdmin) throw new Error('Admin access required.');
    await deleteUserProfile(target);
    setAllProfiles((prev) => prev.filter((p) => p.id !== target.id));
    setVideos((prev) =>
      prev.filter(
        (v) => (v.username || '').toLowerCase() !== target.username.toLowerCase()
      )
    );
    setPosts((prev) =>
      prev.filter(
        (p) => (p.username || '').toLowerCase() !== target.username.toLowerCase()
      )
    );
    if (target.email) {
      const targetEmail = target.email.toLowerCase();
      setLoginLogs((prev) =>
        prev.filter((l) => (l.user_email || '').toLowerCase() !== targetEmail)
      );
    }
    showToast(`Deleted @${target.username}`);
  };

  const handleResetPassword = async (target: ProfileRecord) => {
    if (!isAdmin) throw new Error('Admin access required.');
    if (!target.email) {
      throw new Error('This user has no email address saved in profiles.');
    }
    await sendPasswordReset(target.email);
    showToast(`Reset email sent to ${target.email}`);
  };

  const handleToggleMaintenanceMode = async (next: boolean) => {
    if (!canBypassMaintenance) throw new Error('Admin access required.');
    const res = await setMaintenanceModeSetting(next);
    setMaintenanceMode(res.enabled);
    setMaintenanceSetupError(res.setupError || '');
    showToast(
      res.enabled
        ? 'Maintenance Mode ON — App is private'
        : 'Maintenance Mode OFF — App is public'
    );
  };

  const handleShareProfile = useCallback(
    async (profileToShare: ProfileRecord) => {
      const shareUrl = window.location.href;
      const shareTitle = `ZamConnect · @${profileToShare.username}`;
      const shareText = `Check out @${profileToShare.username} on ZamConnect`;

      if (navigator.share) {
        try {
          await navigator.share({
            title: shareTitle,
            text: shareText,
            url: shareUrl,
          });
          return;
        } catch {
          // User cancelled or share failed; fall back to clipboard
        }
      }

      try {
        await navigator.clipboard.writeText(`${shareText} (${shareUrl})`);
        showToast('Profile link copied');
      } catch {
        showToast('Could not copy profile link');
      }
    },
    [showToast]
  );

  const handleShare = async (item: FeedItem) => {
    const shareUrl = item.mediaUrl || window.location.href;
    const shareTitle = `ZamConnect · @${item.username}`;
    const shareText = item.caption || `Check out this post by @${item.username}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or share failed; fall back to clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(item.mediaUrl || shareText);
      showToast('Post link copied to clipboard');
    } catch {
      showToast('Could not copy link');
    }
  };

  const handlePostCreated = (created: FeedItem) => {
    if (created.type === 'video') {
      const videoRow: VideoRecord = {
        id: created.postId.replace(/^video_/, ''),
        video_url: created.mediaUrl || '',
        caption: created.caption,
        username: created.username,
        created_at: created.createdAt || new Date().toISOString(),
      };
      setVideos((prev) => [videoRow, ...prev]);
    } else {
      const postRow: PostRecord = {
        id: created.postId.replace(/^post_/, ''),
        user_id: created.userId || currentUser?.id,
        author_name: created.authorName || currentUser?.full_name || currentUser?.username,
        content: created.caption,
        text: created.caption,
        image_url: created.mediaUrl,
        post_type: created.type === 'photo' ? 'photo' : 'text',
        media_url: created.mediaUrl,
        caption: created.caption,
        bg_style: created.bgStyle,
        username: created.username,
        created_at: created.createdAt || new Date().toISOString(),
      };
      setPosts((prev) => [postRow, ...prev]);
    }
    setView('home');
    showToast('Published to ZamConnect');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStoryCreated = (story: StoryRecord) => {
    setStories((prev) => [story, ...prev]);
    showToast('Story shared for 24 hours');
  };

  const handleDeleteStory = async (story: StoryRecord) => {
    try {
      await deleteStory(story);
      setStories((prev) =>
        prev.filter((s) => {
          if (story.id !== undefined && s.id !== undefined) {
            return String(s.id) !== String(story.id);
          }
          return s.media_url !== story.media_url;
        })
      );
      showToast('Story deleted');
    } catch (err) {
      console.error('Failed to delete story:', err);
      showToast(
        sanitizeUserError(
          err,
          Boolean(isAdmin),
          'Could not delete story right now. Please try again.'
        )
      );
      throw err;
    }
  };

  const handleSelectItemFromProfile = (item: FeedItem) => {
    setView('home');
    window.setTimeout(() => {
      const el = document.getElementById(`feed-item-${item.postId}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  };

  const launchCallWithStream = (
    target: ProfileRecord,
    callType: CallType,
    stream: MediaStream
  ) => {
    const callId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `call_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    setActiveCall({
      callId,
      direction: 'outgoing',
      callType,
      peer: {
        id: target.id,
        fullName: target.full_name || target.username,
        username: target.username,
        avatarUrl: target.avatar_url ?? null,
      },
      startedAt: new Date().toISOString(),
      initialStream: stream,
    });
  };

  const handleStartCall = async (target: ProfileRecord, callType: CallType) => {
    console.log('[ZamConnect Call] Call button tapped:', {
      targetId: target.id,
      callType,
    });
    if (!currentUser) {
      showToast('Please sign in to make a call');
      return;
    }
    if (checkingMicForCall) {
      showToast('Checking Mic & Camera permissions...');
      return;
    }
    if (
      target.id.trim().toLowerCase() === currentUser.id.trim().toLowerCase()
    ) {
      showToast('You cannot call yourself');
      return;
    }
    if (activeCallRef.current) {
      showToast('Finish your current call first');
      return;
    }

    setShowCallSettingsHelp(false);
    setCheckingCallTarget(target);
    setCheckingMicForCall(true);
    try {
      const perm = await requestMicAndCameraAccess(callType, false);
      if (!perm.ok || !perm.stream) {
        setPendingMicCall({
          target,
          callType,
          errorTitle: perm.errorTitle || 'Please allow Mic/Camera to make calls',
          errorReason:
            perm.errorReason ||
            'Please allow Microphone and Camera access in Settings to make calls.',
          permanentlyDenied: perm.permanentlyDenied,
        });
        return;
      }

      if (perm.warning) {
        showToast(perm.warning);
      }
      setPendingMicCall(null);
      launchCallWithStream(target, callType, perm.stream);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not start call. Please allow Mic/Camera in Settings.';
      setPendingMicCall({
        target,
        callType,
        errorTitle: 'Please allow Mic/Camera to make calls',
        errorReason: msg,
        permanentlyDenied: true,
      });
    } finally {
      setCheckingMicForCall(false);
      setCheckingCallTarget(null);
    }
  };

  const handleRetryMicForPendingCall = async () => {
    console.log('[ZamConnect Call] Retry Mic & Camera clicked', {
      targetId: pendingMicCall?.target.id,
      callType: pendingMicCall?.callType,
      checkingMicForCall,
    });
    if (!pendingMicCall || checkingMicForCall) return;
    const { target, callType } = pendingMicCall;
    setCheckingCallTarget(target);
    setCheckingMicForCall(true);
    try {
      const perm = await requestMicAndCameraAccess(callType, true);
      if (!perm.ok || !perm.stream) {
        setPendingMicCall({
          target,
          callType,
          errorTitle: perm.errorTitle || 'Please allow Mic/Camera to make calls',
          errorReason:
            perm.errorReason ||
            'Please allow Microphone and Camera access in Settings to make calls.',
          permanentlyDenied: perm.permanentlyDenied,
        });
        return;
      }

      if (perm.warning) {
        showToast(perm.warning);
      }
      setPendingMicCall(null);
      setShowCallSettingsHelp(false);
      launchCallWithStream(target, callType, perm.stream);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not start call. Please allow Mic/Camera in Settings.';
      setPendingMicCall({
        target,
        callType,
        errorTitle: 'Please allow Mic/Camera to make calls',
        errorReason: msg,
        permanentlyDenied: true,
      });
    } finally {
      setCheckingMicForCall(false);
      setCheckingCallTarget(null);
    }
  };

  const handleCallFinished = (record: CallHistoryRecord) => {
    handledCallIdsRef.current.add(record.id);
    if (currentUser?.id) {
      setCallHistory(appendCallHistory(currentUser.id, record));
      if (record.status === 'missed') {
        setUnseenMissedCalls((c) => c + 1);
      }
    }
    setActiveCall(null);
  };

  const handleClearCallHistory = () => {
    if (!currentUser?.id) return;
    clearCallHistory(currentUser.id);
    setCallHistory([]);
    setUnseenMissedCalls(0);
    showToast('Call history cleared');
  };

  const handleLogout = async () => {
    const prevId = currentUser?.id;
    const goodbyeName =
      currentUser?.username?.trim() ||
      currentUser?.full_name?.trim() ||
      'friend';
    setLogoutOverlayUsername(goodbyeName);
    stopCallTones();
    if (tabSkeletonTimerRef.current !== null) {
      window.clearTimeout(tabSkeletonTimerRef.current);
      tabSkeletonTimerRef.current = null;
    }
    setTabSkeleton(null);
    setPendingMicCall(null);
    setActiveCall(null);
    setCallHistory([]);
    setUnseenMissedCalls(0);
    await signOutUser();
    if (prevId) {
      sessionStorage.removeItem(`zam_logged_${prevId}`);
    }
    setSessionEmail('');
    setCurrentUser(null);
    setVideos([]);
    setPosts([]);
    setStories([]);
    setCommentsByPost({});
    setAllProfiles([]);
    setFriendRequests([]);
    setViewingProfile(null);
    setMessageTargetUserId(null);
    setReports([]);
    setLoginLogs([]);
    setView('home');
    setAssistantOpen(false);
    setActiveStoryIndex(null);
    setShowCreateStory(false);
  };

  if (authChecking) {
    return (
      <div className="min-h-dvh w-full bg-[#09090b] flex flex-col items-center justify-center gap-3 text-white">
        <Loader2 className="w-7 h-7 animate-spin text-[#fe2c55]" />
        <p className="text-sm text-zinc-400">Starting ZamConnect...</p>
      </div>
    );
  }

  if (!currentUser || logoutOverlayUsername !== null) {
    return (
      <>
        {hasAppUpdate && (
          <UpdateBanner
            remoteVersion={remoteUpdateVersion}
            waitingWorker={waitingSW}
          />
        )}
        <AuthScreen
          maintenanceMode={maintenanceMode}
          onAuthenticated={async () => {
            setLogoutOverlayUsername(null);
            const { data } = await supabase.auth.getSession();
            if (data.session?.user) {
              setSessionEmail(data.session.user.email || '');
              const prof = await ensureProfile(data.session.user);
              setCurrentUser(prof);
            }
            setView('home');
          }}
        />
        {logoutOverlayUsername !== null && (
          <LogoutAnimationScreen
            username={logoutOverlayUsername}
            onGoToLogin={() => setLogoutOverlayUsername(null)}
          />
        )}
        {toast && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-full bg-zinc-900 border border-white/15 px-4 py-2 text-xs font-semibold text-white shadow-xl whitespace-nowrap">
            {toast}
          </div>
        )}
      </>
    );
  }

  // Maintenance Mode Lock Screen: blocks normal users while CEO email (shalomgsmg@gmail.com) and is_admin users can still enter
  if (maintenanceMode && !canBypassMaintenance) {
    return (
      <div className="min-h-dvh w-full bg-[#09090b] text-white flex flex-col items-center justify-center px-6 text-center gap-5">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
          <Wrench className="w-8 h-8" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white max-w-md">
            ZamConnect is updating, please come back soon
          </h1>
          <p className="text-sm text-zinc-400 mt-2 max-w-sm mx-auto leading-relaxed">
            We are working on improvements to make ZamConnect better for you.
            Please check back shortly.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 mt-1">
          <button
            type="button"
            disabled={checkingMaintenance}
            onClick={async () => {
              setCheckingMaintenance(true);
              try {
                const stillOn = await syncMaintenanceStatus();
                if (!stillOn) {
                  showToast('ZamConnect is back online!');
                }
              } finally {
                setCheckingMaintenance(false);
              }
            }}
            className="min-h-[44px] px-5 rounded-xl bg-[#fe2c55] hover:bg-[#e11d48] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw
              className={`w-4 h-4 ${checkingMaintenance ? 'animate-spin' : ''}`}
            />
            <span>Check Again</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[44px] px-5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Log Out</span>
          </button>
        </div>
      </div>
    );
  }

  if (currentUser.is_banned === true) {
    return (
      <div className="min-h-dvh w-full bg-[#09090b] text-white flex flex-col items-center justify-center px-6 text-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-red-500/15 text-red-400 flex items-center justify-center">
          <Ban className="w-7 h-7" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-white">Account Suspended</h1>
          <p className="text-sm text-zinc-400 mt-1.5 max-w-sm">
            Your ZamConnect account (@{currentUser.username}) has been banned by
            an administrator.
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-2 min-h-[44px] px-5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Log Out</span>
        </button>
      </div>
    );
  }

  const navItems: {
    id: ViewMode;
    label: string;
    shortLabel: string;
    icon: React.ReactNode;
    isCreate?: boolean;
    badge?: number;
  }[] = [
    {
      id: 'home',
      label: 'Home',
      shortLabel: 'Home',
      icon: <Home className="w-5 h-5" />,
    },
    {
      id: 'stories',
      label: 'Stories',
      shortLabel: 'Stories',
      icon: <Sparkles className="w-5 h-5" />,
    },
    {
      id: 'friends',
      label: 'Friends',
      shortLabel: 'Friends',
      icon: <Users className="w-5 h-5" />,
      badge: incomingFriendRequestsCount,
    },
    {
      id: 'zamplay',
      label: 'ZamPlay',
      shortLabel: 'ZamPlay',
      icon: <Play className="w-5 h-5" />,
    },
    {
      id: 'create',
      label: 'Create Post',
      shortLabel: 'Post',
      icon: <Plus className="w-5 h-5 stroke-[2.75]" />,
      isCreate: true,
    },
    {
      id: 'messages',
      label: 'Messages',
      shortLabel: 'Chats',
      icon: <MessageCircle className="w-5 h-5" />,
    },
    {
      id: 'calls',
      label: 'Calls',
      shortLabel: 'Calls',
      icon: <Phone className="w-5 h-5" />,
      badge: unseenMissedCalls,
    },
    {
      id: 'profile',
      label: 'Profile',
      shortLabel: 'Profile',
      icon: <User className="w-5 h-5" />,
    },
  ];

  return (
    <div
      className={`min-h-dvh w-full bg-[#09090b] text-white flex ${
        hasAppUpdate ? 'pt-12' : ''
      }`}
    >
      {hasAppUpdate && (
        <UpdateBanner
          remoteVersion={remoteUpdateVersion}
          waitingWorker={waitingSW}
        />
      )}
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex flex-col w-60 h-dvh sticky top-0 shrink-0 border-r border-white/10 bg-[#09090b] px-4 py-5 justify-between z-30">
        <div>
          <button
            type="button"
            onClick={() => handleSelectTab('home')}
            className="flex items-center gap-2.5 px-2 py-1 text-left cursor-pointer"
          >
            <span className="w-8 h-8 rounded-lg bg-[#fe2c55] flex items-center justify-center font-black text-base tracking-tighter text-white shrink-0">
              Z
            </span>
            <span className="text-lg font-extrabold tracking-tight text-white">
              ZamConnect
            </span>
          </button>

          <nav className="mt-8 flex flex-col gap-1.5" aria-label="Main navigation">
            {navItems.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTab(item.id)}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    item.isCreate
                      ? 'bg-[#fe2c55] hover:bg-[#e11d48] text-white mt-2 mb-1'
                      : active
                      ? 'bg-white/10 text-white'
                      : 'text-zinc-400 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#fe2c55] text-white text-[11px] font-extrabold tabular-nums inline-flex items-center justify-center">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <button
          type="button"
          onClick={() => handleSelectTab('profile')}
          className="flex items-center gap-3 px-2.5 py-2.5 rounded-xl hover:bg-white/5 transition-colors cursor-pointer text-left"
        >
          <Avatar
            src={currentUser.avatar_url}
            name={currentUser.full_name}
            sizeClass="w-9 h-9"
            textClass="text-xs"
          />
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">
              {currentUser.full_name}
            </p>
            <p className="text-xs text-zinc-400 truncate">
              @{currentUser.username}
            </p>
          </div>
        </button>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0">
        {/* Admin/CEO Maintenance Mode Active Banner */}
        {maintenanceMode && canBypassMaintenance && view !== 'admin' && (
          <div
            role="status"
            className="bg-amber-500/15 border-b border-amber-500/35 px-3 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="font-extrabold text-amber-200 whitespace-nowrap">
                Maintenance Mode ON
              </span>
              <span className="hidden sm:inline text-amber-200/80 truncate">
                Normal users see updating screen · CEO bypass active
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  handleToggleMaintenanceMode(false).catch(() => undefined);
                }}
                className="min-h-[30px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer whitespace-nowrap"
              >
                Turn OFF Maintenance
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setView('admin')}
                  className="min-h-[30px] px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold cursor-pointer whitespace-nowrap"
                >
                  Open CEO Reports
                </button>
              )}
            </div>
          </div>
        )}

        {/* Free Mode - Low Data Banner at Very Top */}
        {basicMode && (
          <div
            role="status"
            className="bg-emerald-950/90 border-b border-emerald-500/35 px-3 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Wifi className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="font-extrabold text-emerald-300 whitespace-nowrap">
                Free Mode - Low Data
              </span>
              <span className="hidden sm:inline text-emerald-200/80 truncate">
                Text only · No images/videos · Manual refresh
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => loadAppData(true)}
                disabled={loadingData}
                className="min-h-[30px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => setShowWhyBasicMode(true)}
                className="min-h-[30px] px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-emerald-100 font-semibold cursor-pointer whitespace-nowrap"
              >
                Why Basic Mode?
              </button>
            </div>
          </div>
        )}

        {tabSkeleton && tabSkeleton === view ? (
          <TabSkeleton tab={tabSkeleton} />
        ) : (
          <>
        {view === 'home' && (
          <div className="min-h-dvh w-full pb-24 lg:pb-12">
            {/* Mobile / Home Top Bar */}
            <header
              className={`sticky top-0 z-20 flex items-center justify-between gap-2 px-3 sm:px-6 h-14 border-b border-white/10 ${
                basicMode ? 'bg-[#09090b]' : 'bg-[#09090b]/95 backdrop-blur-md'
              }`}
            >
              <div className="flex items-center gap-2 lg:hidden min-w-0">
                <span className="w-7 h-7 rounded-lg bg-[#fe2c55] flex items-center justify-center font-black text-sm tracking-tighter text-white shrink-0">
                  Z
                </span>
                <span className="text-base font-extrabold tracking-tight text-white truncate">
                  ZamConnect
                </span>
              </div>
              <h1 className="hidden lg:block text-base font-bold tracking-tight text-white">
                Home Feed
              </h1>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                {/* Basic Mode ON/OFF Toggle */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={basicMode}
                  onClick={handleToggleBasicMode}
                  className={`min-h-[36px] px-2.5 sm:px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                    basicMode
                      ? 'bg-emerald-600/20 border-emerald-500/50 text-emerald-300 hover:bg-emerald-600/30'
                      : 'bg-[#141417] border-white/15 text-zinc-200 hover:bg-white/10'
                  }`}
                >
                  <Wifi
                    className={`w-3.5 h-3.5 shrink-0 ${
                      basicMode ? 'text-emerald-400' : 'text-zinc-400'
                    }`}
                  />
                  <span>Basic Mode: {basicMode ? 'ON' : 'OFF'}</span>
                </button>

                {!basicMode && (
                  <button
                    type="button"
                    onClick={() => setShowWhyBasicMode(true)}
                    className="hidden sm:inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>Why Basic Mode?</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => loadAppData(true)}
                  disabled={loadingData}
                  aria-label="Refresh feed"
                  title="Refresh feed"
                  className="w-9 h-9 rounded-full hover:bg-white/10 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setView('create')}
                  className="hidden sm:inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-lg bg-[#fe2c55] hover:bg-[#e11d48] text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>Create Post</span>
                </button>
              </div>
            </header>

            {/* Mobile "Why Basic Mode?" quick bar when Basic Mode is OFF */}
            {!basicMode && (
              <div className="sm:hidden px-3 py-2 border-b border-white/10 bg-[#0d0d10] flex items-center justify-between gap-2 text-xs">
                <span className="text-zinc-400 truncate">
                  Low on mobile bundles?
                </span>
                <button
                  type="button"
                  onClick={() => setShowWhyBasicMode(true)}
                  className="inline-flex items-center gap-1 text-emerald-400 font-bold cursor-pointer whitespace-nowrap"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Why Basic Mode?</span>
                </button>
              </div>
            )}

            <main className="w-full max-w-2xl mx-auto">
              {/* Stories Row at Top of Home */}
              <StoriesRow
                currentUser={currentUser}
                stories={stories}
                profilesByUsername={profilesByUsername}
                onAddStory={() => setShowCreateStory(true)}
                onOpenStory={(idx) => setActiveStoryIndex(idx)}
              />

              {/* Online Now Live Presence Strip */}
              <section
                aria-label="Online Now"
                className="border-b border-white/10 px-3 sm:px-4 py-2.5 bg-[#0c0c0f]"
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-white">
                    <span
                      className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"
                      aria-hidden="true"
                    />
                    <span>Online Now</span>
                    <span className="text-zinc-400 font-semibold tabular-nums">
                      {onlineUsers.length}
                    </span>
                  </div>
                  {basicMode && (
                    <span className="text-[11px] text-zinc-500">
                      Live sync paused in Basic Mode
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                  {onlineUsers.map((person) => {
                    const isSelf =
                      person.id.trim().toLowerCase() ===
                      currentUser.id.trim().toLowerCase();
                    const label = person.full_name || person.username;
                    return (
                      <button
                        key={person.id}
                        type="button"
                        onClick={() =>
                          isSelf
                            ? setView('profile')
                            : handleOpenUserProfile(person.username, person)
                        }
                        className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#141417] hover:bg-white/10 border border-white/10 text-left cursor-pointer shrink-0 transition-colors"
                      >
                        <Avatar
                          src={person.avatar_url}
                          name={label}
                          sizeClass="w-6 h-6"
                          textClass="text-[10px]"
                        />
                        <span className="text-xs font-semibold text-zinc-200 whitespace-nowrap max-w-[130px] truncate">
                          {label}
                          {isSelf ? ' (You)' : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Inline Quick Post Composer */}
              <form
                onSubmit={handleQuickPostSubmit}
                className={`border-b border-white/10 bg-[#09090b] flex flex-col gap-2.5 ${
                  basicMode ? 'px-3 py-3' : 'px-4 py-3.5'
                }`}
              >
                <div className="flex items-start gap-3">
                  <Avatar
                    src={currentUser.avatar_url}
                    name={currentUser.full_name}
                    sizeClass={basicMode ? 'w-8 h-8' : 'w-10 h-10'}
                    textClass="text-xs"
                  />
                  <textarea
                    value={quickPostText}
                    onChange={(e) => {
                      setQuickPostText(e.target.value);
                      if (quickPostError) setQuickPostError('');
                    }}
                    disabled={quickPosting}
                    rows={2}
                    maxLength={500}
                    placeholder={
                      basicMode
                        ? "What's on your mind? (Fast text post)"
                        : "What's on your mind?"
                    }
                    aria-label="Write a post"
                    className="flex-1 min-w-0 rounded-xl bg-[#141417] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#fe2c55] resize-none"
                  />
                </div>

                {quickPostError && (
                  <p className="text-xs text-red-300 pl-11 sm:pl-13">
                    {quickPostError}
                  </p>
                )}

                <div className="flex items-center justify-between gap-2 pl-11 sm:pl-13">
                  <button
                    type="button"
                    onClick={() => setView('create')}
                    className="min-h-[38px] px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <PlusSquare className="w-4 h-4 text-[#fe2c55]" />
                    <span>{basicMode ? 'More Options' : 'Photo / Video'}</span>
                  </button>

                  <button
                    type="submit"
                    disabled={quickPosting || !quickPostText.trim()}
                    className="min-h-[38px] px-4 rounded-xl bg-[#fe2c55] hover:bg-[#e11d48] disabled:bg-zinc-800 disabled:text-zinc-500 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                  >
                    {quickPosting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Posting...</span>
                      </>
                    ) : (
                      <span>Post to Feed</span>
                    )}
                  </button>
                </div>
              </form>

              {error && (
                <div className="mx-3 sm:mx-4 mt-3 rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-200 flex items-start gap-2.5 break-words">
                  <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {/* Feed */}
              {loadingData && displayedFeedItems.length === 0 ? (
                <div className="py-16 flex flex-col items-center justify-center gap-3 text-zinc-400">
                  <Loader2 className="w-7 h-7 animate-spin text-[#fe2c55]" />
                  <p className="text-sm">
                    {basicMode ? 'Loading text posts...' : 'Loading feed...'}
                  </p>
                </div>
              ) : displayedFeedItems.length === 0 ? (
                <div className="mx-3 sm:mx-4 mt-6 rounded-2xl border border-white/10 bg-[#141417] px-5 py-10 text-center flex flex-col items-center gap-3">
                  <p className="text-base font-bold text-white">
                    {basicMode
                      ? 'No text posts to display'
                      : 'No posts yet on ZamConnect'}
                  </p>
                  <p className="text-sm text-zinc-400 max-w-xs">
                    {basicMode
                      ? 'Basic Mode hides photos and videos to save bundles. Tap Refresh, write a text post, or turn Basic Mode OFF.'
                      : 'Be the first to share a video, photo, meme, or colored text post.'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
                    {basicMode && (
                      <button
                        type="button"
                        onClick={handleToggleBasicMode}
                        className="min-h-[42px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-bold cursor-pointer"
                      >
                        Turn OFF Basic Mode
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setView('create')}
                      className="min-h-[42px] px-5 rounded-xl bg-[#fe2c55] hover:bg-[#e11d48] text-white text-sm font-bold cursor-pointer"
                    >
                      {basicMode ? 'Write Text Post' : 'Create First Post'}
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  className={`flex flex-col ${
                    basicMode
                      ? 'gap-2 px-3 pt-2'
                      : 'gap-4 sm:gap-5 sm:px-4 pt-4'
                  }`}
                >
                  {basicMode && (
                    <div className="flex items-center justify-between gap-2 px-2 py-1 text-[11px] text-zinc-400">
                      <span>
                        Showing {displayedFeedItems.length} text{' '}
                        {displayedFeedItems.length === 1 ? 'post' : 'posts'} ·
                        Images & videos hidden
                      </span>
                      <button
                        type="button"
                        onClick={() => loadAppData(true)}
                        disabled={loadingData}
                        className="text-emerald-400 hover:text-emerald-300 font-bold cursor-pointer whitespace-nowrap disabled:opacity-50"
                      >
                        {loadingData ? 'Refreshing...' : 'Tap to Refresh'}
                      </button>
                    </div>
                  )}

                  {displayedFeedItems.map((item) => {
                    const creator =
                      profilesByUsername[item.username.toLowerCase()];
                    const reactionState = getItemReaction(item.postId);
                    const comments = commentsByPost[item.postId] ?? [];
                    return (
                      <FeedPostCard
                        key={item.key}
                        item={item}
                        creator={creator}
                        currentUser={currentUser}
                        isAdmin={isAdmin}
                        profilesByUsername={profilesByUsername}
                        comments={comments}
                        reacts={reactionState.reacts}
                        myReact={reactionState.myReact}
                        onTapReact={() => handleTapReact(item.postId)}
                        onSelectReaction={(emoji) =>
                          handleSelectReaction(item.postId, emoji)
                        }
                        onAddComment={(text) =>
                          handleAddComment(item.postId, text)
                        }
                        onEditComment={(comment, nextText) =>
                          handleEditComment(item.postId, comment, nextText)
                        }
                        onDeleteComment={(comment) =>
                          handleDeleteComment(item.postId, comment)
                        }
                        onReportPost={(reason, details) =>
                          handleReportPost(item, reason, details)
                        }
                        onShare={() => handleShare(item)}
                        onViewUserProfile={handleOpenUserProfile}
                      />
                    );
                  })}
                </div>
              )}
            </main>
          </div>
        )}

        {view === 'stories' && (
          <StoriesPage
            currentUser={currentUser}
            stories={stories}
            profilesByUsername={profilesByUsername}
            onAddStory={() => setShowCreateStory(true)}
            onOpenStory={(idx) => setActiveStoryIndex(idx)}
          />
        )}

        {view === 'friends' && (
          <FriendsScreen
            currentUser={currentUser}
            allProfiles={allProfiles}
            friendRequests={friendRequests}
            loading={loadingData}
            onRefresh={() => loadAppData(true)}
            onRefreshRequests={refreshProfilesAndFriends}
            onUsersReloaded={(users) => setAllProfiles(users)}
            onViewProfile={(user) => setViewingProfile(user)}
            onMessageFriend={handleOpenMessageForFriend}
            onSendRequest={handleSendFriendRequest}
            onAcceptRequest={handleAcceptFriendRequest}
            onRejectRequest={handleRejectFriendRequest}
            onCancelRequest={handleCancelFriendRequest}
          />
        )}

        {view === 'zamplay' && (
          <ZamPlayScreen
            currentUser={currentUser}
            videos={videos}
            profilesByUsername={profilesByUsername}
            commentsByPost={commentsByPost}
            getItemReaction={getItemReaction}
            onTapReact={handleTapReact}
            onAddComment={handleAddComment}
            onEditComment={handleEditComment}
            onDeleteComment={handleDeleteComment}
            onShare={handleShare}
            onViewUserProfile={handleOpenUserProfile}
            onVideoUploaded={(videoRow) => {
              setVideos((prev) => [videoRow, ...prev]);
              showToast('Uploaded to ZamPlay');
            }}
          />
        )}

        {view === 'create' && (
          <CreatePostScreen
            profile={currentUser}
            isAdmin={isAdmin}
            onBack={() => setView('home')}
            onCreated={handlePostCreated}
          />
        )}

        {view === 'messages' && (
          <MessagesScreen
            currentUser={currentUser}
            isAdmin={isAdmin}
            allProfiles={allProfiles}
            friendRequests={friendRequests}
            onlineUsers={onlineUsers}
            initialSelectedUserId={messageTargetUserId}
            onClearInitialSelectedUser={() => setMessageTargetUserId(null)}
            onRefreshProfiles={refreshProfilesAndFriends}
            onOpenFriends={() => setView('friends')}
            onViewProfile={(user) => setViewingProfile(user)}
            onSendRequest={handleSendFriendRequest}
            onAcceptRequest={handleAcceptFriendRequest}
            onRejectRequest={handleRejectFriendRequest}
            onCancelRequest={handleCancelFriendRequest}
            onStartCall={handleStartCall}
          />
        )}

        {view === 'calls' && (
          <CallsScreen
            currentUser={currentUser}
            allProfiles={allProfiles}
            friendRequests={friendRequests}
            callHistory={callHistory}
            onStartCall={handleStartCall}
            onClearHistory={handleClearCallHistory}
            onViewProfile={(user) => setViewingProfile(user)}
            onOpenFriends={() => setView('friends')}
          />
        )}

        {view === 'profile' && (
          <ProfileScreen
            currentUserId={currentUser.id}
            profile={currentUser}
            items={feedItems}
            friendsCount={acceptedFriendsCount}
            pendingRequestsCount={incomingFriendRequestsCount}
            pendingReportsCount={pendingReportsCount}
            isAdmin={isAdmin}
            openEditInitially={openEditProfile}
            onClearOpenEditInitially={() => setOpenEditProfile(false)}
            onProfileUpdated={(updated, msg) => {
              if (
                updated.id.trim().toLowerCase() !==
                currentUser.id.trim().toLowerCase()
              ) {
                showToast("You cannot edit someone else's profile");
                return;
              }
              setCurrentUser(updated);
              setAllProfiles((prev) =>
                prev.map((p) => (p.id === updated.id ? updated : p))
              );
              showToast(msg || 'Profile updated');
            }}
            onShareProfile={handleShareProfile}
            onSelectItem={handleSelectItemFromProfile}
            onGoToCreate={() => setView('create')}
            onOpenFriends={() => setView('friends')}
            onOpenAdmin={isAdmin ? () => setView('admin') : undefined}
            onLogout={handleLogout}
            friendRequests={friendRequests}
            onMessageFriend={handleOpenMessageForFriend}
            onSendRequest={handleSendFriendRequest}
            onAcceptRequest={handleAcceptFriendRequest}
            onCancelRequest={handleCancelFriendRequest}
            onStartCall={handleStartCall}
          />
        )}

        {view === 'admin' && (
          <AdminPanel
            currentUser={currentUser}
            isAdmin={isAdmin}
            maintenanceMode={maintenanceMode}
            maintenanceSetupError={maintenanceSetupError}
            allProfiles={allProfiles}
            items={feedItems}
            reports={reports}
            loginLogs={loginLogs}
            loading={loadingData}
            onBack={() => setView('profile')}
            onRefresh={() => loadAppData(true)}
            onToggleMaintenanceMode={handleToggleMaintenanceMode}
            onUsersReloaded={(users) => setAllProfiles(users)}
            onToggleBan={handleToggleBan}
            onDeleteUser={handleDeleteUser}
            onResetPassword={handleResetPassword}
            onDeleteItem={handleDeleteItem}
            onDismissReport={handleDismissReport}
            onResolveReport={handleResolveReport}
            onWarnUser={handleWarnUser}
            onBlockUser={handleToggleBan}
            onSuspendUser={handleSuspendUser}
            warnedUserIds={warnedUserIds}
            initialTab="reports"
          />
        )}
          </>
        )}
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className={`lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 grid grid-cols-8 items-center border-t border-white/10 px-0.5 ${
          basicMode ? 'bg-[#09090b]' : 'bg-[#09090b]/95 backdrop-blur-md'
        }`}
      >
        {navItems.map((item) => {
          const active = view === item.id;
          if (item.isCreate) {
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab('create')}
                aria-label="Create Post"
                className="flex flex-col items-center justify-center gap-0.5 cursor-pointer"
              >
                <span className="w-8 h-7 rounded-xl bg-[#fe2c55] hover:bg-[#e11d48] text-white flex items-center justify-center shadow-lg transition-colors">
                  {item.icon}
                </span>
                <span className="text-[9.5px] font-semibold text-zinc-200 whitespace-nowrap">
                  {item.shortLabel}
                </span>
              </button>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectTab(item.id)}
              className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors px-0 ${
                active ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <span className="relative inline-flex">
                {item.icon}
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#fe2c55] text-white text-[10px] font-extrabold tabular-nums inline-flex items-center justify-center">
                    {item.badge}
                  </span>
                )}
              </span>
              <span className="text-[9.5px] font-semibold whitespace-nowrap">
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      {showCreateStory && (
        <CreateStoryModal
          username={currentUser.username}
          isAdmin={isAdmin}
          onClose={() => setShowCreateStory(false)}
          onCreated={handleStoryCreated}
        />
      )}

      {activeStoryIndex !== null && stories.length > 0 && (
        <StoryViewerModal
          currentUser={currentUser}
          isAdmin={isAdmin}
          stories={stories}
          initialIndex={activeStoryIndex}
          profilesByUsername={profilesByUsername}
          onClose={() => setActiveStoryIndex(null)}
          onDeleteStory={handleDeleteStory}
        />
      )}

      {viewingProfile && (
        <UserProfileModal
          currentUser={currentUser}
          isAdmin={isAdmin}
          targetUser={viewingProfile}
          items={feedItems}
          friendRequests={friendRequests}
          onClose={() => setViewingProfile(null)}
          onEditProfile={() => {
            if (
              !viewingProfile ||
              viewingProfile.id.trim().toLowerCase() !==
                currentUser.id.trim().toLowerCase()
            ) {
              showToast("You cannot edit someone else's profile");
              return;
            }
            setViewingProfile(null);
            setOpenEditProfile(true);
            setView('profile');
          }}
          onShareProfile={handleShareProfile}
          onSelectPost={handleSelectItemFromProfile}
          onMessageFriend={handleOpenMessageForFriend}
          onSendRequest={handleSendFriendRequest}
          onAcceptRequest={handleAcceptFriendRequest}
          onRejectRequest={handleRejectFriendRequest}
          onCancelRequest={handleCancelFriendRequest}
          onStartCall={handleStartCall}
        />
      )}

      {checkingMicForCall && !pendingMicCall && checkingCallTarget && (
        <div
          className="fixed inset-0 z-[105] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Requesting Microphone and Camera Permission"
        >
          <div className="w-full max-w-xs rounded-3xl bg-[#111b21] border border-white/15 p-6 text-white flex flex-col items-center text-center gap-3 shadow-2xl">
            <div className="w-14 h-14 rounded-full bg-[#25D366]/15 text-[#25D366] flex items-center justify-center">
              <Loader2 className="w-7 h-7 animate-spin" />
            </div>
            <h2 className="text-base font-extrabold text-white">
              Starting call...
            </h2>
            <p className="text-xs text-zinc-300 leading-relaxed">
              Please allow Microphone &amp; Camera access to call{' '}
              <span className="font-semibold text-white">
                @{checkingCallTarget.username}
              </span>
              .
            </p>
          </div>
        </div>
      )}

      {pendingMicCall && (
        <div
          className="fixed inset-0 z-[105] bg-black/85 flex items-center justify-center p-4 pointer-events-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Please allow Mic/Camera to make calls"
        >
          <div className="relative z-10 w-full max-w-sm rounded-3xl bg-[#111b21] border border-white/15 p-6 text-white flex flex-col items-center text-center gap-4 shadow-2xl pointer-events-auto">
            <div className="flex items-center justify-center gap-2">
              <div className="w-12 h-12 rounded-full bg-[#25D366]/15 text-[#25D366] flex items-center justify-center">
                <Mic className="w-6 h-6" />
              </div>
              <div className="w-12 h-12 rounded-full bg-[#25D366]/15 text-[#25D366] flex items-center justify-center">
                <Camera className="w-6 h-6" />
              </div>
            </div>

            <div>
              <h2 className="text-lg font-extrabold text-white">
                Please allow Mic/Camera to make calls
              </h2>
              <p className="text-xs text-zinc-400 mt-1">
                {pendingMicCall.callType === 'video' ? 'Video' : 'Voice'} call
                with{' '}
                <span className="font-semibold text-zinc-200">
                  @{pendingMicCall.target.username}
                </span>
              </p>
            </div>

            <div className="w-full rounded-2xl bg-red-500/10 border border-red-400/25 px-3.5 py-3 text-xs text-red-200 text-left leading-relaxed break-words">
              {pendingMicCall.errorReason}
            </div>

            {showCallSettingsHelp && (
              <div className="w-full rounded-2xl bg-amber-500/10 border border-amber-400/30 px-3.5 py-3 text-left text-xs text-amber-100 space-y-1.5">
                <p className="font-bold text-amber-300">
                  How to enable Mic &amp; Camera:
                </p>
                <ol className="list-decimal list-inside space-y-1 text-[11px] leading-relaxed">
                  <li>Tap the lock / tune icon next to the browser address bar.</li>
                  <li>Set <strong>Microphone</strong> and <strong>Camera</strong> to <strong>Allow</strong>.</li>
                  <li>On phone: check OS Settings &rarr; Browser &rarr; Permissions.</li>
                  <li>Tap Reload below, then call again.</li>
                </ol>
              </div>
            )}

            <div className="w-full flex flex-col gap-2.5 mt-1">
              <button
                type="button"
                onClick={handleRetryMicForPendingCall}
                disabled={checkingMicForCall}
                className="w-full min-h-[46px] rounded-2xl bg-[#25D366] hover:bg-[#1ebe5b] text-white font-bold text-sm px-4 inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-lg"
              >
                {checkingMicForCall ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Requesting Mic &amp; Camera...</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" />
                    <span>Allow Mic &amp; Camera</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowCallSettingsHelp((v) => !v)}
                className="w-full min-h-[44px] rounded-2xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-sm px-4 inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg"
              >
                <Settings className="w-4 h-4" />
                <span>Settings</span>
              </button>

              {pendingMicCall.permanentlyDenied && (
                <button
                  type="button"
                  onClick={() => {
                    console.log('[ZamConnect Call] Reload button clicked');
                    window.location.reload();
                  }}
                  className="w-full min-h-[42px] rounded-2xl bg-white/10 hover:bg-white/15 text-white font-semibold text-sm px-4 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCw className="w-4 h-4" />
                  <span>Reload</span>
                </button>
              )}

              <button
                type="button"
                disabled={checkingMicForCall}
                onClick={() => {
                  setPendingMicCall(null);
                  setShowCallSettingsHelp(false);
                }}
                className="w-full min-h-[44px] rounded-2xl bg-white/5 hover:bg-white/10 text-sm font-semibold text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {activeCall && (
        <CallOverlay
          currentUser={currentUser}
          session={activeCall}
          isPeerOnline={onlineUsers.some(
            (u) =>
              u.id.trim().toLowerCase() ===
              activeCall.peer.id.trim().toLowerCase()
          )}
          onFinished={handleCallFinished}
        />
      )}

      {showWhyBasicMode && (
        <WhyBasicModeModal
          basicMode={basicMode}
          onToggleBasicMode={handleToggleBasicMode}
          onClose={() => setShowWhyBasicMode(false)}
        />
      )}

      {recoveryOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Set New Password"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (recoverySaving) return;
              setRecoveryError('');
              setRecoverySaving(true);
              try {
                await updateUserPassword(recoveryPassword);
                setRecoveryOpen(false);
                setRecoveryPassword('');
                showToast('Password updated successfully');
              } catch (err) {
                setRecoveryError(
                  sanitizeUserError(
                    err,
                    isAdmin,
                    'Could not update password. Please try again.'
                  )
                );
              } finally {
                setRecoverySaving(false);
              }
            }}
            className="w-full max-w-sm rounded-2xl bg-[#141417] border border-white/10 p-5 text-white flex flex-col gap-4 shadow-2xl"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#fe2c55]" />
              <h2 className="text-lg font-bold text-white">Set New Password</h2>
            </div>
            <p className="text-xs text-zinc-400">
              Enter a new password (at least 6 characters) for your ZamConnect account.
            </p>

            {recoveryError && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-200 flex items-start gap-2 break-words">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{recoveryError}</span>
              </div>
            )}

            <input
              type="password"
              required
              minLength={6}
              value={recoveryPassword}
              onChange={(e) => setRecoveryPassword(e.target.value)}
              disabled={recoverySaving}
              placeholder="New password (min 6 characters)"
              autoComplete="new-password"
              className="w-full min-h-[44px] rounded-xl bg-zinc-900 border border-white/10 px-3.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#fe2c55]"
            />

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={recoverySaving}
                onClick={() => setRecoveryOpen(false)}
                className="flex-1 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-white cursor-pointer"
              >
                Skip
              </button>
              <button
                type="submit"
                disabled={recoverySaving || recoveryPassword.trim().length < 6}
                className="flex-1 min-h-[44px] rounded-xl bg-[#fe2c55] hover:bg-[#e11d48] disabled:bg-zinc-800 disabled:text-zinc-500 text-sm font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {recoverySaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <span>Update Password</span>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Floating SHALOMG Assistant Collapsible & Draggable Pill */}
      {!assistantOpen &&
        !activeCall &&
        !pendingMicCall &&
        activeStoryIndex === null &&
        !showCreateStory &&
        !viewingProfile &&
        view !== 'zamplay' &&
        view !== 'create' && (
          <FloatingAssistantPill
            avoidBottomComposer={view === 'messages'}
            onOpen={() => setAssistantOpen(true)}
          />
        )}

      {/* SHALOMG Assistant Chat Screen */}
      {assistantOpen && (
        <ShalomgAssistantScreen
          currentUser={currentUser}
          onBack={() => setAssistantOpen(false)}
        />
      )}

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-full bg-zinc-900 border border-white/15 px-4 py-2 text-xs font-semibold text-white shadow-xl whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <BasicModeProvider>
      <AppContent />
    </BasicModeProvider>
  );
}
