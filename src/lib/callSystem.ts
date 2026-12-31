import { supabase } from './supabase.ts';

export type CallType = 'voice' | 'video';
export type CallHistoryStatus = 'outgoing' | 'incoming' | 'missed' | 'declined';

export interface CallHistoryRecord {
  id: string;
  peerId: string;
  peerName: string;
  peerUsername: string;
  peerAvatar?: string | null;
  callType: CallType;
  status: CallHistoryStatus;
  durationSeconds: number;
  createdAt: string;
}

export interface IncomingCallPayload {
  callId: string;
  callerId: string;
  callerName: string;
  callerUsername: string;
  callerAvatar?: string | null;
  callType: CallType;
  createdAt: string;
}

const CALL_HISTORY_KEY_PREFIX = 'zamconnect_call_history_v1_';

export function formatCallDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function loadCallHistory(userId: string): CallHistoryRecord[] {
  if (typeof window === 'undefined' || !userId.trim()) return [];
  try {
    const raw = window.localStorage.getItem(
      `${CALL_HISTORY_KEY_PREFIX}${userId.trim().toLowerCase()}`
    );
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as CallHistoryRecord[];
  } catch {
    return [];
  }
}

export function appendCallHistory(
  userId: string,
  record: CallHistoryRecord
): CallHistoryRecord[] {
  const existing = loadCallHistory(userId);
  const deduped = existing.filter((r) => r.id !== record.id);
  const next = [record, ...deduped].slice(0, 100);
  if (typeof window !== 'undefined' && userId.trim()) {
    try {
      window.localStorage.setItem(
        `${CALL_HISTORY_KEY_PREFIX}${userId.trim().toLowerCase()}`,
        JSON.stringify(next)
      );
    } catch {
      // ignore quota error
    }
  }
  return next;
}

export function clearCallHistory(userId: string): void {
  if (typeof window === 'undefined' || !userId.trim()) return;
  try {
    window.localStorage.removeItem(
      `${CALL_HISTORY_KEY_PREFIX}${userId.trim().toLowerCase()}`
    );
  } catch {
    // ignore
  }
}

// ---- Web Audio Ringtone & Ringback Tones ----

let toneCtx: AudioContext | null = null;
let toneTimer: number | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!toneCtx || toneCtx.state === 'closed') {
    toneCtx = new Ctx();
  }
  if (toneCtx.state === 'suspended') {
    toneCtx.resume().catch(() => undefined);
  }
  return toneCtx;
}

function playBeep(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  gainPeak: number
) {
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime + startOffset);
    gain.gain.exponentialRampToValueAtTime(
      gainPeak,
      ctx.currentTime + startOffset + 0.02
    );
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      ctx.currentTime + startOffset + duration
    );
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + startOffset);
    osc.stop(ctx.currentTime + startOffset + duration + 0.03);
  } catch {
    // Ignore audio context block
  }
}

export function stopCallTones(): void {
  if (toneTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(toneTimer);
    toneTimer = null;
  }
}

export function startIncomingRingtone(): void {
  stopCallTones();
  const playPattern = () => {
    const ctx = getAudioContext();
    if (!ctx) return;
    // Melodic WhatsApp-style chime pattern
    playBeep(ctx, 659.25, 0.0, 0.16, 0.14); // E5
    playBeep(ctx, 783.99, 0.16, 0.16, 0.14); // G5
    playBeep(ctx, 987.77, 0.32, 0.22, 0.16); // B5
    playBeep(ctx, 783.99, 0.65, 0.16, 0.14); // G5
    playBeep(ctx, 987.77, 0.82, 0.26, 0.16); // B5
  };

  playPattern();
  if (typeof window !== 'undefined') {
    toneTimer = window.setInterval(playPattern, 2300);
  }
}

export function startOutgoingRingback(): void {
  stopCallTones();
  const playRingback = () => {
    const ctx = getAudioContext();
    if (!ctx) return;
    playBeep(ctx, 440, 0.0, 0.45, 0.06);
    playBeep(ctx, 480, 0.0, 0.45, 0.05);
  };

  playRingback();
  if (typeof window !== 'undefined') {
    toneTimer = window.setInterval(playRingback, 2800);
  }
}

