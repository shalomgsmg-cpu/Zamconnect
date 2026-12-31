import React, { useEffect, useRef, useState } from 'react';
import {
  Phone,
  PhoneOff,
  Video,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  SwitchCamera,
  Lock,
  AlertTriangle,
  Loader2,
  RotateCw,
  Settings,
} from 'lucide-react';
import { ProfileRecord, supabase } from '../lib/supabase.ts';
import {
  attachVideoTrackToStream,
  CallHistoryRecord,
  CallType,
  createCallRoomChannel,
  formatCallDuration,
  requestMicAndCameraAccess,
  sendGlobalCallBusEvent,
  sendInboxCallSignal,
  startIncomingRingtone,
  startOutgoingRingback,
  stopCallTones,
  subscribeToGlobalCallBus,
} from '../lib/callSystem.ts';
import { Avatar } from './Avatar.tsx';

export interface ActiveCallSession {
  callId: string;
  direction: 'outgoing' | 'incoming';
  callType: CallType;
  peer: {
    id: string;
    fullName: string;
    username: string;
    avatarUrl?: string | null;
  };
  startedAt: string;
  initialStream?: MediaStream;
}

interface CallOverlayProps {
  currentUser: ProfileRecord;
  session: ActiveCallSession;
  isPeerOnline?: boolean;
  onFinished: (record: CallHistoryRecord) => void;
}

type UiCallStatus =
  | 'incoming'
  | 'calling'
  | 'ringing'
  | 'connecting'
  | 'connected'
  | 'ended';

