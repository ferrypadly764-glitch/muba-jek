export type NotificationSoundKind =
  | 'customer_order_created'
  | 'customer_driver_accepted'
  | 'customer_order_completed'
  | 'driver_new_order'
  | 'driver_accepted'
  | 'driver_completed'
  | 'driver_go_online'
  | 'driver_go_offline'
  | 'payment_confirmed';

export function loadSoundEnabled(): boolean {
  return true;
}

export function loadVibrateEnabled(): boolean {
  return true;
}

interface ToneStep {
  freq: number;
  startSec: number;
  durationSec: number;
  harmonic?: number;
  squareMix?: number;
}

const SOUND_PROFILES: Record<NotificationSoundKind, ToneStep[]> = {
  // "TING! Order Berhasil!" - Nyaring, cerah, keras
  customer_order_created: [
    {freq: 1046.5, startSec: 0, durationSec: 0.16, harmonic: 2093},
    {freq: 1567.98, startSec: 0.13, durationSec: 0.45, harmonic: 3135.96},
  ],
  // "Driver Sudah Menerima Orderan Kamu!"
  customer_driver_accepted: [
    {freq: 880, startSec: 0, durationSec: 0.15, harmonic: 1760},
    {freq: 1174.66, startSec: 0.13, durationSec: 0.15, harmonic: 2349.32},
    {freq: 1567.98, startSec: 0.26, durationSec: 0.42, harmonic: 3135.96},
  ],
  // "Makanan Kamu Sudah Sampai!"
  customer_order_completed: [
    {freq: 783.99, startSec: 0, durationSec: 0.14, harmonic: 1567.98},
    {freq: 987.77, startSec: 0.12, durationSec: 0.14, harmonic: 1975.53},
    {freq: 1174.66, startSec: 0.24, durationSec: 0.14, harmonic: 2349.32},
    {freq: 1567.98, startSec: 0.36, durationSec: 0.48, harmonic: 3135.96},
  ],
  // "TUT TUT TUT! Order Baru!" - Keras, tegas, 3 ketukan
  driver_new_order: [
    {freq: 960, startSec: 0, durationSec: 0.22, harmonic: 1920, squareMix: 0.55},
    {freq: 960, startSec: 0.28, durationSec: 0.22, harmonic: 1920, squareMix: 0.55},
    {freq: 1280, startSec: 0.56, durationSec: 0.34, harmonic: 2560, squareMix: 0.55},
  ],
  // "Kamu Berhasil Menerima Orderan!"
  driver_accepted: [
    {freq: 987.77, startSec: 0, durationSec: 0.15, harmonic: 1975.53},
    {freq: 1318.51, startSec: 0.14, durationSec: 0.36, harmonic: 2637.02},
  ],
  // "Orderan Selesai!"
  driver_completed: [
    {freq: 880, startSec: 0, durationSec: 0.14, harmonic: 1760},
    {freq: 1318.51, startSec: 0.13, durationSec: 0.16, harmonic: 2637.02},
    {freq: 1760, startSec: 0.28, durationSec: 0.44, harmonic: 3520},
  ],
  // GO ONLINE Driver: Bunyi "TING!" nyaring panjang & keras
  driver_go_online: [
    {freq: 1318.51, startSec: 0, durationSec: 0.14, harmonic: 2637.02, squareMix: 0.2},
    {freq: 1760.0, startSec: 0.12, durationSec: 0.85, harmonic: 3520.0, squareMix: 0.18},
  ],
  // GO OFFLINE Driver: Nada rendah menurun, jelas berbeda dari GO ONLINE
  driver_go_offline: [
    {freq: 659.25, startSec: 0, durationSec: 0.22, harmonic: 1318.51, squareMix: 0.4},
    {freq: 440.0, startSec: 0.24, durationSec: 0.55, harmonic: 880.0, squareMix: 0.45},
  ],
  // Tahap 5 Pembayaran Berhasil: Dering lonceng ganda nyaring untuk Customer & Driver
  payment_confirmed: [
    {freq: 1046.5, startSec: 0, durationSec: 0.14, harmonic: 2093.0, squareMix: 0.25},
    {freq: 1318.51, startSec: 0.12, durationSec: 0.14, harmonic: 2637.02, squareMix: 0.25},
    {freq: 1567.98, startSec: 0.24, durationSec: 0.18, harmonic: 3135.96, squareMix: 0.25},
    {freq: 2093.0, startSec: 0.4, durationSec: 0.55, harmonic: 4186.01, squareMix: 0.2},
  ],
};

const cachedWavDataUrls: Partial<Record<NotificationSoundKind, string>> = {};
let sharedAudioContext: AudioContext | null = null;
let activeAudioEl: HTMLAudioElement | null = null;