// ---- Microphone & Camera Permission Helpers ----

export interface MicRequestResult {
  ok: boolean;
  stream?: MediaStream;
  errorCode?: string;
  errorTitle?: string;
  errorReason?: string;
  permissionState?: PermissionState | 'unknown';
  permanentlyDenied?: boolean;
}

async function queryMicPermissionStateFast(): Promise<
  PermissionState | 'unknown'
> {
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
    return 'unknown';
  }
  try {
    const queryPromise = navigator.permissions.query({
      name: 'microphone' as PermissionName,
    });
    const timeoutPromise = new Promise<null>((resolve) =>
      window.setTimeout(() => resolve(null), 500)
    );
    const status = await Promise.race([queryPromise, timeoutPromise]);
    return status ? status.state : 'unknown';
  } catch {
    return 'unknown';
  }
}

export async function requestMicrophoneAccess(
  isRetryTap = false
): Promise<MicRequestResult> {
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    return {
      ok: false,
      errorCode: 'InsecureContext',
      errorTitle: 'HTTPS Required for Microphone',
      errorReason:
        'Your browser blocks microphone access on insecure HTTP connections. Open ZamConnect over HTTPS and try again.',
      permissionState: 'denied',
      permanentlyDenied: false,
    };
  }

  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    return {
      ok: false,
      errorCode: 'UnsupportedBrowser',
      errorTitle: 'Microphone API Unavailable',
      errorReason:
        'This browser or embedded view does not support navigator.mediaDevices.getUserMedia. Try opening ZamConnect in Chrome or Safari.',
      permissionState: 'unknown',
      permanentlyDenied: false,
    };
  }

  try {
    // Call getUserMedia({ audio: true }) immediately without awaiting anything first
    // so the browser preserves the user click gesture.
    console.log('[ZamConnect Mic] Calling navigator.mediaDevices.getUserMedia({ audio: true })...');
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const audioTracks = stream.getAudioTracks();
    console.log('[ZamConnect Mic] getUserMedia granted. Audio tracks:', audioTracks.length);

    if (audioTracks.length === 0) {
      stream.getTracks().forEach((t) => t.stop());
      return {
        ok: false,
        errorCode: 'NoAudioTrack',
        errorTitle: 'No Audio Track Returned',
        errorReason:
          'Microphone permission succeeded, but the browser returned no active audio input track.',
        permissionState: 'granted',
        permanentlyDenied: false,
      };
    }

    return {
      ok: true,
      stream,
      permissionState: 'granted',
      permanentlyDenied: false,
    };
  } catch (err) {
    const domErr = err as { name?: string; message?: string } | undefined;
    const name = domErr?.name || 'Error';
    const rawMsg = domErr?.message ? `: ${domErr.message}` : '';
    console.warn('[ZamConnect Mic] getUserMedia failed:', name, domErr?.message);

    const permissionState = await queryMicPermissionStateFast();

    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      if (permissionState === 'denied' || isRetryTap) {
        return {
          ok: false,
          errorCode: name,
          errorTitle: 'Microphone Blocked',
          errorReason:
            'Mic blocked - tap lock icon > Permissions > Microphone > Allow, then reload',
          permissionState: permissionState === 'unknown' ? 'denied' : permissionState,
          permanentlyDenied: true,
        };
      }
      if (permissionState === 'granted') {
        return {
          ok: false,
          errorCode: name,
          errorTitle: 'Microphone Blocked by System or Frame',
          errorReason: `Browser permission shows granted, but access was blocked (${name}${rawMsg}). Check device OS microphone privacy settings or open ZamConnect in a full browser tab.`,
          permissionState,
          permanentlyDenied: false,
        };
      }
      return {
        ok: false,
        errorCode: name,
        errorTitle: 'Microphone Permission Denied',
        errorReason: `Access to your microphone was blocked (${name}${rawMsg}). Tap "Tap to Allow Microphone" below and choose Allow.`,
        permissionState,
        permanentlyDenied: false,
      };
    }

    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return {
        ok: false,
        errorCode: name,
        errorTitle: 'No Microphone Found',
        errorReason: `No working microphone device was detected (${name}${rawMsg}). Connect or enable a microphone and retry.`,
        permissionState,
        permanentlyDenied: false,
      };
    }

    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return {
        ok: false,
        errorCode: name,
        errorTitle: 'Microphone Busy or Hardware Error',
        errorReason: `Your microphone is already in use by another app or failed to start (${name}${rawMsg}). Close other recording/call apps and retry.`,
        permissionState,
        permanentlyDenied: false,
      };
    }

    if (name === 'SecurityError') {
      return {
        ok: false,
        errorCode: name,
        errorTitle: 'Microphone Blocked by Security Policy',
        errorReason:
          'Mic blocked - tap lock icon > Permissions > Microphone > Allow, then reload',
        permissionState,
        permanentlyDenied: true,
      };
    }

    if (name === 'AbortError') {
      return {
        ok: false,
        errorCode: name,
        errorTitle: 'Microphone Request Aborted',
        errorReason: `The browser or OS interrupted microphone startup (${name}${rawMsg}). Please tap to retry.`,
        permissionState,
        permanentlyDenied: false,
      };
    }

    if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
      return {
        ok: false,
        errorCode: name,
        errorTitle: 'Microphone Constraints Unsupported',
        errorReason: `Your device could not satisfy the audio constraints (${name}${rawMsg}).`,
        permissionState,
        permanentlyDenied: false,
      };
    }

    return {
      ok: false,
      errorCode: name,
      errorTitle: 'Could Not Access Microphone',
      errorReason: `${name}${rawMsg || ': Unknown microphone error.'}`,
      permissionState,
      permanentlyDenied: false,
    };
  }
}

