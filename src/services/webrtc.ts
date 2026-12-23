export const VC_RTC_CONFIGURATION: RTCConfiguration = {
  iceTransportPolicy: 'all',
  iceCandidatePoolSize: 10,
  bundlePolicy: 'max-bundle',
  rtcpMuxPolicy: 'require',
  iceServers: [
    {urls: 'stun:stun.l.google.com:19302'},
    {urls: 'stun:stun1.l.google.com:19302'},
    {
      urls: 'turn:openrelay.metered.ca:80',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: 'turn:openrelay.metered.ca:80?transport=tcp',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: 'turn:openrelay.metered.ca:443',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: 'turn:openrelay.metered.ca:443?transport=tcp',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
  ],
};

function candidatePriorityRank(candidateStr: string): number {
  const lower = candidateStr.toLowerCase();
  if (lower.includes(' typ relay')) return 0; // TURN relay first for WiFi <-> Cellular NAT
  if (lower.includes(' typ srflx')) return 1; // STUN reflexive second
  if (lower.includes(' typ prflx')) return 2;
  return 3; // Host / mDNS last
}

export function parseIceCandidatesJson(raw?: string): RTCIceCandidateInit[] {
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

export function prioritizeAndSerializeCandidates(
  candidates: RTCIceCandidateInit[],
  maxChars = 4900,
): string {
  const seen = new Set<string>();
  const deduped: RTCIceCandidateInit[] = [];

  for (const c of candidates) {
    if (!c || typeof c.candidate !== 'string' || !c.candidate.trim()) continue;
    const key = `${c.candidate}|${c.sdpMid ?? ''}|${c.sdpMLineIndex ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push({
      candidate: c.candidate,
      sdpMid: c.sdpMid ?? null,
      sdpMLineIndex: c.sdpMLineIndex ?? null,
    });
  }

  deduped.sort(
    (a, b) =>
      candidatePriorityRank(a.candidate || '') -
      candidatePriorityRank(b.candidate || ''),
  );

  // Keep full candidate strings intact (never truncate candidate/sdpMid/sdpMLineIndex);
  // if needed for Firestore rule ceiling, drop lowest-priority host candidates from the tail.
  while (deduped.length > 0) {
    const json = JSON.stringify(deduped);
    if (json.length <= maxChars) return json;
    deduped.pop();
  }
  return '[]';
}

export function applyCompactCodecPreferences(pc: RTCPeerConnection): void {
  try {
    if (
      typeof RTCRtpReceiver === 'undefined' ||
      typeof RTCRtpReceiver.getCapabilities !== 'function'
    ) {
      return;
    }
    const videoCaps = RTCRtpReceiver.getCapabilities('video');
    const audioCaps = RTCRtpReceiver.getCapabilities('audio');

    pc.getTransceivers().forEach((transceiver) => {
      if (typeof transceiver.setCodecPreferences !== 'function') return;
      const kind = transceiver.sender.track?.kind || transceiver.receiver.track?.kind;
      if (kind === 'video' && videoCaps?.codecs) {
        const preferred = videoCaps.codecs.filter((c) => {
          const mime = c.mimeType.toLowerCase();
          return (
            mime === 'video/vp8' ||
            mime === 'video/h264' ||
            mime === 'video/rtx'
          );
        });
        if (preferred.length > 0) {
          try {
            transceiver.setCodecPreferences(preferred);
          } catch {
            // Ignore browser-specific codec preference rejection
          }
        }
      } else if (kind === 'audio' && audioCaps?.codecs) {
        const preferred = audioCaps.codecs.filter((c) => {
          const mime = c.mimeType.toLowerCase();
          return mime === 'audio/opus' || mime === 'audio/telephone-event';
        });
        if (preferred.length > 0) {
          try {
            transceiver.setCodecPreferences(preferred);
          } catch {
            // Ignore browser-specific codec preference rejection
          }
        }
      }
    });
  } catch {
    // Ignore capability lookup errors
  }
}

function prunePayloadTypesFromMediaSection(
  sectionLines: string[],
  keepCodecNames: string[],
): string[] {
  const mLine = sectionLines[0] || '';
  const mMatch = mLine.match(/^m=(audio|video)\s+\S+\s+\S+\s+(.+)$/);
  if (!mMatch) return sectionLines;

  const allPts = mMatch[2].trim().split(/\s+/);
  const rtpmapByPt = new Map<string, string>();
  const aptParentByPt = new Map<string, string>();

  for (const line of sectionLines) {
    const rtpMatch = line.match(/^a=rtpmap:(\d+)\s+([^/\s]+)/i);
    if (rtpMatch) {
      rtpmapByPt.set(rtpMatch[1], rtpMatch[2].toLowerCase());
    }
    const fmtpMatch = line.match(/^a=fmtp:(\d+)\s+.*apt=(\d+)/i);
    if (fmtpMatch) {
      aptParentByPt.set(fmtpMatch[1], fmtpMatch[2]);
    }
  }

  const keepPts = new Set<string>();
  for (const pt of allPts) {
    const codec = rtpmapByPt.get(pt) || '';
    if (keepCodecNames.includes(codec)) {
      keepPts.add(pt);
    }
  }
  // Keep RTX payload types paired with kept codecs
  for (const [rtxPt, parentPt] of aptParentByPt.entries()) {
    if (keepPts.has(parentPt)) {
      keepPts.add(rtxPt);
    }
  }

  if (keepPts.size === 0) return sectionLines;

  const survivingPts = allPts.filter((pt) => keepPts.has(pt));
  const prefix = mLine.slice(0, mLine.indexOf(mMatch[2]));
  const updatedMLine = `${prefix}${survivingPts.join(' ')}`;

  const result: string[] = [updatedMLine];
  for (let i = 1; i < sectionLines.length; i += 1) {
    const line = sectionLines[i];
    const ptAttr = line.match(/^a=(?:rtpmap|fmtp|rtcp-fb):(\d+)(?:\s|$)/);
    if (ptAttr && !keepPts.has(ptAttr[1])) {
      continue;
    }
    result.push(line);
  }
  return result;
}

export function sanitizeSdpForFirestore(sdp: string, maxChars = 4900): string {
  const normalized = sdp.trim();
  if (!normalized || normalized.length <= maxChars) return sdp;

  // Step 1: Strip optional RTP header extensions (a=extmap) while preserving all ICE, DTLS, SSRC, BUNDLE, msid lines
  const lines = sdp.split(/\r?\n/);
  const noExtmap = lines.filter((line) => !line.startsWith('a=extmap:'));
  let candidate = noExtmap.join('\r\n');
  if (candidate.length <= maxChars) return candidate;

  // Step 2: Prune redundant video/audio payload types cleanly per m= section so SDP remains 100% RFC-valid
  const sections: string[][] = [];
  let current: string[] = [];
  for (const line of noExtmap) {
    if (line.startsWith('m=') && current.length > 0) {
      sections.push(current);
      current = [line];
    } else {
      current.push(line);
    }
  }
  if (current.length > 0) sections.push(current);

  const prunedSections = sections.map((sec) => {
    const head = sec[0] || '';
    if (head.startsWith('m=video ')) {
      return prunePayloadTypesFromMediaSection(sec, ['vp8', 'h264']);
    }
    if (head.startsWith('m=audio ')) {
      return prunePayloadTypesFromMediaSection(sec, ['opus', 'telephone-event']);
    }
    return sec;
  });

  candidate = prunedSections.flat().join('\r\n');
  if (candidate.length <= maxChars) return candidate;

  // Step 3: Trim redundant rtcp-fb lines (keep nack/pli/fir/goog-remb minimal) without ever breaking SDP syntax mid-line
  const finalLines = candidate.split(/\r?\n/).filter((line) => {
    if (!line.startsWith('a=rtcp-fb:')) return true;
    return line.includes(' nack') || line.includes(' ccm fir');
  });
  return finalLines.join('\r\n');
}

export async function waitForTurnOrIceGathering(
  pc: RTCPeerConnection,
  collectedCandidatesRef: {current: RTCIceCandidateInit[]},
  maxWaitMs = 2400,
): Promise<void> {
  if (pc.iceGatheringState === 'complete') return;

  await new Promise<void>((resolve) => {
    let settled = false;
    let graceTimer: number | null = null;

    const cleanup = () => {
      pc.removeEventListener('icegatheringstatechange', onGatherState);
      pc.removeEventListener('icecandidate', onCandidate);
      if (graceTimer !== null) window.clearTimeout(graceTimer);
      window.clearTimeout(maxTimer);
    };

    const finish = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };

    const hasRelayCandidate = () =>
      collectedCandidatesRef.current.some((c) =>
        (c.candidate || '').toLowerCase().includes(' typ relay'),
      );

    const onCandidate = (event: RTCPeerConnectionIceEvent) => {
      if (!event.candidate) {
        finish();
        return;
      }
      if (graceTimer === null && hasRelayCandidate()) {
        graceTimer = window.setTimeout(finish, 550);
      }
    };

    const onGatherState = () => {
      if (pc.iceGatheringState === 'complete') {
        finish();
      }
    };

    const maxTimer = window.setTimeout(finish, maxWaitMs);
    pc.addEventListener('icegatheringstatechange', onGatherState);
    pc.addEventListener('icecandidate', onCandidate);

    if (hasRelayCandidate() && graceTimer === null) {
      graceTimer = window.setTimeout(finish, 550);
    }
  });
}

export function isMediaPermissionDeniedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as {name?: string; message?: string};
  const name = (e.name || '').toLowerCase();
  const msg = (e.message || '').toLowerCase();
  return (
    name === 'notallowederror' ||
    name === 'permissiondeniederror' ||
    name === 'securityerror' ||
    msg.includes('permission denied') ||
    msg.includes('not allowed')
  );
}

export async function requestCameraAndMicSafe(
  requestedMode: 'video' | 'voice',
): Promise<{stream: MediaStream; actualMode: 'video' | 'voice'}> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error(
      'Browser atau perangkat Anda tidak mendukung akses Kamera & Mic untuk VC.',
    );
  }

  if (requestedMode === 'voice') {
    try {
      const audioStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      return {stream: audioStream, actualMode: 'voice'};
    } catch (err) {
      if (isMediaPermissionDeniedError(err)) {
        throw new Error('Izinkan Kamera & Mic di browser untuk VC');
      }
      throw err;
    }
  }

  try {
    const avStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: {
        facingMode: 'user',
        width: {ideal: 640, max: 1280},
        height: {ideal: 480, max: 720},
        frameRate: {ideal: 24, max: 30},
      },
    });
    return {stream: avStream, actualMode: 'video'};
  } catch (err) {
    if (isMediaPermissionDeniedError(err)) {
      throw new Error('Izinkan Kamera & Mic di browser untuk VC');
    }
    try {
      const fallbackAudio = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: false,
      });
      return {stream: fallbackAudio, actualMode: 'voice'};
    } catch (fallbackErr) {
      if (isMediaPermissionDeniedError(fallbackErr)) {
        throw new Error('Izinkan Kamera & Mic di browser untuk VC');
      }
      throw fallbackErr;
    }
  }
}