function writeAsciiString(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

/**
 * Menghasilkan file audio WAV PCM 16-bit bawaan bervolume maksimal (0.96 peak)
 * agar tetap keras di speaker HP tanpa bergantung URL eksternal.
 */
function buildLoudWavDataUrl(kind: NotificationSoundKind): string {
  const existing = cachedWavDataUrls[kind];
  if (existing) return existing;

  const steps = SOUND_PROFILES[kind];
  const sampleRate = 22050;
  const totalSec = Math.max(
    ...steps.map((s) => s.startSec + s.durationSec),
  ) + 0.05;
  const numSamples = Math.ceil(totalSec * sampleRate);
  const dataByteLength = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  writeAsciiString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAsciiString(view, 8, 'WAVE');
  writeAsciiString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAsciiString(view, 36, 'data');
  view.setUint32(40, dataByteLength, true);

  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    let mixed = 0;

    for (const step of steps) {
      if (t >= step.startSec && t <= step.startSec + step.durationSec) {
        const localT = t - step.startSec;
        const attack = Math.min(1, localT / 0.008);
        const release = Math.max(
          0,
          1 - Math.max(0, localT - (step.durationSec - 0.08)) / 0.08,
        );
        const env = attack * release;

        const baseSine = Math.sin(2 * Math.PI * step.freq * localT);
        const harmonicSine = step.harmonic
          ? Math.sin(2 * Math.PI * step.harmonic * localT) * 0.42
          : 0;
        const squareTone = step.squareMix
          ? Math.sign(baseSine) * step.squareMix
          : 0;

        mixed += (baseSine * 0.78 + harmonicSine + squareTone) * env;
      }
    }

    // Soft limiter untuk menjaga suara tetap keras dan tidak pecah
    const clamped = Math.max(-0.96, Math.min(0.96, mixed * 0.92));
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  const url = `data:audio/wav;base64,${window.btoa(binary)}`;
  cachedWavDataUrls[kind] = url;
  return url;
}

function getOrCreateAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext?: typeof AudioContext})
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioContext) {
      sharedAudioContext = new AudioCtx();
    }
    if (sharedAudioContext.state === 'suspended') {
      void sharedAudioContext.resume();
    }
    return sharedAudioContext;
  } catch {
    return null;
  }
}

function playViaWebAudio(kind: NotificationSoundKind): void {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return;

  try {
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-12, ctx.currentTime);
    compressor.knee.setValueAtTime(10, ctx.currentTime);
    compressor.ratio.setValueAtTime(6, ctx.currentTime);
    compressor.connect(ctx.destination);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(1.0, ctx.currentTime);
    masterGain.connect(compressor);

    const steps = SOUND_PROFILES[kind];
    const now = ctx.currentTime;

    for (const step of steps) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = step.squareMix ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(step.freq, now + step.startSec);

      gain.gain.setValueAtTime(0.001, now + step.startSec);
      gain.gain.exponentialRampToValueAtTime(1.0, now + step.startSec + 0.015);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        now + step.startSec + step.durationSec,
      );

      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now + step.startSec);
      osc.stop(now + step.startSec + step.durationSec + 0.02);
    }
  } catch {
    // Ignore audio context restriction errors cleanly
  }
}

/**
 * Fungsi siap pakai untuk Firebase Cloud Messaging (FCM) & notifikasi lokal:
 * Memutar file suara notif bawaan dengan volume maksimal (1.0).
 */
export function playNotificationSound(
  kind: NotificationSoundKind = 'customer_order_created',
  enabled: boolean = loadSoundEnabled(),
): void {
  if (!enabled || typeof window === 'undefined') return;

  try {
    const wavUrl = buildLoudWavDataUrl(kind);
    if (activeAudioEl) {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    }
    const audio = new Audio(wavUrl);
    audio.volume = 1.0;
    activeAudioEl = audio;
    void audio.play().catch(() => {
      // Fallback bila autoplay dibatasi browser sebelum interaksi
      playViaWebAudio(kind);
    });
  } catch {
    playViaWebAudio(kind);
  }
}

export function stopNotificationSound(): void {
  try {
    if (activeAudioEl) {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    }
  } catch {
    // Ignore stop errors
  }
}

/**
 * Fungsi siap pakai untuk FCM & notifikasi lokal:
 * Menggetarkan HP sesuai pola (ms).
 */
export function vibrate(
  pattern: number | number[] = [250, 120, 250],
  enabled: boolean = loadVibrateEnabled(),
): boolean {
  if (!enabled || typeof navigator === 'undefined') return false;
  try {
    if (typeof navigator.vibrate === 'function') {
      return navigator.vibrate(pattern);
    }
    return false;
  } catch {
    return false;
  }
}

export function stopVibration(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(0);
    }
  } catch {
    // Ignore
  }
}

/**
 * Meminta izin Notifikasi browser/HP & mengaktifkan izin audio/getar saat pertama dibuka.
 */
export async function requestAlertPermissions(): Promise<
  NotificationPermission | 'unsupported'
> {
  getOrCreateAudioContext();
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(40);
    }
  } catch {
    // Ignore
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    if (Notification.permission === 'default') {
      return await Notification.requestPermission();
    }
    return Notification.permission;
  } catch {
    return Notification.permission;
  }
}

export function showSystemBrowserNotification(
  title: string,
  body: string,
): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  try {
    if (Notification.permission === 'granted') {
      new Notification(title, {body});
    }
  } catch {
    // Ignore in restricted webviews/iframes
  }
}