export interface MicAndCameraResult extends MicRequestResult {
  hasVideo?: boolean;
  warning?: string;
}

/**
 * Requests Microphone + Camera permission first when starting or accepting a call.
 * - If permission is denied, returns "Please allow Mic/Camera to make calls".
 * - For voice calls, stops the temporary video probe track immediately after
 *   permission is granted so the camera indicator turns off.
 * - If no camera device is present (e.g. desktop without webcam), falls back
 *   to audio-only so calls can still proceed.
 */
export async function requestMicAndCameraAccess(
  callType: CallType,
  isRetryTap = false
): Promise<MicAndCameraResult> {
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    return {
      ok: false,
      errorCode: 'InsecureContext',
      errorTitle: 'Please allow Mic/Camera to make calls',
      errorReason:
        'Calls require a secure HTTPS connection. Open ZamConnect over HTTPS and allow Microphone & Camera in Settings.',
      permissionState: 'denied',
      permanentlyDenied: true,
    };
  }

  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    return {
      ok: false,
      errorCode: 'UnsupportedBrowser',
      errorTitle: 'Please allow Mic/Camera to make calls',
      errorReason:
        'This browser does not support Microphone & Camera calling. Open ZamConnect in Chrome or Safari and allow access in Settings.',
      permissionState: 'unknown',
      permanentlyDenied: true,
    };
  }

  const withTimeout = <T,>(promise: Promise<T>, ms: number): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const id = window.setTimeout(() => {
        const timeoutErr = new Error('Permission prompt timed out.');
        timeoutErr.name = 'AbortError';
        reject(timeoutErr);
      }, ms);
      promise.then(
        (val) => {
          window.clearTimeout(id);
          resolve(val);
        },
        (err) => {
          window.clearTimeout(id);
          reject(err);
        }
      );
    });

  const videoConstraint: MediaTrackConstraints | boolean =
    callType === 'video' ? { facingMode: 'user' } : true;

  try {
    console.log('[ZamConnect Call] Requesting Mic + Camera permission...', {
      callType,
      isRetryTap,
    });
    const stream = await withTimeout(
      navigator.mediaDevices.getUserMedia({
        audio: true,
        video: videoConstraint,
      }),
      20000
    );

    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0) {
      stream.getTracks().forEach((t) => t.stop());
      return {
        ok: false,
        errorCode: 'NoAudioTrack',
        errorTitle: 'Please allow Mic/Camera to make calls',
        errorReason:
          'No active microphone track was returned. Check your Mic/Camera permissions in Settings.',
        permissionState: 'granted',
        permanentlyDenied: false,
      };
    }

    // For voice calls, keep permission granted but turn off the camera indicator immediately.
    if (callType === 'voice') {
      stream.getVideoTracks().forEach((t) => {
        t.stop();
        stream.removeTrack(t);
      });
    }

    return {
      ok: true,
      stream,
      hasVideo: stream.getVideoTracks().length > 0,
      permissionState: 'granted',
      permanentlyDenied: false,
    };
  } catch (err) {
    const domErr = err as { name?: string; message?: string } | undefined;
    const name = domErr?.name || 'Error';
    console.warn('[ZamConnect Call] Mic+Camera request failed:', name, domErr?.message);

    // If explicitly denied, immediately show the popup with Settings button
    if (
      name === 'NotAllowedError' ||
      name === 'PermissionDeniedError' ||
      name === 'SecurityError'
    ) {
      return {
        ok: false,
        errorCode: name,
        errorTitle: 'Please allow Mic/Camera to make calls',
        errorReason:
          'Microphone or Camera access is blocked. Tap Settings to enable Mic/Camera permissions, then try again.',
        permissionState: 'denied',
        permanentlyDenied: true,
      };
    }

    // If camera is unavailable/busy/unsupported, fall back to audio-only
    if (
      name === 'NotFoundError' ||
      name === 'DevicesNotFoundError' ||
      name === 'OverconstrainedError' ||
      name === 'ConstraintNotSatisfiedError' ||
      name === 'NotReadableError' ||
      name === 'TrackStartError'
    ) {
      const micOnly = await requestMicrophoneAccess(isRetryTap);
      if (micOnly.ok && micOnly.stream) {
        return {
          ok: true,
          stream: micOnly.stream,
          hasVideo: false,
          warning:
            callType === 'video'
              ? 'Camera unavailable — continuing with voice audio.'
              : undefined,
          permissionState: 'granted',
          permanentlyDenied: false,
        };
      }
      return {
        ...micOnly,
        errorTitle: 'Please allow Mic/Camera to make calls',
        errorReason:
          micOnly.errorReason ||
          'Please allow Microphone and Camera access in Settings to make calls.',
      };
    }

    return {
      ok: false,
      errorCode: name,
      errorTitle: 'Please allow Mic/Camera to make calls',
      errorReason:
        name === 'AbortError'
          ? 'The permission request timed out or was cancelled. Tap Try Again or open Settings to allow Mic/Camera.'
          : domErr?.message ||
            'Could not access Microphone or Camera. Please allow Mic/Camera in Settings.',
      permissionState: 'unknown',
      permanentlyDenied: isRetryTap,
    };
  }
}

