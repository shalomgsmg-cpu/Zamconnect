import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ShieldCheck,
  Users,
  FileText,
  Flag,
  Trash2,
  Ban,
  CheckCircle2,
  RefreshCw,
  Search,
  Loader2,
  AlertCircle,
  Play,
  ShieldAlert,
  Eye,
  KeyRound,
  Smartphone,
  Globe,
  Clock,
  X,
  Activity,
  UserPlus,
  Wrench,
  Copy,
  AlertTriangle,
  Check,
} from 'lucide-react';
import {
  APP_SETTINGS_SETUP_SQL,
  FeedItem,
  LoginLogRecord,
  ProfileRecord,
  ReportRecord,
  SuspendDuration,
  getTextPostClass,
  isAdminEmail,
  searchProfiles,
  suspendUser,
} from '../lib/supabase.ts';
import { formatRelativeTime } from '../lib/engagement.ts';
import { useBasicMode } from '../lib/basicMode.tsx';
import { Avatar } from './Avatar.tsx';

type AdminTab = 'users' | 'posts' | 'reports' | 'logs';

interface AdminPanelProps {
  currentUser: ProfileRecord;
  isAdmin: boolean;
  maintenanceMode: boolean;
  maintenanceSetupError?: string;
  allProfiles: ProfileRecord[];
  items: FeedItem[];
  reports: ReportRecord[];
  loginLogs: LoginLogRecord[];
  loading: boolean;
  onBack: () => void;
  onRefresh: () => void;
  onToggleMaintenanceMode: (next: boolean) => Promise<void>;
  onUsersReloaded?: (users: ProfileRecord[]) => void;
  onToggleBan: (user: ProfileRecord) => Promise<void>;
  onDeleteUser: (user: ProfileRecord) => Promise<void>;
  onResetPassword: (user: ProfileRecord) => Promise<void>;
  onDeleteItem: (item: FeedItem) => Promise<void>;
  onDismissReport: (report: ReportRecord) => Promise<void>;
  onResolveReport?: (report: ReportRecord) => Promise<void>;
  onWarnUser?: (target: ProfileRecord, report: ReportRecord) => Promise<void>;
  onBlockUser?: (target: ProfileRecord) => Promise<void>;
  onSuspendUser?: (params: {
    userId?: string | null;
    username: string;
    reason: string;
    duration: SuspendDuration;
    report: ReportRecord;
  }) => Promise<void>;
  warnedUserIds?: string[];
  initialTab?: AdminTab;
}

const SUSPEND_DURATIONS: SuspendDuration[] = [
  '1 Day',
  '7 Days',
  '30 Days',
  'Permanent',
];

interface SuspendTarget {
  report: ReportRecord;
  userId: string | null;
  username: string;
  label: string;
}