interface MicErrorState {
  title: string;
  reason: string;
  permanentlyDenied?: boolean;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

export const CallOverlay: React.FC<CallOverlayProps> = ({
  currentUser,
  session,
  isPeerOnline = false,
  onFinished,
}) => {
  const [status, setStatus] = useState<UiCallStatus>(
    session.direction === 'incoming' ? 'incoming' : 'calling'
  );
  const [endNotice, setEndNotice] = useState('');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [isVideoEnabled, setIsVideoEnabled] = useState(
    session.callType === 'video'
  );
  const [mediaHint, setMediaHint] = useState('');
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [requestingMic, setRequestingMic] = useState(false);
  const [incomingMicError, setIncomingMicError] =
    useState<MicErrorState | null>(null);
  const [showIncomingSettingsHelp, setShowIncomingSettingsHelp] =
    useState(false);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const localStreamRef = useRef<MediaStream | null>(
    session.initialStream ?? null
  );
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const roomChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(
    null
  );
  const roomSubscribedRef = useRef(false);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const finishedRef = useRef(false);
  const statusRef = useRef<UiCallStatus>(status);
  const elapsedRef = useRef(0);

  const offerSentRef = useRef(false);
  const creatingOfferRef = useRef(false);
  const lastOfferSdpRef = useRef<{ type: RTCSdpType; sdp?: string } | null>(null);
  const localIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const remoteOfferAppliedRef = useRef(false);
  const remoteAnswerAppliedRef = useRef(false);
  const peerRingingRef = useRef(false);
  const acceptRetryTimerRef = useRef<number | null>(null);
  const isPeerOnlineRef = useRef(isPeerOnline);
  isPeerOnlineRef.current = isPeerOnline;

  const myIdLower = currentUser.id.trim().toLowerCase();

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    elapsedRef.current = elapsedSeconds;
  }, [elapsedSeconds]);

  // Keep local/remote video and audio elements bound whenever call UI transitions
  useEffect(() => {
    if (localVideoRef.current && localStreamRef.current) {
      if (localVideoRef.current.srcObject !== localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      localVideoRef.current.play().catch(() => undefined);
    }
    if (remoteVideoRef.current && remoteStreamRef.current) {
      if (remoteVideoRef.current.srcObject !== remoteStreamRef.current) {
        remoteVideoRef.current.srcObject = remoteStreamRef.current;
      }
      remoteVideoRef.current.muted = true;
      remoteVideoRef.current.play().catch(() => undefined);
    }
    if (remoteAudioRef.current && remoteStreamRef.current) {
      if (remoteAudioRef.current.srcObject !== remoteStreamRef.current) {
        remoteAudioRef.current.srcObject = remoteStreamRef.current;
      }
      remoteAudioRef.current.muted = false;
      remoteAudioRef.current.volume = isSpeakerOn ? 1 : 0.35;
      remoteAudioRef.current.play().catch(() => undefined);
    }
  }, [status, isVideoEnabled, hasRemoteVideo, isSpeakerOn]);

  const clearAcceptRetry = () => {
    if (acceptRetryTimerRef.current !== null) {
      window.clearInterval(acceptRetryTimerRef.current);
      acceptRetryTimerRef.current = null;
    }
  };

  const stopAllMedia = () => {
    clearAcceptRetry();
    stopCallTones();
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((t) => t.stop());
      remoteStreamRef.current = null;
    }
    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }
  };

  const finalizeCall = (
    historyStatus: CallHistoryRecord['status'],
    notice?: string
  ) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    stopAllMedia();

    const record: CallHistoryRecord = {
      id: session.callId,
      peerId: session.peer.id,
      peerName: session.peer.fullName,
      peerUsername: session.peer.username,
      peerAvatar: session.peer.avatarUrl ?? null,
      callType: session.callType,
      status: historyStatus,
      durationSeconds: elapsedRef.current,
      createdAt: session.startedAt,
    };

    if (notice) {
      setStatus('ended');
      setEndNotice(notice);
      const isOfflineMsg = notice.toLowerCase().includes('offline');
      window.setTimeout(() => {
        onFinished(record);
      }, isOfflineMsg ? 2200 : 1000);
    } else {
      onFinished(record);
    }
  };

  const waitForRoomSubscribed = async (): Promise<boolean> => {
    if (roomSubscribedRef.current) return true;
    for (let i = 0; i < 40; i++) {
      if (finishedRef.current) return false;
      if (roomSubscribedRef.current) return true;
      await new Promise((r) => window.setTimeout(r, 100));
    }
    return roomSubscribedRef.current;
  };

  const setupPeerConnection = async (
    channel: ReturnType<typeof supabase.channel>,
    stream: MediaStream
  ): Promise<RTCPeerConnection> => {
    if (pcRef.current) return pcRef.current;

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pcRef.current = pc;

    const remoteStream = new MediaStream();
    remoteStreamRef.current = remoteStream;

    stream.getTracks().forEach((track) => {
      pc.addTrack(track, stream);
    });

    pc.ontrack = (event) => {
      const streams = event.streams;
      if (streams && streams[0]) {
        streams[0].getTracks().forEach((t) => {
          if (!remoteStream.getTracks().some((existing) => existing.id === t.id)) {
            remoteStream.addTrack(t);
          }
          if (t.kind === 'video') setHasRemoteVideo(true);
        });
      } else if (event.track) {
        if (
          !remoteStream
            .getTracks()
            .some((existing) => existing.id === event.track.id)
        ) {
          remoteStream.addTrack(event.track);
        }
        if (event.track.kind === 'video') setHasRemoteVideo(true);
      }

      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStream;
        remoteVideoRef.current.muted = true;
        remoteVideoRef.current.play().catch(() => undefined);
      }
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = remoteStream;
        remoteAudioRef.current.muted = false;
        remoteAudioRef.current.volume = isSpeakerOn ? 1 : 0.35;
        remoteAudioRef.current.play().catch(() => undefined);
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        const candJson = event.candidate.toJSON();
        localIceCandidatesRef.current.push(candJson);
        const icePayload = {
          callId: session.callId,
          senderId: currentUser.id,
          candidate: candJson,
        };
        channel
          .send({
            type: 'broadcast',
            event: 'rtc_ice',
            payload: icePayload,
          })
          .catch(() => undefined);
        sendGlobalCallBusEvent('rtc_ice', icePayload).catch(() => undefined);
      }
    };

    const handleConnectedState = () => {
      const state = pc.connectionState;
      const iceState = pc.iceConnectionState;
      if (
        state === 'connected' ||
        iceState === 'connected' ||
        iceState === 'completed'
      ) {
        stopCallTones();
        setMediaHint('');
        setStatus('connected');
      } else if (state === 'failed' || iceState === 'failed') {
        if (!finishedRef.current && statusRef.current === 'connecting') {
          setMediaHint('Reconnecting audio...');
          try {
            pc.restartIce?.();
          } catch {
            // ignore
          }
        } else if (!finishedRef.current && statusRef.current === 'connected') {
          finalizeCall(
            session.direction === 'outgoing' ? 'outgoing' : 'incoming',
            'Call ended'
          );
        }
      } else if (state === 'closed') {
        if (!finishedRef.current && statusRef.current === 'connected') {
          finalizeCall(
            session.direction === 'outgoing' ? 'outgoing' : 'incoming',
            'Call ended'
          );
        }
      }
    };

    pc.onconnectionstatechange = handleConnectedState;
    pc.oniceconnectionstatechange = handleConnectedState;

    return pc;
  };

  const flushPendingCandidates = async (pc: RTCPeerConnection) => {
    const queue = pendingCandidatesRef.current.splice(0);
    for (const c of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(c));
      } catch {
        // ignore stale ICE
      }
    }
  };

  // Start call room signaling & ringtone/ringback on mount
  useEffect(() => {
    let active = true;
    let ringRepingTimer: number | null = null;

    const roomChannel = createCallRoomChannel(session.callId);
    roomChannelRef.current = roomChannel;

    const prepareOutgoingStream = async (): Promise<MediaStream | null> => {
      let stream = localStreamRef.current;
      const hasLiveAudio = Boolean(
        stream && stream.getAudioTracks().some((t) => t.readyState === 'live')
      );
      if (!stream || !hasLiveAudio) {
        const mic = await requestMicAndCameraAccess(session.callType, false);
        if (!mic.ok || !mic.stream) {
          setMediaHint(mic.errorReason || 'Please allow Mic/Camera to make calls.');
          return null;
        }
        if (mic.warning) {
          setMediaHint(mic.warning);
        }
        stream = mic.stream;
        localStreamRef.current = stream;
      }

      if (
        session.callType === 'video' &&
        stream.getVideoTracks().length === 0
      ) {
        const res = await attachVideoTrackToStream(stream, 'user');
        if (res.warning) {
          setMediaHint(res.warning);
        }
      }

      if (localVideoRef.current && session.callType === 'video') {
        localVideoRef.current.srcObject = stream;
      }

      return stream;
    };

    const handlePeerRinging = () => {
      if (!active || finishedRef.current) return;
      if (session.direction !== 'outgoing') return;
      peerRingingRef.current = true;
      if (statusRef.current === 'calling') {
        setMediaHint('');
        setStatus('ringing');
      }
    };

    const handleOfferPayload = async (p: Record<string, unknown>) => {
      if (!active || finishedRef.current) return;
      if (String(p?.senderId ?? '').trim().toLowerCase() === myIdLower) return;
      const sdp = p?.sdp as RTCSessionDescriptionInit | undefined;
      if (!sdp?.type || !sdp?.sdp) return;
      if (remoteOfferAppliedRef.current) return;

      const stream = localStreamRef.current;
      if (!stream) return;

      remoteOfferAppliedRef.current = true;
      clearAcceptRetry();

      const pc = await setupPeerConnection(roomChannel, stream);
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        await flushPendingCandidates(pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        const answerPayload = {
          callId: session.callId,
          senderId: currentUser.id,
          sdp: {
            type: answer.type,
            sdp: answer.sdp,
          },
        };
        await roomChannel
          .send({
            type: 'broadcast',
            event: 'rtc_answer',
            payload: answerPayload,
          })
          .catch(() => undefined);
        sendGlobalCallBusEvent('rtc_answer', answerPayload).catch(
          () => undefined
        );
      } catch (err) {
        remoteOfferAppliedRef.current = false;
        const msg = err instanceof Error ? err.message : 'Answer error';
        setMediaHint(`Connection setup error: ${msg}`);
      }
    };

    const handleAnswerPayload = async (p: Record<string, unknown>) => {
      if (!active || finishedRef.current) return;
      if (String(p?.senderId ?? '').trim().toLowerCase() === myIdLower) return;
      const sdp = p?.sdp as RTCSessionDescriptionInit | undefined;
      if (!sdp?.type || !sdp?.sdp || !pcRef.current) return;
      if (remoteAnswerAppliedRef.current) return;

      remoteAnswerAppliedRef.current = true;
      try {
        await pcRef.current.setRemoteDescription(
          new RTCSessionDescription(sdp)
        );
        await flushPendingCandidates(pcRef.current);
      } catch (err) {
        remoteAnswerAppliedRef.current = false;
        const msg = err instanceof Error ? err.message : 'Remote SDP error';
        setMediaHint(`Connection error: ${msg}`);
      }
    };

    const handleIcePayload = async (p: Record<string, unknown>) => {
      if (!active || finishedRef.current) return;
      if (String(p?.senderId ?? '').trim().toLowerCase() === myIdLower) return;
      const candidate = p?.candidate as RTCIceCandidateInit | undefined;
      if (!candidate) return;

      if (pcRef.current && pcRef.current.remoteDescription) {
        try {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // ignore
        }
      } else {
        pendingCandidatesRef.current.push(candidate);
      }
    };

    const handleAcceptedSignal = async () => {
      if (!active || finishedRef.current) return;
      peerRingingRef.current = true;
      stopCallTones();
      if (statusRef.current === 'calling' || statusRef.current === 'ringing') {
        setStatus('connecting');
      }

      if (session.direction !== 'outgoing' || remoteAnswerAppliedRef.current) {
        return;
      }

      if (offerSentRef.current && lastOfferSdpRef.current) {
        try {
          const offerPayload = {
            callId: session.callId,
            senderId: currentUser.id,
            sdp: lastOfferSdpRef.current,
          };
          await roomChannel
            .send({
              type: 'broadcast',
              event: 'rtc_offer',
              payload: offerPayload,
            })
            .catch(() => undefined);
          sendGlobalCallBusEvent('rtc_offer', offerPayload).catch(
            () => undefined
          );
          for (const cand of localIceCandidatesRef.current) {
            const icePayload = {
              callId: session.callId,
              senderId: currentUser.id,
              candidate: cand,
            };
            roomChannel
              .send({
                type: 'broadcast',
                event: 'rtc_ice',
                payload: icePayload,
              })
              .catch(() => undefined);
            sendGlobalCallBusEvent('rtc_ice', icePayload).catch(() => undefined);
          }
        } catch {
          // ignore transient resend failure
        }
        return;
      }

      if (creatingOfferRef.current) return;
      creatingOfferRef.current = true;
      try {
        const stream = await prepareOutgoingStream();
        if (!stream) {
          finalizeCall('outgoing', 'Please allow Mic/Camera to make calls');
          return;
        }

        const pc = await setupPeerConnection(roomChannel, stream);
        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: session.callType === 'video',
        });
        await pc.setLocalDescription(offer);
        const serializedOffer = {
          type: offer.type,
          sdp: offer.sdp,
        };
        lastOfferSdpRef.current = serializedOffer;
        offerSentRef.current = true;

        const offerPayload = {
          callId: session.callId,
          senderId: currentUser.id,
          sdp: serializedOffer,
        };
        await roomChannel
          .send({
            type: 'broadcast',
            event: 'rtc_offer',
            payload: offerPayload,
          })
          .catch(() => undefined);
        sendGlobalCallBusEvent('rtc_offer', offerPayload).catch(() => undefined);
      } catch (err) {
        offerSentRef.current = false;
        const msg = err instanceof Error ? err.message : 'Offer failed';
        setMediaHint(`Signaling failed (${msg}). Retrying...`);
      } finally {
        creatingOfferRef.current = false;
      }
    };

    const handleDeclinedSignal = () => {
      if (!active || finishedRef.current) return;
      finalizeCall('declined', 'Call declined');
    };

    const handleEndedSignal = () => {
      if (!active || finishedRef.current) return;
      if (statusRef.current === 'incoming') {
        finalizeCall('missed', 'Missed call');
      } else {
        finalizeCall(
          session.direction === 'outgoing' ? 'outgoing' : 'incoming',
          'Call ended'
        );
      }
    };

    // Backup listener on global call bus so ringing & WebRTC signals never drop
    const unsubscribeGlobalRoomSignals = subscribeToGlobalCallBus(
      (event, payload) => {
        if (!active || finishedRef.current) return;
        if (String(payload.callId ?? '') !== session.callId) return;
        if (String(payload.senderId ?? '').trim().toLowerCase() === myIdLower) {
          return;
        }
        if (event === 'call_ringing') {
          handlePeerRinging();
        } else if (event === 'call_accepted') {
          handleAcceptedSignal();
        } else if (event === 'call_declined') {
          handleDeclinedSignal();
        } else if (event === 'call_ended') {
          handleEndedSignal();
        } else if (event === 'rtc_offer') {
          handleOfferPayload(payload);
        } else if (event === 'rtc_answer') {
          handleAnswerPayload(payload);
        } else if (event === 'rtc_ice') {
          handleIcePayload(payload);
        }
      }
    );

    roomChannel
      .on('broadcast', { event: 'call_ringing' }, ({ payload }) => {
        const p = payload as Record<string, unknown>;
        if (String(p?.senderId ?? '').trim().toLowerCase() === myIdLower) return;
        handlePeerRinging();
      })
      .on('broadcast', { event: 'call_accepted' }, ({ payload }) => {
        const p = payload as Record<string, unknown>;
        if (String(p?.senderId ?? '').trim().toLowerCase() === myIdLower) return;
        handleAcceptedSignal();
      })
      .on('broadcast', { event: 'call_declined' }, ({ payload }) => {
        const p = payload as Record<string, unknown>;
        if (String(p?.senderId ?? '').trim().toLowerCase() === myIdLower) return;
        handleDeclinedSignal();
      })
      .on('broadcast', { event: 'call_ended' }, ({ payload }) => {
        const p = payload as Record<string, unknown>;
        if (String(p?.senderId ?? '').trim().toLowerCase() === myIdLower) return;
        handleEndedSignal();
      })
      .on('broadcast', { event: 'rtc_offer' }, ({ payload }) => {
        handleOfferPayload(payload as Record<string, unknown>);
      })
      .on('broadcast', { event: 'rtc_answer' }, ({ payload }) => {
        handleAnswerPayload(payload as Record<string, unknown>);
      })
      .on('broadcast', { event: 'rtc_ice' }, ({ payload }) => {
        handleIcePayload(payload as Record<string, unknown>);
      })
      .subscribe(async (subStatus) => {
        if (subStatus === 'SUBSCRIBED') {
          roomSubscribedRef.current = true;
        } else if (
          subStatus === 'CHANNEL_ERROR' ||
          subStatus === 'TIMED_OUT'
        ) {
          roomSubscribedRef.current = false;
        }
        if (subStatus !== 'SUBSCRIBED' || !active) return;

        if (session.direction === 'outgoing') {
          const stream = await prepareOutgoingStream();
          if (!active || !stream) {
            finalizeCall('outgoing', 'Please allow Mic/Camera to make calls');
            return;
          }

          await setupPeerConnection(roomChannel, stream);
          startOutgoingRingback();

          const inboxPayload = {
            callId: session.callId,
            callerId: currentUser.id,
            callerName: currentUser.full_name || currentUser.username,
            callerUsername: currentUser.username,
            callerAvatar: currentUser.avatar_url ?? null,
            callType: session.callType,
            createdAt: session.startedAt,
          };

          const firstSent = await sendInboxCallSignal(
            session.peer.id,
            'incoming_call',
            inboxPayload,
            session.peer.username
          );
          if (!firstSent && active) {
            setMediaHint('Reaching user...');
          }

          // Re-send incoming_call invite every 2s while calling/ringing
          let pingCount = 0;
          ringRepingTimer = window.setInterval(() => {
            if (
              !active ||
              finishedRef.current ||
              (statusRef.current !== 'calling' &&
                statusRef.current !== 'ringing') ||
              pingCount >= 10
            ) {
              if (ringRepingTimer !== null) {
                window.clearInterval(ringRepingTimer);
                ringRepingTimer = null;
              }
              return;
            }
            pingCount += 1;
            sendInboxCallSignal(
              session.peer.id,
              'incoming_call',
              inboxPayload,
              session.peer.username
            )
              .then((ok) => {
                if (ok) setMediaHint('');
              })
              .catch(() => undefined);
          }, 2000);
        } else {
          // Notify caller immediately that our device is ringing
          const ringingPayload = {
            callId: session.callId,
            senderId: currentUser.id,
          };
          roomChannel
            .send({
              type: 'broadcast',
              event: 'call_ringing',
              payload: ringingPayload,
            })
            .catch(() => undefined);
          sendGlobalCallBusEvent('call_ringing', ringingPayload).catch(
            () => undefined
          );
          startIncomingRingtone();
        }
      });

    // Offline detection: if peer isn't online and doesn't send call_ringing quickly, report offline
    const offlineCheckDelay = isPeerOnlineRef.current ? 10000 : 3500;
    const offlineTimer = window.setTimeout(() => {
      if (!active || finishedRef.current) return;
      if (
        session.direction === 'outgoing' &&
        !peerRingingRef.current &&
        statusRef.current === 'calling'
      ) {
        sendInboxCallSignal(
          session.peer.id,
          'call_cancelled',
          { callId: session.callId },
          session.peer.username
        ).catch(() => undefined);
        finalizeCall('outgoing', 'User is offline, try again later');
      }
    }, offlineCheckDelay);

    // Ring timeout after 40s if unanswered
    const ringTimeout = window.setTimeout(() => {
      if (!active || finishedRef.current) return;
      if (statusRef.current === 'calling' || statusRef.current === 'ringing') {
        sendInboxCallSignal(
          session.peer.id,
          'call_cancelled',
          {
            callId: session.callId,
          },
          session.peer.username
        ).catch(() => undefined);
        finalizeCall(
          'outgoing',
          peerRingingRef.current
            ? 'No answer'
            : 'User is offline, try again later'
        );
      } else if (statusRef.current === 'incoming') {
        finalizeCall('missed', 'Missed call');
      }
    }, 40000);

    return () => {
      active = false;
      roomSubscribedRef.current = false;
      unsubscribeGlobalRoomSignals();
      if (ringRepingTimer !== null) {
        window.clearInterval(ringRepingTimer);
      }
      window.clearTimeout(offlineTimer);
      window.clearTimeout(ringTimeout);
      stopAllMedia();
      supabase.removeChannel(roomChannel);
    };
  }, [session.callId]);

  // Call duration timer once answered/connected
  useEffect(() => {
    if (status !== 'connected') return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status]);

  // Keep remote speaker volume synced cleanly without cutting off audio
  useEffect(() => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = false;
      remoteAudioRef.current.volume = isSpeakerOn ? 1 : 0.35;
    }
    if (remoteVideoRef.current) {
      remoteVideoRef.current.muted = false;
      remoteVideoRef.current.volume = isSpeakerOn ? 1 : 0.35;
    }
  }, [isSpeakerOn]);

  const handleAcceptIncoming = async (isRetry = false) => {
    if (status !== 'incoming' || requestingMic) return;
    console.log('[ZamConnect Call] Tap to Allow / Accept clicked', {
      isRetry,
      callId: session.callId,
    });
    stopCallTones();
    // Unlock audio element playback on direct user gesture for mobile Safari/Chrome
    if (remoteAudioRef.current) {
      remoteAudioRef.current.play().catch(() => undefined);
    }
    setRequestingMic(true);
    setIncomingMicError(null);
    setShowIncomingSettingsHelp(false);

    try {
      // 1. Always request Microphone + Camera permission FIRST directly on user tap
      const mic = await requestMicAndCameraAccess(session.callType, isRetry);
      if (!mic.ok || !mic.stream) {
        setIncomingMicError({
          title: mic.errorTitle || 'Please allow Mic/Camera to make calls',
          reason:
            mic.errorReason ||
            'Please allow Microphone and Camera access in Settings to answer this call.',
          permanentlyDenied: mic.permanentlyDenied,
        });
        return;
      }

      if (mic.warning) {
        setMediaHint(mic.warning);
      }

      const stream = mic.stream;
      localStreamRef.current = stream;

      if (session.callType === 'video' && stream.getVideoTracks().length === 0) {
        const videoRes = await attachVideoTrackToStream(stream, facingMode);
        if (videoRes.warning) {
          setMediaHint(videoRes.warning);
        }
      }

      setStatus('connecting');

      const joined = await waitForRoomSubscribed();
      if (!joined || !roomChannelRef.current) {
        setMediaHint('Connecting call...');
      }

      if (roomChannelRef.current) {
        await setupPeerConnection(roomChannelRef.current, stream);
        await roomChannelRef.current
          .send({
            type: 'broadcast',
            event: 'call_accepted',
            payload: { senderId: currentUser.id, callId: session.callId },
          })
          .catch(() => undefined);
        sendGlobalCallBusEvent('call_accepted', {
          callId: session.callId,
          senderId: currentUser.id,
        }).catch(() => undefined);

        // Retry call_accepted every 1.5s until rtc_offer arrives
        let attempts = 0;
        clearAcceptRetry();
        acceptRetryTimerRef.current = window.setInterval(() => {
          if (
            finishedRef.current ||
            remoteOfferAppliedRef.current ||
            attempts >= 10 ||
            !roomChannelRef.current
          ) {
            clearAcceptRetry();
            return;
          }
          attempts += 1;
          roomChannelRef.current
            .send({
              type: 'broadcast',
              event: 'call_accepted',
              payload: { senderId: currentUser.id, callId: session.callId },
            })
            .catch(() => undefined);
          sendGlobalCallBusEvent('call_accepted', {
            callId: session.callId,
            senderId: currentUser.id,
          }).catch(() => undefined);
        }, 1500);
      }
    } finally {
      setRequestingMic(false);
    }
  };

  const handleDeclineIncoming = async () => {
    stopCallTones();
    if (roomChannelRef.current) {
      await roomChannelRef.current
        .send({
          type: 'broadcast',
          event: 'call_declined',
          payload: { senderId: currentUser.id, callId: session.callId },
        })
        .catch(() => undefined);
    }
    sendGlobalCallBusEvent('call_declined', {
      callId: session.callId,
      senderId: currentUser.id,
    }).catch(() => undefined);
    finalizeCall('declined');
  };

  const handleEndCall = async () => {
    stopCallTones();
    if (
      session.direction === 'outgoing' &&
      (status === 'calling' || status === 'ringing')
    ) {
      sendInboxCallSignal(
        session.peer.id,
        'call_cancelled',
        {
          callId: session.callId,
        },
        session.peer.username
      ).catch(() => undefined);
    }
    if (roomChannelRef.current) {
      roomChannelRef.current
        .send({
          type: 'broadcast',
          event: 'call_ended',
          payload: { senderId: currentUser.id, callId: session.callId },
        })
        .catch(() => undefined);
    }
    sendGlobalCallBusEvent('call_ended', {
      callId: session.callId,
      senderId: currentUser.id,
    }).catch(() => undefined);
    finalizeCall(session.direction === 'outgoing' ? 'outgoing' : 'incoming');
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
    }
  };

  const handleToggleSpeaker = () => {
    setIsSpeakerOn((prev) => !prev);
  };

  const handleSwitchCamera = async () => {
    const nextMode = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextMode);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      return;
    }

    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextMode },
        audio: false,
      });
      const newVideoTrack = nextStream.getVideoTracks()[0];
      if (!newVideoTrack) return;

      if (localStreamRef.current) {
        localStreamRef.current.getVideoTracks().forEach((oldTrack) => {
          oldTrack.stop();
          localStreamRef.current?.removeTrack(oldTrack);
        });
        localStreamRef.current.addTrack(newVideoTrack);
      } else {
        localStreamRef.current = nextStream;
      }

      if (localVideoRef.current && localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }

      if (pcRef.current) {
        const sender = pcRef.current
          .getSenders()
          .find((s) => s.track?.kind === 'video');
        if (sender) {
          await sender.replaceTrack(newVideoTrack);
        } else {
          pcRef.current.addTrack(
            newVideoTrack,
            localStreamRef.current || nextStream
          );
        }
      }
      setIsVideoEnabled(true);
    } catch {
      if (localStreamRef.current) {
        const tracks = localStreamRef.current.getVideoTracks();
        if (tracks.length > 0) {
          const nextEnabled = !isVideoEnabled;
          tracks.forEach((t) => {
            t.enabled = nextEnabled;
          });
          setIsVideoEnabled(nextEnabled);
        }
      }
    }
  };

  const statusText =
    status === 'ended'
      ? endNotice || 'Call ended'
      : status === 'incoming'
      ? incomingMicError
        ? 'Please allow Mic/Camera to make calls'
        : session.callType === 'video'
        ? 'Incoming video call...'
        : 'Incoming voice call...'
      : status === 'calling'
      ? `Calling ${session.peer.username}...`
      : status === 'ringing'
      ? 'Ringing...'
      : status === 'connecting'
      ? 'Connecting...'
      : formatCallDuration(elapsedSeconds);

  return (
    <div
      className="fixed inset-0 z-[70] bg-gradient-to-b from-[#0b141a] via-[#111b21] to-[#0b141a] text-white flex flex-col justify-between overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`${session.callType === 'video' ? 'Video' : 'Voice'} call with ${session.peer.fullName}`}
    >
      {/* Audio element for remote voice playback (keep rendered in DOM for mobile autoplay) */}
      <audio
        ref={remoteAudioRef}
        autoPlay
        playsInline
        className="w-0 h-0 opacity-0 pointer-events-none absolute"
      />

      {/* Fullscreen Remote Video Background (for video calls) */}
      {session.callType === 'video' && (
        <video
          ref={remoteVideoRef}
          autoPlay
          muted
          playsInline
          className={`absolute inset-0 w-full h-full object-cover pointer-events-none transition-opacity duration-300 ${
            hasRemoteVideo ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {/* Subtle dark overlay over video for legible text/controls */}
      {session.callType === 'video' && hasRemoteVideo && (
        <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/75 pointer-events-none" />
      )}

      {/* Picture-in-Picture Local Camera Preview */}
      {session.callType === 'video' &&
        isVideoEnabled &&
        status !== 'incoming' && (
          <div className="absolute top-16 right-4 z-20 w-24 h-36 sm:w-32 sm:h-44 rounded-2xl overflow-hidden bg-zinc-900 border border-white/20 shadow-2xl">
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className={`w-full h-full object-cover ${
                facingMode === 'user' ? '-scale-x-100' : ''
              }`}
            />
          </div>
        )}

      {/* Top Encrypted Header */}
      <header className="relative z-10 pt-5 px-5 flex flex-col items-center gap-1 text-center">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-300/90">
          <Lock className="w-3 h-3" />
          <span>End-to-end encrypted</span>
        </div>
        <p className="text-xs font-semibold text-zinc-300 uppercase tracking-wider mt-0.5 flex items-center gap-1.5">
          {session.callType === 'video' ? (
            <>
              <Video className="w-3.5 h-3.5 text-[#25D366]" />
              <span>ZamConnect Video Call</span>
            </>
          ) : (
            <>
              <Phone className="w-3.5 h-3.5 text-[#25D366]" />
              <span>ZamConnect Voice Call</span>
            </>
          )}
        </p>
      </header>

      {/* Center Caller Info */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 text-center">
        {(!hasRemoteVideo || status !== 'connected') && (
          <div className="relative flex items-center justify-center mb-6">
            {(status === 'calling' ||
              status === 'ringing' ||
              status === 'incoming') && (
              <>
                <span className="pointer-events-none absolute w-36 h-36 rounded-full bg-[#25D366]/15 animate-ping" />
                <span className="pointer-events-none absolute w-32 h-32 rounded-full border border-[#25D366]/35" />
              </>
            )}
            <Avatar
              src={session.peer.avatarUrl}
              name={session.peer.fullName || session.peer.username}
              sizeClass="w-28 h-28"
              textClass="text-4xl"
              ringClass="border-2 border-white/25 shadow-2xl"
            />
          </div>
        )}

        <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white drop-shadow">
          {session.peer.fullName || session.peer.username}
        </h2>
        <p className="text-sm text-zinc-300 mt-1 drop-shadow">
          @{session.peer.username}
        </p>

        <p
          className={`mt-4 text-base font-semibold tabular-nums drop-shadow ${
            status === 'connected'
              ? 'text-[#25D366]'
              : status === 'ended'
              ? 'text-red-400'
              : incomingMicError
              ? 'text-amber-300'
              : 'text-zinc-200'
          }`}
        >
          {statusText}
        </p>

        {incomingMicError && status === 'incoming' && (
          <div className="mt-4 max-w-sm rounded-2xl bg-red-950/75 border border-red-400/35 px-4 py-3 text-left shadow-xl">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-white">
                  {incomingMicError.title}
                </p>
                <p className="text-xs text-zinc-200 mt-1 leading-relaxed">
                  {incomingMicError.reason}
                </p>
                {showIncomingSettingsHelp && (
                  <ol className="text-[11px] text-amber-100 mt-2 list-decimal list-inside space-y-1 bg-black/30 rounded-xl p-2.5">
                    <li>Tap the lock / tune icon beside the address bar.</li>
                    <li>Set Microphone and Camera to Allow.</li>
                    <li>Reload this page and tap Accept again.</li>
                  </ol>
                )}
              </div>
            </div>
          </div>
        )}

        {mediaHint && (
          <p className="mt-3 text-xs text-amber-300 bg-black/50 border border-amber-400/20 rounded-xl px-3 py-1.5 max-w-xs">
            {mediaHint}
          </p>
        )}
      </div>

      {/* Bottom Controls */}
      <footer className="relative z-30 pb-10 px-5 flex flex-col items-center pointer-events-auto">
        {status === 'incoming' ? (
          incomingMicError ? (
            <div className="w-full max-w-xs flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={() => handleAcceptIncoming(true)}
                disabled={requestingMic}
                className="w-full min-h-[48px] rounded-2xl bg-[#25D366] hover:bg-[#1ebe5b] text-white font-bold text-sm px-5 flex items-center justify-center gap-2 shadow-xl cursor-pointer disabled:opacity-60"
              >
                {requestingMic ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Requesting Mic & Camera...</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" />
                    <span>Allow Mic & Camera</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowIncomingSettingsHelp((v) => !v)}
                className="w-full min-h-[44px] rounded-2xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-sm px-5 flex items-center justify-center gap-2 shadow-lg cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                <span>Settings</span>
              </button>
              {incomingMicError.permanentlyDenied && (
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="w-full min-h-[42px] rounded-2xl bg-white/10 hover:bg-white/15 text-white font-semibold text-sm px-5 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCw className="w-4 h-4" />
                  <span>Reload</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleDeclineIncoming}
                className="w-full min-h-[44px] rounded-2xl bg-red-600/90 hover:bg-red-500 text-white font-semibold text-sm px-5 flex items-center justify-center gap-2 cursor-pointer"
              >
                <PhoneOff className="w-4 h-4" />
                <span>Decline Call</span>
              </button>
            </div>
          ) : (
            <div className="w-full max-w-xs flex items-center justify-between gap-8">
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={handleDeclineIncoming}
                  aria-label="Decline call"
                  className="w-16 h-16 rounded-full bg-red-600 hover:bg-red-500 text-white flex items-center justify-center shadow-xl cursor-pointer transition-transform active:scale-95"
                >
                  <PhoneOff className="w-7 h-7" />
                </button>
                <span className="text-xs font-semibold text-zinc-300">
                  Decline
                </span>
              </div>

              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAcceptIncoming(false)}
                  disabled={requestingMic}
                  aria-label="Accept call"
                  className="w-16 h-16 rounded-full bg-[#25D366] hover:bg-[#1ebe5b] text-white flex items-center justify-center shadow-xl cursor-pointer transition-transform active:scale-95 animate-bounce disabled:opacity-60"
                >
                  {requestingMic ? (
                    <Loader2 className="w-7 h-7 animate-spin" />
                  ) : session.callType === 'video' ? (
                    <Video className="w-7 h-7" />
                  ) : (
                    <Phone className="w-7 h-7" />
                  )}
                </button>
                <span className="text-xs font-semibold text-emerald-300">
                  {requestingMic ? 'Allowing Mic...' : 'Accept'}
                </span>
              </div>
            </div>
          )
        ) : (
          <div className="w-full max-w-sm rounded-3xl bg-[#1f2c34]/95 border border-white/10 px-5 py-4 flex flex-col items-center gap-5 shadow-2xl backdrop-blur-md">
            <div className="w-full grid grid-cols-3 gap-3">
              {/* Mute */}
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                className="flex flex-col items-center gap-1.5 cursor-pointer group"
              >
                <span
                  className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
                    isMuted
                      ? 'bg-white text-zinc-950'
                      : 'bg-white/10 group-hover:bg-white/20 text-white'
                  }`}
                >
                  {isMuted ? (
                    <MicOff className="w-5 h-5" />
                  ) : (
                    <Mic className="w-5 h-5" />
                  )}
                </span>
                <span className="text-[11px] font-medium text-zinc-300">
                  {isMuted ? 'Unmute' : 'Mute'}
                </span>
              </button>

              {/* Speaker */}
              <button
                type="button"
                onClick={handleToggleSpeaker}
                aria-label={isSpeakerOn ? 'Speaker on' : 'Earpiece mode'}
                className="flex flex-col items-center gap-1.5 cursor-pointer group"
              >
                <span
                  className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
                    isSpeakerOn
                      ? 'bg-white text-zinc-950'
                      : 'bg-white/10 group-hover:bg-white/20 text-white'
                  }`}
                >
                  {isSpeakerOn ? (
                    <Volume2 className="w-5 h-5" />
                  ) : (
                    <VolumeX className="w-5 h-5" />
                  )}
                </span>
                <span className="text-[11px] font-medium text-zinc-300">
                  Speaker
                </span>
              </button>

              {/* Camera Switch */}
              <button
                type="button"
                onClick={handleSwitchCamera}
                aria-label="Switch camera"
                className="flex flex-col items-center gap-1.5 cursor-pointer group"
              >
                <span
                  className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
                    facingMode === 'environment'
                      ? 'bg-white text-zinc-950'
                      : 'bg-white/10 group-hover:bg-white/20 text-white'
                  }`}
                >
                  <SwitchCamera className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-medium text-zinc-300">
                  Switch Cam
                </span>
              </button>
            </div>

            {/* Big Red End Call Button */}
            <button
              type="button"
              onClick={handleEndCall}
              aria-label="End call"
              className="w-16 h-16 rounded-full bg-red-600 hover:bg-red-500 text-white flex items-center justify-center shadow-xl cursor-pointer transition-transform active:scale-95"
            >
              <PhoneOff className="w-7 h-7" />
            </button>
          </div>
        )}
      </footer>
    </div>
  );
};