export async function attachVideoTrackToStream(
  audioStream: MediaStream,
  facingMode: 'user' | 'environment'
): Promise<{ attached: boolean; warning?: string }> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    return {
      attached: false,
      warning: 'Camera API unavailable — continuing with voice audio.',
    };
  }

  try {
    const videoOnly = await navigator.mediaDevices.getUserMedia({
      video: { facingMode },
      audio: false,
    });
    const videoTrack = videoOnly.getVideoTracks()[0];
    if (!videoTrack) {
      return {
        attached: false,
        warning: 'No camera track found — continuing with voice audio.',
      };
    }
    audioStream.addTrack(videoTrack);
    return { attached: true };
  } catch (err) {
    const domErr = err as { name?: string; message?: string } | undefined;
    const detail = domErr?.name
      ? `${domErr.name}${domErr.message ? `: ${domErr.message}` : ''}`
      : 'Camera unavailable';
    return {
      attached: false,
      warning: `Camera unavailable (${detail}) — continuing with voice audio.`,
    };
  }
}

// ---- Supabase Realtime Call Signaling ----

export interface CallSignalPayload extends Record<string, unknown> {
  callId: string;
  targetId?: string;
  targetUsername?: string;
}

export function getCallInboxChannelName(userId: string): string {
  return `zamconnect_calls_${userId.trim().toLowerCase()}`;
}

