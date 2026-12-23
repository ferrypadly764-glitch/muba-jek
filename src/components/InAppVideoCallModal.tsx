import {doc, onSnapshot} from 'firebase/firestore';
import {
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  RefreshCw,
  ShieldCheck,
  User,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {db} from '../firebase';
import {
  answerOrderCallSignalInFirestore,
  createOrderCallSignalInFirestore,
  endOrderCallSignalInFirestore,
  updateCalleeCandidatesInFirestore,
  updateCallerCandidatesInFirestore,
} from '../services/firebaseService';
import {
  applyCompactCodecPreferences,
  parseIceCandidatesJson,
  requestCameraAndMicSafe,
  VC_RTC_CONFIGURATION,
  waitForTurnOrIceGathering,
} from '../services/webrtc';
import {ActiveOrder, AppRole, OrderCallSignal} from '../types/muba';
import {MUBA_LOGO_SRC} from './MubaLogo';

interface InAppVideoCallModalProps {
  isOpen: boolean;
  currentRole: AppRole;
  currentUid: string;
  order: ActiveOrder | null;
  hasActiveOrder: boolean;
  counterpartName: string;
  localUserName: string;
  activeCallSignal: OrderCallSignal | null;
  autoAnswerOnOpen?: boolean;
  onAutoAnswerHandled?: () => void;
  onConfirmOrderFromCall: () => void;
  onClose: () => void;
}

type CallUiPhase =
  | 'idle'
  | 'incoming'
  | 'starting'
  | 'ringing'
  | 'connecting'
  | 'connected'
  | 'ended'
  | 'error';

type DebugStatusText =
  | 'Menunggu lawan...'
  | 'Menghubungi TURN...'
  | 'Tersambung'
  | 'Panggilan Berakhir'
  | 'Jaringan tidak stabil, coba lagi';

interface LiveOrderVcInfo {
  orderId: string;
  driverId: string;
  driverFullName: string;
  driverPhotoUrl: string;
  customerId: string;
  customerName: string;
  restaurantName: string;
}

const MAX_ICE_RETRIES = 3;
const CONNECTION_TIMEOUT_MS = 10000;
const RETRY_DELAY_MS = 3000;

export const InAppVideoCallModal: React.FC<InAppVideoCallModalProps> = ({
  isOpen,
  currentRole,
  currentUid,
  order,
  hasActiveOrder,
  counterpartName,
  localUserName,
  activeCallSignal,
  autoAnswerOnOpen = false,
  onAutoAnswerHandled,
  onConfirmOrderFromCall,
  onClose,
}) => {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const activeCallIdRef = useRef<string | null>(null);
  const activeSessionKeyRef = useRef<string>('');
  const remoteSignalStatusRef = useRef<'ringing' | 'connected' | 'ended'>('ringing');
  const isCallerRef = useRef<boolean>(false);
  const callModeRef = useRef<'video' | 'voice'>('video');

  const localCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const pendingRemoteCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const addedRemoteCandidateKeysRef = useRef<Set<string>>(new Set());

  const candidateFlushTimerRef = useRef<number | null>(null);
  const connectWatchdogTimerRef = useRef<number | null>(null);
  const retryDelayTimerRef = useRef<number | null>(null);
  const retryCountRef = useRef<number>(0);
  const isRetryingRef = useRef<boolean>(false);
  const phaseRef = useRef<CallUiPhase>('idle');

  const [phase, setPhase] = useState<CallUiPhase>('idle');
  const [callMode, setCallMode] = useState<'video' | 'voice'>('video');
  const [lastRequestedMode, setLastRequestedMode] = useState<'video' | 'voice'>('video');
  const [micMuted, setMicMuted] = useState(false);
  const [camMuted, setCamMuted] = useState(false);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [confirmedNote, setConfirmedNote] = useState(false);
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [debugStatus, setDebugStatus] = useState<DebugStatusText>('Menunggu lawan...');
  const [statusMessage, setStatusMessage] = useState(
    'Pilih Video Call atau Voice Call untuk menghubungi lawan bicara secara langsung (STUN + TURN).',
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [liveOrderInfo, setLiveOrderInfo] = useState<LiveOrderVcInfo | null>(null);

  const updatePhase = useCallback((next: CallUiPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const clearConnectionTimers = useCallback(() => {
    if (connectWatchdogTimerRef.current !== null) {
      window.clearTimeout(connectWatchdogTimerRef.current);
      connectWatchdogTimerRef.current = null;
    }
    if (retryDelayTimerRef.current !== null) {
      window.clearTimeout(retryDelayTimerRef.current);
      retryDelayTimerRef.current = null;
    }
  }, []);

  const cleanupPeerResources = useCallback(() => {
    clearConnectionTimers();
    if (candidateFlushTimerRef.current !== null) {
      window.clearTimeout(candidateFlushTimerRef.current);
      candidateFlushTimerRef.current = null;
    }
    if (pcRef.current) {
      try {
        pcRef.current.onicecandidate = null;
        pcRef.current.ontrack = null;
        pcRef.current.oniceconnectionstatechange = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.close();
      } catch {
        // Ignore close error
      }
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop error
        }
      });
      localStreamRef.current = null;
    }
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop error
        }
      });
      remoteStreamRef.current = null;
    }
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
    localCandidatesRef.current = [];
    pendingRemoteCandidatesRef.current = [];
    addedRemoteCandidateKeysRef.current = new Set();
    activeCallIdRef.current = null;
    activeSessionKeyRef.current = '';
    remoteSignalStatusRef.current = 'ringing';
    isCallerRef.current = false;
    isRetryingRef.current = false;
    retryCountRef.current = 0;
    setRetryAttempt(0);
    setHasRemoteVideo(false);
  }, [clearConnectionTimers]);

  // Subscribe real-time 100% live from Firestore orders/{orderId} (READ ONLY — never writes to orders/{orderId})
  useEffect(() => {
    if (!isOpen || !order?.id) {
      setLiveOrderInfo(null);
      return;
    }

    const unsubOrder = onSnapshot(
      doc(db, 'orders', order.id),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        const pickup = (d.pickupLocation || {}) as {name?: string};
        setLiveOrderInfo({
          orderId: String(d.orderId || d.id || order.id),
          driverId: String(d.driverUid || d.driverId || order.driverUid || ''),
          driverFullName: String(
            d.driverFullName ||
              d.driverName ||
              d.driverNama ||
              order.driverFullName ||
              order.driverName ||
              'Driver MUBA',
          ),
          driverPhotoUrl: String(
            d.driverPhotoUrl || order.driverPhotoUrl || '',
          ),
          customerId: String(d.customerUid || d.customerId || order.customerUid || ''),
          customerName: String(
            d.customerName ||
              d.customerNama ||
              order.customerName ||
              'Customer MUBA',
          ),
          restaurantName: String(
            pickup.name ||
              d.restaurantName ||
              order.pickupLocation?.name ||
              'Resto MUBA',
          ),
        });
      },
      () => {
        // Fallback smoothly to order prop if snapshot briefly unavailable
      },
    );

    return () => unsubOrder();
  }, [
    isOpen,
    order?.id,
    order?.driverUid,
    order?.driverFullName,
    order?.driverName,
    order?.driverPhotoUrl,
    order?.customerUid,
    order?.customerName,
    order?.pickupLocation?.name,
  ]);

  const resolvedOrderId = liveOrderInfo?.orderId || order?.id || '';
  const resolvedDriverName =
    liveOrderInfo?.driverFullName ||
    order?.driverFullName ||
    order?.driverName ||
    (currentRole === AppRole.DRIVER ? localUserName : counterpartName);
  const resolvedDriverPhoto =
    liveOrderInfo?.driverPhotoUrl || order?.driverPhotoUrl || '';
  const resolvedCustomerName =
    liveOrderInfo?.customerName ||
    order?.customerName ||
    (currentRole === AppRole.CUSTOMER ? localUserName : counterpartName);
  const resolvedRestaurantName =
    liveOrderInfo?.restaurantName || order?.pickupLocation?.name || 'Resto MUBA';
  const resolvedCounterpartName =
    currentRole === AppRole.DRIVER ? resolvedCustomerName : resolvedDriverName;
  const resolvedLocalName =
    currentRole === AppRole.DRIVER ? resolvedDriverName : resolvedCustomerName;

  const attachLocalStream = useCallback((stream: MediaStream) => {
    localStreamRef.current = stream;
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream;
    }
  }, []);

  const attachRemoteTrack = useCallback((event: RTCTrackEvent) => {
    const incomingStream = event.streams[0];
    let targetStream = remoteStreamRef.current;
    if (incomingStream) {
      targetStream = incomingStream;
    } else {
      if (!targetStream) {
        targetStream = new MediaStream();
      }
      targetStream.addTrack(event.track);
    }
    remoteStreamRef.current = targetStream;

    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = targetStream;
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = targetStream;
      void remoteAudioRef.current.play().catch(() => {});
    }
    const videoActive = targetStream
      .getVideoTracks()
      .some((t) => t.readyState === 'live');
    setHasRemoteVideo(videoActive || event.track.kind === 'video');
  }, []);

  const drainPendingRemoteCandidates = useCallback(async (pc: RTCPeerConnection) => {
    if (!pc.remoteDescription || pendingRemoteCandidatesRef.current.length === 0) {
      return;
    }
    const queue = [...pendingRemoteCandidatesRef.current];
    pendingRemoteCandidatesRef.current = [];

    for (const c of queue) {
      const key = `${c.candidate}|${c.sdpMid ?? ''}|${c.sdpMLineIndex ?? ''}`;
      if (addedRemoteCandidateKeysRef.current.has(key)) continue;
      addedRemoteCandidateKeysRef.current.add(key);
      try {
        await pc.addIceCandidate(new RTCIceCandidate(c));
      } catch {
        // Ignore incompatible single candidate while continuing others
      }
    }
  }, []);

  const queueOrAddRemoteIceCandidates = useCallback(
    async (pc: RTCPeerConnection, rawJson?: string) => {
      const candidates = parseIceCandidatesJson(rawJson);
      for (const c of candidates) {
        const key = `${c.candidate}|${c.sdpMid ?? ''}|${c.sdpMLineIndex ?? ''}`;
        if (addedRemoteCandidateKeysRef.current.has(key)) continue;

        if (!pc.remoteDescription) {
          const alreadyPending = pendingRemoteCandidatesRef.current.some(
            (p) =>
              `${p.candidate}|${p.sdpMid ?? ''}|${p.sdpMLineIndex ?? ''}` === key,
          );
          if (!alreadyPending) {
            pendingRemoteCandidatesRef.current.push(c);
          }
          continue;
        }

        addedRemoteCandidateKeysRef.current.add(key);
        try {
          await pc.addIceCandidate(new RTCIceCandidate(c));
        } catch {
          // Ignore single incompatible candidate
        }
      }
    },
    [],
  );

  const scheduleCandidateFlush = useCallback(
    (orderId: string, asCaller: boolean) => {
      if (candidateFlushTimerRef.current !== null) return;
      candidateFlushTimerRef.current = window.setTimeout(() => {
        candidateFlushTimerRef.current = null;
        const callId = activeCallIdRef.current;
        if (!callId || localCandidatesRef.current.length === 0) return;
        if (remoteSignalStatusRef.current === 'ended') return;

        if (asCaller) {
          // Existing firestore.rules permit caller candidate updates only while status == 'ringing'
          if (remoteSignalStatusRef.current !== 'ringing') return;
          void updateCallerCandidatesInFirestore(
            orderId,
            callId,
            localCandidatesRef.current,
          );
        } else {
          void updateCalleeCandidatesInFirestore(
            orderId,
            callId,
            localCandidatesRef.current,
          );
        }
      }, 250);
    },
    [],
  );

  const triggerIceRestartRetryRef = useRef<(() => void) | null>(null);

  const armConnectionTimeoutWatchdog = useCallback(() => {
    clearConnectionTimers();
    connectWatchdogTimerRef.current = window.setTimeout(() => {
      connectWatchdogTimerRef.current = null;
      const pc = pcRef.current;
      if (!pc) return;
      if (
        phaseRef.current === 'connected' ||
        pc.iceConnectionState === 'connected' ||
        pc.iceConnectionState === 'completed'
      ) {
        return;
      }

      if (retryCountRef.current >= MAX_ICE_RETRIES) {
        setDebugStatus('Jaringan tidak stabil, coba lagi');
        setErrorMessage('Jaringan tidak stabil, coba lagi');
        updatePhase('error');
        return;
      }

      setDebugStatus('Menghubungi TURN...');
      setStatusMessage(
        `Menghubungi TURN... mencoba ulang koneksi (${retryCountRef.current + 1}/${MAX_ICE_RETRIES})`,
      );

      if (isCallerRef.current && !isRetryingRef.current) {
        isRetryingRef.current = true;
        retryDelayTimerRef.current = window.setTimeout(() => {
          retryDelayTimerRef.current = null;
          triggerIceRestartRetryRef.current?.();
        }, RETRY_DELAY_MS);
      } else if (!isCallerRef.current) {
        // Callee also counts attempts and waits for caller's ICE restart offer; if still stuck after retries, surface retry button
        retryCountRef.current += 1;
        setRetryAttempt(retryCountRef.current);
        armConnectionTimeoutWatchdog();
      }
    }, CONNECTION_TIMEOUT_MS);
  }, [clearConnectionTimers, updatePhase]);

  const wirePeerEvents = useCallback(
    (pc: RTCPeerConnection, orderId: string, asCaller: boolean) => {
      pc.ontrack = (event) => {
        attachRemoteTrack(event);
      };

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        const init = event.candidate.toJSON();
        localCandidatesRef.current.push(init);
        if (activeCallIdRef.current) {
          scheduleCandidateFlush(orderId, asCaller);
        }
      };

      pc.oniceconnectionstatechange = () => {
        const iceState = pc.iceConnectionState;
        if (iceState === 'connected' || iceState === 'completed') {
          clearConnectionTimers();
          isRetryingRef.current = false;
          retryCountRef.current = 0;
          setRetryAttempt(0);
          setErrorMessage(null);
          updatePhase('connected');
          setDebugStatus('Tersambung');
          setStatusMessage('Tersambung via WebRTC (STUN/TURN)');
        } else if (iceState === 'checking') {
          if (phaseRef.current !== 'connected') {
            updatePhase('connecting');
            setDebugStatus('Menghubungi TURN...');
            setStatusMessage('Menghubungi TURN & mencocokkan jalur jaringan...');
          }
        } else if (iceState === 'failed' || iceState === 'disconnected') {
          if (phaseRef.current === 'ended' || phaseRef.current === 'idle') return;
          setDebugStatus('Menghubungi TURN...');
          if (
            isCallerRef.current &&
            !isRetryingRef.current &&
            retryCountRef.current < MAX_ICE_RETRIES
          ) {
            isRetryingRef.current = true;
            clearConnectionTimers();
            setStatusMessage(
              `Koneksi terganggu, menghubungi TURN (${retryCountRef.current + 1}/${MAX_ICE_RETRIES})...`,
            );
            retryDelayTimerRef.current = window.setTimeout(() => {
              retryDelayTimerRef.current = null;
              triggerIceRestartRetryRef.current?.();
            }, RETRY_DELAY_MS);
          } else if (
            iceState === 'failed' &&
            retryCountRef.current >= MAX_ICE_RETRIES
          ) {
            clearConnectionTimers();
            setDebugStatus('Jaringan tidak stabil, coba lagi');
            setErrorMessage('Jaringan tidak stabil, coba lagi');
            updatePhase('error');
          }
        }
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (state === 'connected') {
          clearConnectionTimers();
          isRetryingRef.current = false;
          retryCountRef.current = 0;
          setRetryAttempt(0);
          setErrorMessage(null);
          updatePhase('connected');
          setDebugStatus('Tersambung');
          setStatusMessage('Tersambung via WebRTC (STUN/TURN)');
        } else if (state === 'connecting') {
          if (phaseRef.current !== 'connected') {
            updatePhase('connecting');
            setDebugStatus('Menghubungi TURN...');
          }
        } else if (state === 'failed') {
          if (retryCountRef.current >= MAX_ICE_RETRIES) {
            clearConnectionTimers();
            setDebugStatus('Jaringan tidak stabil, coba lagi');
            setErrorMessage('Jaringan tidak stabil, coba lagi');
            updatePhase('error');
          }
        }
      };
    },
    [attachRemoteTrack, clearConnectionTimers, scheduleCandidateFlush, updatePhase],
  );

  const performCallerIceRestart = useCallback(async () => {
    const pc = pcRef.current;
    if (!pc || !order?.id || !currentUid) {
      isRetryingRef.current = false;
      return;
    }

    const nextRetry = retryCountRef.current + 1;
    if (nextRetry > MAX_ICE_RETRIES) {
      isRetryingRef.current = false;
      setDebugStatus('Jaringan tidak stabil, coba lagi');
      setErrorMessage('Jaringan tidak stabil, coba lagi');
      updatePhase('error');
      return;
    }

    retryCountRef.current = nextRetry;
    setRetryAttempt(nextRetry);
    setDebugStatus('Menghubungi TURN...');
    setStatusMessage(
      `Menghubungi TURN... restart jalur ICE (${nextRetry}/${MAX_ICE_RETRIES})`,
    );

    const calleeUid =
      currentRole === AppRole.CUSTOMER
        ? liveOrderInfo?.driverId || order.driverUid || ''
        : liveOrderInfo?.customerId || order.customerUid || '';

    if (!calleeUid || calleeUid === currentUid) {
      isRetryingRef.current = false;
      return;
    }

    try {
      localCandidatesRef.current = [];
      pendingRemoteCandidatesRef.current = [];
      addedRemoteCandidateKeysRef.current = new Set();

      if (typeof pc.restartIce === 'function') {
        pc.restartIce();
      }
      const restartOffer = await pc.createOffer({
        iceRestart: true,
        offerToReceiveAudio: true,
        offerToReceiveVideo: callModeRef.current === 'video',
      });
      await pc.setLocalDescription(restartOffer);
      await waitForTurnOrIceGathering(pc, localCandidatesRef, 2400);

      const localSdp = pc.localDescription?.sdp || restartOffer.sdp || '';
      const callerRole: 'CUSTOMER' | 'DRIVER' =
        currentRole === AppRole.DRIVER ? 'DRIVER' : 'CUSTOMER';

      const nextCallId = await createOrderCallSignalInFirestore({
        orderId: order.id,
        callerUid: currentUid,
        callerRole,
        callerName: resolvedLocalName,
        calleeUid,
        callType: callModeRef.current,
        offerSdp: localSdp,
        callerCandidates: localCandidatesRef.current,
        callSessionId: activeSessionKeyRef.current || undefined,
      });

      if (!nextCallId) {
        throw new Error('Gagal mengirim ulang sinyal TURN ke Firestore.');
      }

      activeCallIdRef.current = nextCallId;
      remoteSignalStatusRef.current = 'ringing';
      isRetryingRef.current = false;
      armConnectionTimeoutWatchdog();
    } catch {
      isRetryingRef.current = false;
      if (retryCountRef.current >= MAX_ICE_RETRIES) {
        setDebugStatus('Jaringan tidak stabil, coba lagi');
        setErrorMessage('Jaringan tidak stabil, coba lagi');
        updatePhase('error');
      } else {
        retryDelayTimerRef.current = window.setTimeout(() => {
          retryDelayTimerRef.current = null;
          triggerIceRestartRetryRef.current?.();
        }, RETRY_DELAY_MS);
      }
    }
  }, [
    armConnectionTimeoutWatchdog,
    currentRole,
    currentUid,
    liveOrderInfo?.customerId,
    liveOrderInfo?.driverId,
    order?.customerUid,
    order?.driverUid,
    order?.id,
    resolvedLocalName,
    updatePhase,
  ]);

  useEffect(() => {
    triggerIceRestartRetryRef.current = () => {
      void performCallerIceRestart();
    };
  }, [performCallerIceRestart]);

  const startOutgoingCall = useCallback(
    async (requestedMode: 'video' | 'voice') => {
      if (!order || !hasActiveOrder || !currentUid) return;

      const calleeUid =
        currentRole === AppRole.CUSTOMER
          ? liveOrderInfo?.driverId || order.driverUid || ''
          : liveOrderInfo?.customerId || order.customerUid || '';

      if (!calleeUid) {
        updatePhase('error');
        setDebugStatus('Menunggu lawan...');
        setErrorMessage(
          'Driver belum terhubung ke order ini. Tunggu driver menerima order.',
        );
        return;
      }

      if (calleeUid === currentUid) {
        updatePhase('error');
        setErrorMessage(
          'Customer dan Driver harus login menggunakan akun berbeda untuk melakukan panggilan WebRTC.',
        );
        return;
      }

      cleanupPeerResources();
      setLastRequestedMode(requestedMode);
      setErrorMessage(null);
      updatePhase('starting');
      setDebugStatus('Menunggu lawan...');
      setStatusMessage(
        requestedMode === 'video'
          ? 'Meminta izin Kamera & Mic...'
          : 'Meminta izin Mic...',
      );

      try {
        const {stream, actualMode} = await requestCameraAndMicSafe(requestedMode);
        callModeRef.current = actualMode;
        setCallMode(actualMode);
        setMicMuted(false);
        setCamMuted(actualMode === 'voice');
        attachLocalStream(stream);

        const pc = new RTCPeerConnection(VC_RTC_CONFIGURATION);
        pcRef.current = pc;
        isCallerRef.current = true;
        localCandidatesRef.current = [];
        pendingRemoteCandidatesRef.current = [];
        addedRemoteCandidateKeysRef.current = new Set();

        stream.getTracks().forEach((track) => {
          pc.addTrack(track, stream);
        });
        applyCompactCodecPreferences(pc);
        wirePeerEvents(pc, order.id, true);

        setDebugStatus('Menghubungi TURN...');
        setStatusMessage('Menyiapkan jalur STUN/TURN & offer WebRTC...');

        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: actualMode === 'video',
        });
        await pc.setLocalDescription(offer);
        await waitForTurnOrIceGathering(pc, localCandidatesRef, 2400);

        const localSdp = pc.localDescription?.sdp || offer.sdp || '';
        const callerRole: 'CUSTOMER' | 'DRIVER' =
          currentRole === AppRole.DRIVER ? 'DRIVER' : 'CUSTOMER';
        const sessionKey = `cs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        activeSessionKeyRef.current = sessionKey;

        const createdCallId = await createOrderCallSignalInFirestore({
          orderId: order.id,
          callerUid: currentUid,
          callerRole,
          callerName: resolvedLocalName,
          calleeUid,
          callType: actualMode,
          offerSdp: localSdp,
          callerCandidates: localCandidatesRef.current,
          callSessionId: sessionKey,
        });

        if (!createdCallId) {
          throw new Error(
            'Gagal menyimpan sinyal panggilan ke Firestore (periksa koneksi atau aturan akses).',
          );
        }

        activeCallIdRef.current = createdCallId;
        remoteSignalStatusRef.current = 'ringing';
        updatePhase('ringing');
        setDebugStatus('Menunggu lawan...');
        setStatusMessage(`Memanggil ${resolvedCounterpartName}...`);
      } catch (err) {
        cleanupPeerResources();
        updatePhase('error');
        const msg =
          err instanceof Error
            ? err.message
            : 'Izinkan Kamera & Mic di browser untuk VC';
        setErrorMessage(msg);
        if (msg.includes('Izinkan Kamera')) {
          setDebugStatus('Menunggu lawan...');
        } else {
          setDebugStatus('Jaringan tidak stabil, coba lagi');
        }
      }
    },
    [
      attachLocalStream,
      cleanupPeerResources,
      currentRole,
      currentUid,
      hasActiveOrder,
      liveOrderInfo?.customerId,
      liveOrderInfo?.driverId,
      order,
      resolvedCounterpartName,
      resolvedLocalName,
      updatePhase,
      wirePeerEvents,
    ],
  );

  const answerIncomingCall = useCallback(
    async (signal: OrderCallSignal, isAutoRestartOffer = false) => {
      if (!order || !hasActiveOrder || !currentUid) return;

      const canReuseActiveMedia =
        isAutoRestartOffer &&
        pcRef.current !== null &&
        localStreamRef.current !== null;

      if (!canReuseActiveMedia) {
        cleanupPeerResources();
        retryCountRef.current = 0;
        setRetryAttempt(0);
      } else {
        clearConnectionTimers();
      }

      setErrorMessage(null);
      updatePhase('connecting');
      setDebugStatus('Menghubungi TURN...');
      setStatusMessage(
        isAutoRestartOffer
          ? 'Menghubungi TURN... menyambung ulang jalur P2P'
          : signal.callType === 'video'
            ? 'Mengaktifkan Kamera & Mic untuk menjawab...'
            : 'Mengaktifkan Mic untuk menjawab Voice Call...',
      );

      try {
        let pc = pcRef.current;
        if (!canReuseActiveMedia || !pc) {
          const {stream, actualMode} = await requestCameraAndMicSafe(
            signal.callType,
          );
          callModeRef.current = actualMode;
          setLastRequestedMode(actualMode);
          setCallMode(actualMode);
          setMicMuted(false);
          setCamMuted(actualMode === 'voice');
          attachLocalStream(stream);

          pc = new RTCPeerConnection(VC_RTC_CONFIGURATION);
          pcRef.current = pc;
          stream.getTracks().forEach((track) => {
            pc!.addTrack(track, stream);
          });
          applyCompactCodecPreferences(pc);
          wirePeerEvents(pc, order.id, false);
        }

        isCallerRef.current = false;
        activeCallIdRef.current = signal.id;
        activeSessionKeyRef.current = signal.callSessionId || signal.id;
        remoteSignalStatusRef.current = 'connected';
        localCandidatesRef.current = [];
        pendingRemoteCandidatesRef.current = [];
        addedRemoteCandidateKeysRef.current = new Set();

        await pc.setRemoteDescription(
          new RTCSessionDescription({
            type: 'offer',
            sdp: signal.offerSdp,
          }),
        );
        await queueOrAddRemoteIceCandidates(pc, signal.callerCandidatesJson);
        await drainPendingRemoteCandidates(pc);

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await waitForTurnOrIceGathering(pc, localCandidatesRef, 2400);

        const localSdp = pc.localDescription?.sdp || answer.sdp || '';
        await answerOrderCallSignalInFirestore({
          orderId: order.id,
          callId: signal.id,
          answerSdp: localSdp,
          calleeCandidates: localCandidatesRef.current,
        });

        setDebugStatus('Menghubungi TURN...');
        setStatusMessage('Menghubungi TURN & menyambungkan suara/video...');
        armConnectionTimeoutWatchdog();
      } catch (err) {
        cleanupPeerResources();
        updatePhase('error');
        const msg =
          err instanceof Error
            ? err.message
            : 'Izinkan Kamera & Mic di browser untuk VC';
        setErrorMessage(msg);
        setDebugStatus('Jaringan tidak stabil, coba lagi');
      }
    },
    [
      armConnectionTimeoutWatchdog,
      attachLocalStream,
      cleanupPeerResources,
      clearConnectionTimers,
      currentUid,
      drainPendingRemoteCandidates,
      hasActiveOrder,
      order,
      queueOrAddRemoteIceCandidates,
      updatePhase,
      wirePeerEvents,
    ],
  );

  const handleEndCall = useCallback(() => {
    const targetCallId =
      activeCallIdRef.current ||
      (activeCallSignal && activeCallSignal.status !== 'ended'
        ? activeCallSignal.id
        : null);
    if (order?.id && targetCallId && currentUid) {
      void endOrderCallSignalInFirestore(order.id, targetCallId, currentUid);
    }
    cleanupPeerResources();
    updatePhase('ended');
    setDebugStatus('Panggilan Berakhir');
    setStatusMessage('Panggilan Berakhir');
    onClose();
  }, [
    activeCallSignal,
    cleanupPeerResources,
    currentUid,
    onClose,
    order?.id,
    updatePhase,
  ]);

  // Call duration timer while connected
  useEffect(() => {
    if (!isOpen || phase !== 'connected') {
      if (!isOpen) setCallSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, phase]);

  // Cleanup when modal closes or order becomes inactive
  useEffect(() => {
    if (!isOpen || !hasActiveOrder) {
      cleanupPeerResources();
      updatePhase('idle');
      setCallSeconds(0);
      setConfirmedNote(false);
      setMicMuted(false);
      setCamMuted(false);
      setErrorMessage(null);
      setDebugStatus('Menunggu lawan...');
      setStatusMessage(
        'Pilih Video Call atau Voice Call untuk menghubungi lawan bicara secara langsung (STUN + TURN).',
      );
    }
  }, [isOpen, hasActiveOrder, cleanupPeerResources, updatePhase]);

  // React to real-time Firestore WebRTC signaling updates
  useEffect(() => {
    if (!isOpen || !order || !hasActiveOrder || !activeCallSignal) return;

    const trackedId = activeCallIdRef.current;

    // 1. Incoming ringing offer OR Caller ICE-restart offer while modal is open
    if (
      activeCallSignal.status === 'ringing' &&
      activeCallSignal.calleeUid === currentUid &&
      activeCallSignal.id !== trackedId
    ) {
      const isRestartForActiveSession =
        Boolean(trackedId) &&
        Boolean(activeSessionKeyRef.current) &&
        activeCallSignal.callSessionId === activeSessionKeyRef.current &&
        (phaseRef.current === 'connecting' ||
          phaseRef.current === 'connected' ||
          phaseRef.current === 'ringing');

      setCallMode(activeCallSignal.callType);
      callModeRef.current = activeCallSignal.callType;

      if (autoAnswerOnOpen || isRestartForActiveSession) {
        if (autoAnswerOnOpen) onAutoAnswerHandled?.();
        void answerIncomingCall(activeCallSignal, isRestartForActiveSession);
      } else if (!trackedId) {
        updatePhase('incoming');
        setDebugStatus('Menunggu lawan...');
        setStatusMessage(
          `Panggilan ${
            activeCallSignal.callType === 'video' ? 'Video' : 'Suara'
          } masuk dari ${activeCallSignal.callerName}`,
        );
      }
      return;
    }

    // 2. Active call signaling updates for tracked callId
    if (!trackedId || activeCallSignal.id !== trackedId) return;

    remoteSignalStatusRef.current = activeCallSignal.status;

    if (activeCallSignal.status === 'ended') {
      cleanupPeerResources();
      updatePhase('ended');
      setDebugStatus('Panggilan Berakhir');
      setErrorMessage(null);
      setStatusMessage(
        activeCallSignal.endedByUid === currentUid
          ? 'Panggilan Berakhir'
          : `Panggilan Berakhir (${resolvedCounterpartName} menutup panggilan)`,
      );
      return;
    }

    const pc = pcRef.current;
    if (!pc) return;

    // Caller receives SDP answer + callee ICE candidates
    if (isCallerRef.current && activeCallSignal.answerSdp) {
      const needsAnswerApplied =
        !pc.currentRemoteDescription ||
        pc.signalingState === 'have-local-offer';

      if (needsAnswerApplied) {
        updatePhase('connecting');
        setDebugStatus('Menghubungi TURN...');
        setStatusMessage('Panggilan diangkat! Menghubungi TURN...');
        armConnectionTimeoutWatchdog();

        void pc
          .setRemoteDescription(
            new RTCSessionDescription({
              type: 'answer',
              sdp: activeCallSignal.answerSdp,
            }),
          )
          .then(async () => {
            await queueOrAddRemoteIceCandidates(
              pc,
              activeCallSignal.calleeCandidatesJson,
            );
            await drainPendingRemoteCandidates(pc);
          })
          .catch(() => {
            setDebugStatus('Jaringan tidak stabil, coba lagi');
            setErrorMessage('Jaringan tidak stabil, coba lagi');
          });
      } else {
        void queueOrAddRemoteIceCandidates(
          pc,
          activeCallSignal.calleeCandidatesJson,
        );
      }
    }

    // Callee receives late caller ICE candidates
    if (!isCallerRef.current && activeCallSignal.callerCandidatesJson) {
      void queueOrAddRemoteIceCandidates(
        pc,
        activeCallSignal.callerCandidatesJson,
      );
    }
  }, [
    activeCallSignal,
    answerIncomingCall,
    armConnectionTimeoutWatchdog,
    autoAnswerOnOpen,
    cleanupPeerResources,
    currentUid,
    drainPendingRemoteCandidates,
    hasActiveOrder,
    isOpen,
    onAutoAnswerHandled,
    order,
    queueOrAddRemoteIceCandidates,
    resolvedCounterpartName,
    updatePhase,
  ]);

  const handleToggleMic = () => {
    const stream = localStreamRef.current;
    const nextMuted = !micMuted;
    if (stream) {
      stream.getAudioTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
    }
    setMicMuted(nextMuted);
  };

  const handleToggleCamera = () => {
    const stream = localStreamRef.current;
    const nextMuted = !camMuted;
    if (stream) {
      stream.getVideoTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
    }
    setCamMuted(nextMuted);
  };

  if (!isOpen || !order || !hasActiveOrder) return null;

  const minutes = String(Math.floor(callSeconds / 60)).padStart(2, '0');
  const seconds = String(callSeconds % 60).padStart(2, '0');

  const isInActiveCall =
    phase === 'starting' ||
    phase === 'ringing' ||
    phase === 'connecting' ||
    phase === 'connected';

  const debugPillClass =
    debugStatus === 'Tersambung'
      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
      : debugStatus === 'Menghubungi TURN...'
        ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
        : debugStatus === 'Jaringan tidak stabil, coba lagi'
          ? 'bg-rose-500/20 text-rose-200 border-rose-400/50'
          : debugStatus === 'Panggilan Berakhir'
            ? 'bg-slate-600/40 text-slate-200 border-slate-400/40'
            : 'bg-teal-500/20 text-teal-200 border-teal-400/50';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Halaman Video & Voice Call WebRTC MUBA DELIVERY FOOD"
      className="fixed inset-0 z-50 bg-white text-slate-900 flex flex-col overflow-hidden"
    >
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {/* Top Header — Putih & Hijau Tosca */}
      <header className="px-4 sm:px-6 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={MUBA_LOGO_SRC}
            alt="Logo Resmi MUBA DELIVERY FOOD"
            className="w-10 h-10 rounded-full object-contain border border-teal-200 bg-white shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display text-sm sm:text-base font-extrabold text-slate-900 truncate">
                {callMode === 'voice' ? 'Voice Call' : 'Video Call'} · MUBA
                DELIVERY FOOD
              </h2>
              <span className="text-[11px] font-bold text-teal-700 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-md tabular-nums">
                {minutes}:{seconds}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 mt-0.5">
              <span className="inline-flex items-center gap-1 font-semibold text-teal-700">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>STUN + TURN · Order {resolvedOrderId}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate">
                Lawan bicara: <strong>{resolvedCounterpartName}</strong>
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden sm:inline-block text-xs font-bold text-teal-800 bg-teal-50 border border-teal-200 px-3 py-1.5 rounded-xl">
            {currentRole === AppRole.CUSTOMER ? 'Mode Customer' : 'Mode Driver'}
          </span>
          <button
            type="button"
            onClick={handleEndCall}
            aria-label="Tutup halaman video call"
            className="p-2.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content: WebRTC Stage + Info Live Driver & Customer */}
      <main className="flex-1 min-h-0 bg-slate-50 p-3 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 overflow-y-auto lg:overflow-hidden">
        <section className="lg:col-span-8 xl:col-span-9 relative bg-slate-900 border-2 border-teal-200 rounded-2xl overflow-hidden shadow-sm min-h-[380px] sm:min-h-[460px] lg:h-full flex flex-col items-center justify-center">
          {/* Status Debug Kecil Selalu Terlihat */}
          <div className="absolute top-3 left-3 z-30 flex flex-wrap items-center gap-2">
            <span
              className={`px-3 py-1 rounded-lg border text-[11px] font-extrabold backdrop-blur-xs ${debugPillClass}`}
            >
              Status: {debugStatus}
              {retryAttempt > 0 && phase !== 'connected'
                ? ` (${retryAttempt}/${MAX_ICE_RETRIES})`
                : ''}
            </span>
          </div>

          {/* Remote Video */}
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className={`w-full h-full object-cover ${
              phase === 'connected' && callMode === 'video' && hasRemoteVideo
                ? 'block'
                : 'hidden'
            }`}
          />

          {/* Local PiP Video */}
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            className={`absolute bottom-4 right-4 w-28 sm:w-36 h-36 sm:h-44 object-cover rounded-2xl border-2 border-teal-400 shadow-lg bg-slate-800 z-20 ${
              isInActiveCall && callMode === 'video' && !camMuted
                ? 'block'
                : 'hidden'
            }`}
          />

          {/* Overlay State */}
          {(phase !== 'connected' ||
            callMode === 'voice' ||
            !hasRemoteVideo) && (
            <div className="relative z-10 w-full max-w-md mx-auto p-6 text-center space-y-4">
              {currentRole === AppRole.CUSTOMER && resolvedDriverPhoto ? (
                <img
                  src={resolvedDriverPhoto}
                  alt={resolvedDriverName}
                  className="w-20 h-20 rounded-full mx-auto object-cover border-2 border-teal-400 shadow-md"
                />
              ) : (
                <div
                  className={`w-20 h-20 rounded-full mx-auto flex items-center justify-center border-2 ${
                    phase === 'incoming'
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 animate-pulse'
                      : phase === 'connected'
                        ? 'bg-teal-500/20 border-teal-400 text-teal-300'
                        : phase === 'error'
                          ? 'bg-rose-500/20 border-rose-400 text-rose-300'
                          : 'bg-teal-500/20 border-teal-400 text-teal-200'
                  }`}
                >
                  {phase === 'starting' ||
                  phase === 'ringing' ||
                  phase === 'connecting' ? (
                    <Loader2 className="w-9 h-9 animate-spin" />
                  ) : phase === 'incoming' ? (
                    <PhoneIncoming className="w-9 h-9" />
                  ) : phase === 'connected' ? (
                    <PhoneCall className="w-9 h-9" />
                  ) : (
                    <Video className="w-9 h-9" />
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <p className="font-display text-lg sm:text-xl font-extrabold text-white">
                  {resolvedCounterpartName}
                </p>
                <p className="text-xs sm:text-sm text-slate-200">
                  {errorMessage || statusMessage}
                </p>
              </div>

              {phase === 'error' && (
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => void startOutgoingCall(lastRequestedMode)}
                    className="min-h-[46px] px-5 py-2.5 bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs sm:text-sm rounded-xl inline-flex items-center gap-2 shadow-md transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Coba Lagi</span>
                  </button>
                </div>
              )}

              {(phase === 'idle' || phase === 'ended') && (
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => void startOutgoingCall('video')}
                    className="min-h-[46px] px-5 py-2.5 bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs sm:text-sm rounded-xl inline-flex items-center gap-2 shadow-md transition-colors cursor-pointer"
                  >
                    <Video className="w-4 h-4" />
                    <span>Mulai Video Call</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void startOutgoingCall('voice')}
                    className="min-h-[46px] px-5 py-2.5 bg-white hover:bg-teal-50 text-teal-900 font-bold text-xs sm:text-sm rounded-xl inline-flex items-center gap-2 shadow-md transition-colors cursor-pointer"
                  >
                    <Phone className="w-4 h-4 text-teal-700" />
                    <span>Mulai Voice Call</span>
                  </button>
                </div>
              )}

              {phase === 'incoming' && activeCallSignal && (
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => void answerIncomingCall(activeCallSignal)}
                    className="min-h-[46px] px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm rounded-xl inline-flex items-center gap-2 shadow-md transition-colors cursor-pointer"
                  >
                    <PhoneCall className="w-4 h-4" />
                    <span>Angkat Panggilan</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleEndCall}
                    className="min-h-[46px] px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs sm:text-sm rounded-xl inline-flex items-center gap-2 shadow-md transition-colors cursor-pointer"
                  >
                    <PhoneOff className="w-4 h-4" />
                    <span>Tolak</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Panel Samping: Data Live Driver & Customer dari Firestore */}
        <aside className="lg:col-span-4 xl:col-span-3 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-sm lg:h-full lg:overflow-y-auto">
          <div className="space-y-4">
            <div className="pb-3 border-b border-slate-100">
              <p className="text-xs font-bold text-teal-700">
                Data Live Pesanan (Firestore)
              </p>
              <h3 className="font-display text-lg font-extrabold text-slate-900 mt-0.5">
                Order {resolvedOrderId}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {resolvedLocalName} ↔ {resolvedCounterpartName}
              </p>
            </div>

            {/* Identitas Live Driver & Customer */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5 text-xs">
              <div className="flex items-center gap-2.5">
                {resolvedDriverPhoto ? (
                  <img
                    src={resolvedDriverPhoto}
                    alt={resolvedDriverName}
                    className="w-10 h-10 rounded-full object-cover border border-teal-300 shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-teal-100 text-teal-800 flex items-center justify-center shrink-0">
                    <User className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-teal-700">Driver</p>
                  <p className="font-bold text-slate-900 truncate">
                    {resolvedDriverName}
                  </p>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-200">
                <p className="text-[11px] font-bold text-slate-600">Customer</p>
                <p className="font-bold text-slate-900 truncate">
                  {resolvedCustomerName}
                </p>
              </div>
            </div>

            <div className="bg-teal-50/70 border border-teal-100 rounded-xl p-3 space-y-2 text-xs">
              <p className="font-bold text-teal-900">Daftar Menu Dipesan</p>
              <ul className="space-y-1.5 max-h-36 overflow-y-auto">
                {order.items.map((item) => (
                  <li
                    key={item.food.id}
                    className="flex justify-between gap-2 text-slate-800"
                  >
                    <span>
                      <strong className="tabular-nums">{item.quantity}x</strong>{' '}
                      {item.food.name}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2 text-xs text-slate-600 bg-slate-50 rounded-xl p-3">
              <div>
                <p className="font-bold text-slate-900">Warung / Penjemputan</p>
                <p className="text-teal-800 font-semibold">
                  {resolvedRestaurantName}
                </p>
                <p className="text-slate-500">{order.pickupLocation.address}</p>
              </div>
              <div className="pt-2 border-t border-slate-200">
                <p className="font-bold text-slate-900">Alamat Pengantaran</p>
                <p className="text-slate-800 font-semibold">
                  {order.dropoffLocation.name}
                </p>
                <p className="text-slate-500">{order.dropoffLocation.address}</p>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
            {confirmedNote ? (
              <div className="p-3 bg-teal-50 border border-teal-200 rounded-xl text-xs font-semibold text-teal-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                <span>Konfirmasi panggilan tercatat di chat pesanan!</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onConfirmOrderFromCall();
                  setConfirmedNote(true);
                }}
                className="w-full py-3 px-4 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Konfirmasi Pesanan Sesuai</span>
              </button>
            )}
          </div>
        </aside>
      </main>

      {/* Bottom Control Bar */}
      <footer className="px-4 sm:px-6 py-3.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-center gap-3 shrink-0">
        <button
          type="button"
          onClick={handleToggleMic}
          disabled={!isInActiveCall}
          className={`min-h-[44px] px-4 sm:px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            micMuted
              ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
              : 'bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-100'
          }`}
        >
          {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          <span>{micMuted ? 'Nyalakan Mic' : 'Matikan Mic'}</span>
        </button>

        <button
          type="button"
          onClick={handleToggleCamera}
          disabled={!isInActiveCall || callMode === 'voice'}
          className={`min-h-[44px] px-4 sm:px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            camMuted
              ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
              : 'bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-100'
          }`}
        >
          {camMuted ? (
            <VideoOff className="w-4 h-4" />
          ) : (
            <Video className="w-4 h-4" />
          )}
          <span>{camMuted ? 'Nyalakan Kamera' : 'Matikan Kamera'}</span>
        </button>

        <button
          type="button"
          onClick={handleEndCall}
          className="min-h-[44px] px-5 sm:px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs sm:text-sm inline-flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
        >
          <PhoneOff className="w-4 h-4" />
          <span>Tutup / Akhiri Panggilan</span>
        </button>
      </footer>
    </div>
  );
};
