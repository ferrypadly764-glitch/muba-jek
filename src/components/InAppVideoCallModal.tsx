import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  ShieldCheck,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import {
  answerOrderCallSignalInFirestore,
  createOrderCallSignalInFirestore,
  endOrderCallSignalInFirestore,
  updateCalleeCandidatesInFirestore,
  updateCallerCandidatesInFirestore,
} from '../services/firebaseService';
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

const RTC_CONFIGURATION: RTCConfiguration = {
  iceServers: [
    {urls: 'stun:stun.l.google.com:19302'},
    {urls: 'stun:stun1.l.google.com:19302'},
  ],
};

function parseIceCandidatesJson(raw?: string): RTCIceCandidateInit[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RTCIceCandidateInit =>
        Boolean(item) && typeof item.candidate === 'string',
    );
  } catch {
    return [];
  }
}

async function waitForIceGatheringBrief(
  pc: RTCPeerConnection,
  timeoutMs = 1600,
): Promise<void> {
  if (pc.iceGatheringState === 'complete') return;
  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      pc.removeEventListener('icegatheringstatechange', onStateChange);
      window.clearTimeout(timer);
      resolve();
    };
    const onStateChange = () => {
      if (pc.iceGatheringState === 'complete') {
        finish();
      }
    };
    const timer = window.setTimeout(finish, timeoutMs);
    pc.addEventListener('icegatheringstatechange', onStateChange);
  });
}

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
  const isCallerRef = useRef<boolean>(false);
  const localCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const addedRemoteCandidatesRef = useRef<Set<string>>(new Set());
  const candidateFlushTimerRef = useRef<number | null>(null);
  const phaseRef = useRef<CallUiPhase>('idle');

  const [phase, setPhase] = useState<CallUiPhase>('idle');
  const [callMode, setCallMode] = useState<'video' | 'voice'>('video');
  const [micMuted, setMicMuted] = useState(false);
  const [camMuted, setCamMuted] = useState(false);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [confirmedNote, setConfirmedNote] = useState(false);
  const [statusMessage, setStatusMessage] = useState(
    'Pilih Video Call atau Voice Call untuk menghubungi lawan bicara secara langsung (P2P).',
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const updatePhase = useCallback((next: CallUiPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const cleanupPeerResources = useCallback(() => {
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
    addedRemoteCandidatesRef.current = new Set();
    activeCallIdRef.current = null;
    isCallerRef.current = false;
    setHasRemoteVideo(false);
  }, []);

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

  const addRemoteIceCandidates = useCallback(
    async (pc: RTCPeerConnection, rawJson?: string) => {
      const candidates = parseIceCandidatesJson(rawJson);
      for (const c of candidates) {
        const key = `${c.candidate}|${c.sdpMid ?? ''}|${c.sdpMLineIndex ?? ''}`;
        if (addedRemoteCandidatesRef.current.has(key)) continue;
        addedRemoteCandidatesRef.current.add(key);
        try {
          await pc.addIceCandidate(new RTCIceCandidate(c));
        } catch {
          // Ignore incompatible candidate
        }
      }
    },
    [],
  );

  const scheduleLateCandidateFlush = useCallback(
    (orderId: string, callId: string, asCaller: boolean) => {
      if (candidateFlushTimerRef.current !== null) return;
      candidateFlushTimerRef.current = window.setTimeout(() => {
        candidateFlushTimerRef.current = null;
        const pc = pcRef.current;
        if (!pc || pc.iceConnectionState === 'connected') return;
        if (localCandidatesRef.current.length === 0) return;
        if (asCaller) {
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
      }, 1100);
    },
    [],
  );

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
          scheduleLateCandidateFlush(
            orderId,
            activeCallIdRef.current,
            asCaller,
          );
        }
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (state === 'connected') {
          updatePhase('connected');
          setStatusMessage('Terhubung langsung (WebRTC Peer-to-Peer)');
        } else if (state === 'connecting') {
          if (phaseRef.current !== 'connected') {
            updatePhase('connecting');
            setStatusMessage('Menyambungkan jalur Peer-to-Peer...');
          }
        } else if (state === 'failed') {
          setErrorMessage(
            'Koneksi P2P gagal menembus jaringan. Coba tutup dan mulai ulang panggilan.',
          );
        }
      };

      pc.oniceconnectionstatechange = () => {
        if (
          pc.iceConnectionState === 'connected' ||
          pc.iceConnectionState === 'completed'
        ) {
          updatePhase('connected');
          setStatusMessage('Terhubung langsung (WebRTC Peer-to-Peer)');
        }
      };
    },
    [attachRemoteTrack, scheduleLateCandidateFlush, updatePhase],
  );

  const requestUserMediaSafe = useCallback(
    async (
      requestedMode: 'video' | 'voice',
    ): Promise<{stream: MediaStream; actualMode: 'video' | 'voice'}> => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error(
          'Browser atau perangkat Anda tidak mendukung akses mikrofon/kamera WebRTC.',
        );
      }
      if (requestedMode === 'voice') {
        const audioStream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: false,
        });
        return {stream: audioStream, actualMode: 'voice'};
      }
      try {
        const avStream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: {facingMode: 'user'},
        });
        return {stream: avStream, actualMode: 'video'};
      } catch {
        const fallbackAudio = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: false,
        });
        return {stream: fallbackAudio, actualMode: 'voice'};
      }
    },
    [],
  );

  const startOutgoingCall = useCallback(
    async (requestedMode: 'video' | 'voice') => {
      if (!order || !hasActiveOrder || !currentUid) return;

      const calleeUid =
        currentRole === AppRole.CUSTOMER
          ? order.driverUid || ''
          : order.customerUid || '';

      if (!calleeUid) {
        updatePhase('error');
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
      setErrorMessage(null);
      updatePhase('starting');
      setStatusMessage(
        requestedMode === 'video'
          ? 'Meminta izin kamera & mikrofon...'
          : 'Meminta izin mikrofon...',
      );

      try {
        const {stream, actualMode} = await requestUserMediaSafe(requestedMode);
        setCallMode(actualMode);
        setMicMuted(false);
        setCamMuted(actualMode === 'voice');
        attachLocalStream(stream);

        const pc = new RTCPeerConnection(RTC_CONFIGURATION);
        pcRef.current = pc;
        isCallerRef.current = true;
        localCandidatesRef.current = [];
        addedRemoteCandidatesRef.current = new Set();

        stream.getTracks().forEach((track) => {
          pc.addTrack(track, stream);
        });
        wirePeerEvents(pc, order.id, true);

        setStatusMessage('Membuat sinyal WebRTC offer...');
        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: actualMode === 'video',
        });
        await pc.setLocalDescription(offer);
        await waitForIceGatheringBrief(pc, 1600);

        const localSdp = pc.localDescription?.sdp || offer.sdp || '';
        const callerRole: 'CUSTOMER' | 'DRIVER' =
          currentRole === AppRole.DRIVER ? 'DRIVER' : 'CUSTOMER';

        const createdCallId = await createOrderCallSignalInFirestore({
          orderId: order.id,
          callerUid: currentUid,
          callerRole,
          callerName: localUserName,
          calleeUid,
          callType: actualMode,
          offerSdp: localSdp,
          callerCandidates: localCandidatesRef.current,
        });

        if (!createdCallId) {
          throw new Error(
            'Gagal menyimpan sinyal panggilan ke Firestore (periksa koneksi atau kuota).',
          );
        }

        activeCallIdRef.current = createdCallId;
        updatePhase('ringing');
        setStatusMessage(`Memanggil ${counterpartName}... menunggu jawaban`);
      } catch (err) {
        cleanupPeerResources();
        updatePhase('error');
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Gagal mengakses kamera/mikrofon atau membuat panggilan.',
        );
      }
    },
    [
      attachLocalStream,
      cleanupPeerResources,
      counterpartName,
      currentRole,
      currentUid,
      hasActiveOrder,
      localUserName,
      order,
      requestUserMediaSafe,
      updatePhase,
      wirePeerEvents,
    ],
  );

  const answerIncomingCall = useCallback(
    async (signal: OrderCallSignal) => {
      if (!order || !hasActiveOrder || !currentUid) return;
      cleanupPeerResources();
      setErrorMessage(null);
      updatePhase('connecting');
      setStatusMessage(
        signal.callType === 'video'
          ? 'Mengaktifkan kamera & mikrofon untuk menjawab...'
          : 'Mengaktifkan mikrofon untuk menjawab Voice Call...',
      );

      try {
        const {stream, actualMode} = await requestUserMediaSafe(
          signal.callType,
        );
        setCallMode(actualMode);
        setMicMuted(false);
        setCamMuted(actualMode === 'voice');
        attachLocalStream(stream);

        const pc = new RTCPeerConnection(RTC_CONFIGURATION);
        pcRef.current = pc;
        isCallerRef.current = false;
        activeCallIdRef.current = signal.id;
        localCandidatesRef.current = [];
        addedRemoteCandidatesRef.current = new Set();

        stream.getTracks().forEach((track) => {
          pc.addTrack(track, stream);
        });
        wirePeerEvents(pc, order.id, false);

        await pc.setRemoteDescription(
          new RTCSessionDescription({
            type: 'offer',
            sdp: signal.offerSdp,
          }),
        );
        await addRemoteIceCandidates(pc, signal.callerCandidatesJson);

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await waitForIceGatheringBrief(pc, 1600);

        const localSdp = pc.localDescription?.sdp || answer.sdp || '';
        await answerOrderCallSignalInFirestore({
          orderId: order.id,
          callId: signal.id,
          answerSdp: localSdp,
          calleeCandidates: localCandidatesRef.current,
        });

        setStatusMessage('Menyambungkan suara & video P2P...');
      } catch (err) {
        cleanupPeerResources();
        updatePhase('error');
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Gagal menjawab panggilan WebRTC.',
        );
      }
    },
    [
      addRemoteIceCandidates,
      attachLocalStream,
      cleanupPeerResources,
      currentUid,
      hasActiveOrder,
      order,
      requestUserMediaSafe,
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
    updatePhase('idle');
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
      setStatusMessage(
        'Pilih Video Call atau Voice Call untuk menghubungi lawan bicara secara langsung (P2P).',
      );
    }
  }, [isOpen, hasActiveOrder, cleanupPeerResources, updatePhase]);

  // React to incoming Firestore WebRTC signaling updates
  useEffect(() => {
    if (!isOpen || !order || !hasActiveOrder || !activeCallSignal) return;

    const trackedId = activeCallIdRef.current;

    // 1. Incoming ringing call from counterpart while modal is idle
    if (
      activeCallSignal.status === 'ringing' &&
      activeCallSignal.calleeUid === currentUid &&
      !trackedId
    ) {
      setCallMode(activeCallSignal.callType);
      if (autoAnswerOnOpen) {
        onAutoAnswerHandled?.();
        void answerIncomingCall(activeCallSignal);
      } else {
        updatePhase('incoming');
        setStatusMessage(
          `Panggilan ${
            activeCallSignal.callType === 'video' ? 'Video' : 'Suara'
          } masuk dari ${activeCallSignal.callerName}`,
        );
      }
      return;
    }

    // 2. Active call signaling updates for our tracked callId
    if (!trackedId || activeCallSignal.id !== trackedId) return;

    if (activeCallSignal.status === 'ended') {
      cleanupPeerResources();
      updatePhase('ended');
      setStatusMessage(
        activeCallSignal.endedByUid === currentUid
          ? 'Panggilan diakhiri.'
          : `${counterpartName} mengakhiri panggilan.`,
      );
      return;
    }

    const pc = pcRef.current;
    if (!pc) return;

    // Caller receives SDP answer + callee ICE candidates
    if (isCallerRef.current && activeCallSignal.answerSdp) {
      if (!pc.currentRemoteDescription) {
        updatePhase('connecting');
        setStatusMessage('Panggilan dijawab! Menyambungkan P2P...');
        void pc
          .setRemoteDescription(
            new RTCSessionDescription({
              type: 'answer',
              sdp: activeCallSignal.answerSdp,
            }),
          )
          .then(() =>
            addRemoteIceCandidates(pc, activeCallSignal.calleeCandidatesJson),
          )
          .catch(() => {});
      } else {
        void addRemoteIceCandidates(pc, activeCallSignal.calleeCandidatesJson);
      }
    }

    // Callee receives late caller ICE candidates
    if (!isCallerRef.current && activeCallSignal.callerCandidatesJson) {
      void addRemoteIceCandidates(pc, activeCallSignal.callerCandidatesJson);
    }
  }, [
    activeCallSignal,
    addRemoteIceCandidates,
    answerIncomingCall,
    autoAnswerOnOpen,
    cleanupPeerResources,
    counterpartName,
    currentUid,
    hasActiveOrder,
    isOpen,
    onAutoAnswerHandled,
    order,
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Halaman Video & Voice Call WebRTC MUBA DELIVERY FOOD"
      className="fixed inset-0 z-50 bg-white text-slate-900 flex flex-col overflow-hidden"
    >
      {/* Hidden audio element ensures Voice Call & Video Call remote audio always plays */}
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
                <span>WebRTC P2P · Order {order.id}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate">
                Lawan bicara: <strong>{counterpartName}</strong>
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

      {/* Main Content: WebRTC Video/Voice Stage + Ringkasan Pesanan Aktif */}
      <main className="flex-1 min-h-0 bg-slate-50 p-3 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 overflow-y-auto lg:overflow-hidden">
        {/* Stage WebRTC P2P */}
        <section className="lg:col-span-8 xl:col-span-9 relative bg-slate-900 border-2 border-teal-200 rounded-2xl overflow-hidden shadow-sm min-h-[380px] sm:min-h-[460px] lg:h-full flex flex-col items-center justify-center">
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

          {/* Overlay State (Idle / Incoming / Ringing / Voice Mode / Ended / Error) */}
          {(phase !== 'connected' ||
            callMode === 'voice' ||
            !hasRemoteVideo) && (
            <div className="relative z-10 w-full max-w-md mx-auto p-6 text-center space-y-4">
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

              <div className="space-y-1.5">
                <p className="font-display text-lg sm:text-xl font-extrabold text-white">
                  {counterpartName}
                </p>
                <p className="text-xs sm:text-sm text-slate-200">
                  {errorMessage || statusMessage}
                </p>
              </div>

              {(phase === 'idle' || phase === 'ended' || phase === 'error') && (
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

        {/* Panel Samping Putih & Hijau Tosca: Konfirmasi Pesanan Aktif */}
        <aside className="lg:col-span-4 xl:col-span-3 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-sm lg:h-full lg:overflow-y-auto">
          <div className="space-y-4">
            <div className="pb-3 border-b border-slate-100">
              <p className="text-xs font-bold text-teal-700">
                Konfirmasi Pesanan Aktif
              </p>
              <h3 className="font-display text-lg font-extrabold text-slate-900 mt-0.5">
                Order {order.id}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Panggilan peer-to-peer terenkripsi langsung antara{' '}
                {localUserName} &amp; {counterpartName}.
              </p>
            </div>

            <div className="bg-teal-50/70 border border-teal-100 rounded-xl p-3 space-y-2 text-xs">
              <p className="font-bold text-teal-900">Daftar Menu Dipesan</p>
              <ul className="space-y-1.5 max-h-40 overflow-y-auto">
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
                  {order.pickupLocation.name}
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

      {/* Bottom Control Bar — Putih & Hijau Tosca */}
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
          {micMuted ? (
            <MicOff className="w-4 h-4" />
          ) : (
            <Mic className="w-4 h-4" />
          )}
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