export function getCallRoomChannelName(callId: string): string {
  return `zamconnect_call_room_${callId.trim()}`;
}

const GLOBAL_CALL_BUS_CHANNEL = 'zamconnect_global_calls_v1';

type BusHandler = (event: string, payload: Record<string, unknown>) => void;

let globalBusChannel: ReturnType<typeof supabase.channel> | null = null;
let globalBusSubscribed = false;
const globalBusHandlers = new Set<BusHandler>();
let globalBusReconnectTimer: number | null = null;

function ensureGlobalCallBus(): ReturnType<typeof supabase.channel> {
  if (globalBusChannel) return globalBusChannel;

  const ch = supabase.channel(GLOBAL_CALL_BUS_CHANNEL, {
    config: {
      broadcast: {
        self: false,
        ack: false,
      },
    },
  });

  const forward = (event: string) => ({
    payload,
  }: {
    payload: unknown;
  }) => {
    if (!payload || typeof payload !== 'object') return;
    const p = payload as Record<string, unknown>;
    globalBusHandlers.forEach((fn) => {
      try {
        fn(event, p);
      } catch (err) {
        console.warn('[ZamConnect CallBus] Handler error:', err);
      }
    });
  };

  ch.on('broadcast', { event: 'incoming_call' }, forward('incoming_call'))
    .on('broadcast', { event: 'call_ringing' }, forward('call_ringing'))
    .on('broadcast', { event: 'call_cancelled' }, forward('call_cancelled'))
    .on('broadcast', { event: 'call_accepted' }, forward('call_accepted'))
    .on('broadcast', { event: 'call_declined' }, forward('call_declined'))
    .on('broadcast', { event: 'call_ended' }, forward('call_ended'))
    .on('broadcast', { event: 'rtc_offer' }, forward('rtc_offer'))
    .on('broadcast', { event: 'rtc_answer' }, forward('rtc_answer'))
    .on('broadcast', { event: 'rtc_ice' }, forward('rtc_ice'))
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        globalBusSubscribed = true;
        console.log('[ZamConnect CallBus] Subscribed to global call bus');
      } else if (
        status === 'CHANNEL_ERROR' ||
        status === 'TIMED_OUT' ||
        status === 'CLOSED'
      ) {
        globalBusSubscribed = false;
        if (globalBusHandlers.size > 0 && globalBusReconnectTimer === null) {
          globalBusReconnectTimer = window.setTimeout(() => {
            globalBusReconnectTimer = null;
            if (globalBusChannel === ch) {
              supabase.removeChannel(ch);
              globalBusChannel = null;
              globalBusSubscribed = false;
              if (globalBusHandlers.size > 0) {
                ensureGlobalCallBus();
              }
            }
          }, 1200);
        }
      }
    });

  globalBusChannel = ch;
  return ch;
}

async function waitForGlobalBusSubscribed(maxWaitMs = 4000): Promise<boolean> {
  const ch = ensureGlobalCallBus();
  if (globalBusSubscribed) return true;
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    if (globalBusSubscribed && globalBusChannel === ch) return true;
    await new Promise((r) => window.setTimeout(r, 100));
  }
  return globalBusSubscribed;
}

export async function sendGlobalCallBusEvent(
  event:
    | 'incoming_call'
    | 'call_ringing'
    | 'call_cancelled'
    | 'call_accepted'
    | 'call_declined'
    | 'call_ended'
    | 'rtc_offer'
    | 'rtc_answer'
    | 'rtc_ice',
  payload: Record<string, unknown>
): Promise<boolean> {
  try {
    const ready = await waitForGlobalBusSubscribed(3500);
    const ch = ensureGlobalCallBus();
    if (!ready) {
      console.warn('[ZamConnect CallBus] Global bus not yet subscribed for', event);
    }
    const res = await ch.send({
      type: 'broadcast',
      event,
      payload,
    });
    return res === 'ok';
  } catch (err) {
    console.warn('[ZamConnect CallBus] Failed sending', event, err);
    return false;
  }
}