function isSameLocalDay(iso?: string | null): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function renderDeviceLabel(device?: string | null) {
  const label = device || '—';
  const lower = label.toLowerCase();
  if (lower.includes('android') || lower.includes('iphone')) {
    return (
      <span className="inline-flex items-center gap-1.5 text-zinc-200 whitespace-nowrap">
        <Smartphone className="w-3.5 h-3.5 text-zinc-400" />
        <span>{label}</span>
      </span>
    );
  }
  if (lower.includes('web')) {
    return (
      <span className="inline-flex items-center gap-1.5 text-zinc-200 whitespace-nowrap">
        <Globe className="w-3.5 h-3.5 text-zinc-400" />
        <span>{label}</span>
      </span>
    );
  }
  return <span className="text-zinc-500">—</span>;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  currentUser,
  isAdmin,
  maintenanceMode,
  maintenanceSetupError,
  allProfiles,
  items,
  reports,
  loginLogs,
  loading,
  onBack,
  onRefresh,
  onToggleMaintenanceMode,
  onUsersReloaded,
  onToggleBan,
  onDeleteUser,
  onResetPassword,
  onDeleteItem,
  onDismissReport,
  onResolveReport,
  onWarnUser,
  onBlockUser,
  onSuspendUser,
  warnedUserIds = [],
  initialTab = 'reports',
}) => {
  const { basicMode } = useBasicMode();
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [reportFilter, setReportFilter] = useState<'all' | 'pending' | 'resolved'>('all');
  const [search, setSearch] = useState('');
  const [searchedUsers, setSearchedUsers] = useState<ProfileRecord[] | null>(null);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [viewingUser, setViewingUser] = useState<ProfileRecord | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<SuspendTarget | null>(null);
  const [suspendDuration, setSuspendDuration] = useState<SuspendDuration>('7 Days');
  const [suspendReason, setSuspendReason] = useState('');
  const [suspending, setSuspending] = useState(false);
  const [suspendError, setSuspendError] = useState('');
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [settingsSqlCopied, setSettingsSqlCopied] = useState(false);

  const openSuspendModal = (target: SuspendTarget) => {
    setSuspendTarget(target);
    setSuspendDuration('7 Days');
    setSuspendReason(target.report.reason || '');
    setSuspendError('');
  };

  const handleConfirmSuspend = async () => {
    if (!suspendTarget) return;
    const cleanReason = suspendReason.trim() || suspendTarget.report.reason || 'Rule violation';
    setSuspending(true);
    setSuspendError('');
    setError('');
    try {
      if (onSuspendUser) {
        await onSuspendUser({
          userId: suspendTarget.userId,
          username: suspendTarget.username,
          reason: cleanReason,
          duration: suspendDuration,
          report: suspendTarget.report,
        });
      } else {
        await suspendUser({
          userId: suspendTarget.userId,
          username: suspendTarget.username,
          reason: cleanReason,
          duration: suspendDuration,
          bannedBy: currentUser.id,
        });
      }
      setStatusMessage(
        `Suspended ${suspendTarget.label} for ${suspendDuration} (saved to banned_users)`
      );
      setSuspendTarget(null);
      setSuspendReason('');
      onRefresh();
    } catch (err) {
      setSuspendError(
        err instanceof Error ? err.message : 'Could not suspend user.'
      );
    } finally {
      setSuspending(false);
    }
  };

  const authorizedAdmin =
    Boolean(isAdmin) ||
    currentUser.is_admin === true ||
    isAdminEmail(currentUser.email);

  const profilesById = useMemo(() => {
    const map: Record<string, ProfileRecord> = {};
    for (const p of allProfiles) {
      if (p.id) map[p.id.trim().toLowerCase()] = p;
    }
    return map;
  }, [allProfiles]);

  const profilesByUsername = useMemo(() => {
    const map: Record<string, ProfileRecord> = {};
    for (const p of allProfiles) {
      if (p.username) map[p.username.trim().toLowerCase()] = p;
    }
    return map;
  }, [allProfiles]);

  const warnedUserIdSet = useMemo(
    () => new Set(warnedUserIds.map((id) => id.trim().toLowerCase())),
    [warnedUserIds]
  );

  const isReportResolved = (report: ReportRecord) =>
    (report.status || '').trim().toLowerCase() === 'resolved';

  const pendingReportsCount = useMemo(
    () => reports.filter((r) => !isReportResolved(r)).length,
    [reports]
  );

  const filteredReports = useMemo(() => {
    if (reportFilter === 'pending') {
      return reports.filter((r) => !isReportResolved(r));
    }
    if (reportFilter === 'resolved') {
      return reports.filter((r) => isReportResolved(r));
    }
    return reports;
  }, [reports, reportFilter]);

  const onUsersReloadedRef = useRef(onUsersReloaded);
  useEffect(() => {
    onUsersReloadedRef.current = onUsersReloaded;
  }, [onUsersReloaded]);

  const reloadUsers = useCallback(
    async (query: string) => {
      if (!authorizedAdmin) return;
      setSearchingUsers(true);
      setError('');
      try {
        const rows = await searchProfiles(query);
        setSearchedUsers(rows);
        if (!query.trim() && onUsersReloadedRef.current) {
          onUsersReloadedRef.current(rows);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Could not load users from Supabase profiles table.'
        );
      } finally {
        setSearchingUsers(false);
      }
    },
    [authorizedAdmin]
  );

  // Load all users on open and run case-insensitive Supabase ilike search when typing
  useEffect(() => {
    if (!authorizedAdmin || tab !== 'users') return;

    const timer = window.setTimeout(() => {
      reloadUsers(search);
    }, search.trim() ? 220 : 0);

    return () => window.clearTimeout(timer);
  }, [authorizedAdmin, tab, search, reloadUsers]);

  // Index latest login log per email
  const latestLogByEmail = useMemo(() => {
    const map: Record<string, LoginLogRecord> = {};
    for (const log of loginLogs) {
      const key = (log.user_email || '').trim().toLowerCase();
      if (!key) continue;
      if (!map[key]) {
        map[key] = log;
      } else {
        const prevMs = new Date(map[key].login_time).getTime();
        const nextMs = new Date(log.login_time).getTime();
        if (nextMs > prevMs) map[key] = log;
      }
    }
    return map;
  }, [loginLogs]);

  // Count posts per lowercase username
  const postsCountByUsername = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of items) {
      const key = (item.username || '').trim().toLowerCase();
      if (!key) continue;
      counts[key] = (counts[key] || 0) + 1;
    }
    return counts;
  }, [items]);

  const itemsByPostId = useMemo(() => {
    const map: Record<string, FeedItem> = {};
    for (const item of items) {
      map[item.postId] = item;
      const rawId = item.postId.replace(/^(post_|video_)/, '');
      if (rawId && !map[rawId]) map[rawId] = item;
    }
    return map;
  }, [items]);

  // Dashboard top stats
  const stats = useMemo(() => {
    const onlineEmails = new Set<string>();
    for (const log of loginLogs) {
      if (isSameLocalDay(log.login_time) && log.user_email) {
        onlineEmails.add(log.user_email.trim().toLowerCase());
      }
    }
    for (const p of allProfiles) {
      if (isSameLocalDay(p.last_login_at)) {
        onlineEmails.add((p.email || p.id).trim().toLowerCase());
      }
    }

    const newToday = allProfiles.filter((p) => isSameLocalDay(p.created_at)).length;

    return {
      totalUsers: allProfiles.length,
      onlineToday: onlineEmails.size,
      newUsersToday: newToday,
      totalPosts: items.length,
    };
  }, [allProfiles, items.length, loginLogs]);

  const displayedUsers = useMemo(() => {
    const source = searchedUsers ?? allProfiles;
    const q = search.trim().toLowerCase();
    if (!q) return source;
    return source.filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        u.full_name.toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q)
    );
  }, [searchedUsers, allProfiles, search]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.username.toLowerCase().includes(q) ||
        item.caption.toLowerCase().includes(q) ||
        item.type.toLowerCase().includes(q)
    );
  }, [items, search]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return loginLogs;
    return loginLogs.filter(
      (log) =>
        (log.user_email || '').toLowerCase().includes(q) ||
        (log.device || '').toLowerCase().includes(q)
    );
  }, [loginLogs, search]);

  // Strict Access Denied screen for anyone who isn't the admin
  if (!authorizedAdmin) {
    return (
      <div className="min-h-dvh w-full bg-[#09090b] text-white flex flex-col items-center justify-center px-6 text-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-red-500/15 text-red-400 flex items-center justify-center">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-white">Access Denied</h1>
          <p className="text-sm text-zinc-400 mt-1.5 max-w-sm">
            You do not have permission to view the ZamConnect Admin Dashboard.
          </p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="mt-2 min-h-[44px] px-5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-white cursor-pointer"
        >
          Go Back
        </button>
      </div>
    );
  }

  const runAction = async (
    key: string,
    fn: () => Promise<void>,
    successMsg?: string
  ) => {
    setError('');
    setStatusMessage('');
    setBusyKey(key);
    try {
      await fn();
      setConfirmDeleteKey(null);
      if (successMsg) {
        setStatusMessage(successMsg);
        window.setTimeout(() => {
          setStatusMessage((prev) => (prev === successMsg ? '' : prev));
        }, 3500);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const renderThumb = (item: FeedItem) => {
    if (basicMode) {
      return (
        <div className="w-14 h-14 rounded-xl bg-zinc-900 border border-white/10 flex items-center justify-center text-[10px] font-bold uppercase text-zinc-300 shrink-0">
          {item.type}
        </div>
      );
    }
    if (item.type === 'video' && item.mediaUrl) {
      return (
        <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-black border border-white/10 shrink-0">
          <video
            src={item.mediaUrl}
            muted
            playsInline
            preload="metadata"
            className="w-full h-full object-cover"
          />
          <span className="absolute inset-0 flex items-center justify-center bg-black/30">
            <Play className="w-4 h-4 text-white fill-white ml-0.5" />
          </span>
        </div>
      );
    }
    if (item.type === 'photo' && item.mediaUrl) {
      return (
        <img
          src={item.mediaUrl}
          alt={item.caption || 'Photo post'}
          referrerPolicy="no-referrer"
          className="w-14 h-14 rounded-xl object-cover bg-black border border-white/10 shrink-0"
        />
      );
    }
    return (
      <div
        className={`w-14 h-14 rounded-xl p-1.5 flex items-center justify-center text-center shrink-0 border border-white/10 ${getTextPostClass(
          item.bgStyle
        )}`}
      >
        <span className="text-[9px] font-bold text-white line-clamp-3 leading-tight">
          {item.caption}
        </span>
      </div>
    );
  };

  const viewingUserEmail = (viewingUser?.email || '').trim().toLowerCase();
  const viewingUserLogs = viewingUser
    ? loginLogs.filter(
        (l) => (l.user_email || '').trim().toLowerCase() === viewingUserEmail
      )
    : [];
  const viewingUserPosts = viewingUser
    ? items.filter(
        (i) => i.username.toLowerCase() === viewingUser.username.toLowerCase()
      )
    : [];
  const viewingLatestLog = viewingUserEmail
    ? latestLogByEmail[viewingUserEmail]
    : undefined;

  return (
    <div className="min-h-dvh w-full bg-[#09090b] text-white pb-24 lg:pb-12">
      {/* Header */}
      <header className="sticky top-0 z-20 flex items-center justify-between gap-3 px-4 sm:px-6 h-14 border-b border-white/10 bg-[#09090b]/95 backdrop-blur-md">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 min-h-[40px] px-2 -ml-2 text-sm font-medium text-zinc-300 hover:text-white cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>Profile</span>
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck className="w-4 h-4 text-[#fe2c55] shrink-0" />
          <h1 className="text-base font-extrabold tracking-tight text-white truncate">
            CEO Admin Reports
          </h1>
          {pendingReportsCount > 0 && (
            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-red-600 text-white text-[11px] font-extrabold tabular-nums inline-flex items-center justify-center shrink-0">
              {pendingReportsCount}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            onRefresh();
            if (tab === 'users') reloadUsers(search);
          }}
          disabled={loading || searchingUsers}
          aria-label="Refresh dashboard"
          className="w-10 h-10 rounded-full hover:bg-white/10 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer disabled:opacity-50 shrink-0"
        >
          <RefreshCw
            className={`w-4 h-4 ${loading || searchingUsers ? 'animate-spin' : ''}`}
          />
        </button>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 flex flex-col gap-5">
        {/* MAINTENANCE MODE TOGGLE */}
        <section
          aria-label="Maintenance mode control"
          className={`rounded-2xl border p-4 sm:p-5 flex flex-col gap-3 ${
            maintenanceMode
              ? 'border-amber-500/45 bg-amber-500/10'
              : 'border-white/10 bg-[#141417]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  maintenanceMode
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-white/10 text-zinc-300'
                }`}
              >
                <Wrench className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm sm:text-base font-extrabold text-white">
                    Maintenance Mode
                  </h2>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold uppercase tracking-wider ${
                      maintenanceMode
                        ? 'bg-amber-500 text-zinc-950'
                        : 'bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {maintenanceMode ? 'ON · Private' : 'OFF · Public'}
                  </span>
                </div>
                <p className="text-xs text-zinc-300 mt-1 leading-relaxed">
                  {maintenanceMode
                    ? 'Normal users see "ZamConnect is updating, please come back soon" and cannot use the app. Only admin (shalomgsmg@gmail.com) can browse and test fixes.'
                    : 'Everyone can use ZamConnect normally. Turn ON when updating to keep the app private.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={maintenanceMode}
              disabled={busyKey === 'maintenance'}
              onClick={() =>
                runAction(
                  'maintenance',
                  () => onToggleMaintenanceMode(!maintenanceMode),
                  !maintenanceMode
                    ? 'Maintenance Mode turned ON (only admin can use app)'
                    : 'Maintenance Mode turned OFF (app is public)'
                )
              }
              className={`min-h-[44px] px-5 rounded-xl text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 ${
                maintenanceMode
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  : 'bg-amber-500 hover:bg-amber-400 text-zinc-950'
              }`}
            >
              {busyKey === 'maintenance' && (
                <Loader2 className="w-4 h-4 animate-spin" />
              )}
              <span>
                {maintenanceMode
                  ? 'Turn OFF Maintenance'
                  : 'Turn ON Maintenance'}
              </span>
            </button>
          </div>

          {maintenanceSetupError && (
            <div className="rounded-xl border border-amber-500/35 bg-black/40 p-3 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-bold text-amber-200">
                  Admin Note: app_settings table needed for cross-device sync
                </p>
                <p className="text-amber-200/80 mt-0.5 break-words">
                  Saved on this browser. To sync Maintenance Mode to all devices via Supabase: {maintenanceSetupError}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(APP_SETTINGS_SETUP_SQL);
                    setSettingsSqlCopied(true);
                    window.setTimeout(() => setSettingsSqlCopied(false), 2200);
                  } catch {
                    setError('Could not copy SQL to clipboard.');
                  }
                }}
                className="min-h-[34px] px-3 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {settingsSqlCopied ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                    <span>Copied Settings SQL</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Settings SQL</span>
                  </>
                )}
              </button>
            </div>
          )}
        </section>

        {/* TOP 4 KPI STATS */}
        <section
          aria-label="Dashboard statistics"
          className="grid grid-cols-2 lg:grid-cols-4 gap-3"
        >
          {[
            {
              label: 'Total Users',
              value: stats.totalUsers,
              icon: <Users className="w-4 h-4 text-zinc-300" />,
            },
            {
              label: 'Users Online Today',
              value: stats.onlineToday,
              icon: <Activity className="w-4 h-4 text-emerald-400" />,
            },
            {
              label: 'New Users Today',
              value: stats.newUsersToday,
              icon: <UserPlus className="w-4 h-4 text-sky-400" />,
            },
            {
              label: 'Pending Reports',
              value: pendingReportsCount,
              icon: <Flag className="w-4 h-4 text-red-400" />,
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl bg-[#141417] border border-white/10 px-4 py-4 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-zinc-400">
                  {stat.label}
                </span>
                {stat.icon}
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white tabular-nums">
                {stat.value}
              </p>
            </div>
          ))}
        </section>

        {/* TABS */}
        <div
          className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-xl bg-[#141417] border border-white/10"
          role="tablist"
          aria-label="Admin sections"
        >
          {(
            [
              {
                id: 'reports',
                label: 'CEO Reports',
                icon: <Flag className="w-4 h-4" />,
                badge: pendingReportsCount,
              },
              { id: 'users', label: 'Users', icon: <Users className="w-4 h-4" /> },
              { id: 'posts', label: 'Posts', icon: <FileText className="w-4 h-4" /> },
              {
                id: 'logs',
                label: 'Login Logs',
                icon: <Clock className="w-4 h-4" />,
              },
            ] as {
              id: AdminTab;
              label: string;
              icon: React.ReactNode;
              badge?: number;
            }[]
          ).map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setTab(t.id);
                  setSearch('');
                  setConfirmDeleteKey(null);
                  setError('');
                }}
                className={`min-h-[42px] rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap px-2 ${
                  active
                    ? 'bg-white text-zinc-950'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {t.icon}
                <span className="truncate">{t.label}</span>
                {t.badge !== undefined && t.badge > 0 && (
                  <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-red-600 text-white text-[10px] font-extrabold tabular-nums inline-flex items-center justify-center shrink-0">
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* SEARCH + REFRESH BAR */}
        {tab !== 'reports' && (
          <div className="flex items-center gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  tab === 'users'
                    ? 'Search by username or email...'
                    : tab === 'posts'
                    ? 'Search posts by author, caption, or type...'
                    : 'Search login logs by email or device...'
                }
                className="w-full min-h-[44px] rounded-xl bg-[#141417] border border-white/10 pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#fe2c55]"
              />
            </div>

            {tab === 'users' && (
              <button
                type="button"
                onClick={() => reloadUsers(search)}
                disabled={searchingUsers}
                className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-4 h-4 ${searchingUsers ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </button>
            )}
          </div>
        )}

        {statusMessage && (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-3 text-sm text-emerald-200 flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-200 flex items-start gap-2.5 break-words">
            <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* USERS TABLE TAB */}
        {tab === 'users' && (
          <section className="rounded-2xl border border-white/10 bg-[#141417] overflow-hidden">
            {searchingUsers && displayedUsers.length === 0 ? (
              <div className="px-6 py-14 flex flex-col items-center gap-2.5 text-zinc-400">
                <Loader2 className="w-6 h-6 animate-spin text-[#fe2c55]" />
                <p className="text-sm">Loading users...</p>
              </div>
            ) : displayedUsers.length === 0 ? (
              <div className="px-6 py-14 text-center flex flex-col items-center gap-2">
                <p className="text-sm font-semibold text-white">
                  {search.trim()
                    ? `No users match "${search.trim()}"`
                    : 'No users returned from public.profiles'}
                </p>
                <p className="text-xs text-zinc-400 max-w-sm">
                  {search.trim()
                    ? 'Try another username or email address.'
                    : 'Run the Supabase SQL script to allow admin SELECT on public.profiles and backfill auth.users.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[920px]">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] font-bold uppercase tracking-wider text-zinc-400 bg-white/[0.02]">
                      <th className="py-3 px-4">User</th>
                      <th className="py-3 px-3">Email</th>
                      <th className="py-3 px-3">Device</th>
                      <th className="py-3 px-3">Last Login</th>
                      <th className="py-3 px-3">Signup Date</th>
                      <th className="py-3 px-3 text-right">Posts</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10 text-sm">
                    {displayedUsers.map((user) => {
                      const isSelf = user.id === currentUser.id;
                      const banned = user.is_banned === true;
                      const emailKey = (user.email || '').trim().toLowerCase();
                      const latestLog = emailKey
                        ? latestLogByEmail[emailKey]
                        : undefined;
                      const lastLogin =
                        latestLog?.login_time || user.last_login_at || null;
                      const postCount =
                        postsCountByUsername[user.username.toLowerCase()] || 0;

                      const banKey = `ban_${user.id}`;
                      const resetKey = `reset_${user.id}`;
                      const delKey = `deluser_${user.id}`;
                      const confirmingDelete = confirmDeleteKey === delKey;

                      return (
                        <tr
                          key={user.id}
                          className="hover:bg-white/[0.025] transition-colors align-middle"
                        >
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <Avatar
                                src={user.avatar_url}
                                name={user.full_name || user.username}
                                sizeClass="w-9 h-9"
                                textClass="text-xs"
                              />
                              <div className="min-w-0">
                                <p className="font-bold text-white truncate max-w-[160px]">
                                  @{user.username}
                                </p>
                                <p className="text-xs text-zinc-400 truncate max-w-[160px]">
                                  {user.full_name || '—'}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-3 text-zinc-300 text-xs max-w-[190px] truncate">
                            {user.email || '—'}
                          </td>
                          <td className="py-3.5 px-3 text-xs">
                            {renderDeviceLabel(latestLog?.device)}
                          </td>
                          <td className="py-3.5 px-3 text-xs text-zinc-300 whitespace-nowrap">
                            {lastLogin ? formatDateTime(lastLogin) : '—'}
                          </td>
                          <td className="py-3.5 px-3 text-xs text-zinc-400 whitespace-nowrap">
                            {formatDate(user.created_at)}
                          </td>
                          <td className="py-3.5 px-3 text-xs font-bold text-white text-right tabular-nums">
                            {postCount}
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span
                              className={`text-xs font-bold ${
                                banned ? 'text-red-400' : 'text-emerald-400'
                              }`}
                            >
                              {banned ? 'Banned' : 'Active'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center justify-end gap-1.5 flex-nowrap">
                              <button
                                type="button"
                                onClick={() => setViewingUser(user)}
                                title="View Profile"
                                className="min-h-[34px] px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>View</span>
                              </button>

                              <button
                                type="button"
                                disabled={
                                  !user.email || busyKey === resetKey
                                }
                                onClick={() =>
                                  runAction(
                                    resetKey,
                                    () => onResetPassword(user),
                                    `Password reset email sent to ${user.email}`
                                  )
                                }
                                title="Send Password Reset Email"
                                className="min-h-[34px] px-2.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-xs font-semibold text-sky-300 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-40"
                              >
                                {busyKey === resetKey ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <KeyRound className="w-3.5 h-3.5" />
                                )}
                                <span>Reset PW</span>
                              </button>

                              {!isSelf && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busyKey === banKey}
                                    onClick={() =>
                                      runAction(banKey, async () => {
                                        await onToggleBan(user);
                                        setSearchedUsers((prev) =>
                                          prev
                                            ? prev.map((p) =>
                                                p.id === user.id
                                                  ? {
                                                      ...p,
                                                      is_banned: !(
                                                        user.is_banned === true
                                                      ),
                                                    }
                                                  : p
                                              )
                                            : prev
                                        );
                                      })
                                    }
                                    className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                                      banned
                                        ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300'
                                        : 'bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300'
                                    }`}
                                  >
                                    {busyKey === banKey ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : banned ? (
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                    ) : (
                                      <Ban className="w-3.5 h-3.5" />
                                    )}
                                    <span>{banned ? 'Unban' : 'Ban'}</span>
                                  </button>

                                  {confirmingDelete ? (
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        disabled={busyKey === delKey}
                                        onClick={() =>
                                          runAction(
                                            delKey,
                                            async () => {
                                              await onDeleteUser(user);
                                              setSearchedUsers((prev) =>
                                                prev
                                                  ? prev.filter(
                                                      (p) => p.id !== user.id
                                                    )
                                                  : prev
                                              );
                                            },
                                            `Deleted @${user.username}`
                                          )
                                        }
                                        className="min-h-[34px] px-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-bold text-white cursor-pointer whitespace-nowrap disabled:opacity-50"
                                      >
                                        {busyKey === delKey ? (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                          'Confirm'
                                        )}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busyKey === delKey}
                                        onClick={() => setConfirmDeleteKey(null)}
                                        className="min-h-[34px] px-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-200 cursor-pointer whitespace-nowrap"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteKey(delKey)}
                                      className="min-h-[34px] px-2.5 rounded-lg bg-red-600/20 hover:bg-red-600/35 border border-red-500/40 text-xs font-bold text-red-300 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>Delete</span>
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* POSTS TAB */}
        {tab === 'posts' && (
          <section className="rounded-2xl border border-white/10 bg-[#141417] divide-y divide-white/10 overflow-hidden">
            {filteredItems.length === 0 ? (
              <p className="px-6 py-12 text-center text-sm text-zinc-400">
                No matching posts found.
              </p>
            ) : (
              filteredItems.map((item) => {
                const key = `del_${item.postId}`;
                const isBusy = busyKey === key;
                const confirming = confirmDeleteKey === key;

                return (
                  <div
                    key={item.key}
                    className="flex items-center gap-3.5 px-4 py-3.5"
                  >
                    {renderThumb(item)}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-white line-clamp-2 break-words">
                        {item.caption ||
                          (item.type === 'video' ? 'Untitled video' : 'Photo post')}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-400 mt-1">
                        <span className="truncate">@{item.username}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{item.type}</span>
                        <span aria-hidden="true">·</span>
                        <span className="whitespace-nowrap">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </div>
                    </div>

                    {confirming ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => runAction(key, () => onDeleteItem(item))}
                          className="min-h-[38px] px-3 rounded-lg bg-[#fe2c55] hover:bg-[#e11d48] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-60"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <span>Confirm</span>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteKey(null)}
                          className="min-h-[38px] px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-zinc-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteKey(key)}
                        className="min-h-[40px] px-3.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>DELETE</span>
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </section>
        )}

        {/* CEO REPORTS TAB */}
        {tab === 'reports' && (
          <section className="flex flex-col gap-3">
            {/* Report Filter Pills */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#141417] border border-white/10">
                {(
                  [
                    { id: 'all', label: `All (${reports.length})` },
                    { id: 'pending', label: `Pending (${pendingReportsCount})` },
                    {
                      id: 'resolved',
                      label: `Resolved (${reports.length - pendingReportsCount})`,
                    },
                  ] as { id: 'all' | 'pending' | 'resolved'; label: string }[]
                ).map((f) => {
                  const active = reportFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setReportFilter(f.id)}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white text-zinc-950'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                className="min-h-[36px] px-3 rounded-xl bg-[#141417] border border-white/10 text-xs font-semibold text-zinc-300 hover:text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
                />
                <span>Refresh Reports</span>
              </button>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#141417] divide-y divide-white/10 overflow-hidden">
              {filteredReports.length === 0 ? (
                <div className="px-6 py-14 text-center flex flex-col items-center gap-2.5 text-zinc-400">
                  <CheckCircle2 className="w-7 h-7 text-emerald-400" />
                  <p className="text-sm font-semibold text-white">
                    {reportFilter === 'pending'
                      ? 'No pending reports'
                      : reportFilter === 'resolved'
                      ? 'No resolved reports yet'
                      : 'No reported posts'}
                  </p>
                  <p className="text-xs text-zinc-400 max-w-xs">
                    When users report a post from the feed, it will appear here
                    with full details and CEO moderation actions.
                  </p>
                </div>
              ) : (
                filteredReports.map((report, idx) => {
                  const matchedItem = itemsByPostId[report.post_id];
                  const reportId =
                    report.id !== undefined ? String(report.id) : String(idx);
                  const resolved = isReportResolved(report);

                  const reporterProfile = report.reporter_id
                    ? profilesById[report.reporter_id.trim().toLowerCase()]
                    : report.reporter_username
                    ? profilesByUsername[report.reporter_username.trim().toLowerCase()]
                    : undefined;

                  const reporterLabel = reporterProfile
                    ? `@${reporterProfile.username}`
                    : report.reporter_username
                    ? `@${report.reporter_username}`
                    : report.reporter_id || 'Unknown user';

                  const reportedProfile =
                    (report.reported_user_id &&
                      profilesById[report.reported_user_id.trim().toLowerCase()]) ||
                    (matchedItem?.userId &&
                      profilesById[matchedItem.userId.trim().toLowerCase()]) ||
                    (matchedItem?.username &&
                      profilesByUsername[matchedItem.username.trim().toLowerCase()]) ||
                    (report.reported_username &&
                      profilesByUsername[report.reported_username.trim().toLowerCase()]) ||
                    undefined;

                  const reportedLabel = reportedProfile
                    ? `@${reportedProfile.username}`
                    : matchedItem?.username
                    ? `@${matchedItem.username}`
                    : report.reported_username
                    ? `@${report.reported_username}`
                    : report.reported_user_id || 'Post author unavailable';

                  const isReportedBlocked = reportedProfile?.is_banned === true;
                  const isReportedWarned = Boolean(
                    reportedProfile?.id &&
                      warnedUserIdSet.has(reportedProfile.id.trim().toLowerCase())
                  );

                  const warnKey = `warn_${reportId}`;
                  const deleteKey = `rdel_${reportId}`;
                  const blockKey = `block_${reportId}`;
                  const resolveKey = `resolve_${reportId}`;
                  const dismissKey = `dismiss_${reportId}`;

                  const rowBusy =
                    busyKey === warnKey ||
                    busyKey === deleteKey ||
                    busyKey === blockKey ||
                    busyKey === resolveKey ||
                    busyKey === dismissKey;

                  return (
                    <div key={reportId} className="p-4 sm:p-5 flex flex-col gap-3.5">
                      <div className="flex items-start gap-3">
                        {matchedItem ? (
                          renderThumb(matchedItem)
                        ) : (
                          <div className="w-14 h-14 rounded-xl bg-zinc-900 border border-white/10 flex items-center justify-center text-zinc-500 shrink-0">
                            <Flag className="w-5 h-5" />
                          </div>
                        )}

                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm sm:text-base font-extrabold text-white break-words">
                              {report.reason}
                            </p>
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider shrink-0 ${
                                resolved
                                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                  : 'bg-red-500/15 text-red-300 border border-red-500/35'
                              }`}
                            >
                              {resolved ? 'Resolved' : 'Pending'}
                            </span>
                          </div>

                          {report.details && (
                            <p className="text-xs sm:text-sm text-zinc-200 mt-1.5 break-words bg-black/25 border border-white/5 rounded-xl px-3 py-2">
                              {report.details}
                            </p>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-2.5 text-xs">
                            <div className="rounded-lg bg-zinc-900/70 border border-white/5 px-2.5 py-1.5 min-w-0">
                              <span className="text-zinc-500 block text-[10px] font-bold uppercase tracking-wider">
                                Reporter
                              </span>
                              <span className="text-zinc-200 font-semibold truncate block">
                                {reporterLabel}
                              </span>
                            </div>

                            <div className="rounded-lg bg-zinc-900/70 border border-white/5 px-2.5 py-1.5 min-w-0">
                              <span className="text-zinc-500 block text-[10px] font-bold uppercase tracking-wider">
                                Reported User
                              </span>
                              <span className="text-zinc-200 font-semibold inline-flex items-center gap-1.5 flex-wrap">
                                <span className="truncate">{reportedLabel}</span>
                                {isReportedBlocked && (
                                  <span className="text-[10px] font-bold text-red-300 bg-red-500/15 px-1.5 py-0.5 rounded">
                                    Blocked
                                  </span>
                                )}
                                {isReportedWarned && (
                                  <span className="text-[10px] font-bold text-amber-300 bg-amber-500/15 px-1.5 py-0.5 rounded">
                                    Warned
                                  </span>
                                )}
                              </span>
                            </div>

                            <div className="rounded-lg bg-zinc-900/70 border border-white/5 px-2.5 py-1.5 min-w-0">
                              <span className="text-zinc-500 block text-[10px] font-bold uppercase tracking-wider">
                                Date
                              </span>
                              <span className="text-zinc-200 font-semibold truncate block">
                                {formatDateTime(report.created_at)}{' '}
                                <span className="text-zinc-500 font-normal">
                                  ({formatRelativeTime(report.created_at)})
                                </span>
                              </span>
                            </div>
                          </div>

                          {matchedItem ? (
                            <p className="text-xs text-zinc-400 mt-2 line-clamp-2 break-words">
                              Post ({matchedItem.type}):{' '}
                              {matchedItem.caption || 'No caption'}
                            </p>
                          ) : (
                            <p className="text-xs text-zinc-500 mt-2">
                              Post ID: {report.post_id} (removed or unavailable)
                            </p>
                          )}
                        </div>
                      </div>

                      {/* CEO Moderation Action Buttons — Delete Post, Mark Resolved, SUSPEND USER always visible */}
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/5">
                        <button
                          type="button"
                          disabled={rowBusy || !matchedItem}
                          onClick={() => {
                            if (!matchedItem) return;
                            runAction(
                              deleteKey,
                              () => onDeleteItem(matchedItem),
                              'Reported post deleted'
                            );
                          }}
                          className="min-h-[38px] px-3.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          {busyKey === deleteKey ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5 text-red-300" />
                          )}
                          <span>{matchedItem ? 'Delete Post' : 'Post Deleted'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={rowBusy || resolved || !onResolveReport}
                          onClick={() => {
                            if (resolved || !onResolveReport) return;
                            runAction(
                              resolveKey,
                              () => onResolveReport(report),
                              'Report marked as resolved'
                            );
                          }}
                          className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:cursor-not-allowed ${
                            resolved
                              ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 opacity-75'
                              : 'bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50'
                          }`}
                        >
                          {busyKey === resolveKey ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          <span>{resolved ? 'Resolved' : 'Mark Resolved'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={rowBusy}
                          onClick={() => {
                            const targetUserId =
                              reportedProfile?.id ||
                              matchedItem?.userId ||
                              report.reported_user_id ||
                              null;
                            const targetUsername =
                              reportedProfile?.username ||
                              matchedItem?.username ||
                              report.reported_username ||
                              targetUserId ||
                              `post_${report.post_id}`;
                            openSuspendModal({
                              report,
                              userId: targetUserId,
                              username: targetUsername,
                              label: reportedLabel,
                            });
                          }}
                          className="min-h-[38px] px-4 rounded-lg bg-red-600 hover:bg-red-500 active:bg-red-700 text-xs font-extrabold uppercase tracking-wide text-white shadow-lg shadow-red-900/40 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>SUSPEND USER</span>
                        </button>

                        {reportedProfile && onWarnUser && (
                          <button
                            type="button"
                            disabled={rowBusy}
                            onClick={() =>
                              runAction(
                                warnKey,
                                () => onWarnUser(reportedProfile, report),
                                `Warning issued to @${reportedProfile.username}`
                              )
                            }
                            className="min-h-[36px] px-3 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-xs font-bold text-amber-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            {busyKey === warnKey ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5" />
                            )}
                            <span>Warn User</span>
                          </button>
                        )}

                        {reportedProfile &&
                          reportedProfile.id.trim().toLowerCase() !==
                            currentUser.id.trim().toLowerCase() &&
                          isReportedBlocked && (
                            <button
                              type="button"
                              disabled={rowBusy}
                              onClick={() =>
                                runAction(
                                  blockKey,
                                  () =>
                                    onBlockUser
                                      ? onBlockUser(reportedProfile)
                                      : onToggleBan(reportedProfile),
                                  `Unblocked @${reportedProfile.username}`
                                )
                              }
                              className="min-h-[36px] px-3 rounded-lg bg-zinc-700 hover:bg-zinc-600 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                            >
                              {busyKey === blockKey ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              )}
                              <span>Unblock</span>
                            </button>
                          )}

                        <button
                          type="button"
                          disabled={rowBusy}
                          onClick={() =>
                            runAction(dismissKey, () => onDismissReport(report))
                          }
                          className="ml-auto min-h-[36px] px-3 rounded-lg bg-white/5 hover:bg-white/15 text-xs font-semibold text-zinc-400 hover:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                        >
                          {busyKey === dismissKey && (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          )}
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        )}

        {/* LOGIN LOGS TAB */}
        {tab === 'logs' && (
          <section className="rounded-2xl border border-white/10 bg-[#141417] overflow-hidden">
            {filteredLogs.length === 0 ? (
              <div className="px-6 py-14 text-center flex flex-col items-center gap-2">
                <Clock className="w-6 h-6 text-zinc-400" />
                <p className="text-sm font-semibold text-white">
                  No login logs recorded yet
                </p>
                <p className="text-xs text-zinc-400 max-w-sm">
                  Make sure the <code className="text-zinc-200">login_logs</code>{' '}
                  table exists in Supabase. Every login records user email,
                  device, and timestamp.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[540px]">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] font-bold uppercase tracking-wider text-zinc-400 bg-white/[0.02]">
                      <th className="py-3 px-4">User Email</th>
                      <th className="py-3 px-4">Device</th>
                      <th className="py-3 px-4">Login Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10 text-sm">
                    {filteredLogs.map((log, idx) => (
                      <tr
                        key={log.id !== undefined ? String(log.id) : idx}
                        className="hover:bg-white/[0.025]"
                      >
                        <td className="py-3 px-4 font-medium text-white truncate max-w-[260px]">
                          {log.user_email}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          {renderDeviceLabel(log.device)}
                        </td>
                        <td className="py-3 px-4 text-xs text-zinc-300 whitespace-nowrap">
                          {formatDateTime(log.login_time)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>

      {/* VIEW USER PROFILE MODAL */}
      {viewingUser && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Profile for ${viewingUser.username}`}
          onClick={() => setViewingUser(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-3xl bg-[#141417] border border-white/10 p-5 text-white flex flex-col gap-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar
                  src={viewingUser.avatar_url}
                  name={viewingUser.full_name || viewingUser.username}
                  sizeClass="w-14 h-14"
                  textClass="text-lg"
                />
                <div className="min-w-0">
                  <h2 className="text-lg font-extrabold text-white truncate">
                    {viewingUser.full_name || viewingUser.username}
                  </h2>
                  <p className="text-xs text-zinc-400 truncate">
                    @{viewingUser.username} ·{' '}
                    <span
                      className={
                        viewingUser.is_banned
                          ? 'text-red-400 font-semibold'
                          : 'text-emerald-400 font-semibold'
                      }
                    >
                      {viewingUser.is_banned ? 'Banned' : 'Active'}
                    </span>
                  </p>
                  {viewingUser.email && (
                    <p className="text-xs text-zinc-300 truncate mt-0.5">
                      {viewingUser.email}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingUser(null)}
                aria-label="Close"
                className="w-9 h-9 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl bg-zinc-900 border border-white/10 p-3">
                <p className="text-zinc-400">Device</p>
                <div className="mt-1 font-semibold">
                  {renderDeviceLabel(viewingLatestLog?.device)}
                </div>
              </div>
              <div className="rounded-xl bg-zinc-900 border border-white/10 p-3">
                <p className="text-zinc-400">Total Posts</p>
                <p className="mt-1 font-bold text-white tabular-nums">
                  {viewingUserPosts.length}
                </p>
              </div>
              <div className="rounded-xl bg-zinc-900 border border-white/10 p-3">
                <p className="text-zinc-400">Last Login</p>
                <p className="mt-1 font-semibold text-white">
                  {formatDateTime(
                    viewingLatestLog?.login_time || viewingUser.last_login_at
                  )}
                </p>
              </div>
              <div className="rounded-xl bg-zinc-900 border border-white/10 p-3">
                <p className="text-zinc-400">Signup Date</p>
                <p className="mt-1 font-semibold text-white">
                  {formatDate(viewingUser.created_at)}
                </p>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 mb-2">
                Recent Logins ({viewingUserLogs.length})
              </h3>
              {viewingUserLogs.length === 0 ? (
                <p className="text-xs text-zinc-500">No login history recorded.</p>
              ) : (
                <div className="rounded-xl border border-white/10 divide-y divide-white/5 max-h-36 overflow-y-auto">
                  {viewingUserLogs.slice(0, 8).map((log, i) => (
                    <div
                      key={log.id !== undefined ? String(log.id) : i}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      {renderDeviceLabel(log.device)}
                      <span className="text-zinc-400 whitespace-nowrap">
                        {formatDateTime(log.login_time)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 mb-2">
                Posts ({viewingUserPosts.length})
              </h3>
              {viewingUserPosts.length === 0 ? (
                <p className="text-xs text-zinc-500">No posts yet.</p>
              ) : (
                <div className="flex flex-col gap-2 max-h-48 overflow-y-auto">
                  {viewingUserPosts.map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center gap-3 p-2 rounded-xl bg-zinc-900 border border-white/10"
                    >
                      {renderThumb(item)}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-white truncate">
                          {item.caption || item.type}
                        </p>
                        <p className="text-[11px] text-zinc-400 capitalize">
                          {item.type} · {formatRelativeTime(item.createdAt)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Suspend User Popup Modal */}
      {suspendTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !suspending && setSuspendTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#141417] border border-red-500/35 p-5 sm:p-6 shadow-2xl flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-red-600/20 border border-red-500/40 flex items-center justify-center text-red-400 shrink-0">
                  <Ban className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-extrabold text-white">
                    Suspend User
                  </h2>
                  <p className="text-xs text-zinc-400 truncate">
                    {suspendTarget.label}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={suspending}
                onClick={() => setSuspendTarget(null)}
                aria-label="Close suspend modal"
                className="w-8 h-8 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-400 mb-2">
                Suspension Duration
              </label>
              <div className="grid grid-cols-2 gap-2">
                {SUSPEND_DURATIONS.map((duration) => {
                  const active = suspendDuration === duration;
                  return (
                    <button
                      key={duration}
                      type="button"
                      disabled={suspending}
                      onClick={() => setSuspendDuration(duration)}
                      className={`min-h-[42px] px-3 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                        active
                          ? duration === 'Permanent'
                            ? 'bg-red-600 border-red-400 text-white shadow-md shadow-red-900/40'
                            : 'bg-red-600/90 border-red-400 text-white'
                          : 'bg-zinc-900 border-white/10 text-zinc-300 hover:border-red-500/40 hover:text-white'
                      }`}
                    >
                      {duration}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="suspend-reason-input"
                className="block text-xs font-bold uppercase tracking-wider text-zinc-400 mb-2"
              >
                Reason
              </label>
              <textarea
                id="suspend-reason-input"
                rows={3}
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                disabled={suspending}
                placeholder="Enter reason for suspending this user..."
                className="w-full rounded-xl bg-zinc-900 border border-white/10 focus:border-red-500/60 focus:outline-none px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 resize-none"
              />
            </div>

            {suspendError && (
              <div className="rounded-xl bg-red-500/15 border border-red-500/40 px-3 py-2 text-xs text-red-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{suspendError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={suspending}
                onClick={() => setSuspendTarget(null)}
                className="min-h-[40px] px-4 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-zinc-300 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={suspending}
                onClick={handleConfirmSuspend}
                className="min-h-[40px] px-5 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer shadow-lg shadow-red-900/40 disabled:opacity-60"
              >
                {suspending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Ban className="w-4 h-4" />
                )}
                <span>Confirm Suspend</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