export function subscribeToGlobalCallBus(handler: BusHandler): () => void {
  globalBusHandlers.add(handler);
  ensureGlobalCallBus();
  return () => {
    globalBusHandlers.delete(handler);
    if (globalBusHandlers.size === 0 && globalBusChannel) {
      if (globalBusReconnectTimer !== null) {
        window.clearTimeout(globalBusReconnectTimer);
        globalBusReconnectTimer = null;
      }
      supabase.removeChannel(globalBusChannel);
      globalBusChannel = null;
      globalBusSubscribed = false;
    }
  };
}

export function createCallRoomChannel(callId: string) {
  return supabase.channel(getCallRoomChannelName(callId), {
    config: {
      broadcast: {
        self: false,
        ack: false,
      },
    },
  });
}

// Keep dedicated per-target inbox sender channels briefly cached so rapid re-pings
// never tear down an in-flight channel with the same topic name.
const cachedInboxSenders = new Map<
  string,
  {
    channel: ReturnType<typeof supabase.channel>;
    subscribed: boolean;
    cleanupTimer: number | null;
  }
>();

export async function sendInboxCallSignal(
  targetUserId: string,
  event: 'incoming_call' | 'call_cancelled',
  payload: Record<string, unknown>,
  targetUsername?: string
): Promise<boolean> {
  const cleanTargetId = targetUserId.trim().toLowerCase();
  const cleanTargetUsername = (targetUsername || '').trim().toLowerCase();
  const enrichedPayload: Record<string, unknown> = {
    ...payload,
    targetId: cleanTargetId,
    ...(cleanTargetUsername ? { targetUsername: cleanTargetUsername } : {}),
  };

  // 1. Send immediately via persistent global call bus
  const busPromise = sendGlobalCallBusEvent(event, enrichedPayload);

  // 2. Also send via dedicated user inbox channel in parallel
  const channelName = getCallInboxChannelName(cleanTargetId);
  const inboxPromise = new Promise<boolean>((resolve) => {
    let entry = cachedInboxSenders.get(channelName);

    const scheduleCleanup = (
      targetEntry: NonNullable<typeof entry>
    ) => {
      if (targetEntry.cleanupTimer !== null) {
        window.clearTimeout(targetEntry.cleanupTimer);
      }
      targetEntry.cleanupTimer = window.setTimeout(() => {
        const current = cachedInboxSenders.get(channelName);
        if (current === targetEntry) {
          cachedInboxSenders.delete(channelName);
          supabase.removeChannel(targetEntry.channel);
        }
      }, 20000);
    };

    if (entry && entry.subscribed) {
      scheduleCleanup(entry);
      entry.channel
        .send({
          type: 'broadcast',
          event,
          payload: enrichedPayload,
        })
        .then((res) => resolve(res === 'ok'))
        .catch(() => resolve(false));
      return;
    }

    if (!entry) {
      const exactCh = supabase.channel(channelName, {
        config: {
          broadcast: {
            self: false,
            ack: false,
          },
        },
      });
      entry = { channel: exactCh, subscribed: false, cleanupTimer: null };
      cachedInboxSenders.set(channelName, entry);
    }

    const activeEntry = entry;
    scheduleCleanup(activeEntry);

    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };

    const timeout = window.setTimeout(() => finish(false), 4500);

    activeEntry.channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        activeEntry.subscribed = true;
        activeEntry.channel
          .send({
            type: 'broadcast',
            event,
            payload: enrichedPayload,
          })
          .then((res) => {
            window.clearTimeout(timeout);
            finish(res === 'ok');
          })
          .catch(() => {
            window.clearTimeout(timeout);
            finish(false);
          });
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        window.clearTimeout(timeout);
        activeEntry.subscribed = false;
        finish(false);
      }
    });
  });

  const [busOk, inboxOk] = await Promise.all([busPromise, inboxPromise]);
  console.log('[ZamConnect Signal] Sent', event, {
    targetUserId: cleanTargetId,
    busOk,
    inboxOk,
  });
  return busOk || inboxOk;
}

export function subscribeToIncomingCalls(
  userId: string,
  username: string,
  handlers: {
    onIncomingCall: (payload: IncomingCallPayload) => void;
    onCallCancelled: (callId: string) => void;
  }
): () => void {
  const cleanMyId = userId.trim().toLowerCase();
  const cleanMyUsername = username.trim().toLowerCase();
  let disposed = false;
  let inboxChannel: ReturnType<typeof supabase.channel> | null = null;
  let reconnectTimer: number | null = null;

  const parseAndDispatch = (
    event: string,
    payload: Record<string, unknown>,
    fromGlobalBus: boolean
  ) => {
    if (disposed) return;

    if (fromGlobalBus) {
      const targetId = String(payload.targetId ?? '').trim().toLowerCase();
      const targetUsername = String(payload.targetUsername ?? '')
        .trim()
        .toLowerCase();
      const matchesMe =
        (targetId && targetId === cleanMyId) ||
        (cleanMyUsername && targetUsername && targetUsername === cleanMyUsername);
      if (!matchesMe) return;
    }

    if (event === 'incoming_call') {
      if (!payload.callId || !payload.callerId) return;
      const callerId = String(payload.callerId).trim().toLowerCase();
      if (callerId === cleanMyId) return;

      handlers.onIncomingCall({
        callId: String(payload.callId),
        callerId: String(payload.callerId),
        callerName: String(
          payload.callerName || payload.callerUsername || 'Friend'
        ),
        callerUsername: String(payload.callerUsername || 'member'),
        callerAvatar:
          typeof payload.callerAvatar === 'string' ? payload.callerAvatar : null,
        callType: payload.callType === 'video' ? 'video' : 'voice',
        createdAt:
          typeof payload.createdAt === 'string'
            ? payload.createdAt
            : new Date().toISOString(),
      });
    } else if (event === 'call_cancelled') {
      const callId = String(payload.callId ?? '');
      if (callId) handlers.onCallCancelled(callId);
    }
  };

  // 1. Subscribe on persistent global bus (fast, reliable cross-device delivery)
  const unsubscribeBus = subscribeToGlobalCallBus((event, payload) => {
    if (event === 'incoming_call' || event === 'call_cancelled') {
      parseAndDispatch(event, payload, true);
    }
  });

  // 2. Also subscribe on dedicated personal inbox channel with auto-reconnect
  const connectInbox = () => {
    if (disposed || !cleanMyId) return;
    const channelName = getCallInboxChannelName(cleanMyId);
    const ch = supabase
      .channel(channelName, {
        config: {
          broadcast: {
            self: false,
            ack: false,
          },
        },
      })
      .on('broadcast', { event: 'incoming_call' }, ({ payload }) => {
        if (payload && typeof payload === 'object') {
          parseAndDispatch(
            'incoming_call',
            payload as Record<string, unknown>,
            false
          );
        }
      })
      .on('broadcast', { event: 'call_cancelled' }, ({ payload }) => {
        if (payload && typeof payload === 'object') {
          parseAndDispatch(
            'call_cancelled',
            payload as Record<string, unknown>,
            false
          );
        }
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          console.log('[ZamConnect Calls] Inbox subscribed:', channelName);
        } else if (
          (status === 'CHANNEL_ERROR' ||
            status === 'TIMED_OUT' ||
            status === 'CLOSED') &&
          !disposed &&
          reconnectTimer === null
        ) {
          reconnectTimer = window.setTimeout(() => {
            reconnectTimer = null;
            if (inboxChannel) {
              supabase.removeChannel(inboxChannel);
              inboxChannel = null;
            }
            connectInbox();
          }, 1500);
        }
      });

    inboxChannel = ch;
  };

  connectInbox();

  return () => {
    disposed = true;
    unsubscribeBus();
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (inboxChannel) {
      supabase.removeChannel(inboxChannel);
      inboxChannel = null;
    }
  };
}
