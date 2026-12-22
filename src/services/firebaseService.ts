import {
  createUserWithEmailAndPassword,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DRIVER_DB,
  driverCollectionRef,
  driverDocRef,
  driverProofDocRef,
  driverProofsRef,
  ensureDriverDbAuth,
  isDriverDbPermissionDenied,
} from './driverStore';
import {AMOEBA_OFFICIAL_INFO} from '../data/digitalMenuBookData';
import {INFINITY_OFFICIAL_INFO} from '../data/infinityMenuData';
import {
  VERIFIED_AMOEBA_MENU_ITEMS,
  VERIFIED_AMOEBA_WARUNG,
  VERIFIED_INFINITY_MENU_ITEMS,
  VERIFIED_INFINITY_WARUNG,
} from '../data/menuData';
import {
  auth,
  db,
  handleFirestoreError,
  isFirestoreQuotaError,
  isFirestoreWriteQuotaTripped,
  OperationType,
  photoAuth,
  photoDb,
} from '../firebase';

export const MERCHANT_AMOEBA_DOC_ID = 'Amoeba Resto & Coffee';
export const MERCHANT_INFINITY_DOC_ID = 'Infinity Chicken';
import {
  ActiveOrder,
  AdminActivityLog,
  AdminAuthSession,
  AdminPaymentMethodId,
  AppNotification,
  AppRole,
  DriverFinanceProfile,
  DriverPackageId,
  DriverPackageOption,
  DriverTopupProof,
  DriverTopupProofStatus,
  DriverWalletRequest,
  FoodCategory,
  FoodItem,
  GuideBookContent,
  LatLng,
  LocationPoint,
  OrderStatus,
  PaymentNumbersSettings,
  RegisteredDriverAccount,
  SecondFirestorePhotoRecord,
  WarungInfo,
} from '../types/muba';
import {
  DRIVER_PAYMENT_PROVIDERS,
  DriverNumberFieldKey,
  DriverOwnerFieldKey,
  DriverUpdatedFieldKey,
  GUIDE_BOOK_COVER_TITLE,
  GUIDE_BOOK_DEFAULT_CONTENT_TEXT,
  GUIDE_BOOK_DEFAULT_COVER_URL,
} from '../utils/driverPaymentCatalog';
import {ORDER_FLOW_NEXT} from '../utils/deliverySteps';

export {ORDER_FLOW_NEXT};

export const DEFAULT_ADMIN_PIN = '123456';
const MAX_COMPACT_DATA_URL_LEN = 90000;
const MAX_ALLOWED_DATA_URL_LEN = 108000;

export function normalizePhoneNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) {
    return `0${digits.slice(2)}`;
  }
  if (digits.startsWith('8')) {
    return `0${digits}`;
  }
  return digits;
}

export async function sha256Hex(value: string): Promise<string> {
  const encoded = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function stripUndefinedDeep<T>(input: T): T {
  if (input === null || typeof input !== 'object') {
    return input;
  }
  if (Array.isArray(input)) {
    return input.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  const proto = Object.getPrototypeOf(input);
  if (proto !== Object.prototype && proto !== null) {
    // Preserve Firestore FieldValue (serverTimestamp), Timestamp, Date, etc.
    return input;
  }
  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
    if (val !== undefined) {
      result[key] = stripUndefinedDeep(val);
    }
  }
  return result as T;
}

export const MAX_PATOKAN_LENGTH = 300;
export const PATOKAN_WARUNG_DRAFT_KEY = 'muba_patokan_warung_draft_v1';
export const PATOKAN_ALAMAT_DRAFT_KEY = 'muba_patokan_alamat_draft_v1';
export const PATOKAN_PENDING_SYNC_KEY = 'muba_patokan_pending_sync_v1';

export function sanitizePatokanInputLive(raw: string): string {
  return raw
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/[<>]/g, '')
    .replace(/javascript:/gi, '')
    .slice(0, MAX_PATOKAN_LENGTH);
}

export function sanitizePatokanText(raw: string): string {
  return raw
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_PATOKAN_LENGTH);
}

function formatOptionalTimestampLabel(raw: unknown): string | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const ts = raw as {toDate?: () => Date};
  if (typeof ts.toDate !== 'function') return undefined;
  try {
    return ts.toDate().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return undefined;
  }
}

function formatStepTimestampLabel(raw: unknown): string | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const ts = raw as {toDate?: () => Date};
  if (typeof ts.toDate !== 'function') return undefined;
  try {
    return ts.toDate().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return undefined;
  }
}

function sanitizePhotoUrlForFirestore(url?: string | null): string {
  if (!url) return '';
  if (url.startsWith('data:')) {
    if (
      url.length <= MAX_ALLOWED_DATA_URL_LEN &&
      /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url)
    ) {
      return url;
    }
    return '';
  }
  return url.slice(0, 1024);
}

// ==================== MENU LOCAL COMPRESSION (UNTUK WARUNG VIEW SAJA - TIDAK DIUBAH) ====================

async function compressMenuImageLocally(
  file: File,
  maxDataUrlLen = MAX_COMPACT_DATA_URL_LEN,
): Promise<{url: string; failed: boolean}> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal memuat file gambar'));
      el.src = objectUrl;
    });

    const maxWidths = [360, 280, 200, 140];
    const qualities = [0.65, 0.5, 0.36, 0.24];

    for (const maxWidth of maxWidths) {
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const targetW = Math.max(1, Math.round(img.width * scale));
      const targetH = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      ctx.drawImage(img, 0, 0, targetW, targetH);

      for (const quality of qualities) {
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length <= maxDataUrlLen) {
          return {url: dataUrl, failed: false};
        }
      }
    }

    return {url: '', failed: true};
  } catch (err) {
    console.warn('Gagal mengompres gambar secara lokal:', err);
    return {url: '', failed: true};
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressMenuPhotoForFirestore(
  file: File,
): Promise<string> {
  const res = await compressMenuImageLocally(file, MAX_COMPACT_DATA_URL_LEN);
  if (!res.url) {
    throw new Error(
      'Ukuran gambar terlalu besar untuk disimpan ringkas. Coba pilih foto lain.',
    );
  }
  return res.url;
}

// ==================== GUDANG FOTO KEDUA (ojek-online-sekayu / photos) ====================

export const SECOND_FIRESTORE_PHOTO_REF_PREFIX =
  'https://ojek-online-sekayu.firestore/photos/';
export const MAX_SECOND_FIRESTORE_PHOTO_BYTES = 200 * 1024; // 200 KB

export type SecondFirestoreUserType = 'driver' | 'customer';
export type SecondFirestorePhotoType =
  | 'selfie'
  | 'motor'
  | 'simc'
  | 'ktp'
  | 'bukti_bayar'
  | 'qris'
  | 'profil';

export interface SecondFirestoreUploadResult {
  photoId: string;
  referenceUrl: string;
  base64: string;
  byteSize: number;
  width: number;
  height: number;
  mimeType: 'image/png' | 'image/jpeg';
}

const resolvedSecondPhotoCache = new Map<string, string>();
const inFlightPhotoLoads = new Map<string, Promise<string>>();

export function extractSecondFirestorePhotoId(
  url?: string | null,
): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith(SECOND_FIRESTORE_PHOTO_REF_PREFIX)) {
    const photoId = trimmed
      .slice(SECOND_FIRESTORE_PHOTO_REF_PREFIX.length)
      .split(/[?#]/)[0]
      .trim();
    return photoId || null;
  }
  // Bare photoId saved in Gudang 1 (e.g. "${driverId}_selfie")
  if (
    !trimmed.startsWith('http://') &&
    !trimmed.startsWith('https://') &&
    !trimmed.startsWith('data:') &&
    !trimmed.startsWith('blob:') &&
    !trimmed.startsWith('/') &&
    !/\s/.test(trimmed)
  ) {
    return trimmed;
  }
  return null;
}

export function isSecondFirestorePhotoRef(url?: string | null): boolean {
  return Boolean(extractSecondFirestorePhotoId(url));
}

export function getCachedSecondFirestorePhoto(
  url?: string | null,
): string | null {
  const photoId = extractSecondFirestorePhotoId(url);
  if (!photoId) return null;
  return resolvedSecondPhotoCache.get(photoId) || null;
}

function normalizeBase64DataUrl(rawBase64: string): string {
  const trimmed = rawBase64.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:image/')) {
    return trimmed;
  }
  const mime = trimmed.startsWith('iVBORw') ? 'image/png' : 'image/jpeg';
  return `data:${mime};base64,${trimmed}`;
}

function isPermissionDeniedError(err: unknown): boolean {
  return isDriverDbPermissionDenied(err);
}

async function tryAnonymousPhotoAuthFallback(): Promise<boolean> {
  return ensureDriverDbAuth();
}

export async function resolvePhotoSrcFromSecondFirestore(
  url?: string | null,
): Promise<string> {
  if (!url) return '';
  const trimmed = url.trim();
  const photoId = extractSecondFirestorePhotoId(trimmed);
  if (!photoId) {
    return trimmed;
  }
  const cached = resolvedSecondPhotoCache.get(photoId);
  if (cached) {
    return cached;
  }
  const existingLoad = inFlightPhotoLoads.get(photoId);
  if (existingLoad) {
    return existingLoad;
  }

  const loadPromise = (async () => {
    try {
      let snap;
      try {
        snap = await getDoc(doc(photoDb, 'photos', photoId));
      } catch (err) {
        if (isPermissionDeniedError(err) && (await tryAnonymousPhotoAuthFallback())) {
          snap = await getDoc(doc(photoDb, 'photos', photoId));
        } else {
          throw err;
        }
      }
      if (!snap.exists()) return '';
      const data = snap.data();
      const rawBase64 = typeof data?.base64 === 'string' ? data.base64 : '';
      const normalized = normalizeBase64DataUrl(rawBase64);
      if (normalized) {
        resolvedSecondPhotoCache.set(photoId, normalized);
      }
      return normalized;
    } catch (err) {
      console.warn('Gagal memuat foto dari Firestore ojek-online-sekayu:', err);
      return '';
    } finally {
      inFlightPhotoLoads.delete(photoId);
    }
  })();

  inFlightPhotoLoads.set(photoId, loadPromise);
  return loadPromise;
}

function loadHtmlImageFromFile(file: File): Promise<HTMLImageElement> {
  const objectUrl = URL.createObjectURL(file);
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(el);
    };
    el.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Gagal membaca file gambar. Pastikan file foto valid.'));
    };
    el.src = objectUrl;
  });
}

function estimateBase64PayloadBytes(dataUrl: string): number {
  return new Blob([dataUrl]).size;
}

function computeOtsuThreshold(luminances: Uint8ClampedArray): number {
  const hist = new Int32Array(256);
  for (let i = 0; i < luminances.length; i += 1) {
    hist[luminances[i]] += 1;
  }
  const total = luminances.length;
  let sum = 0;
  for (let t = 0; t < 256; t += 1) {
    sum += t * hist[t];
  }
  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let threshold = 128;
  for (let t = 0; t < 256; t += 1) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const betweenVar = wB * wF * (mB - mF) * (mB - mF);
    if (betweenVar > maxVar) {
      maxVar = betweenVar;
      threshold = t;
    }
  }
  return threshold;
}

function quantizeImageDataForSharpQr(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  mode: 'gray4' | 'bw_otsu' | 'bw_adaptive',
): void {
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  const pixelCount = width * height;
  const lum = new Uint8ClampedArray(pixelCount);

  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    const a = data[i + 3] / 255;
    const r = data[i] * a + 255 * (1 - a);
    const g = data[i + 1] * a + 255 * (1 - a);
    const b = data[i + 2] * a + 255 * (1 - a);
    lum[p] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
  }

  if (mode === 'gray4') {
    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      const v = lum[p];
      const q = v < 72 ? 0 : v < 144 ? 85 : v < 204 ? 170 : 255;
      data[i] = q;
      data[i + 1] = q;
      data[i + 2] = q;
      data[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
    return;
  }

  const globalThresh = computeOtsuThreshold(lum);
  if (mode === 'bw_otsu') {
    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      const q = lum[p] < globalThresh ? 0 : 255;
      data[i] = q;
      data[i + 1] = q;
      data[i + 2] = q;
      data[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
    return;
  }

  // Adaptive local threshold using integral image (handles uneven lighting on printed QRIS)
  const stride = width + 1;
  const integral = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y += 1) {
    let rowSum = 0;
    const rowOffset = y * width;
    const intRow = (y + 1) * stride;
    const prevIntRow = y * stride;
    for (let x = 0; x < width; x += 1) {
      rowSum += lum[rowOffset + x];
      integral[intRow + x + 1] = integral[prevIntRow + x + 1] + rowSum;
    }
  }
  const radius = Math.max(16, Math.round(Math.min(width, height) / 24));
  for (let y = 0; y < height; y += 1) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height - 1, y + radius);
    for (let x = 0; x < width; x += 1) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width - 1, x + radius);
      const area = (x1 - x0 + 1) * (y1 - y0 + 1);
      const sum =
        integral[(y1 + 1) * stride + (x1 + 1)] -
        integral[y0 * stride + (x1 + 1)] -
        integral[(y1 + 1) * stride + x0] +
        integral[y0 * stride + x0];
      const localMean = sum / area;
      const p = y * width + x;
      const i = p * 4;
      // Combine local contrast with global Otsu boundary so solid black/white blocks stay clean
      const isDark =
        lum[p] < Math.min(localMean - 8, globalThresh + 18) ||
        lum[p] < globalThresh * 0.55;
      const q = isDark ? 0 : 255;
      data[i] = q;
      data[i + 1] = q;
      data[i + 2] = q;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

async function compressQrisPngSharp(file: File): Promise<{
  dataUrl: string;
  byteSize: number;
  width: number;
  height: number;
  mimeType: 'image/png';
}> {
  const img = await loadHtmlImageFromFile(file);
  const srcW = Math.max(1, img.naturalWidth || img.width);
  const srcH = Math.max(1, img.naturalHeight || img.height);
  const minSrcDim = Math.min(srcW, srcH);

  // Target resolutions strictly >= 800 x 800 px
  const targetMinDims = [1024, 900, 800];
  const candidateDimensions: Array<{w: number; h: number}> = [];

  for (const minDim of targetMinDims) {
    const scale = minDim / minSrcDim;
    const w = Math.max(800, Math.round(srcW * scale));
    const h = Math.max(800, Math.round(srcH * scale));
    // Cap extreme aspect ratios onto an 800x800+ canvas
    if (w <= 1800 && h <= 1800) {
      candidateDimensions.push({w, h});
    }
  }
  // Always ensure at least a crisp 800x800 square-fit fallback (letterboxed on pure white)
  candidateDimensions.push({w: 800, h: 800});

  const drawIntoCanvas = (w: number, h: number, squareFit: boolean) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    // Keep edges sharp when upscaling small QR images
    ctx.imageSmoothingEnabled = minSrcDim >= w && minSrcDim >= h;
    if (ctx.imageSmoothingEnabled) {
      ctx.imageSmoothingQuality = 'high';
    }
    if (squareFit) {
      const fitScale = Math.min(w / srcW, h / srcH);
      const drawW = Math.round(srcW * fitScale);
      const drawH = Math.round(srcH * fitScale);
      const dx = Math.round((w - drawW) / 2);
      const dy = Math.round((h - drawH) / 2);
      ctx.drawImage(img, dx, dy, drawW, drawH);
    } else {
      ctx.drawImage(img, 0, 0, w, h);
    }
    return {canvas, ctx};
  };

  // Pass 1: Crisp original PNG at >= 800x800
  for (let idx = 0; idx < candidateDimensions.length; idx += 1) {
    const {w, h} = candidateDimensions[idx];
    const isSquareFallback = idx === candidateDimensions.length - 1;
    const drawn = drawIntoCanvas(w, h, isSquareFallback);
    if (!drawn) continue;
    const pngUrl = drawn.canvas.toDataURL('image/png');
    const byteSize = estimateBase64PayloadBytes(pngUrl);
    if (byteSize <= MAX_SECOND_FIRESTORE_PHOTO_BYTES) {
      return {dataUrl: pngUrl, byteSize, width: w, height: h, mimeType: 'image/png'};
    }
  }

  // Pass 2: Sharp high-contrast quantization / pure B&W thresholding (zero blur, max QR contrast)
  const modes: Array<'gray4' | 'bw_otsu' | 'bw_adaptive'> = [
    'gray4',
    'bw_otsu',
    'bw_adaptive',
  ];
  for (const mode of modes) {
    for (let idx = 0; idx < candidateDimensions.length; idx += 1) {
      const {w, h} = candidateDimensions[idx];
      const isSquareFallback = idx === candidateDimensions.length - 1;
      const drawn = drawIntoCanvas(w, h, isSquareFallback);
      if (!drawn) continue;
      quantizeImageDataForSharpQr(drawn.ctx, w, h, mode);
      const pngUrl = drawn.canvas.toDataURL('image/png');
      const byteSize = estimateBase64PayloadBytes(pngUrl);
      if (byteSize <= MAX_SECOND_FIRESTORE_PHOTO_BYTES) {
        return {
          dataUrl: pngUrl,
          byteSize,
          width: w,
          height: h,
          mimeType: 'image/png',
        };
      }
    }
  }

  throw new Error(
    'Foto QRIS terlalu padat untuk dikompres menjadi PNG minimal 800x800 di bawah 200 KB. Gunakan gambar QRIS yang lebih bersih.',
  );
}

async function compressStandardPhotoUnderLimit(
  file: File,
  maxBytes = MAX_SECOND_FIRESTORE_PHOTO_BYTES,
): Promise<{
  dataUrl: string;
  byteSize: number;
  width: number;
  height: number;
  mimeType: 'image/jpeg';
}> {
  const img = await loadHtmlImageFromFile(file);
  const srcW = Math.max(1, img.naturalWidth || img.width);
  const srcH = Math.max(1, img.naturalHeight || img.height);
  const maxSides = [1280, 1024, 800, 640, 480, 360, 260, 180];
  const qualities = [0.84, 0.74, 0.64, 0.54, 0.44, 0.34, 0.24, 0.16];

  for (const maxSide of maxSides) {
    const largest = Math.max(srcW, srcH);
    const scale = largest > maxSide ? maxSide / largest : 1;
    const w = Math.max(1, Math.round(srcW * scale));
    const h = Math.max(1, Math.round(srcH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);

    for (const quality of qualities) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      const byteSize = estimateBase64PayloadBytes(dataUrl);
      if (byteSize <= maxBytes) {
        return {
          dataUrl,
          byteSize,
          width: w,
          height: h,
          mimeType: 'image/jpeg',
        };
      }
    }
  }

  throw new Error(
    `Ukuran foto melebihi batas maksimal ${Math.round(maxBytes / 1024)} KB setelah kompresi. Silakan pilih foto lain.`,
  );
}

export async function kompresFoto(file: File, maxKB = 200): Promise<string> {
  const maxBytes = Math.max(30, maxKB) * 1024;
  const compressed = await compressStandardPhotoUnderLimit(file, maxBytes);
  return compressed.dataUrl;
}

export async function uploadPhotoToSecondFirestore(params: {
  file: File;
  userId: string;
  userType: SecondFirestoreUserType;
  photoType: SecondFirestorePhotoType;
  customPhotoId?: string;
}): Promise<SecondFirestoreUploadResult> {
  const {file, userId, userType, photoType, customPhotoId} = params;
  const lowerName = (file.name || '').toLowerCase();

  if (
    file.type === 'application/pdf' ||
    lowerName.endsWith('.pdf')
  ) {
    throw new Error(
      'File PDF tidak didukung. Silakan upload foto dalam format JPG atau PNG.',
    );
  }

  const isSupportedImage =
    file.type.startsWith('image/') ||
    lowerName.endsWith('.jpg') ||
    lowerName.endsWith('.jpeg') ||
    lowerName.endsWith('.png') ||
    lowerName.endsWith('.webp');
  if (!isSupportedImage) {
    throw new Error('Format file harus berupa foto JPG atau PNG.');
  }

  const compressed =
    photoType === 'qris'
      ? await compressQrisPngSharp(file)
      : await compressStandardPhotoUnderLimit(
          file,
          MAX_SECOND_FIRESTORE_PHOTO_BYTES,
        );

  if (compressed.byteSize > MAX_SECOND_FIRESTORE_PHOTO_BYTES) {
    throw new Error('Hasil kompres foto masih melebihi 200 KB.');
  }
  if (
    photoType === 'qris' &&
    (compressed.mimeType !== 'image/png' ||
      compressed.width < 800 ||
      compressed.height < 800)
  ) {
    throw new Error(
      'Foto QRIS wajib berformat PNG dengan resolusi minimal 800x800 pixel.',
    );
  }

  const cleanCustomId = (customPhotoId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  const photoDocRef = cleanCustomId
    ? doc(photoDb, 'photos', cleanCustomId)
    : doc(collection(photoDb, 'photos'));
  const photoId = photoDocRef.id;
  const photoPayload = {
    userId: (userId || '').trim(),
    userType,
    photoType,
    base64: compressed.dataUrl,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(photoDocRef, photoPayload);
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      const authed = await tryAnonymousPhotoAuthFallback();
      if (authed) {
        try {
          await setDoc(photoDocRef, photoPayload);
        } catch (retryErr) {
          if (isPermissionDeniedError(retryErr)) {
            throw new Error(
              'Izin Firestore gudang foto kedua (ojek-online-sekayu, koleksi photos) ditolak ("Missing or insufficient permissions").',
            );
          }
          throw retryErr;
        }
      } else {
        throw new Error(
          'Izin Firestore gudang foto kedua (ojek-online-sekayu, koleksi photos) ditolak.',
        );
      }
    } else {
      throw err;
    }
  }

  resolvedSecondPhotoCache.set(photoId, compressed.dataUrl);

  return {
    photoId,
    referenceUrl: `${SECOND_FIRESTORE_PHOTO_REF_PREFIX}${photoId}`,
    base64: compressed.dataUrl,
    byteSize: compressed.byteSize,
    width: compressed.width,
    height: compressed.height,
    mimeType: compressed.mimeType,
  };
}

export async function uploadFotoDriver(
  driverId: string,
  files: {
    selfie?: File | null;
    sim?: File | null;
    motor?: File | null;
    qris?: File | null;
  },
): Promise<{
  fotoSelfieId?: string;
  fotoSimId?: string;
  fotoMotorId?: string;
  fotoQrisId?: string;
  selfiePhotoUrl?: string;
  simCPhotoUrl?: string;
  motorPhotoUrl?: string;
  driverQrisImageUrl?: string;
  failedKinds: string[];
}> {
  const cleanDriverId = (driverId || '').trim();
  if (!cleanDriverId) {
    throw new Error('UID Driver tidak valid untuk upload foto.');
  }

  const failedKinds: string[] = [];
  const driverPatch: Record<string, unknown> = {};
  const result: {
    fotoSelfieId?: string;
    fotoSimId?: string;
    fotoMotorId?: string;
    fotoQrisId?: string;
    selfiePhotoUrl?: string;
    simCPhotoUrl?: string;
    motorPhotoUrl?: string;
    driverQrisImageUrl?: string;
    failedKinds: string[];
  } = {failedKinds};

  if (files.selfie) {
    try {
      const up = await uploadPhotoToSecondFirestore({
        file: files.selfie,
        userId: cleanDriverId,
        userType: 'driver',
        photoType: 'selfie',
        customPhotoId: `${cleanDriverId}_selfie`,
      });
      result.fotoSelfieId = up.photoId;
      result.selfiePhotoUrl = up.referenceUrl;
      driverPatch.fotoSelfieId = up.photoId;
      driverPatch.fotoSelfieGudang = 'gudang2';
      driverPatch.selfiePhotoUrl = up.referenceUrl;
    } catch {
      failedKinds.push('Foto Selfie');
    }
  }

  if (files.sim) {
    try {
      const up = await uploadPhotoToSecondFirestore({
        file: files.sim,
        userId: cleanDriverId,
        userType: 'driver',
        photoType: 'simc',
        customPhotoId: `${cleanDriverId}_sim`,
      });
      result.fotoSimId = up.photoId;
      result.simCPhotoUrl = up.referenceUrl;
      driverPatch.fotoSimId = up.photoId;
      driverPatch.fotoSelfieGudang = 'gudang2';
      driverPatch.simCPhotoUrl = up.referenceUrl;
    } catch {
      failedKinds.push('Foto SIM C');
    }
  }

  if (files.motor) {
    try {
      const up = await uploadPhotoToSecondFirestore({
        file: files.motor,
        userId: cleanDriverId,
        userType: 'driver',
        photoType: 'motor',
        customPhotoId: `${cleanDriverId}_motor`,
      });
      result.fotoMotorId = up.photoId;
      result.motorPhotoUrl = up.referenceUrl;
      driverPatch.fotoMotorId = up.photoId;
      driverPatch.fotoSelfieGudang = 'gudang2';
      driverPatch.motorPhotoUrl = up.referenceUrl;
    } catch {
      failedKinds.push('Foto Motor');
    }
  }

  if (files.qris) {
    try {
      const up = await uploadPhotoToSecondFirestore({
        file: files.qris,
        userId: cleanDriverId,
        userType: 'driver',
        photoType: 'qris',
        customPhotoId: `${cleanDriverId}_qris`,
      });
      result.fotoQrisId = up.photoId;
      result.driverQrisImageUrl = up.referenceUrl;
      driverPatch.fotoQrisId = up.photoId;
      driverPatch.fotoSelfieGudang = 'gudang2';
      driverPatch.driverQrisImageUrl = up.referenceUrl;
    } catch {
      failedKinds.push('Foto QRIS');
    }
  }

  if (Object.keys(driverPatch).length > 0 && !isFirestoreWriteQuotaTripped()) {
    await setDoc(
      driverDocRef(cleanDriverId),
      {
        uid: cleanDriverId,
        ...driverPatch,
        updatedAt: serverTimestamp(),
      },
      {merge: true},
    );
  }

  return result;
}

export async function ambilFotoDriver(
  driverId: string,
  tipe: 'selfie' | 'sim' | 'motor' | 'qris' | string,
): Promise<string> {
  const cleanId = (driverId || '').trim();
  const cleanTipe = (tipe || '').trim();
  if (!cleanId || !cleanTipe) return '';
  return resolvePhotoSrcFromSecondFirestore(`${cleanId}_${cleanTipe}`);
}

// ==================== AUTH HELPERS & KODE BARU 1 (CUSTOMER ANONYMOUS) ====================

function deriveDriverAuthEmail(normalizedPhone: string): string {
  return `driver_${normalizedPhone}@mubadeliveryfood.app`;
}

function deriveDriverAuthPassword(pin: string): string {
  return `MubaDrv#${pin}#2026`;
}

async function deriveAdminAuthEmail(email: string): Promise<string> {
  const hash = await sha256Hex(email.trim().toLowerCase());
  return `admin_${hash.slice(0, 16)}@mubadeliveryfood.app`;
}

function deriveAdminAuthPassword(): string {
  return 'MubaAdm#2026#AuthKey';
}

let pendingAnonymousAuthPromise: Promise<string> | null = null;

export async function pastikanAnonymous(): Promise<string> {
  if (pendingAnonymousAuthPromise) {
    return pendingAnonymousAuthPromise;
  }

  pendingAnonymousAuthPromise = (async () => {
    try {
      await auth.authStateReady();
    } catch {
      // Ignore authStateReady failure and continue
    }
    if (auth.currentUser) {
      return auth.currentUser.uid;
    }

    const delaysMs = [0, 800, 1800];
    let lastError: unknown = null;

    for (let attempt = 0; attempt < delaysMs.length; attempt++) {
      if (delaysMs[attempt] > 0) {
        await new Promise((resolve) => setTimeout(resolve, delaysMs[attempt]));
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return '';
      }
      try {
        const cred = await signInAnonymously(auth);
        return cred.user.uid;
      } catch (err: unknown) {
        lastError = err;
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as {code?: string}).code)
            : '';
        if (code === 'auth/network-request-failed') {
          continue;
        }
        throw err;
      }
    }

    const lastCode =
      typeof lastError === 'object' && lastError !== null && 'code' in lastError
        ? String((lastError as {code?: string}).code)
        : '';
    if (lastCode === 'auth/network-request-failed') {
      console.warn(
        'Sesi Anonymous Customer tertunda karena jaringan belum stabil (auth/network-request-failed).',
      );
      return '';
    }
    throw lastError;
  })().finally(() => {
    pendingAnonymousAuthPromise = null;
  });

  return pendingAnonymousAuthPromise;
}

export async function simpanProfilCustomer(
  uid: string,
  data: {nama: string; noHp?: string; email?: string; alamat?: string},
): Promise<void> {
  const cleanUid = (uid || '').trim();
  const cleanNama = data.nama.trim().slice(0, 120);
  if (!cleanUid || !cleanNama || isFirestoreWriteQuotaTripped()) return;

  const cleanNoHp = (data.noHp || '').trim().slice(0, 30);
  const cleanEmail = (data.email || '').trim().slice(0, 160);
  const cleanAlamat = (data.alamat || '').trim().slice(0, 350);

  await setDoc(
    doc(db, 'customers', cleanUid),
    {
      uid: cleanUid,
      nama: cleanNama,
      noHp: cleanNoHp,
      email: cleanEmail,
      alamat: cleanAlamat,
      updatedAt: serverTimestamp(),
    },
    {merge: true},
  );
}

export function bukaEmailCustomer(
  nama: string,
  warung: string,
  menu: string,
): void {
  if (typeof window === 'undefined') return;
  const cleanNama = (nama || 'Customer').trim();
  const cleanWarung = (warung || 'Resto MUBA').trim();
  const cleanMenu = (menu || 'Pesanan Makanan').trim();
  const subject = encodeURIComponent(
    `Pesanan MUBA DELIVERY FOOD - ${cleanNama} (${cleanWarung})`,
  );
  const body = encodeURIComponent(
    `Halo,\n\nSaya ${cleanNama} baru saja membuat pesanan di ${cleanWarung}.\nDetail Menu:\n${cleanMenu}\n\nTerima kasih.`,
  );
  try {
    const a = document.createElement('a');
    a.href = `mailto:?subject=${subject}&body=${body}`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch {
    // Ignore mailto errors when no mail client configured
  }
}

export async function ensureUserPrefsDoc(uid: string): Promise<void> {
  if (!uid || isFirestoreWriteQuotaTripped()) return;
  const userRef = doc(db, 'users', uid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists() && !isFirestoreWriteQuotaTripped()) {
      await setDoc(userRef, {
        uid,
        customerName: '',
        soundEnabled: true,
        vibrateEnabled: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function updateUserPrefsDoc(
  uid: string,
  patch: {
    customerName?: string;
    soundEnabled?: boolean;
    vibrateEnabled?: boolean;
  },
): Promise<void> {
  if (!uid || isFirestoreWriteQuotaTripped()) return;
  const userRef = doc(db, 'users', uid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      if (isFirestoreWriteQuotaTripped()) return;
      await setDoc(
        userRef,
        stripUndefinedDeep({
          uid,
          customerName: patch.customerName ?? '',
          soundEnabled: patch.soundEnabled ?? true,
          vibrateEnabled: patch.vibrateEnabled ?? true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    } else {
      const existing = snap.data();
      const nameUnchanged =
        patch.customerName === undefined ||
        String(existing.customerName || '') === patch.customerName;
      const soundUnchanged =
        patch.soundEnabled === undefined ||
        Boolean(existing.soundEnabled) === patch.soundEnabled;
      const vibrateUnchanged =
        patch.vibrateEnabled === undefined ||
        Boolean(existing.vibrateEnabled) === patch.vibrateEnabled;
      if (nameUnchanged && soundUnchanged && vibrateUnchanged) {
        return;
      }
      if (isFirestoreWriteQuotaTripped()) return;
      await updateDoc(
        userRef,
        stripUndefinedDeep({
          ...patch,
          updatedAt: serverTimestamp(),
        }),
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function ensureDriverDoc(
  uid: string,
  seed?: Partial<RegisteredDriverAccount>,
): Promise<void> {
  const cleanUid = (uid || '').trim();
  if (!cleanUid || isFirestoreWriteQuotaTripped()) return;
  // Izinkan owner yang sedang login pada Auth untuk membuat/memastikan dokumen di DRIVER_DB (ojek-online-sekayu)
  if (!auth.currentUser || auth.currentUser.uid !== cleanUid) return;

  await ensureDriverDbAuth();
  const driverRef = driverDocRef(cleanUid);
  let snap = null;
  try {
    snap = await getDocFromServer(driverRef);
  } catch {
    try {
      snap = await getDoc(driverRef);
    } catch {
      snap = null;
    }
  }
  if (snap?.exists()) return;

  const rawPhone = (seed?.phone || seed?.noHp || '080000000000').trim().slice(0, 30);
  const digitsOnly =
    (seed?.normalizedPhone || rawPhone).replace(/\D/g, '').slice(0, 24) ||
    '080000000000';
  const cleanFullName =
    (seed?.fullName || seed?.nama || `Driver ${digitsOnly.slice(-4)}`)
      .trim()
      .slice(0, 120) || 'Driver MUBA';
  const cleanEmail = (
    seed?.email ||
    auth.currentUser.email ||
    `driver_${digitsOnly}@mubadeliveryfood.app`
  )
    .trim()
    .slice(0, 160);
  const safePhotoRef = (val?: string) => {
    const trimmed = (val || '').trim();
    if (!trimmed) return '';
    if (/^https?:\/\/.*/i.test(trimmed)) return trimmed.slice(0, 2048);
    return '';
  };

  const defaultDriverDoc = {
    uid: cleanUid,
    nama: cleanFullName,
    noHp: rawPhone || digitsOnly,
    fullName: cleanFullName,
    birthPlace: (seed?.birthPlace || 'Sekayu').trim().slice(0, 100) || 'Sekayu',
    birthDate: (seed?.birthDate || '2000-01-01').trim().slice(0, 30) || '2000-01-01',
    email: cleanEmail,
    phone: rawPhone || digitsOnly,
    normalizedPhone: digitsOnly,
    vehicleName: (seed?.vehicleName || 'Motor').trim().slice(0, 80) || 'Motor',
    vehicleColor: (seed?.vehicleColor || 'Hitam').trim().slice(0, 60) || 'Hitam',
    plateNumber:
      (seed?.plateNumber || 'BG 0000 XX').trim().toUpperCase().slice(0, 30) ||
      'BG 0000 XX',
    motorPhotoUrl: safePhotoRef(seed?.motorPhotoUrl),
    selfiePhotoUrl: safePhotoRef(seed?.selfiePhotoUrl),
    simCPhotoUrl: safePhotoRef(seed?.simCPhotoUrl),
    pinHash:
      (seed?.pinHash || '').trim().slice(0, 128) ||
      '0000000000000000000000000000000000000000000000000000000000000000',
    status: 'offline' as const,
    isApproved: true,
    role: 'driver' as const,
    isOnline: false,
    isAvailable: false,
    lat: Number.isFinite(Number(seed?.lat)) ? Number(seed?.lat) : 0,
    lng: Number.isFinite(Number(seed?.lng)) ? Number(seed?.lng) : 0,
    rating: Number.isFinite(Number(seed?.rating)) ? Number(seed?.rating) : 4.9,
    walletBalance: Number.isFinite(Number(seed?.walletBalance))
      ? Math.max(0, Number(seed?.walletBalance))
      : 0,
    todayEarnings: Number.isFinite(Number(seed?.todayEarnings))
      ? Math.max(0, Number(seed?.todayEarnings))
      : 0,
    weekEarnings: Number.isFinite(Number(seed?.weekEarnings))
      ? Math.max(0, Number(seed?.weekEarnings))
      : 0,
    totalDelivered: Number.isFinite(Number(seed?.totalDelivered))
      ? Math.max(0, Number(seed?.totalDelivered))
      : 0,
    ewalletProvider: '',
    ewalletNumber: '',
    ewalletName: '',
    paymentStatus: 'unpaid',
    isEnabled: false,
    activePackage: '' as const,
    packageStatus: 'none' as const,
    packageActivatedAtMs: 0,
    packageExpiredAtMs: 0,
    goOnlineUnlocked: false,
    goOnlineExpiresAt: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(driverRef, defaultDriverDoc, {merge: true});
  } catch (err) {
    if (isDriverDbPermissionDenied(err) && (await ensureDriverDbAuth())) {
      await setDoc(driverRef, defaultDriverDoc, {merge: true});
    } else {
      throw err;
    }
  }
}

export async function registerDriverWithFirebase(params: {
  fullName: string;
  birthPlace: string;
  birthDate: string;
  email: string;
  phone: string;
  vehicleName: string;
  vehicleColor: string;
  plateNumber: string;
  pin: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountHolder?: string;
  ewalletName?: string;
  ewalletNumber?: string;
  ewalletHolder?: string;
  motorFile?: File | null;
  selfieFile?: File | null;
  simCFile?: File | null;
}): Promise<{
  account: RegisteredDriverAccount;
  uploadFailures: string[];
}> {
  const normalizedPhone = normalizePhoneNumber(params.phone);
  if (!normalizedPhone || normalizedPhone.length < 9) {
    throw new Error('Nomor HP / WA Aktif tidak valid.');
  }
  if (!/^\d{6}$/.test(params.pin)) {
    throw new Error('PIN Driver harus 6 angka.');
  }

  const hasBank = Boolean(
    params.bankName?.trim() &&
      params.bankAccountNumber?.trim() &&
      params.bankAccountHolder?.trim(),
  );
  const hasEwallet = Boolean(
    params.ewalletName?.trim() &&
      params.ewalletNumber?.trim() &&
      params.ewalletHolder?.trim(),
  );
  if (!hasBank && !hasEwallet) {
    throw new Error(
      'Silahkan isi minimal satu Data Keuangan (Bank atau E-Wallet) secara lengkap.',
    );
  }

  const authEmail = deriveDriverAuthEmail(normalizedPhone);
  const authPassword = deriveDriverAuthPassword(params.pin);

  let uid = '';
  try {
    const cred = await createUserWithEmailAndPassword(
      auth,
      authEmail,
      authPassword,
    );
    uid = cred.user.uid;
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as {code?: string}).code)
        : '';
    if (code === 'auth/email-already-in-use') {
      throw new Error(
        'Nomor HP / WA ini sudah terdaftar sebagai Driver. Silakan masuk lewat menu LOGIN.',
      );
    }
    throw new Error(
      err instanceof Error ? err.message : 'Gagal mendaftarkan akun Driver.',
    );
  }

  const pinHash = await sha256Hex(params.pin);
  const nowIso = new Date().toISOString();
  const cleanFullName = params.fullName.trim() || 'Driver MUBA';
  const cleanPhone = params.phone.trim() || normalizedPhone;

  // Pastikan dokumen drivers/{uid} langsung dibuat segera setelah Auth berhasil di DRIVER_DB (ojek-online-sekayu)
  // sebelum upload foto agar dokumen tidak pernah kosong jika user cepat pindah menu.
  await ensureDriverDbAuth();
  try {
    await ensureDriverDoc(uid, {
      uid,
      nama: cleanFullName,
      noHp: cleanPhone,
      fullName: cleanFullName,
      birthPlace: params.birthPlace.trim() || 'Sekayu',
      birthDate: params.birthDate || '2000-01-01',
      email: params.email.trim() || authEmail,
      phone: cleanPhone,
      normalizedPhone,
      vehicleName: params.vehicleName.trim() || 'Motor',
      vehicleColor: params.vehicleColor.trim() || 'Hitam',
      plateNumber: params.plateNumber.trim().toUpperCase() || 'BG 0000 XX',
      pinHash,
    });
  } catch (error) {
    const rawMsg =
      error instanceof Error ? error.message : 'Gagal menyimpan profil Driver ke Firestore.';
    try {
      handleFirestoreError(error, OperationType.CREATE, `drivers/${uid}`);
    } catch {
      // Throw raw Firestore error message so UI shows exact Firestore cause
    }
    throw new Error(rawMsg);
  }

  // Simpan foto ke Firestore gudang kedua (ojek-online-sekayu / photos), hanya simpan ID & referensi di Gudang 1
  const uploadedPhotos = await uploadFotoDriver(uid, {
    motor: params.motorFile,
    selfie: params.selfieFile,
    sim: params.simCFile,
  });
  const uploadFailures = uploadedPhotos.failedKinds;
  const motorPhotoUrl = uploadedPhotos.motorPhotoUrl || '';
  const selfiePhotoUrl = uploadedPhotos.selfiePhotoUrl || '';
  const simCPhotoUrl = uploadedPhotos.simCPhotoUrl || '';

  const driverPayload = {
    uid,
    nama: cleanFullName,
    noHp: cleanPhone,
    fullName: cleanFullName,
    birthPlace: params.birthPlace.trim() || 'Sekayu',
    birthDate: params.birthDate || '2000-01-01',
    email: params.email.trim() || authEmail,
    phone: cleanPhone,
    normalizedPhone,
    vehicleName: params.vehicleName.trim() || 'Motor',
    vehicleColor: params.vehicleColor.trim() || 'Hitam',
    plateNumber: params.plateNumber.trim().toUpperCase() || 'BG 0000 XX',
    motorPhotoUrl: motorPhotoUrl || '',
    selfiePhotoUrl: selfiePhotoUrl || '',
    simCPhotoUrl: simCPhotoUrl || '',
    fotoSelfieId: uploadedPhotos.fotoSelfieId || '',
    fotoSimId: uploadedPhotos.fotoSimId || '',
    fotoMotorId: uploadedPhotos.fotoMotorId || '',
    fotoSelfieGudang: 'gudang2' as const,
    pinHash,
    status: 'offline' as const,
    isApproved: true,
    role: 'driver' as const,
    isOnline: false,
    isAvailable: false,
    lat: 0,
    lng: 0,
    rating: 4.9,
    walletBalance: 0,
    todayEarnings: 0,
    weekEarnings: 0,
    totalDelivered: 0,
    ewalletProvider: '',
    ewalletNumber: '',
    ewalletName: '',
    paymentStatus: 'unpaid',
    isEnabled: false,
    activePackage: '' as const,
    packageStatus: 'none' as const,
    packageActivatedAtMs: 0,
    packageExpiredAtMs: 0,
    goOnlineUnlocked: false,
    goOnlineExpiresAt: 0,
    updatedAt: serverTimestamp(),
  };

  try {
    const driverRef = driverDocRef(uid);
    await setDoc(
      driverRef,
      {
        ...driverPayload,
        createdAt: serverTimestamp(),
      },
      {merge: true},
    );
    const createdSnap = await getDocFromServer(driverRef);
    if (!createdSnap.exists()) {
      throw new Error(
        `Dokumen drivers/${uid} belum tersimpan di Firestore Server 2 setelah pendaftaran.`,
      );
    }
  } catch (error) {
    const rawMsg =
      error instanceof Error ? error.message : 'Gagal menyimpan profil Driver ke Firestore.';
    try {
      handleFirestoreError(error, OperationType.CREATE, `drivers/${uid}`);
    } catch {
      // Throw raw Firestore error message so UI shows exact Firestore cause
    }
    throw new Error(rawMsg);
  }

  await saveDriverFinanceProfileInFirestore({
    driverUid: uid,
    fullName: driverPayload.fullName,
    phone: driverPayload.phone,
    email: driverPayload.email,
    bankName: (params.bankName || '').trim().slice(0, 80),
    bankAccountNumber: (params.bankAccountNumber || '').trim().slice(0, 60),
    bankAccountHolder: (params.bankAccountHolder || '').trim().slice(0, 120),
    ewalletName: (params.ewalletName || '').trim().slice(0, 80),
    ewalletNumber: (params.ewalletNumber || '').trim().slice(0, 60),
    ewalletHolder: (params.ewalletHolder || '').trim().slice(0, 120),
  });

  await ensureUserPrefsDoc(uid);

  const account: RegisteredDriverAccount = {
    id: uid,
    uid,
    nama: driverPayload.nama,
    noHp: driverPayload.noHp,
    fullName: driverPayload.fullName,
    birthPlace: driverPayload.birthPlace,
    birthDate: driverPayload.birthDate,
    email: driverPayload.email,
    phone: driverPayload.phone,
    normalizedPhone,
    vehicleName: driverPayload.vehicleName,
    vehicleColor: driverPayload.vehicleColor,
    plateNumber: driverPayload.plateNumber,
    motorPhotoUrl: driverPayload.motorPhotoUrl,
    simCPhotoUrl: driverPayload.simCPhotoUrl || undefined,
    selfiePhotoUrl: driverPayload.selfiePhotoUrl,
    pinHash,
    rememberLogin: true,
    role: 'driver',
    status: 'offline',
    isApproved: true,
    walletBalance: 0,
    todayEarnings: 0,
    weekEarnings: 0,
    totalDelivered: 0,
    isOnline: false,
    isAvailable: false,
    rating: 4.9,
    lat: 0,
    lng: 0,
    activePackage: '',
    packageStatus: 'none',
    packageActivatedAtMs: 0,
    packageExpiredAtMs: 0,
    goOnlineUnlocked: false,
    goOnlineExpiresAt: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return {account, uploadFailures};
}

export async function loginDriverWithFirebase(
  phone: string,
  pin: string,
): Promise<RegisteredDriverAccount> {
  const normalizedPhone = normalizePhoneNumber(phone);
  if (!normalizedPhone || normalizedPhone.length < 9) {
    throw new Error('Masukkan Nomor HP / WA Aktif terlebih dahulu.');
  }
  if (!/^\d{6}$/.test(pin)) {
    throw new Error('PIN wajib diisi tepat 6 angka.');
  }

  const authEmail = deriveDriverAuthEmail(normalizedPhone);
  const authPassword = deriveDriverAuthPassword(pin);

  let uid = '';
  let authDisplayName = '';
  try {
    const cred = await signInWithEmailAndPassword(auth, authEmail, authPassword);
    uid = cred.user.uid;
    authDisplayName = cred.user.displayName || '';
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as {code?: string}).code)
        : '';
    if (
      code === 'auth/user-not-found' ||
      code === 'auth/wrong-password' ||
      code === 'auth/invalid-credential'
    ) {
      throw new Error(
        'Nomor HP / WA belum terdaftar atau PIN 6 angka salah.',
      );
    }
    throw new Error(
      err instanceof Error ? err.message : 'Gagal login ke Firebase Auth.',
    );
  }

  await ensureDriverDbAuth();
  const driverRef = driverDocRef(uid);
  let driverSnap;
  try {
    driverSnap = await getDocFromServer(driverRef);
  } catch {
    try {
      driverSnap = await getDoc(driverRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `drivers/${uid}`);
    }
  }

  const pinHash = await sha256Hex(pin);
  const rawPhoneInput = phone.trim() || normalizedPhone;

  // Jika Auth ada tapi dokumen drivers/{uid} belum ada di DRIVER_DB -> otomatis buatkan dokumen default via setDoc merge
  if (!driverSnap || !driverSnap.exists()) {
    const fallbackName = authDisplayName.trim() || `Driver ${normalizedPhone.slice(-4)}`;
    const defaultDriverDoc = {
      uid,
      nama: fallbackName,
      noHp: rawPhoneInput,
      fullName: fallbackName,
      birthPlace: 'Sekayu',
      birthDate: '2000-01-01',
      email: authEmail,
      phone: rawPhoneInput,
      normalizedPhone,
      vehicleName: 'Motor',
      vehicleColor: 'Hitam',
      plateNumber: 'BG 0000 XX',
      motorPhotoUrl: '',
      selfiePhotoUrl: '',
      simCPhotoUrl: '',
      pinHash,
      status: 'offline' as const,
      isApproved: true,
      role: 'driver' as const,
      isOnline: false,
      isAvailable: false,
      lat: 0,
      lng: 0,
      rating: 4.9,
      walletBalance: 0,
      todayEarnings: 0,
      weekEarnings: 0,
      totalDelivered: 0,
      ewalletProvider: '',
      ewalletNumber: '',
      ewalletName: '',
      paymentStatus: 'unpaid',
      isEnabled: false,
      activePackage: '' as const,
      packageStatus: 'none' as const,
      packageActivatedAtMs: 0,
      packageExpiredAtMs: 0,
      goOnlineUnlocked: false,
      goOnlineExpiresAt: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(driverRef, defaultDriverDoc, {merge: true});
      driverSnap = await getDocFromServer(driverRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `drivers/${uid}`);
    }
    await ensureUserPrefsDoc(uid);
    const createdData = driverSnap?.exists()
      ? driverSnap.data()
      : (defaultDriverDoc as unknown as Record<string, unknown>);
    return {
      ...docToDriverAccount(uid, createdData),
      status: 'offline',
      isOnline: false,
      isAvailable: false,
    };
  }

  // Dokumen ADA: cek jika field format lama / bolong -> otomatis REPAIR field yang hilang tanpa menghapus field lama
  const rawDriverData = driverSnap.data();
  const repairPatch: Record<string, unknown> = {};
  const existingFullName =
    typeof rawDriverData.fullName === 'string' && rawDriverData.fullName.trim()
      ? rawDriverData.fullName.trim()
      : typeof rawDriverData.nama === 'string' && rawDriverData.nama.trim()
        ? rawDriverData.nama.trim()
        : authDisplayName.trim() || `Driver ${normalizedPhone.slice(-4)}`;
  const existingPhone =
    typeof rawDriverData.phone === 'string' && rawDriverData.phone.trim()
      ? rawDriverData.phone.trim()
      : typeof rawDriverData.noHp === 'string' && rawDriverData.noHp.trim()
        ? rawDriverData.noHp.trim()
        : rawPhoneInput;

  if (rawDriverData.uid !== uid) repairPatch.uid = uid;
  if (typeof rawDriverData.nama !== 'string' || !rawDriverData.nama.trim()) {
    repairPatch.nama = existingFullName;
  }
  if (typeof rawDriverData.noHp !== 'string' || !rawDriverData.noHp.trim()) {
    repairPatch.noHp = existingPhone;
  }
  if (typeof rawDriverData.fullName !== 'string' || !rawDriverData.fullName.trim()) {
    repairPatch.fullName = existingFullName;
  }
  if (typeof rawDriverData.birthPlace !== 'string' || !rawDriverData.birthPlace.trim()) {
    repairPatch.birthPlace = 'Sekayu';
  }
  if (typeof rawDriverData.birthDate !== 'string' || !rawDriverData.birthDate.trim()) {
    repairPatch.birthDate = '2000-01-01';
  }
  if (typeof rawDriverData.email !== 'string' || !rawDriverData.email.trim()) {
    repairPatch.email = authEmail;
  }
  if (typeof rawDriverData.phone !== 'string' || !rawDriverData.phone.trim()) {
    repairPatch.phone = existingPhone;
  }
  if (
    typeof rawDriverData.normalizedPhone !== 'string' ||
    !/^[0-9]+$/.test(rawDriverData.normalizedPhone)
  ) {
    repairPatch.normalizedPhone = normalizedPhone;
  }
  if (typeof rawDriverData.vehicleName !== 'string' || !rawDriverData.vehicleName.trim()) {
    repairPatch.vehicleName = 'Motor';
  }
  if (typeof rawDriverData.vehicleColor !== 'string' || !rawDriverData.vehicleColor.trim()) {
    repairPatch.vehicleColor = 'Hitam';
  }
  if (typeof rawDriverData.plateNumber !== 'string' || !rawDriverData.plateNumber.trim()) {
    repairPatch.plateNumber =
      typeof rawDriverData.plat === 'string' && rawDriverData.plat.trim()
        ? rawDriverData.plat.trim().toUpperCase()
        : 'BG 0000 XX';
  }
  if (typeof rawDriverData.pinHash !== 'string' || !rawDriverData.pinHash.trim()) {
    repairPatch.pinHash = pinHash;
  }
  if (rawDriverData.role !== 'driver') repairPatch.role = 'driver';
  if (typeof rawDriverData.isApproved !== 'boolean') repairPatch.isApproved = true;
  if (typeof rawDriverData.rating !== 'number') repairPatch.rating = 4.9;
  if (typeof rawDriverData.walletBalance !== 'number') repairPatch.walletBalance = 0;
  if (typeof rawDriverData.todayEarnings !== 'number') repairPatch.todayEarnings = 0;
  if (typeof rawDriverData.weekEarnings !== 'number') repairPatch.weekEarnings = 0;
  if (typeof rawDriverData.totalDelivered !== 'number') repairPatch.totalDelivered = 0;
  if (typeof rawDriverData.lat !== 'number') repairPatch.lat = 0;
  if (typeof rawDriverData.lng !== 'number') repairPatch.lng = 0;
  if (
    rawDriverData.activePackage !== '' &&
    rawDriverData.activePackage !== 'GEMINI' &&
    rawDriverData.activePackage !== 'HEMAT' &&
    rawDriverData.activePackage !== 'MUBA' &&
    rawDriverData.activePackage !== 'PRIORITAS'
  ) {
    repairPatch.activePackage = '';
  }
  if (
    rawDriverData.packageStatus !== 'none' &&
    rawDriverData.packageStatus !== 'pending' &&
    rawDriverData.packageStatus !== 'active' &&
    rawDriverData.packageStatus !== 'rejected' &&
    rawDriverData.packageStatus !== 'expired'
  ) {
    repairPatch.packageStatus = 'none';
  }
  if (typeof rawDriverData.packageActivatedAtMs !== 'number') {
    repairPatch.packageActivatedAtMs = 0;
  }
  if (typeof rawDriverData.packageExpiredAtMs !== 'number') {
    repairPatch.packageExpiredAtMs = 0;
  }
  if (typeof rawDriverData.goOnlineUnlocked !== 'boolean') {
    repairPatch.goOnlineUnlocked = false;
  }
  if (typeof rawDriverData.goOnlineExpiresAt !== 'number') {
    repairPatch.goOnlineExpiresAt = Number(rawDriverData.packageExpiredAtMs || 0);
  }
  if (!rawDriverData.createdAt) {
    repairPatch.createdAt = serverTimestamp();
  }

  if (!isFirestoreWriteQuotaTripped() && Object.keys(repairPatch).length > 0) {
    try {
      await setDoc(
        driverRef,
        {
          ...repairPatch,
          updatedAt: serverTimestamp(),
        },
        {merge: true},
      );
      const refreshed = await getDocFromServer(driverRef).catch(() => null);
      if (refreshed?.exists()) {
        driverSnap = refreshed;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `drivers/${uid}`);
    }
  }

  const account = docToDriverAccount(driverSnap.id, driverSnap.data());
  await ensureUserPrefsDoc(uid);
  return account;
}

let adminLoginVerifying = false;

export function isAdminLoginVerifying(): boolean {
  return adminLoginVerifying;
}

export async function loginAdmin(
  emailAdmin: string,
  pinAdmin: string,
): Promise<AdminAuthSession> {
  const cleanEmail = emailAdmin.trim().toLowerCase();
  const cleanPin = pinAdmin.trim();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Masukkan Email Admin yang valid.');
  }
  if (!cleanPin) {
    throw new Error('PIN / Password Admin wajib diisi.');
  }

  adminLoginVerifying = true;
  try {
    let uid = '';
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, cleanPin);
      uid = cred.user.uid;
    } catch {
      // Fallback kompatibilitas jika akun Admin lama memakai derived email/password
      if (/^\d{6}$/.test(cleanPin)) {
        const legacyEmail = await deriveAdminAuthEmail(cleanEmail);
        const legacyPass = deriveAdminAuthPassword();
        try {
          const cred = await signInWithEmailAndPassword(
            auth,
            legacyEmail,
            legacyPass,
          );
          uid = cred.user.uid;
          const pinHash = await sha256Hex(cleanPin);
          const cfgSnap = await getDocFromServer(doc(db, 'settings', 'adminConfig')).catch(
            () => null,
          );
          const defaultHash = await sha256Hex(DEFAULT_ADMIN_PIN);
          const activeHash = cfgSnap?.exists()
            ? String(cfgSnap.data().adminPinHash || defaultHash)
            : defaultHash;
          if (pinHash !== activeHash) {
            await signOut(auth);
            throw new Error('PIN Admin salah.');
          }
        } catch (legacyErr) {
          throw legacyErr instanceof Error
            ? legacyErr
            : new Error('Email atau PIN/Password Admin salah.');
        }
      } else {
        throw new Error('Email atau PIN/Password Admin salah.');
      }
    }

    const [admin1Snap, admin2Snap] = await Promise.all([
      getDocFromServer(doc(db, 'admins', uid)).catch(() =>
        getDoc(doc(db, 'admins', uid)),
      ),
      getDocFromServer(doc(db, 'admins_server2', uid)).catch(() =>
        getDoc(doc(db, 'admins_server2', uid)),
      ),
    ]);

    if (!admin1Snap.exists() && !admin2Snap.exists()) {
      await signOut(auth);
      throw new Error(
        'Akun ini bukan Admin terdaftar di Firestore (admins / admins_server2).',
      );
    }

    await ensureDriverDbAuth();
    await ensureUserPrefsDoc(uid);

    return {
      uid,
      email: cleanEmail,
      rememberMe: true,
      loggedInAt: new Date().toISOString(),
    };
  } finally {
    adminLoginVerifying = false;
  }
}

export async function updateAdminPinInFirestore(
  newPin: string,
  adminUid: string,
): Promise<void> {
  if (!/^\d{6}$/.test(newPin)) {
    throw new Error('PIN Admin baru wajib tepat 6 angka.');
  }
  const newHash = await sha256Hex(newPin);
  const configRef = doc(db, 'settings', 'adminConfig');
  try {
    const snap = await getDoc(configRef);
    if (!snap.exists()) {
      await setDoc(configRef, {
        adminPinHash: newHash,
        updatedByUid: adminUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(configRef, {
        adminPinHash: newHash,
        updatedByUid: adminUid,
        updatedAt: serverTimestamp(),
      });
    }
    const adminRef = doc(db, 'admins', adminUid);
    const adminSnap = await getDoc(adminRef);
    if (adminSnap.exists()) {
      await updateDoc(adminRef, {
        verifiedPinHash: newHash,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'settings/adminConfig');
  }
}

export async function logoutFirebaseSession(): Promise<void> {
  await Promise.allSettled([signOut(auth), signOut(photoAuth)]);
}

// ==================== CONVERTERS ====================

export function docToDriverAccount(
  id: string,
  data: Record<string, unknown>,
): RegisteredDriverAccount {
  const isOnlineBool = data.isOnline === true;
  const rawStatus = String(data.status || '');
  const resolvedStatus: RegisteredDriverAccount['status'] =
    rawStatus === 'online' ||
    rawStatus === 'offline' ||
    rawStatus === 'aktif' ||
    rawStatus === 'disetujui'
      ? rawStatus
      : isOnlineBool
        ? 'online'
        : 'offline';
  const lastLocRaw =
    data.lastLocation && typeof data.lastLocation === 'object'
      ? (data.lastLocation as Record<string, unknown>)
      : null;
  const lat = Number(data.lat ?? lastLocRaw?.latitude ?? 0);
  const lng = Number(data.lng ?? lastLocRaw?.longitude ?? 0);
  const fotoSelfieId = data.fotoSelfieId ? String(data.fotoSelfieId) : undefined;
  const fotoSimId = data.fotoSimId ? String(data.fotoSimId) : undefined;
  const fotoMotorId = data.fotoMotorId ? String(data.fotoMotorId) : undefined;
  const fotoQrisId = data.fotoQrisId ? String(data.fotoQrisId) : undefined;

  return {
    id,
    uid: String(data.uid || id),
    nama: String(data.nama || data.fullName || 'Driver MUBA DELIVERY FOOD'),
    noHp: String(data.noHp || data.phone || ''),
    fullName: String(data.fullName || data.nama || 'Driver MUBA DELIVERY FOOD'),
    birthPlace: String(data.birthPlace || ''),
    birthDate: String(data.birthDate || ''),
    email: String(data.email || ''),
    phone: String(data.phone || data.noHp || ''),
    normalizedPhone: String(data.normalizedPhone || ''),
    vehicleName: String(data.vehicleName || ''),
    vehicleColor: String(data.vehicleColor || ''),
    plateNumber: String(data.plateNumber || data.plat || ''),
    motorPhotoUrl: String(data.motorPhotoUrl || fotoMotorId || ''),
    simCPhotoUrl: data.simCPhotoUrl
      ? String(data.simCPhotoUrl)
      : fotoSimId || undefined,
    selfiePhotoUrl: String(data.selfiePhotoUrl || fotoSelfieId || ''),
    fotoSelfieId,
    fotoSimId,
    fotoMotorId,
    fotoQrisId,
    fotoSelfieGudang: data.fotoSelfieGudang === 'gudang2' ? 'gudang2' : undefined,
    pinHash: data.pinHash ? String(data.pinHash) : undefined,
    rememberLogin: true,
    role: 'driver',
    status: resolvedStatus,
    isApproved: data.isApproved !== false,
    isEnabled: Boolean(data.isEnabled ?? data.goOnlineUnlocked),
    walletBalance: Number(data.walletBalance || 0),
    todayEarnings: Number(data.todayEarnings || 0),
    weekEarnings: Number(data.weekEarnings || 0),
    totalDelivered: Number(data.totalDelivered || 0),
    isOnline: isOnlineBool,
    goOnline:
      typeof data.goOnline === 'boolean'
        ? data.goOnline
        : Boolean(data.goOnlineUnlocked ?? data.isEnabled),
    isAvailable:
      typeof data.isAvailable === 'boolean' ? data.isAvailable : isOnlineBool,
    rating: Number(data.rating || 4.9),
    lat,
    lng,
    accuracy: typeof data.accuracy === 'number' ? data.accuracy : undefined,
    lastWithdrawalAmount:
      typeof data.lastWithdrawalAmount === 'number'
        ? data.lastWithdrawalAmount
        : undefined,
    lastWithdrawalBank: data.lastWithdrawalBank
      ? String(data.lastWithdrawalBank)
      : undefined,
    lastWithdrawalAccount: data.lastWithdrawalAccount
      ? String(data.lastWithdrawalAccount)
      : undefined,
    lastWithdrawalAt: data.lastWithdrawalAt
      ? String(data.lastWithdrawalAt)
      : undefined,
    activePackage:
      data.activePackage === 'GEMINI' ||
      data.activePackage === 'HEMAT' ||
      data.activePackage === 'MUBA' ||
      data.activePackage === 'PRIORITAS'
        ? data.activePackage
        : data.paketAktif === 'GEMINI' ||
            data.paketAktif === 'HEMAT' ||
            data.paketAktif === 'MUBA' ||
            data.paketAktif === 'PRIORITAS'
          ? data.paketAktif
          : '',
    paketAktif:
      data.paketAktif === 'GEMINI' ||
      data.paketAktif === 'HEMAT' ||
      data.paketAktif === 'MUBA' ||
      data.paketAktif === 'PRIORITAS'
        ? data.paketAktif
        : data.activePackage === 'GEMINI' ||
            data.activePackage === 'HEMAT' ||
            data.activePackage === 'MUBA' ||
            data.activePackage === 'PRIORITAS'
          ? data.activePackage
          : '',
    packageStatus:
      data.packageStatus === 'pending' ||
      data.packageStatus === 'active' ||
      data.packageStatus === 'rejected' ||
      data.packageStatus === 'expired'
        ? data.packageStatus
        : 'none',
    packageActivatedAtMs: Number(data.packageActivatedAtMs || 0),
    packageExpiredAtMs: Number(data.packageExpiredAtMs || 0),
    goOnlineUnlocked: Boolean(data.goOnlineUnlocked ?? data.isEnabled),
    goOnlineExpiresAt:
      typeof data.goOnlineExpiresAt === 'number'
        ? data.goOnlineExpiresAt
        : Number(data.packageExpiredAtMs || 0),
    adminApprovedAt:
      typeof (data.adminApprovedAt as {toMillis?: () => number} | undefined)?.toMillis === 'function'
        ? (data.adminApprovedAt as {toMillis: () => number}).toMillis()
        : typeof data.adminApprovedAt === 'number'
          ? data.adminApprovedAt
          : undefined,
    adminApprovedBy: data.adminApprovedBy
      ? String(data.adminApprovedBy)
      : undefined,
    driverQrisImageUrl: data.driverQrisImageUrl
      ? String(data.driverQrisImageUrl)
      : fotoQrisId || undefined,
    driverQrisOwnerName: data.driverQrisOwnerName
      ? String(data.driverQrisOwnerName)
      : undefined,
    driverQrisUpdatedAt: formatOptionalTimestampLabel(data.driverQrisUpdatedAt),
    danaNumber: data.danaNumber ? String(data.danaNumber) : undefined,
    danaOwnerName: data.danaOwnerName ? String(data.danaOwnerName) : undefined,
    danaUpdatedAt: formatOptionalTimestampLabel(data.danaUpdatedAt),
    ovoNumber: data.ovoNumber ? String(data.ovoNumber) : undefined,
    ovoOwnerName: data.ovoOwnerName ? String(data.ovoOwnerName) : undefined,
    ovoUpdatedAt: formatOptionalTimestampLabel(data.ovoUpdatedAt),
    gopayNumber: data.gopayNumber ? String(data.gopayNumber) : undefined,
    gopayOwnerName: data.gopayOwnerName ? String(data.gopayOwnerName) : undefined,
    gopayUpdatedAt: formatOptionalTimestampLabel(data.gopayUpdatedAt),
    shopeepayNumber: data.shopeepayNumber
      ? String(data.shopeepayNumber)
      : undefined,
    shopeepayOwnerName: data.shopeepayOwnerName
      ? String(data.shopeepayOwnerName)
      : undefined,
    shopeepayUpdatedAt: formatOptionalTimestampLabel(data.shopeepayUpdatedAt),
    linkajaNumber: data.linkajaNumber ? String(data.linkajaNumber) : undefined,
    linkajaOwnerName: data.linkajaOwnerName
      ? String(data.linkajaOwnerName)
      : undefined,
    linkajaUpdatedAt: formatOptionalTimestampLabel(data.linkajaUpdatedAt),
    kasproNumber: data.kasproNumber ? String(data.kasproNumber) : undefined,
    kasproOwnerName: data.kasproOwnerName
      ? String(data.kasproOwnerName)
      : undefined,
    kasproUpdatedAt: formatOptionalTimestampLabel(data.kasproUpdatedAt),
    sakukuNumber: data.sakukuNumber ? String(data.sakukuNumber) : undefined,
    sakukuOwnerName: data.sakukuOwnerName
      ? String(data.sakukuOwnerName)
      : undefined,
    sakukuUpdatedAt: formatOptionalTimestampLabel(data.sakukuUpdatedAt),
    dokuNumber: data.dokuNumber ? String(data.dokuNumber) : undefined,
    dokuOwnerName: data.dokuOwnerName ? String(data.dokuOwnerName) : undefined,
    dokuUpdatedAt: formatOptionalTimestampLabel(data.dokuUpdatedAt),
    isakuNumber: data.isakuNumber ? String(data.isakuNumber) : undefined,
    isakuOwnerName: data.isakuOwnerName
      ? String(data.isakuOwnerName)
      : undefined,
    isakuUpdatedAt: formatOptionalTimestampLabel(data.isakuUpdatedAt),
    jagoNumber: data.jagoNumber ? String(data.jagoNumber) : undefined,
    jagoOwnerName: data.jagoOwnerName ? String(data.jagoOwnerName) : undefined,
    jagoUpdatedAt: formatOptionalTimestampLabel(data.jagoUpdatedAt),
    brimoNumber: data.brimoNumber ? String(data.brimoNumber) : undefined,
    brimoOwnerName: data.brimoOwnerName
      ? String(data.brimoOwnerName)
      : undefined,
    brimoUpdatedAt: formatOptionalTimestampLabel(data.brimoUpdatedAt),
    bcaNumber: data.bcaNumber ? String(data.bcaNumber) : undefined,
    bcaOwnerName: data.bcaOwnerName ? String(data.bcaOwnerName) : undefined,
    bcaUpdatedAt: formatOptionalTimestampLabel(data.bcaUpdatedAt),
    seabankNumber: data.seabankNumber ? String(data.seabankNumber) : undefined,
    seabankOwnerName: data.seabankOwnerName
      ? String(data.seabankOwnerName)
      : undefined,
    seabankUpdatedAt: formatOptionalTimestampLabel(data.seabankUpdatedAt),
    bluNumber: data.bluNumber ? String(data.bluNumber) : undefined,
    bluOwnerName: data.bluOwnerName ? String(data.bluOwnerName) : undefined,
    bluUpdatedAt: formatOptionalTimestampLabel(data.bluUpdatedAt),
    bniNumber: data.bniNumber ? String(data.bniNumber) : undefined,
    bniOwnerName: data.bniOwnerName ? String(data.bniOwnerName) : undefined,
    bniUpdatedAt: formatOptionalTimestampLabel(data.bniUpdatedAt),
    mandiriNumber: data.mandiriNumber ? String(data.mandiriNumber) : undefined,
    mandiriOwnerName: data.mandiriOwnerName
      ? String(data.mandiriOwnerName)
      : undefined,
    mandiriUpdatedAt: formatOptionalTimestampLabel(data.mandiriUpdatedAt),
    bsiNumber: data.bsiNumber ? String(data.bsiNumber) : undefined,
    bsiOwnerName: data.bsiOwnerName ? String(data.bsiOwnerName) : undefined,
    bsiUpdatedAt: formatOptionalTimestampLabel(data.bsiUpdatedAt),
    createdAt: '',
    updatedAt: '',
  };
}

export function docToWarung(
  id: string,
  data: Record<string, unknown>,
): WarungInfo {
  const coords = (data.coords as LatLng) || {lat: -2.8828, lng: 103.8461};
  return {
    id: String(data.warungId || id),
    name: String(data.name || ''),
    address: String(data.address || ''),
    coords: {
      lat: Number(coords.lat || -2.8828),
      lng: Number(coords.lng || 103.8461),
    },
    isOpen: data.isOpen !== false,
    isVerified: data.isVerified !== false,
    rating: Number(data.rating || 4.9),
    reviewCount: Number(data.reviewCount || 0),
    categoryLabel: String(data.categoryLabel || ''),
    ownerUid: data.ownerUid ? String(data.ownerUid) : undefined,
  };
}

export function docToFoodItem(
  id: string,
  data: Record<string, unknown>,
): FoodItem {
  const coords = (data.restaurantCoords as LatLng) || {
    lat: -2.8828,
    lng: 103.8461,
  };
  const resolvedFoodCategory =
    (data.foodCategory as FoodCategory) ||
    (data.category as FoodCategory) ||
    FoodCategory.MAKANAN_BERAT;
  const resolvedBookFilter = data.bookFilter
    ? (String(data.bookFilter) as FoodItem['bookFilter'])
    : data.foodCategory && data.category
      ? (String(data.category) as FoodItem['bookFilter'])
      : undefined;
  return {
    id,
    warungId: String(data.warungId || VERIFIED_AMOEBA_WARUNG.id),
    name: String(data.name || ''),
    restaurantName: String(data.restaurantName || AMOEBA_OFFICIAL_INFO.name),
    restaurantAddress: String(
      data.restaurantAddress || AMOEBA_OFFICIAL_INFO.address,
    ),
    restaurantCoords: {
      lat: Number(coords.lat || -2.8828),
      lng: Number(coords.lng || 103.8461),
    },
    restaurantPhone: data.restaurantPhone
      ? String(data.restaurantPhone)
      : AMOEBA_OFFICIAL_INFO.phone,
    restaurantIg: data.restaurantIg
      ? String(data.restaurantIg)
      : undefined,
    category: resolvedFoodCategory,
    price: Number(data.price || 0),
    stock: Number(data.stock ?? 50),
    prepTimeMinutes: Number(data.prepTimeMinutes || 12),
    rating: Number(data.rating || 4.9),
    description: String(data.description || ''),
    imageUrl: String(data.imageUrl || data.photoURL || ''),
    photoURL: String(data.photoURL || data.imageUrl || ''),
    merchantName: data.merchantName
      ? String(data.merchantName)
      : String(data.restaurantName || AMOEBA_OFFICIAL_INFO.name),
    merchantAddress: data.merchantAddress
      ? String(data.merchantAddress)
      : String(data.restaurantAddress || AMOEBA_OFFICIAL_INFO.address),
    merchantWA: data.merchantWA ? String(data.merchantWA) : undefined,
    isAvailable: data.isAvailable !== false,
    orderIndex:
      typeof data.orderIndex === 'number' ? data.orderIndex : undefined,
    bookChapter: data.bookChapter ? String(data.bookChapter) : undefined,
    bookFilter: resolvedBookFilter,
    bookFilters: Array.isArray(data.bookFilters)
      ? (data.bookFilters.map(String) as FoodItem['bookFilters'])
      : resolvedBookFilter
        ? [resolvedBookFilter]
        : undefined,
    bookResto: data.bookResto
      ? (String(data.bookResto) as FoodItem['bookResto'])
      : String(data.restaurantName || '').includes('Infinity')
        ? 'Infinity Chicken'
        : 'Amoeba Resto & Coffee',
    ownerUid: data.ownerUid ? String(data.ownerUid) : undefined,
  };
}

export function docToActiveOrder(
  id: string,
  data: Record<string, unknown>,
): ActiveOrder {
  const createdAtRaw = data.createdAt as
    | {toMillis?: () => number}
    | undefined;
  const derivedCreatedAtMs =
    typeof data.createdAtMs === 'number' && data.createdAtMs > 0
      ? data.createdAtMs
      : createdAtRaw && typeof createdAtRaw.toMillis === 'function'
        ? createdAtRaw.toMillis()
        : 0;
  const pickup = data.pickupLocation as LocationPoint;
  const dropoff = data.dropoffLocation as LocationPoint;

  return {
    id,
    orderId: data.orderId ? String(data.orderId) : id,
    customerUid: data.customerUid ? String(data.customerUid) : undefined,
    customerId: data.customerId
      ? String(data.customerId)
      : data.customerUid
        ? String(data.customerUid)
        : undefined,
    driverUid: data.driverUid ? String(data.driverUid) : undefined,
    driverId: data.driverId
      ? String(data.driverId)
      : data.driverUid
        ? String(data.driverUid)
        : undefined,
    warungId: String(data.warungId || ''),
    customerName: String(data.customerName || data.customerNama || 'Customer'),
    customerNama: data.customerNama ? String(data.customerNama) : String(data.customerName || 'Customer'),
    customerPhone: data.customerPhone ? String(data.customerPhone) : undefined,
    customerEmail: data.customerEmail ? String(data.customerEmail) : undefined,
    items: Array.isArray(data.items)
      ? (data.items as ActiveOrder['items'])
      : [],
    subtotal: Number(data.subtotal || 0),
    deliveryFeeEstimate: Number(data.deliveryFeeEstimate ?? data.ongkir ?? 5000),
    discountAmount: Number(data.discountAmount || 0),
    totalEstimate: Number(data.totalEstimate ?? data.totalHarga ?? 5000),
    totalHarga: Number(data.totalHarga ?? data.totalEstimate ?? 5000),
    ongkir: Number(data.ongkir ?? data.deliveryFeeEstimate ?? 5000),
    pickupLocation: pickup,
    dropoffLocation: dropoff,
    restoLat: Number(data.restoLat ?? pickup?.coords?.lat ?? 0),
    restoLng: Number(data.restoLng ?? pickup?.coords?.lng ?? 0),
    customerLat: Number(data.customerLat ?? dropoff?.coords?.lat ?? 0),
    customerLng: Number(data.customerLng ?? dropoff?.coords?.lng ?? 0),
    status: (data.status as OrderStatus) || OrderStatus.MENUNGGU_DRIVER,
    tampilDiCustomer:
      typeof data.tampilDiCustomer === 'boolean' ? data.tampilDiCustomer : true,
    masukRiwayatDriver: Boolean(data.masukRiwayatDriver),
    createdAt: String(data.createdAtLabel || ''),
    dateLabel: String(data.dateLabel || 'Hari ini'),
    createdAtMs: derivedCreatedAtMs,
    driverAccepted: Boolean(data.driverAccepted),
    driverName: String(data.driverName || data.driverNama || ''),
    driverNama: data.driverNama ? String(data.driverNama) : undefined,
    driverFullName: data.driverFullName ? String(data.driverFullName) : undefined,
    driverVehicleName: data.driverVehicleName
      ? String(data.driverVehicleName)
      : undefined,
    driverVehicleColor: data.driverVehicleColor
      ? String(data.driverVehicleColor)
      : undefined,
    driverPlate: String(data.driverPlate || ''),
    driverPhotoUrl: data.driverPhotoUrl ? String(data.driverPhotoUrl) : undefined,
    driverMotorPhotoUrl: data.driverMotorPhotoUrl
      ? String(data.driverMotorPhotoUrl)
      : undefined,
    driverPhone: data.driverPhone ? String(data.driverPhone) : undefined,
    driverBirthPlace: data.driverBirthPlace
      ? String(data.driverBirthPlace)
      : undefined,
    driverBirthDate: data.driverBirthDate
      ? String(data.driverBirthDate)
      : undefined,
    driverEmail: data.driverEmail ? String(data.driverEmail) : undefined,
    driverRating: Number(data.driverRating || 4.9),
    rejectedReason: data.rejectedReason
      ? String(data.rejectedReason)
      : data.alasanTolak
        ? String(data.alasanTolak)
        : undefined,
    alasanTolak: data.alasanTolak
      ? String(data.alasanTolak)
      : data.rejectedReason
        ? String(data.rejectedReason)
        : undefined,
    etaMinutes: Number(data.etaMinutes || 10),
    distanceKm: Number(data.distanceKm ?? data.jarak ?? 1),
    jarak: Number(data.jarak ?? data.distanceKm ?? 1),
    paymentMethod: data.paymentMethod
      ? String(data.paymentMethod)
      : data.metodeBayar
        ? String(data.metodeBayar)
        : 'cod',
    paymentMethodLabel: data.paymentMethodLabel
      ? String(data.paymentMethodLabel)
      : data.metodeBayar
        ? String(data.metodeBayar)
        : 'Bayar Tunai (COD)',
    paymentMethodSavedAt: formatOptionalTimestampLabel(
      data.paymentMethodSavedAt,
    ),
    metodeBayar: data.metodeBayar
      ? String(data.metodeBayar)
      : data.paymentMethodLabel
        ? String(data.paymentMethodLabel)
        : data.paymentMethod
          ? String(data.paymentMethod)
          : 'Bayar Tunai (COD)',
    paymentConfirmed: Boolean(data.paymentConfirmed),
    paidAtLabel: data.paidAtLabel ? String(data.paidAtLabel) : undefined,
    acceptedAtLabel: data.acceptedAtLabel
      ? String(data.acceptedAtLabel)
      : undefined,
    updatedAtLabel: formatStepTimestampLabel(data.updatedAt),
    customerRating:
      typeof data.customerRating === 'number' ? data.customerRating : undefined,
    customerReview: data.customerReview
      ? String(data.customerReview)
      : undefined,
    patokanWarungDetail: data.patokanWarungDetail
      ? sanitizePatokanText(String(data.patokanWarungDetail))
      : undefined,
    patokanWarungDetailUpdatedAt: formatOptionalTimestampLabel(
      data.patokanWarungDetailUpdatedAt,
    ),
    patokanAlamatPemesananDetail: data.patokanAlamatPemesananDetail
      ? sanitizePatokanText(String(data.patokanAlamatPemesananDetail))
      : undefined,
    patokanAlamatPemesananDetailUpdatedAt: formatOptionalTimestampLabel(
      data.patokanAlamatPemesananDetailUpdatedAt,
    ),
    priorityOnly: Boolean(data.priorityOnly),
    priorityExpiresAtMs:
      typeof data.priorityExpiresAtMs === 'number'
        ? data.priorityExpiresAtMs
        : undefined,
    dispatchMode:
      data.dispatchMode === 'PRIORITAS_ONLY' ? 'PRIORITAS_ONLY' : 'NORMAL',
    targetPriorityUids: Array.isArray(data.targetPriorityUids)
      ? data.targetPriorityUids.map(String)
      : [],
  };
}

// ==================== FIRESTORE WRITE OPERATIONS ====================

export async function syncVerifiedAmoebaToFirestore(
  ownerUid: string,
): Promise<void> {
  if (!ownerUid || isFirestoreWriteQuotaTripped()) return;
  const isAdminSnap = await getDoc(doc(db, 'admins', ownerUid)).catch(
    () => null,
  );
  const userIsAdmin = Boolean(isAdminSnap?.exists());

  // 1. Ensure parent merchants/Amoeba Resto & Coffee exists & is up-to-date
  const merchantRef = doc(db, 'merchants', MERCHANT_AMOEBA_DOC_ID);
  const existingMerchant = await getDoc(merchantRef).catch(() => null);
  const merchantOwner = existingMerchant?.exists()
    ? String(existingMerchant.data().ownerUid || '')
    : '';
  if (
    !existingMerchant?.exists() ||
    userIsAdmin ||
    merchantOwner === ownerUid
  ) {
    try {
      await setDoc(
        merchantRef,
        stripUndefinedDeep({
          id: MERCHANT_AMOEBA_DOC_ID,
          warungId: VERIFIED_AMOEBA_WARUNG.id,
          name: AMOEBA_OFFICIAL_INFO.name,
          address: AMOEBA_OFFICIAL_INFO.address,
          phone: AMOEBA_OFFICIAL_INFO.phone,
          ig: AMOEBA_OFFICIAL_INFO.ig,
          coords: AMOEBA_OFFICIAL_INFO.coords,
          isOpen: existingMerchant?.exists()
            ? Boolean(existingMerchant.data().isOpen ?? true)
            : true,
          isVerified: true,
          rating: existingMerchant?.exists()
            ? Number(existingMerchant.data().rating || VERIFIED_AMOEBA_WARUNG.rating)
            : VERIFIED_AMOEBA_WARUNG.rating,
          reviewCount: existingMerchant?.exists()
            ? Number(existingMerchant.data().reviewCount ?? VERIFIED_AMOEBA_WARUNG.reviewCount)
            : VERIFIED_AMOEBA_WARUNG.reviewCount,
          categoryLabel: VERIFIED_AMOEBA_WARUNG.categoryLabel,
          ownerUid: merchantOwner || ownerUid,
          updatedAt: serverTimestamp(),
        }),
      );
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `merchants/${MERCHANT_AMOEBA_DOC_ID}`,
      );
    }
  }

  // Inspect existing menus so we ONLY create missing docs or update docs that actually changed
  const existingMenusMap = new Map<string, Record<string, unknown>>();
  const existingMenusSnap = await getDocs(collection(db, 'menus')).catch(
    () => null,
  );
  if (existingMenusSnap) {
    for (const d of existingMenusSnap.docs) {
      existingMenusMap.set(d.id, d.data());
    }
  }

  const existingMerchantMenusMap = new Map<string, Record<string, unknown>>();
  const existingMerchantMenusSnap = await getDocs(
    collection(db, 'merchants', MERCHANT_AMOEBA_DOC_ID, 'menus'),
  ).catch(() => null);
  if (existingMerchantMenusSnap) {
    for (const d of existingMerchantMenusSnap.docs) {
      existingMerchantMenusMap.set(d.id, d.data());
    }
  }

  const needsMenuSync = (
    existing: Record<string, unknown> | undefined,
    item: FoodItem,
  ): boolean => {
    if (!existing) return true;
    return (
      String(existing.name || '') !== item.name ||
      Number(existing.price ?? -1) !== item.price ||
      String(existing.restaurantAddress || '') !== item.restaurantAddress ||
      String(existing.bookChapter || '') !== (item.bookChapter || '')
    );
  };

  const chunkSize = 200;

  // 3. Write missing/changed items to merchants/Amoeba Resto & Coffee/menus
  for (let i = 0; i < VERIFIED_AMOEBA_MENU_ITEMS.length; i += chunkSize) {
    const chunk = VERIFIED_AMOEBA_MENU_ITEMS.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    let writeCount = 0;

    for (const item of chunk) {
      const existingData = existingMerchantMenusMap.get(item.id);
      const docOwner = existingData ? String(existingData.ownerUid || '') : '';
      if (docOwner && !userIsAdmin && docOwner !== ownerUid) {
        continue;
      }
      if (!needsMenuSync(existingData, item)) {
        continue;
      }
      const resolvedOwner = docOwner || ownerUid;
      const photoUrlClean = sanitizePhotoUrlForFirestore(item.imageUrl);
      const merchantMenuRef = doc(
        db,
        'merchants',
        MERCHANT_AMOEBA_DOC_ID,
        'menus',
        item.id,
      );
      batch.set(
        merchantMenuRef,
        stripUndefinedDeep({
          id: item.id,
          warungId: item.warungId,
          name: item.name,
          category: item.bookFilter || String(item.category),
          price: item.price,
          photoURL: photoUrlClean,
          isAvailable: item.isAvailable !== false,
          orderIndex: item.orderIndex ?? 0,
          restaurantName: item.restaurantName,
          restaurantAddress: item.restaurantAddress,
          restaurantCoords: item.restaurantCoords,
          restaurantPhone: item.restaurantPhone || AMOEBA_OFFICIAL_INFO.phone,
          restaurantIg: item.restaurantIg || AMOEBA_OFFICIAL_INFO.ig,
          foodCategory: item.category,
          stock: item.stock,
          prepTimeMinutes: item.prepTimeMinutes,
          rating: item.rating,
          description: item.description,
          imageUrl: photoUrlClean,
          bookChapter: item.bookChapter || '',
          bookFilter: item.bookFilter || '',
          bookFilters: item.bookFilters || [],
          bookResto: item.bookResto || AMOEBA_OFFICIAL_INFO.name,
          ownerUid: resolvedOwner,
          updatedAt: serverTimestamp(),
        }),
      );
      writeCount += 1;
    }

    if (writeCount > 0) {
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.WRITE,
          `merchants/${MERCHANT_AMOEBA_DOC_ID}/menus`,
        );
      }
    }
  }

  // 4. Keep legacy/shared top-level `menus` synchronized cleanly (only missing/changed)
  for (let i = 0; i < VERIFIED_AMOEBA_MENU_ITEMS.length; i += chunkSize) {
    const chunk = VERIFIED_AMOEBA_MENU_ITEMS.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    let writeCount = 0;

    for (const item of chunk) {
      const existingData = existingMenusMap.get(item.id);
      const docOwner = existingData ? String(existingData.ownerUid || '') : '';
      if (docOwner && !userIsAdmin && docOwner !== ownerUid) {
        continue;
      }
      if (!needsMenuSync(existingData, item)) {
        continue;
      }
      const resolvedOwner = docOwner || ownerUid;
      const menuRef = doc(db, 'menus', item.id);
      batch.set(
        menuRef,
        stripUndefinedDeep({
          id: item.id,
          warungId: item.warungId,
          name: item.name,
          restaurantName: item.restaurantName,
          restaurantAddress: item.restaurantAddress,
          restaurantCoords: item.restaurantCoords,
          restaurantPhone: item.restaurantPhone || AMOEBA_OFFICIAL_INFO.phone,
          restaurantIg: item.restaurantIg || AMOEBA_OFFICIAL_INFO.ig,
          category: item.category,
          price: item.price,
          stock: item.stock,
          prepTimeMinutes: item.prepTimeMinutes,
          rating: item.rating,
          description: item.description,
          imageUrl: sanitizePhotoUrlForFirestore(item.imageUrl),
          isAvailable: item.isAvailable !== false,
          orderIndex: item.orderIndex ?? 0,
          bookChapter: item.bookChapter || '',
          bookFilter: item.bookFilter || '',
          bookFilters: item.bookFilters || [],
          bookResto: item.bookResto || AMOEBA_OFFICIAL_INFO.name,
          ownerUid: resolvedOwner,
          updatedAt: serverTimestamp(),
        }),
      );
      writeCount += 1;
    }

    if (writeCount > 0) {
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'menus');
      }
    }
  }

  // 4. Ensure parent merchants/Infinity Chicken exists & is up-to-date
  const infMerchantRef = doc(db, 'merchants', MERCHANT_INFINITY_DOC_ID);
  const existingInfMerchant = await getDoc(infMerchantRef).catch(() => null);
  const infMerchantOwner = existingInfMerchant?.exists()
    ? String(existingInfMerchant.data().ownerUid || '')
    : '';
  if (
    !existingInfMerchant?.exists() ||
    userIsAdmin ||
    infMerchantOwner === ownerUid
  ) {
    try {
      await setDoc(
        infMerchantRef,
        stripUndefinedDeep({
          id: MERCHANT_INFINITY_DOC_ID,
          warungId: VERIFIED_INFINITY_WARUNG.id,
          name: INFINITY_OFFICIAL_INFO.name,
          address: INFINITY_OFFICIAL_INFO.address,
          phone: INFINITY_OFFICIAL_INFO.phone,
          ig: '-',
          coords: INFINITY_OFFICIAL_INFO.coords,
          isOpen: existingInfMerchant?.exists()
            ? Boolean(existingInfMerchant.data().isOpen ?? true)
            : true,
          isVerified: true,
          rating: existingInfMerchant?.exists()
            ? Number(existingInfMerchant.data().rating || VERIFIED_INFINITY_WARUNG.rating)
            : VERIFIED_INFINITY_WARUNG.rating,
          reviewCount: existingInfMerchant?.exists()
            ? Number(existingInfMerchant.data().reviewCount ?? VERIFIED_INFINITY_WARUNG.reviewCount)
            : VERIFIED_INFINITY_WARUNG.reviewCount,
          categoryLabel:
            VERIFIED_INFINITY_WARUNG.categoryLabel ||
            'Ayam Goreng Krispi & Ayam Geprek · 13 Menu Asli',
          ownerUid: infMerchantOwner || ownerUid,
          updatedAt: serverTimestamp(),
        }),
      );
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `merchants/${MERCHANT_INFINITY_DOC_ID}`,
      );
    }
  }

  // 7. Write missing/changed Infinity items to merchants/Infinity Chicken/menus & top-level menus
  const existingInfMenusMap = new Map<string, Record<string, unknown>>();
  const existingInfMenusSnap = await getDocs(
    collection(db, 'merchants', MERCHANT_INFINITY_DOC_ID, 'menus'),
  ).catch(() => null);
  if (existingInfMenusSnap) {
    for (const d of existingInfMenusSnap.docs) {
      existingInfMenusMap.set(d.id, d.data());
    }
  }

  const infBatch = writeBatch(db);
  let infWriteCount = 0;

  for (const item of VERIFIED_INFINITY_MENU_ITEMS) {
    const photoUrlClean = sanitizePhotoUrlForFirestore(item.imageUrl);
    const existingInfData = existingInfMenusMap.get(item.id);
    const infMerchantOwnerDoc = existingInfData
      ? String(existingInfData.ownerUid || '')
      : '';
    if (
      (!infMerchantOwnerDoc || userIsAdmin || infMerchantOwnerDoc === ownerUid) &&
      needsMenuSync(existingInfData, item)
    ) {
      const resolvedOwner = infMerchantOwnerDoc || ownerUid;
      infBatch.set(
        doc(db, 'merchants', MERCHANT_INFINITY_DOC_ID, 'menus', item.id),
        stripUndefinedDeep({
          id: item.id,
          warungId: item.warungId,
          name: item.name,
          category: item.bookFilter || String(item.category),
          price: item.price,
          photoURL: photoUrlClean,
          isAvailable: item.isAvailable !== false,
          orderIndex: item.orderIndex ?? 141,
          restaurantName: item.restaurantName,
          restaurantAddress: item.restaurantAddress,
          restaurantCoords: item.restaurantCoords,
          restaurantPhone: INFINITY_OFFICIAL_INFO.phone,
          restaurantIg: '-',
          merchantName: INFINITY_OFFICIAL_INFO.name,
          merchantAddress: INFINITY_OFFICIAL_INFO.address,
          merchantWA: INFINITY_OFFICIAL_INFO.phone,
          foodCategory: item.category,
          stock: item.stock,
          prepTimeMinutes: item.prepTimeMinutes,
          rating: item.rating,
          description: item.description,
          imageUrl: photoUrlClean,
          bookChapter: item.bookChapter || '',
          bookFilter: item.bookFilter || '',
          bookFilters: item.bookFilters || [],
          bookResto: 'Infinity Chicken',
          ownerUid: resolvedOwner,
          updatedAt: serverTimestamp(),
        }),
      );
      infWriteCount += 1;
    }

    const existingLegacyInfData = existingMenusMap.get(item.id);
    const legacyInfOwner = existingLegacyInfData
      ? String(existingLegacyInfData.ownerUid || '')
      : '';
    if (
      (!legacyInfOwner || userIsAdmin || legacyInfOwner === ownerUid) &&
      needsMenuSync(existingLegacyInfData, item)
    ) {
      const resolvedLegacyOwner = legacyInfOwner || ownerUid;
      infBatch.set(
        doc(db, 'menus', item.id),
        stripUndefinedDeep({
          id: item.id,
          warungId: item.warungId,
          name: item.name,
          restaurantName: item.restaurantName,
          restaurantAddress: item.restaurantAddress,
          restaurantCoords: item.restaurantCoords,
          restaurantPhone: INFINITY_OFFICIAL_INFO.phone,
          restaurantIg: '-',
          merchantName: INFINITY_OFFICIAL_INFO.name,
          merchantAddress: INFINITY_OFFICIAL_INFO.address,
          merchantWA: INFINITY_OFFICIAL_INFO.phone,
          category: item.category,
          price: item.price,
          stock: item.stock,
          prepTimeMinutes: item.prepTimeMinutes,
          rating: item.rating,
          description: item.description,
          imageUrl: photoUrlClean,
          photoURL: photoUrlClean,
          isAvailable: item.isAvailable !== false,
          orderIndex: item.orderIndex ?? 141,
          bookChapter: item.bookChapter || '',
          bookFilter: item.bookFilter || '',
          bookFilters: item.bookFilters || [],
          bookResto: 'Infinity Chicken',
          ownerUid: resolvedLegacyOwner,
          updatedAt: serverTimestamp(),
        }),
      );
      infWriteCount += 1;
    }
  }

  if (infWriteCount > 0) {
    try {
      await infBatch.commit();
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `merchants/${MERCHANT_INFINITY_DOC_ID}/menus`,
      );
    }
  }
}

export const syncVerifiedRestosToFirestore = syncVerifiedAmoebaToFirestore;

export async function saveCustomerProfileInFirestore(params: {
  customerId: string;
  email?: string;
  nama: string;
  noHp?: string;
  alamat?: string;
}): Promise<void> {
  if (!params.customerId || isFirestoreWriteQuotaTripped()) return;
  const userRef = doc(db, 'users', params.customerId);
  const cleanEmail = (params.email || '').trim().slice(0, 160);
  const cleanNama = params.nama.trim().slice(0, 120);
  const cleanNoHp = (params.noHp || '').trim().slice(0, 30);
  const cleanAlamat = (params.alamat || '').trim().slice(0, 350);

  try {
    await simpanProfilCustomer(params.customerId, {
      nama: cleanNama,
      noHp: cleanNoHp,
      email: cleanEmail,
      alamat: cleanAlamat,
    }).catch(() => {});

    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      if (isFirestoreWriteQuotaTripped()) return;
      await setDoc(userRef, {
        uid: params.customerId,
        customerName: cleanNama,
        email: cleanEmail,
        nama: cleanNama,
        noHp: cleanNoHp,
        alamat: cleanAlamat,
        soundEnabled: true,
        vibrateEnabled: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data();
      if (
        String(existing.email || '') === cleanEmail &&
        String(existing.nama || '') === cleanNama &&
        String(existing.customerName || '') === cleanNama &&
        String(existing.noHp || '') === cleanNoHp &&
        String(existing.alamat || '') === cleanAlamat
      ) {
        return;
      }
      if (isFirestoreWriteQuotaTripped()) return;
      await updateDoc(userRef, {
        email: cleanEmail,
        nama: cleanNama,
        customerName: cleanNama,
        noHp: cleanNoHp,
        alamat: cleanAlamat,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `users/${params.customerId}`,
    );
  }
}

export async function createOrderInFirestore(
  order: ActiveOrder,
  customerUid: string,
): Promise<void> {
  if (isFirestoreWriteQuotaTripped()) return;
  const sanitizedItems = order.items.map((ci) => ({
    ...ci,
    food: {
      ...ci.food,
      imageUrl: sanitizePhotoUrlForFirestore(ci.food.imageUrl),
    },
  }));

  const paymentCode =
    order.paymentMethod === 'qris_ewallet_driver' ||
    order.paymentMethod === 'cod'
      ? order.paymentMethod
      : 'cod';
  const paymentLabel =
    order.paymentMethodLabel ||
    order.metodeBayar ||
    (paymentCode === 'qris_ewallet_driver'
      ? 'Bayar Via QRIS / E-Wallet Driver'
      : 'Bayar Tunai (COD)');

  const cleanPatokanWarung = order.patokanWarungDetail
    ? sanitizePatokanText(order.patokanWarungDetail)
    : '';
  const cleanPatokanAlamat = order.patokanAlamatPemesananDetail
    ? sanitizePatokanText(order.patokanAlamatPemesananDetail)
    : '';

  // Deteksi real-time Driver Paket PRIORITAS aktif & online di DRIVER_DB (ojek-online-sekayu)
  let targetPriorityUids: string[] = [];
  const nowOrderMs = order.createdAtMs ?? Date.now();
  try {
    await ensureDriverDbAuth();
    const onlineDriversSnap = await getDocs(
      query(driverCollectionRef(), where('isOnline', '==', true)),
    );
    targetPriorityUids = onlineDriversSnap.docs
      .filter((d) => {
        const dd = d.data();
        return (
          dd.isOnline === true &&
          dd.goOnline !== false &&
          (dd.goOnline === true ||
            dd.goOnlineUnlocked === true ||
            dd.isEnabled === true) &&
          dd.activePackage === 'PRIORITAS' &&
          typeof dd.packageExpiredAtMs === 'number' &&
          dd.packageExpiredAtMs > nowOrderMs
        );
      })
      .map((d) => d.id)
      .slice(0, 30);
  } catch {
    targetPriorityUids = [];
  }

  const priorityOnly = targetPriorityUids.length > 0;
  const dispatchMode = priorityOnly ? ('PRIORITAS_ONLY' as const) : ('NORMAL' as const);
  const priorityExpiresAtMs = priorityOnly ? nowOrderMs + 60_000 : 0;

  const payload = stripUndefinedDeep({
    id: order.id,
    orderId: order.id,
    customerUid,
    customerId: customerUid,
    driverUid: '',
    driverId: '',
    warungId: order.warungId,
    customerName: order.customerName,
    customerNama: order.customerNama || order.customerName,
    customerPhone: order.customerPhone || '',
    customerEmail: order.customerEmail || '',
    items: sanitizedItems,
    subtotal: order.subtotal,
    deliveryFeeEstimate: order.deliveryFeeEstimate,
    discountAmount: 0,
    totalEstimate: order.totalEstimate,
    totalHarga: order.totalEstimate,
    ongkir: order.deliveryFeeEstimate,
    pickupLocation: order.pickupLocation,
    dropoffLocation: order.dropoffLocation,
    restoLat: order.pickupLocation.coords.lat,
    restoLng: order.pickupLocation.coords.lng,
    customerLat: order.dropoffLocation.coords.lat,
    customerLng: order.dropoffLocation.coords.lng,
    status: OrderStatus.MENUNGGU_DRIVER,
    tampilDiCustomer: true,
    masukRiwayatDriver: false,
    createdAtLabel: order.createdAt,
    dateLabel: order.dateLabel,
    createdAtMs: nowOrderMs,
    driverAccepted: false,
    driverName: order.driverName || 'Menunggu Driver MUBA DELIVERY FOOD',
    driverFullName: order.driverFullName || '',
    driverVehicleName: order.driverVehicleName || '',
    driverVehicleColor: order.driverVehicleColor || '',
    driverPlate: order.driverPlate || '-',
    driverPhotoUrl: sanitizePhotoUrlForFirestore(order.driverPhotoUrl),
    driverMotorPhotoUrl: sanitizePhotoUrlForFirestore(order.driverMotorPhotoUrl),
    driverPhone: order.driverPhone || '',
    driverBirthPlace: order.driverBirthPlace || '',
    driverBirthDate: order.driverBirthDate || '',
    driverEmail: order.driverEmail || '',
    driverRating: order.driverRating || 4.9,
    etaMinutes: order.etaMinutes,
    distanceKm: order.distanceKm,
    jarak: order.distanceKm,
    metodeBayar: paymentLabel,
    paymentMethod: paymentCode,
    paymentMethodLabel: paymentLabel,
    paymentMethodSavedAt: serverTimestamp(),
    paymentConfirmed: false,
    priorityOnly,
    priorityExpiresAtMs,
    dispatchMode,
    targetPriorityUids,
    patokanWarungDetail: cleanPatokanWarung || undefined,
    patokanWarungDetailUpdatedAt: cleanPatokanWarung
      ? serverTimestamp()
      : undefined,
    patokanAlamatPemesananDetail: cleanPatokanAlamat || undefined,
    patokanAlamatPemesananDetailUpdatedAt: cleanPatokanAlamat
      ? serverTimestamp()
      : undefined,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'orders', order.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${order.id}`);
    return;
  }

  // Kirim notifikasi ke seluruh Driver Paket PRIORITAS yang sedang online
  if (priorityOnly) {
    await Promise.all(
      targetPriorityUids.map((pUid) =>
        pushNotificationInFirestore(
          pUid,
          `Order PRIORITAS Baru (${order.id})`,
          `Pesanan dari ${order.customerName} (${order.pickupLocation.name}) dikirim khusus ke Driver Paket PRIORITAS.`,
          order.createdAt ||
            new Date().toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          'driver',
        ).catch(() => {}),
      ),
    );
  }

  // Catat ke feed aktivitas real-time Admin
  await logAdminActivityInFirestore({
    type: 'ORDER_CREATED',
    actorUid: customerUid,
    actorName: order.customerName || 'Customer MUBA',
    title: priorityOnly
      ? `Order Baru (Jalur PRIORITAS): ${order.id}`
      : `Order Baru Customer: ${order.id}`,
    description: `${order.customerName} memesan di ${order.pickupLocation.name} (Total Rp ${order.totalEstimate.toLocaleString('id-ID')})${priorityOnly ? ` · Dikirim ke ${targetPriorityUids.length} Driver Prioritas` : ''}.`,
    relatedOrderId: order.id,
  }).catch(() => {});
}

export async function decrementMenuStockBatchInFirestore(
  updates: {id: string; nextStock: number}[],
): Promise<void> {
  if (updates.length === 0 || isFirestoreWriteQuotaTripped()) return;

  const docRefs = updates.flatMap((upd) => {
    const safeStock = Math.max(0, upd.nextStock);
    const targetMerchantDoc = upd.id.startsWith('inf-')
      ? MERCHANT_INFINITY_DOC_ID
      : MERCHANT_AMOEBA_DOC_ID;
    return [
      {ref: doc(db, 'menus', upd.id), stock: safeStock},
      {
        ref: doc(db, 'merchants', targetMerchantDoc, 'menus', upd.id),
        stock: safeStock,
      },
    ];
  });

  const snaps = await Promise.all(
    docRefs.map((entry) => getDoc(entry.ref).catch(() => null)),
  );
  if (isFirestoreWriteQuotaTripped()) return;

  const batch = writeBatch(db);
  let hasWrites = false;
  snaps.forEach((snap, idx) => {
    if (snap?.exists()) {
      const currentStock = Number(snap.data().stock ?? -1);
      if (currentStock !== docRefs[idx].stock) {
        batch.update(docRefs[idx].ref, {
          stock: docRefs[idx].stock,
          updatedAt: serverTimestamp(),
        });
        hasWrites = true;
      }
    }
  });

  if (!hasWrites) return;
  try {
    await batch.commit();
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, 'menus');
    }
  }
}

function isAuthenticatedDriverUid(driverUid: string): boolean {
  const cleanUid = (driverUid || '').trim();
  const user = auth.currentUser;
  if (!cleanUid || !user || user.uid !== cleanUid) return false;
  const email = (user.email || '').toLowerCase();
  if (email.startsWith('cust_') || email.startsWith('admin_')) return false;
  return true;
}

export async function setDriverAvailableInFirestore(
  driverUid: string,
  isAvailable: boolean,
): Promise<void> {
  if (!isAuthenticatedDriverUid(driverUid) || isFirestoreWriteQuotaTripped()) return;
  try {
    await ensureDriverDbAuth();
    await ensureDriverDoc(driverUid);
    await setDoc(
      driverDocRef(driverUid),
      {
        isAvailable,
        updatedAt: serverTimestamp(),
      },
      {merge: true},
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `drivers/${driverUid}`);
  }
}

export async function acceptOrderInFirestore(
  orderId: string,
  driverUid: string,
  driverInfo: {
    fullName: string;
    vehicleName: string;
    vehicleColor: string;
    plateNumber: string;
    photoUrl?: string;
    motorPhotoUrl?: string;
    phone?: string;
    birthPlace?: string;
    birthDate?: string;
    email?: string;
    rating: number;
  },
  acceptedAtLabel = '',
): Promise<void> {
  if (isFirestoreWriteQuotaTripped()) {
    throw new Error(
      'Kuota tulis harian gratis Firestore habis (reset tengah malam UTC-8).',
    );
  }
  await ensureDriverDbAuth();
  const orderRef = doc(db, 'orders', orderId);
  const driverRef = driverDocRef(driverUid);

  try {
    const driverSnap = await getDocFromServer(driverRef).catch(() =>
      getDoc(driverRef),
    );
    const driverData = driverSnap.exists() ? driverSnap.data() : null;
    const nowMs = Date.now();
    const hasUnlockedPkg = Boolean(
      driverData &&
        driverData.goOnline !== false &&
        (driverData.goOnline === true ||
          driverData.goOnlineUnlocked === true ||
          driverData.isEnabled === true) &&
        typeof driverData.packageExpiredAtMs === 'number' &&
        driverData.packageExpiredAtMs > nowMs,
    );
    if (!hasUnlockedPkg) {
      throw new Error(
        'Akun Driver belum memiliki paket aktif atau paket sudah habis. Silakan Top Up paket terlebih dahulu.',
      );
    }

    const isPriorityDriver =
      driverData?.activePackage === 'PRIORITAS' && hasUnlockedPkg;

    await runTransaction(db, async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) {
        throw new Error('Maaf, order ini tidak ditemukan.');
      }
      const orderData = orderSnap.data();
      const existingDriverUid = String(orderData.driverUid || '').trim();
      if (
        orderData.status !== OrderStatus.MENUNGGU_DRIVER ||
        existingDriverUid !== ''
      ) {
        throw new Error('Maaf, order ini sudah diambil driver lain');
      }

      const orderCreatedMs =
        typeof orderData.createdAtMs === 'number'
          ? orderData.createdAtMs
          : typeof (orderData.createdAt as {toMillis?: () => number} | undefined)
                ?.toMillis === 'function'
            ? (orderData.createdAt as {toMillis: () => number}).toMillis()
            : 0;
      const priorityExpiresMs =
        typeof orderData.priorityExpiresAtMs === 'number' &&
        orderData.priorityExpiresAtMs > 0
          ? orderData.priorityExpiresAtMs
          : orderCreatedMs > 0
            ? orderCreatedMs + 60_000
            : 0;
      const stillInPriorityWindow =
        orderData.priorityOnly === true &&
        priorityExpiresMs > 0 &&
        Date.now() < priorityExpiresMs;

      if (stillInPriorityWindow && !isPriorityDriver) {
        throw new Error(
          'Order ini masih dalam jendela PRIORITAS 60 detik. Tunggu sebentar jika belum diambil Driver Prioritas.',
        );
      }

      tx.update(orderRef, {
        status: OrderStatus.DIPESAN,
        driverAccepted: true,
        driverUid,
        driverName: `${driverInfo.fullName} - ${driverInfo.vehicleName}`,
        driverFullName: driverInfo.fullName,
        driverVehicleName: driverInfo.vehicleName,
        driverVehicleColor: driverInfo.vehicleColor,
        driverPlate: driverInfo.plateNumber,
        driverPhotoUrl: sanitizePhotoUrlForFirestore(driverInfo.photoUrl),
        driverMotorPhotoUrl: sanitizePhotoUrlForFirestore(
          driverInfo.motorPhotoUrl,
        ),
        driverPhone: driverInfo.phone || '',
        driverBirthPlace: driverInfo.birthPlace || '',
        driverBirthDate: driverInfo.birthDate || '',
        driverEmail: driverInfo.email || '',
        driverRating: driverInfo.rating || 4.9,
        acceptedAt: serverTimestamp(),
        acceptedAtLabel:
          acceptedAtLabel ||
          new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        updatedAt: serverTimestamp(),
      });
    });

    // Driver Non-Prioritas boleh memegang hingga 3 order berjalan; Prioritas hingga 30 order
    if (driverSnap.exists() && !isPriorityDriver) {
      const driverOrdersSnap = await getDocs(
        query(collection(db, 'orders'), where('driverUid', '==', driverUid)),
      ).catch(() => null);
      const activeOngoingCount = driverOrdersSnap
        ? driverOrdersSnap.docs.filter((d) => {
            const st = String(d.data().status || '');
            return st !== OrderStatus.SELESAI && st !== OrderStatus.DITOLAK;
          }).length
        : 1;
      await setDoc(
        driverRef,
        {
          isAvailable: activeOngoingCount < 3,
          updatedAt: serverTimestamp(),
        },
        {merge: true},
      ).catch((err) => {
        console.warn('Warning setDriver availability after accept:', err);
      });
    }
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('sudah diambil driver lain') ||
        error.message.includes('paket') ||
        error.message.includes('PRIORITAS'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function rejectOrderInFirestore(
  orderId: string,
  driverUid: string,
  alasanTolak = 'Ditolak oleh Driver',
): Promise<void> {
  if (isFirestoreWriteQuotaTripped()) return;
  const cleanReason =
    alasanTolak.trim().slice(0, 200) || 'Ditolak oleh Driver';
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status: OrderStatus.DITOLAK,
      driverUid,
      driverId: driverUid,
      alasanTolak: cleanReason,
      rejectedReason: cleanReason,
      tampilDiCustomer: false,
      masukRiwayatDriver: true,
      ditolakAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function driverUpdateStatus(
  orderId: string,
  nextStatus: OrderStatus,
  options?: {
    metodeBayar?: string;
    paidAtLabel?: string;
    driverUid?: string;
  },
): Promise<void> {
  if (!orderId) {
    throw new Error('ID pesanan tidak valid.');
  }
  if (isFirestoreWriteQuotaTripped()) {
    throw new Error(
      'Kuota tulis harian Firestore penuh. Pembaruan status dibatalkan, coba lagi nanti.',
    );
  }
  if (nextStatus === OrderStatus.SELESAI) {
    throw new Error(
      'Hanya Customer yang dapat menekan tombol SELESAI setelah pembayaran berhasil.',
    );
  }
  const orderRef = doc(db, 'orders', orderId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(orderRef);
      if (!snap.exists()) {
        throw new Error('Pesanan tidak ditemukan di Firestore.');
      }
      const data = snap.data();
      if (
        options?.driverUid &&
        data.driverUid &&
        String(data.driverUid) !== options.driverUid
      ) {
        throw new Error(
          'Pesanan ini tidak terdaftar atas akun Driver Anda.',
        );
      }
      const currentStatus =
        (data.status as OrderStatus) || OrderStatus.MENUNGGU_DRIVER;

      if (currentStatus === nextStatus) {
        return;
      }

      const expectedNext = ORDER_FLOW_NEXT[currentStatus];
      if (!expectedNext || expectedNext !== nextStatus) {
        throw new Error(
          `Urutan step tidak boleh melompat. Status di server: ${currentStatus}, langkah berikutnya harus ${expectedNext || 'SELESAI (oleh Customer)'}.`,
        );
      }

      if (nextStatus === OrderStatus.PEMBAYARAN_BERHASIL) {
        const methodLabel = options?.metodeBayar || 'COD (Bayar di Tempat)';
        const timeLabel =
          options?.paidAtLabel ||
          new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
          });
        tx.update(orderRef, {
          status: OrderStatus.PEMBAYARAN_BERHASIL,
          paymentConfirmed: true,
          paidAt: serverTimestamp(),
          paidAtLabel: timeLabel,
          metodeBayar: methodLabel,
          paymentMethod: methodLabel,
          updatedAt: serverTimestamp(),
        });
        return;
      }

      tx.update(orderRef, {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
      throw new Error(
        'Kuota tulis harian Firestore penuh. Pembaruan step dibatalkan.',
      );
    }
    if (
      error instanceof Error &&
      (error.message.includes('Urutan step') ||
        error.message.includes('Hanya Customer') ||
        error.message.includes('Pesanan tidak ditemukan') ||
        error.message.includes('tidak terdaftar'))
    ) {
      throw error;
    }
    console.error(`[DRIVER_UPDATE_STATUS_ERR] orders/${orderId} -> ${nextStatus}:`, error);
    const rawMsg = error instanceof Error ? error.message : String(error);
    if (rawMsg.toLowerCase().includes('permission')) {
      throw new Error(
        'Izin Firestore ditolak saat memperbarui status step. Pastikan Anda login dengan akun Driver yang mengambil order ini.',
      );
    }
    throw new Error(`Gagal menyimpan status ${nextStatus} ke Firestore: ${rawMsg}`);
  }
}

export async function customerSelesaikanOrder(orderId: string): Promise<void> {
  if (!orderId || isFirestoreWriteQuotaTripped()) return;
  const orderRef = doc(db, 'orders', orderId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(orderRef);
      if (!snap.exists()) {
        throw new Error('Pesanan tidak ditemukan.');
      }
      const data = snap.data();
      const currentStatus =
        (data.status as OrderStatus) || OrderStatus.MENUNGGU_DRIVER;
      if (currentStatus === OrderStatus.SELESAI) {
        return;
      }
      if (currentStatus !== OrderStatus.PEMBAYARAN_BERHASIL) {
        throw new Error(
          'Tombol SELESAI hanya aktif setelah Driver mengkonfirmasi Pembayaran Berhasil.',
        );
      }
      tx.update(orderRef, {
        status: OrderStatus.SELESAI,
        selesaiAt: serverTimestamp(),
        masukRiwayatDriver: true,
        tampilDiCustomer: true,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Tombol SELESAI') ||
        error.message.includes('Pesanan tidak ditemukan'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function updateOrderManualItemsInFirestore(
  orderId: string,
  items: ActiveOrder['items'],
  subtotal: number,
  totalEstimate: number,
): Promise<void> {
  if (isFirestoreWriteQuotaTripped()) {
    throw new Error(
      'Kuota tulis harian Firestore habis. Harga tidak tersimpan, silakan coba lagi nanti.',
    );
  }
  const sanitizedItems = items.map((ci) => ({
    ...ci,
    food: {
      ...ci.food,
      imageUrl: sanitizePhotoUrlForFirestore(ci.food.imageUrl),
    },
  }));
  try {
    await updateDoc(
      doc(db, 'orders', orderId),
      stripUndefinedDeep({
        items: sanitizedItems,
        subtotal,
        totalEstimate,
        totalHarga: totalEstimate,
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function submitOrderRatingInFirestore(
  orderId: string,
  stars: number,
  review: string,
): Promise<void> {
  if (isFirestoreWriteQuotaTripped()) return;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      customerRating: stars,
      customerReview: review.trim(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

function resolveMerchantDocId(warungId: string): string {
  if (
    warungId === VERIFIED_INFINITY_WARUNG.id ||
    warungId === MERCHANT_INFINITY_DOC_ID
  ) {
    return MERCHANT_INFINITY_DOC_ID;
  }
  return MERCHANT_AMOEBA_DOC_ID;
}

export async function updateWarungRatingInFirestore(
  warungId: string,
  nextRating: number,
  nextReviewCount: number,
): Promise<void> {
  if (isFirestoreWriteQuotaTripped()) return;
  const merchantId = resolveMerchantDocId(warungId);
  try {
    await updateDoc(doc(db, 'merchants', merchantId), {
      rating: nextRating,
      reviewCount: nextReviewCount,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `merchants/${merchantId}`);
  }
}

export async function toggleWarungOpenInFirestore(
  warungId: string,
  nextOpen: boolean,
): Promise<void> {
  if (isFirestoreWriteQuotaTripped()) return;
  const merchantId = resolveMerchantDocId(warungId);
  try {
    await updateDoc(doc(db, 'merchants', merchantId), {
      isOpen: nextOpen,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `merchants/${merchantId}`);
  }
}

export async function saveMenuItemInFirestore(
  item: FoodItem,
  ownerUid: string,
  isNew: boolean,
): Promise<void> {
  if (isFirestoreWriteQuotaTripped()) return;
  const payload = stripUndefinedDeep({
    id: item.id,
    warungId: item.warungId,
    name: item.name,
    restaurantName: item.restaurantName,
    restaurantAddress: item.restaurantAddress,
    restaurantCoords: item.restaurantCoords,
    restaurantPhone: item.restaurantPhone || '',
    restaurantIg: item.restaurantIg || '',
    category: item.category,
    price: item.price,
    stock: item.stock,
    prepTimeMinutes: item.prepTimeMinutes,
    rating: item.rating,
    description: item.description,
    imageUrl: sanitizePhotoUrlForFirestore(item.imageUrl),
    bookChapter: item.bookChapter || '',
    bookFilter: item.bookFilter || '',
    bookFilters: item.bookFilters || [],
    bookResto: item.bookResto || '',
    ownerUid: item.ownerUid || ownerUid,
    updatedAt: serverTimestamp(),
  });

  try {
    if (isNew) {
      await setDoc(doc(db, 'menus', item.id), payload);
    } else {
      await updateDoc(doc(db, 'menus', item.id), {
        name: payload.name,
        price: payload.price,
        stock: payload.stock,
        category: payload.category,
        description: payload.description,
        imageUrl: payload.imageUrl,
        updatedAt: serverTimestamp(),
      });
    }

    if (
      item.restaurantName === AMOEBA_OFFICIAL_INFO.name ||
      item.restaurantName === INFINITY_OFFICIAL_INFO.name ||
      item.id.startsWith('inf-')
    ) {
      const targetMerchant =
        item.restaurantName === INFINITY_OFFICIAL_INFO.name ||
        item.id.startsWith('inf-')
          ? MERCHANT_INFINITY_DOC_ID
          : MERCHANT_AMOEBA_DOC_ID;
      const merchantDocRef = doc(
        db,
        'merchants',
        targetMerchant,
        'menus',
        item.id,
      );
      if (isNew) {
        await setDoc(
          merchantDocRef,
          stripUndefinedDeep({
            ...payload,
            category: item.bookFilter || String(item.category),
            foodCategory: item.category,
            photoURL: payload.imageUrl,
            merchantName: item.restaurantName,
            merchantAddress: item.restaurantAddress,
            merchantWA: item.restaurantPhone || '',
            isAvailable: item.isAvailable !== false,
            orderIndex: item.orderIndex ?? 999,
          }),
        ).catch(() => {});
      } else {
        await updateDoc(merchantDocRef, {
          name: payload.name,
          price: payload.price,
          stock: payload.stock,
          foodCategory: payload.category,
          description: payload.description,
          imageUrl: payload.imageUrl,
          photoURL: payload.imageUrl,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      `menus/${item.id}`,
    );
  }
}

export async function deleteMenuItemInFirestore(foodId: string): Promise<void> {
  if (isFirestoreWriteQuotaTripped()) return;
  try {
    await deleteDoc(doc(db, 'menus', foodId));
    await deleteDoc(
      doc(db, 'merchants', MERCHANT_AMOEBA_DOC_ID, 'menus', foodId),
    ).catch(() => {});
    await deleteDoc(
      doc(db, 'merchants', MERCHANT_INFINITY_DOC_ID, 'menus', foodId),
    ).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `menus/${foodId}`);
  }
}

export async function sendChatMessageInFirestore(
  orderId: string,
  senderUid: string,
  senderRole: AppRole,
  senderName: string,
  text: string,
  timestampLabel: string,
): Promise<void> {
  if (!orderId || !senderUid || isFirestoreWriteQuotaTripped()) return;
  const cleanText = text.trim().slice(0, 1000);
  if (!cleanText) return;
  const cleanName = (senderName.trim() || 'Pengguna MUBA').slice(0, 120);
  const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(collection(db, 'orders', orderId, 'messages'), msgId), {
      id: msgId,
      senderUid,
      senderRole,
      senderName: cleanName,
      text: cleanText,
      timestampLabel: timestampLabel.slice(0, 30),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `orders/${orderId}/messages/${msgId}`,
    );
  }
}

export async function pushNotificationInFirestore(
  recipientUid: string,
  title: string,
  message: string,
  timestampLabel: string,
  category: AppNotification['category'],
): Promise<void> {
  if (!recipientUid || isFirestoreWriteQuotaTripped()) return;
  const notifId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  try {
    await setDoc(doc(db, 'notifications', notifId), {
      id: notifId,
      recipientUid,
      title,
      message,
      timestampLabel,
      read: false,
      category,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `notifications/${notifId}`,
    );
  }
}

export async function markNotificationsReadInFirestore(
  unreadIds: string[],
): Promise<void> {
  if (unreadIds.length === 0 || isFirestoreWriteQuotaTripped()) return;
  const batch = writeBatch(db);
  for (const id of unreadIds) {
    batch.update(doc(db, 'notifications', id), {read: true});
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

export async function saveAddressInFirestore(
  uid: string,
  kind: 'pickup' | 'food' | 'dropoff',
  point: LocationPoint,
): Promise<string> {
  const addrId = `addr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  if (!uid || isFirestoreWriteQuotaTripped()) return addrId;
  try {
    await setDoc(
      doc(db, 'users', uid, 'savedAddresses', addrId),
      stripUndefinedDeep({
        id: addrId,
        uid,
        kind,
        name: point.name,
        address: point.address,
        lat: point.coords.lat,
        lng: point.coords.lng,
        landmark: point.landmark || '',
        createdAt: serverTimestamp(),
      }),
    );
    return addrId;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `users/${uid}/savedAddresses/${addrId}`,
    );
    return addrId;
  }
}

export async function deleteSavedAddressInFirestore(
  uid: string,
  addrId: string,
): Promise<void> {
  if (!uid || isFirestoreWriteQuotaTripped()) return;
  try {
    await deleteDoc(doc(db, 'users', uid, 'savedAddresses', addrId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `users/${uid}/savedAddresses/${addrId}`,
    );
  }
}

export async function updateDriverOnlineInFirestore(
  driverUid: string,
  isOnline: boolean,
  profile?: RegisteredDriverAccount | null,
  coordsOverride?: LatLng | null,
): Promise<void> {
  if (!isAuthenticatedDriverUid(driverUid)) {
    throw new Error(
      'Sesi auth Driver tidak valid. Silakan login ulang sebagai Driver.',
    );
  }
  if (isFirestoreWriteQuotaTripped()) {
    throw new Error(
      'Kuota tulis harian gratis Firestore habis (reset tengah malam UTC-8).',
    );
  }
  const statusVal = isOnline ? ('online' as const) : ('offline' as const);
  const candidateLat = Number(coordsOverride?.lat ?? profile?.lat ?? 0);
  const candidateLng = Number(coordsOverride?.lng ?? profile?.lng ?? 0);
  const hasKnownCoords = candidateLat !== 0 && candidateLng !== 0;

  try {
    await ensureDriverDbAuth();
    await ensureDriverDoc(driverUid, profile || undefined);
    const driverPatch = stripUndefinedDeep({
      status: statusVal,
      isOnline,
      isAvailable: isOnline,
      ...(hasKnownCoords
        ? {
            lat: candidateLat,
            lng: candidateLng,
          }
        : {}),
      updatedAt: serverTimestamp(),
    });
    await setDoc(driverDocRef(driverUid), driverPatch, {merge: true});
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `drivers/${driverUid}`,
    );
    throw error;
  }
}

export async function pushRealDriverGpsToFirestore(
  driverUid: string,
  coords: LatLng,
): Promise<void> {
  if (!isAuthenticatedDriverUid(driverUid) || isFirestoreWriteQuotaTripped()) return;
  if (coords.lat === 0 && coords.lng === 0) return;

  const driverRef = driverDocRef(driverUid);
  const gpsPatch = {
    lat: coords.lat,
    lng: coords.lng,
    updatedAt: serverTimestamp(),
  };

  try {
    await ensureDriverDbAuth();
    await ensureDriverDoc(driverUid);
    await setDoc(driverRef, gpsPatch, {merge: true});
  } catch (err: unknown) {
    if (isFirestoreQuotaError(err)) {
      handleFirestoreError(err, OperationType.UPDATE, `drivers/${driverUid}`);
      return;
    }
    console.warn('GPS background sync warning (ignored):', err);
  }
}

export async function creditDriverWalletInFirestore(
  driverUid: string,
  fee: number,
  currentWallet: {
    balance: number;
    todayEarnings: number;
    weekEarnings: number;
    totalDelivered: number;
  },
): Promise<void> {
  if (!isAuthenticatedDriverUid(driverUid) || isFirestoreWriteQuotaTripped()) return;
  try {
    await ensureDriverDbAuth();
    await ensureDriverDoc(driverUid);
    await setDoc(
      driverDocRef(driverUid),
      {
        walletBalance: currentWallet.balance + fee,
        todayEarnings: currentWallet.todayEarnings + fee,
        weekEarnings: currentWallet.weekEarnings + fee,
        totalDelivered: currentWallet.totalDelivered + 1,
        updatedAt: serverTimestamp(),
      },
      {merge: true},
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `drivers/${driverUid}`);
  }
}

export async function withdrawDriverWalletInFirestore(
  driverUid: string,
  currentBalance: number,
  amount: number,
  bankName: string,
  accountNumber: string,
  timestampLabel: string,
): Promise<void> {
  if (
    !isAuthenticatedDriverUid(driverUid) ||
    amount <= 0 ||
    amount > currentBalance ||
    isFirestoreWriteQuotaTripped()
  ) {
    return;
  }
  try {
    await ensureDriverDbAuth();
    await ensureDriverDoc(driverUid);
    await setDoc(
      driverDocRef(driverUid),
      {
        walletBalance: currentBalance - amount,
        lastWithdrawalAmount: amount,
        lastWithdrawalBank: bankName,
        lastWithdrawalAccount: accountNumber,
        lastWithdrawalAt: timestampLabel,
        updatedAt: serverTimestamp(),
      },
      {merge: true},
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `drivers/${driverUid}`);
  }
}

// ==================== WEBRTC SIGNALING (orders/{orderId}/calls/{callId}) ====================

export function serializeIceCandidatesForFirestore(
  candidates: RTCIceCandidateInit[],
  maxChars = 5000,
): string {
  const compact = candidates
    .filter((c) => Boolean(c && c.candidate))
    .map((c) => ({
      candidate: c.candidate,
      sdpMid: c.sdpMid ?? null,
      sdpMLineIndex: c.sdpMLineIndex ?? null,
    }));
  while (compact.length > 0) {
    const json = JSON.stringify(compact);
    if (json.length <= maxChars) return json;
    compact.pop();
  }
  return '[]';
}

export function fitSdpWithinFirestoreLimit(sdp: string, maxChars = 5000): string {
  if (sdp.length <= maxChars) return sdp;
  const lines = sdp.split(/\r?\n/);
  const filtered = lines.filter(
    (line) =>
      !line.startsWith('a=extmap:') &&
      !line.startsWith('a=rtcp-fb:') &&
      !line.startsWith('a=ssrc:'),
  );
  const compacted = filtered.join('\r\n');
  if (compacted.length <= maxChars) return compacted;
  return compacted.slice(0, maxChars);
}

export async function createOrderCallSignalInFirestore(params: {
  orderId: string;
  callerUid: string;
  callerRole: 'CUSTOMER' | 'DRIVER';
  callerName: string;
  calleeUid: string;
  callType: 'video' | 'voice';
  offerSdp: string;
  callerCandidates: RTCIceCandidateInit[];
}): Promise<string | null> {
  if (
    !params.orderId ||
    !params.callerUid ||
    !params.calleeUid ||
    params.callerUid === params.calleeUid ||
    isFirestoreWriteQuotaTripped()
  ) {
    return null;
  }

  const callId = `call-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const callSessionId = `cs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const safeOfferSdp = fitSdpWithinFirestoreLimit(params.offerSdp, 5000);
  const safeCandidatesJson = serializeIceCandidatesForFirestore(
    params.callerCandidates,
    5000,
  );

  try {
    await setDoc(doc(db, 'orders', params.orderId, 'calls', callId), {
      id: callId,
      orderId: params.orderId,
      callSessionId,
      callerUid: params.callerUid,
      callerRole: params.callerRole,
      callerName: (params.callerName.trim() || 'Pengguna MUBA').slice(0, 120),
      calleeUid: params.calleeUid,
      callType: params.callType,
      status: 'ringing',
      offerType: 'offer',
      offerSdp: safeOfferSdp,
      callerCandidatesJson: safeCandidatesJson,
      answerType: '',
      answerSdp: '',
      calleeCandidatesJson: '[]',
      endedByUid: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return callId;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `orders/${params.orderId}/calls/${callId}`,
    );
    return null;
  }
}

export async function updateCallerCandidatesInFirestore(
  orderId: string,
  callId: string,
  candidates: RTCIceCandidateInit[],
): Promise<void> {
  if (!orderId || !callId || isFirestoreWriteQuotaTripped()) return;
  try {
    await updateDoc(doc(db, 'orders', orderId, 'calls', callId), {
      callerCandidatesJson: serializeIceCandidatesForFirestore(candidates, 5000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `orders/${orderId}/calls/${callId}`,
    );
  }
}

export async function answerOrderCallSignalInFirestore(params: {
  orderId: string;
  callId: string;
  answerSdp: string;
  calleeCandidates: RTCIceCandidateInit[];
}): Promise<void> {
  if (!params.orderId || !params.callId || isFirestoreWriteQuotaTripped()) {
    return;
  }
  const safeAnswerSdp = fitSdpWithinFirestoreLimit(params.answerSdp, 5000);
  const safeCandidatesJson = serializeIceCandidatesForFirestore(
    params.calleeCandidates,
    5000,
  );
  try {
    await updateDoc(doc(db, 'orders', params.orderId, 'calls', params.callId), {
      answerType: 'answer',
      answerSdp: safeAnswerSdp,
      calleeCandidatesJson: safeCandidatesJson,
      status: 'connected',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `orders/${params.orderId}/calls/${params.callId}`,
    );
  }
}

export async function updateCalleeCandidatesInFirestore(
  orderId: string,
  callId: string,
  candidates: RTCIceCandidateInit[],
): Promise<void> {
  if (!orderId || !callId || isFirestoreWriteQuotaTripped()) return;
  try {
    await updateDoc(doc(db, 'orders', orderId, 'calls', callId), {
      calleeCandidatesJson: serializeIceCandidatesForFirestore(candidates, 5000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `orders/${orderId}/calls/${callId}`,
    );
  }
}

export async function endOrderCallSignalInFirestore(
  orderId: string,
  callId: string,
  endedByUid: string,
): Promise<void> {
  if (!orderId || !callId || !endedByUid || isFirestoreWriteQuotaTripped()) {
    return;
  }
  try {
    await updateDoc(doc(db, 'orders', orderId, 'calls', callId), {
      status: 'ended',
      endedByUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `orders/${orderId}/calls/${callId}`,
    );
  }
}

// ==================== PWA & SHARE LINK SYNC (appShareConfig/main) ====================

export const FINAL_CANONICAL_APP_URL =
  'https://ais-pre-zh4xl3udey2optdkglnr5h-615266025705.asia-southeast1.run.app';

export const DEFAULT_APP_PROMO_TEMPLATE =
  'Download MUBA DELIVERY FOOD - Ojek & Delivery Makanan Musi Banyuasin, Sekali Klik Langsung Datang! [LINK]';

export function resolveCanonicalAppUrl(firestoreUrl?: string): string {
  const trimmed = (firestoreUrl || '').trim();
  if (
    trimmed &&
    /^https:\/\/[^?#]+$/i.test(trimmed) &&
    !trimmed.includes('ais-dev-') &&
    !trimmed.includes('localhost') &&
    !trimmed.includes('127.0.0.1')
  ) {
    return trimmed.replace(/\/+$/, '');
  }
  return FINAL_CANONICAL_APP_URL;
}

export function formatPromoTextWithLink(
  promoTemplate: string | undefined,
  canonicalUrl: string,
): string {
  const tpl = (promoTemplate || '').trim() || DEFAULT_APP_PROMO_TEMPLATE;
  if (tpl.includes('[LINK]')) {
    return tpl.replace(/\[LINK\]/g, canonicalUrl);
  }
  return `${tpl} ${canonicalUrl}`.trim();
}

export async function ensureLockedCanonicalAppShareDocInFirestore(
  existingData: Record<string, unknown> | null,
): Promise<void> {
  if (isFirestoreWriteQuotaTripped()) return;
  const mainRef = doc(db, 'appShareConfig', 'main');

  try {
    if (!existingData) {
      await setDoc(mainRef, {
        id: 'main',
        canonicalUrl: FINAL_CANONICAL_APP_URL,
        publicShareUrl: FINAL_CANONICAL_APP_URL,
        socialShareUrl: FINAL_CANONICAL_APP_URL,
        publicLinkLabel: 'Bagikan Link Public MUBA DELIVERY FOOD',
        socialLinkLabel: 'Bagikan ke Sosial Media MUBA DELIVERY FOOD',
        promoTemplate: DEFAULT_APP_PROMO_TEMPLATE,
        publicShareCount: 0,
        socialShareCount: 0,
        pwaInstallCount: 0,
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const needsCanonicalSync =
      existingData.canonicalUrl !== FINAL_CANONICAL_APP_URL ||
      existingData.publicShareUrl !== FINAL_CANONICAL_APP_URL ||
      existingData.socialShareUrl !== FINAL_CANONICAL_APP_URL;

    if (needsCanonicalSync) {
      await updateDoc(mainRef, {
        canonicalUrl: FINAL_CANONICAL_APP_URL,
        publicShareUrl: FINAL_CANONICAL_APP_URL,
        socialShareUrl: FINAL_CANONICAL_APP_URL,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'appShareConfig/main');
  }
}

export async function recordAppShareEventInFirestore(params: {
  uid: string;
  userRole: 'CUSTOMER' | 'DRIVER';
  userName: string;
  eventType: 'pwa_install' | 'public_share' | 'social_share';
  channel: string;
  sharedUrl: string;
  promoText: string;
}): Promise<void> {
  if (!params.uid || isFirestoreWriteQuotaTripped()) return;

  const mainRef = doc(db, 'appShareConfig', 'main');
  const eventId = `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const eventRef = doc(db, 'appShareConfig', 'main', 'events', eventId);

  const cleanName = (params.userName.trim() || 'Pengguna MUBA').slice(0, 120);
  const cleanChannel = (params.channel.trim() || 'web').slice(0, 40);
  const cleanUrl = (params.sharedUrl.trim() || FINAL_CANONICAL_APP_URL).slice(
    0,
    300,
  );
  const cleanPromo = (params.promoText.trim() || '').slice(0, 600);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(mainRef);
      if (!snap.exists()) {
        tx.set(mainRef, {
          id: 'main',
          canonicalUrl: FINAL_CANONICAL_APP_URL,
          publicShareUrl: FINAL_CANONICAL_APP_URL,
          socialShareUrl: FINAL_CANONICAL_APP_URL,
          publicLinkLabel: 'Bagikan Link Public MUBA DELIVERY FOOD',
          socialLinkLabel: 'Bagikan ke Sosial Media MUBA DELIVERY FOOD',
          promoTemplate: DEFAULT_APP_PROMO_TEMPLATE,
          publicShareCount: params.eventType === 'public_share' ? 1 : 0,
          socialShareCount: params.eventType === 'social_share' ? 1 : 0,
          pwaInstallCount: params.eventType === 'pwa_install' ? 1 : 0,
          updatedAt: serverTimestamp(),
        });
      } else {
        const data = snap.data();
        if (params.eventType === 'public_share') {
          tx.update(mainRef, {
            publicShareCount: Number(data.publicShareCount || 0) + 1,
            updatedAt: serverTimestamp(),
          });
        } else if (params.eventType === 'social_share') {
          tx.update(mainRef, {
            socialShareCount: Number(data.socialShareCount || 0) + 1,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.update(mainRef, {
            pwaInstallCount: Number(data.pwaInstallCount || 0) + 1,
            updatedAt: serverTimestamp(),
          });
        }
      }

      tx.set(eventRef, {
        id: eventId,
        uid: params.uid,
        userRole: params.userRole,
        userName: cleanName,
        eventType: params.eventType,
        channel: cleanChannel,
        sharedUrl: cleanUrl,
        promoText: cleanPromo,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `appShareConfig/main/events/${eventId}`,
    );
  }
}

// ==================== DRIVER FINANCE PROFILE & WALLET REQUESTS ====================

export function docToDriverFinanceProfile(
  id: string,
  data: Record<string, unknown>,
): DriverFinanceProfile {
  return {
    driverUid: String(data.driverUid || id),
    fullName: String(data.fullName || ''),
    phone: String(data.phone || ''),
    email: String(data.email || ''),
    bankName: String(data.bankName || ''),
    bankAccountNumber: String(data.bankAccountNumber || ''),
    bankAccountHolder: String(data.bankAccountHolder || ''),
    ewalletName: String(data.ewalletName || ''),
    ewalletNumber: String(data.ewalletNumber || ''),
    ewalletHolder: String(data.ewalletHolder || ''),
  };
}

export function docToDriverWalletRequest(
  id: string,
  data: Record<string, unknown>,
): DriverWalletRequest {
  const createdMs =
    data.createdAt &&
    typeof (data.createdAt as {toMillis?: () => number}).toMillis === 'function'
      ? (data.createdAt as {toMillis: () => number}).toMillis()
      : 0;
  return {
    id: String(data.id || id),
    driverUid: String(data.driverUid || ''),
    driverName: String(data.driverName || 'Driver MUBA'),
    driverPhone: String(data.driverPhone || ''),
    driverEmail: String(data.driverEmail || ''),
    type: data.type === 'withdraw' ? 'withdraw' : 'topup',
    amount: Number(data.amount || 0),
    bankName: String(data.bankName || ''),
    bankAccountNumber: String(data.bankAccountNumber || ''),
    bankAccountHolder: String(data.bankAccountHolder || ''),
    ewalletName: String(data.ewalletName || ''),
    ewalletNumber: String(data.ewalletNumber || ''),
    ewalletHolder: String(data.ewalletHolder || ''),
    status: data.status === 'approved' ? 'approved' : 'pending',
    balanceApplied: Boolean(data.balanceApplied),
    approvedByUid: String(data.approvedByUid || ''),
    approvedAtMs: Number(data.approvedAtMs || 0),
    approvedAtLabel: String(data.approvedAtLabel || ''),
    createdAtLabel: String(data.createdAtLabel || ''),
    createdAt: createdMs ? String(createdMs) : '',
  };
}

export async function saveDriverFinanceProfileInFirestore(
  profile: Omit<DriverFinanceProfile, 'createdAt' | 'updatedAt'>,
): Promise<void> {
  if (!profile.driverUid || isFirestoreWriteQuotaTripped()) return;
  const cleanPayload = {
    driverUid: profile.driverUid.slice(0, 128),
    fullName: (profile.fullName.trim() || 'Driver MUBA').slice(0, 120),
    phone: (profile.phone.trim() || '-').slice(0, 30),
    email: profile.email.trim().slice(0, 160),
    bankName: profile.bankName.trim().slice(0, 80),
    bankAccountNumber: profile.bankAccountNumber.trim().slice(0, 60),
    bankAccountHolder: profile.bankAccountHolder.trim().slice(0, 120),
    ewalletName: profile.ewalletName.trim().slice(0, 80),
    ewalletNumber: profile.ewalletNumber.trim().slice(0, 60),
    ewalletHolder: profile.ewalletHolder.trim().slice(0, 120),
  };

  if (
    !(
      cleanPayload.bankName &&
      cleanPayload.bankAccountNumber &&
      cleanPayload.bankAccountHolder
    ) &&
    !(
      cleanPayload.ewalletName &&
      cleanPayload.ewalletNumber &&
      cleanPayload.ewalletHolder
    )
  ) {
    throw new Error('Minimal satu data Bank atau E-Wallet wajib diisi lengkap.');
  }

  const ref = doc(db, 'driverFinanceProfiles', cleanPayload.driverUid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...cleanPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...cleanPayload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `driverFinanceProfiles/${cleanPayload.driverUid}`,
    );
  }
}

export async function createDriverWalletRequestInFirestore(params: {
  driverUid: string;
  driverName: string;
  driverPhone: string;
  driverEmail: string;
  type: 'topup' | 'withdraw';
  amount: number;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  ewalletName: string;
  ewalletNumber: string;
  ewalletHolder: string;
}): Promise<string> {
  if (!params.driverUid) {
    throw new Error('Akun driver belum aktif.');
  }
  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    throw new Error('Nominal transaksi harus lebih dari Rp 0.');
  }
  if (isFirestoreWriteQuotaTripped()) {
    throw new Error('Kuota tulis Firestore harian sementara penuh.');
  }

  const requestId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const nowLabel = new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const basePayload = {
    id: requestId,
    driverUid: params.driverUid.slice(0, 128),
    driverName: (params.driverName.trim() || 'Driver MUBA').slice(0, 120),
    driverPhone: params.driverPhone.trim().slice(0, 30),
    driverEmail: params.driverEmail.trim().slice(0, 160),
    type: params.type,
    amount: Math.round(params.amount),
    bankName: params.bankName.trim().slice(0, 80),
    bankAccountNumber: params.bankAccountNumber.trim().slice(0, 60),
    bankAccountHolder: params.bankAccountHolder.trim().slice(0, 120),
    ewalletName: params.ewalletName.trim().slice(0, 80),
    ewalletNumber: params.ewalletNumber.trim().slice(0, 60),
    ewalletHolder: params.ewalletHolder.trim().slice(0, 120),
    status: 'pending' as const,
    balanceApplied: params.type === 'withdraw',
    approvedByUid: '',
    approvedAtMs: 0,
    approvedAtLabel: '',
    createdAtLabel: nowLabel.slice(0, 40),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await ensureDriverDbAuth();
  const requestRef = doc(db, 'driverWalletRequests', requestId);
  const driverRef = driverDocRef(params.driverUid);

  try {
    if (params.type === 'withdraw') {
      const destLabel =
        basePayload.bankName && basePayload.bankAccountNumber
          ? `${basePayload.bankName} (${basePayload.bankAccountNumber})`
          : `${basePayload.ewalletName} (${basePayload.ewalletNumber})`;
      const destAccount =
        basePayload.bankAccountNumber || basePayload.ewalletNumber || '-';

      await ensureDriverDoc(params.driverUid);
      const driverSnap = await getDocFromServer(driverRef).catch(() =>
        getDoc(driverRef),
      );
      if (!driverSnap.exists()) {
        throw new Error('Data akun driver tidak ditemukan di Firestore Server 2.');
      }
      const currentBalance = Number(driverSnap.data().walletBalance || 0);
      if (basePayload.amount > currentBalance) {
        throw new Error('Saldo dompet driver tidak mencukupi untuk tarik tunai.');
      }

      await setDoc(
        driverRef,
        {
          walletBalance: currentBalance - basePayload.amount,
          lastWithdrawalAmount: basePayload.amount,
          lastWithdrawalBank: destLabel.slice(0, 100),
          lastWithdrawalAccount: destAccount.slice(0, 80),
          lastWithdrawalAt: nowLabel.slice(0, 60),
          updatedAt: serverTimestamp(),
        },
        {merge: true},
      );
      await setDoc(requestRef, basePayload);
    } else {
      await setDoc(requestRef, basePayload);
    }
    return requestId;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `driverWalletRequests/${requestId}`,
    );
    throw error instanceof Error
      ? error
      : new Error('Gagal mengirim permintaan transaksi ke Firestore.');
  }
}

export async function toggleDriverWalletRequestApprovalInFirestore(
  request: DriverWalletRequest,
  targetStatus: 'pending' | 'approved',
  adminUid: string,
): Promise<void> {
  if (!request.id || !request.driverUid || !adminUid) return;
  if (isFirestoreWriteQuotaTripped()) {
    throw new Error('Kuota tulis Firestore harian sementara penuh.');
  }

  await ensureDriverDbAuth();
  const reqRef = doc(db, 'driverWalletRequests', request.id);
  const driverRef = driverDocRef(request.driverUid);
  const nowMs = Date.now();
  const nowLabel = new Date(nowMs).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  try {
    let balanceDelta = 0;
    await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) {
        throw new Error('Data permintaan transaksi tidak ditemukan.');
      }
      const reqData = reqSnap.data();
      const amount = Number(reqData.amount || request.amount || 0);
      const wasApplied = Boolean(reqData.balanceApplied);

      if (request.type === 'topup') {
        if (targetStatus === 'approved') {
          if (!wasApplied) {
            balanceDelta = amount;
          }
          tx.update(reqRef, {
            status: 'approved',
            balanceApplied: true,
            approvedByUid: adminUid.slice(0, 128),
            approvedAtMs: nowMs,
            approvedAtLabel: nowLabel.slice(0, 60),
            updatedAt: serverTimestamp(),
          });
        } else {
          if (wasApplied) {
            balanceDelta = -amount;
          }
          tx.update(reqRef, {
            status: 'pending',
            balanceApplied: false,
            approvedByUid: '',
            approvedAtMs: 0,
            approvedAtLabel: '',
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        // Withdraw: balance was already held upon submission (balanceApplied: true)
        if (targetStatus === 'approved') {
          if (!wasApplied) {
            balanceDelta = -amount;
          }
          tx.update(reqRef, {
            status: 'approved',
            balanceApplied: true,
            approvedByUid: adminUid.slice(0, 128),
            approvedAtMs: nowMs,
            approvedAtLabel: nowLabel.slice(0, 60),
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.update(reqRef, {
            status: 'pending',
            balanceApplied: wasApplied,
            approvedByUid: '',
            approvedAtMs: 0,
            approvedAtLabel: '',
            updatedAt: serverTimestamp(),
          });
        }
      }
    });

    if (balanceDelta !== 0) {
      const driverSnap = await getDocFromServer(driverRef).catch(() =>
        getDoc(driverRef),
      );
      const currentBalance = driverSnap.exists()
        ? Number(driverSnap.data().walletBalance || 0)
        : 0;
      await setDoc(
        driverRef,
        {
          uid: request.driverUid,
          walletBalance: Math.max(0, currentBalance + balanceDelta),
          updatedAt: serverTimestamp(),
        },
        {merge: true},
      );
    }

    if (targetStatus === 'approved') {
      const shortTime = new Date(nowMs).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      });
      await pushNotificationInFirestore(
        request.driverUid,
        request.type === 'topup'
          ? 'Top Up Disetujui Admin Utama'
          : 'Tarik Tunai Disetujui Admin Utama',
        request.type === 'topup'
          ? `Selamat.! Top up saldo Muba Delivery Food kamu sebesar Rp ${request.amount.toLocaleString('id-ID')} sudah di setujui oleh admin utama.`
          : `Tarik tunai Rp ${request.amount.toLocaleString('id-ID')} telah disetujui oleh admin utama. Proses pengiriman maksimal 1x24 jam.`,
        shortTime,
        'driver',
      );
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `driverWalletRequests/${request.id}`,
    );
    throw error instanceof Error
      ? error
      : new Error('Gagal mengubah status persetujuan admin.');
  }
}

export type PatokanFieldType = 'warung' | 'alamat';

export interface PendingPatokanSyncItem {
  orderId: string;
  field: PatokanFieldType;
  value: string;
  queuedAtMs: number;
}

export function enqueuePendingPatokanSync(
  item: PendingPatokanSyncItem,
): void {
  try {
    const raw = window.localStorage.getItem(PATOKAN_PENDING_SYNC_KEY);
    const parsed: PendingPatokanSyncItem[] = raw ? JSON.parse(raw) : [];
    const filtered = parsed.filter(
      (x) => !(x.orderId === item.orderId && x.field === item.field),
    );
    filtered.push(item);
    window.localStorage.setItem(
      PATOKAN_PENDING_SYNC_KEY,
      JSON.stringify(filtered),
    );
  } catch {
    // ignore storage errors
  }
}

export function removePendingPatokanSync(
  orderId: string,
  field: PatokanFieldType,
): void {
  try {
    const raw = window.localStorage.getItem(PATOKAN_PENDING_SYNC_KEY);
    if (!raw) return;
    const parsed: PendingPatokanSyncItem[] = JSON.parse(raw);
    const remaining = parsed.filter(
      (x) => !(x.orderId === orderId && x.field === field),
    );
    if (remaining.length === 0) {
      window.localStorage.removeItem(PATOKAN_PENDING_SYNC_KEY);
    } else {
      window.localStorage.setItem(
        PATOKAN_PENDING_SYNC_KEY,
        JSON.stringify(remaining),
      );
    }
  } catch {
    // ignore storage errors
  }
}

export async function updateOrderPatokanInFirestore(params: {
  orderId: string;
  field: PatokanFieldType;
  value: string;
}): Promise<void> {
  if (!params.orderId) return;
  if (isFirestoreWriteQuotaTripped()) {
    throw new Error('Kuota tulis Firestore hari ini habis.');
  }
  const cleanValue = sanitizePatokanText(params.value);
  if (!cleanValue) {
    throw new Error('Patokan tidak boleh kosong.');
  }

  const updatePayload: Record<string, unknown> =
    params.field === 'warung'
      ? {
          patokanWarungDetail: cleanValue,
          patokanWarungDetailUpdatedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }
      : {
          patokanAlamatPemesananDetail: cleanValue,
          patokanAlamatPemesananDetailUpdatedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

  try {
    await updateDoc(doc(db, 'orders', params.orderId), updatePayload);
    removePendingPatokanSync(params.orderId, params.field);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `orders/${params.orderId}`,
    );
  }
}

export async function flushPendingPatokanSyncInFirestore(): Promise<number> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return 0;
  if (isFirestoreWriteQuotaTripped()) return 0;
  let items: PendingPatokanSyncItem[] = [];
  try {
    const raw = window.localStorage.getItem(PATOKAN_PENDING_SYNC_KEY);
    if (!raw) return 0;
    items = JSON.parse(raw) as PendingPatokanSyncItem[];
  } catch {
    return 0;
  }
  if (!Array.isArray(items) || items.length === 0) return 0;

  let syncedCount = 0;
  for (const item of items) {
    try {
      await updateOrderPatokanInFirestore({
        orderId: item.orderId,
        field: item.field,
        value: item.value,
      });
      syncedCount += 1;
    } catch {
      // Keep item in queue for next retry when online/authorized
    }
  }
  return syncedCount;
}

// ==================== PAKET LANGGANAN DRIVER + TOP UP ADMIN (REAL-TIME FIRESTORE & STORAGE) ====================

export const DRIVER_PACKAGE_CATALOG: DriverPackageOption[] = [
  {
    id: 'GEMINI',
    name: 'PAKET GEMINI',
    priceRp: 20000,
    durationLabel: '2 Hari',
    durationHours: 48,
    tagline: 'Cocok untuk mulai narik cepat selama 48 jam penuh',
    benefits: [
      'Membuka kunci tombol GO ONLINE / GO OFFLINE',
      'Aktif penuh 2 Hari (48 Jam) sejak disetujui Admin',
      'Order masuk langsung dengan GPS live',
    ],
  },
  {
    id: 'HEMAT',
    name: 'PAKET HEMAT',
    priceRp: 25000,
    durationLabel: '5 Hari',
    durationHours: 120,
    tagline: 'Lebih irit hanya Rp 5.000/hari untuk driver rutin',
    benefits: [
      'Membuka kunci tombol GO ONLINE / GO OFFLINE',
      'Aktif penuh 5 Hari (120 Jam) sejak disetujui Admin',
      'Prioritas notifikasi suara & getar order masuk',
    ],
  },
  {
    id: 'MUBA',
    name: 'PAKET MUBA',
    priceRp: 50000,
    durationLabel: '1 Bulan',
    durationHours: 720,
    tagline: 'Langganan 30 hari penuh tanpa repot perpanjang tiap minggu',
    benefits: [
      'Membuka kunci tombol GO ONLINE / GO OFFLINE',
      'Aktif penuh 1 Bulan (30 Hari / 720 Jam)',
      'Bebas terima pesanan kapan saja selama 30 hari',
    ],
  },
  {
    id: 'PRIORITAS',
    name: 'PAKET PRIORITAS',
    priceRp: 200000,
    durationLabel: '1 Bulan',
    durationHours: 720,
    tagline:
      'Jalur VVIP: Order customer otomatis dikirim ke Driver Prioritas terlebih dahulu',
    benefits: [
      'Order baru Customer diprioritaskan khusus ke Driver PRIORITAS',
      'Terima hingga 30 order Customer secara bersamaan & bebas pilih order',
      'Aktif penuh 1 Bulan (30 Hari / 720 Jam) & buka kunci GO ONLINE',
    ],
    isPriority: true,
  },
];

export interface AdminPaymentMethodMeta {
  id: AdminPaymentMethodId;
  label: string;
  shortLabel: string;
  deepLinkUrl: string;
  deepLinkLabel: string;
  description: string;
}

export const ADMIN_PAYMENT_METHODS: AdminPaymentMethodMeta[] = [
  {
    id: 'DANA',
    label: 'DANA',
    shortLabel: 'DANA',
    deepLinkUrl: 'dana://',
    deepLinkLabel: 'BUKA APLIKASI',
    description: 'Transfer ke Nomor DANA Admin',
  },
  {
    id: 'OVO',
    label: 'OVO',
    shortLabel: 'OVO',
    deepLinkUrl: 'ovo://',
    deepLinkLabel: 'BUKA APLIKASI',
    description: 'Transfer ke Nomor OVO Admin',
  },
  {
    id: 'SHOPEEPAY',
    label: 'ShopeePay',
    shortLabel: 'ShopeePay',
    deepLinkUrl: 'shopeeid://',
    deepLinkLabel: 'BUKA APLIKASI',
    description: 'Transfer ke Nomor ShopeePay Admin',
  },
  {
    id: 'KASPRO',
    label: 'KasPro',
    shortLabel: 'KasPro',
    deepLinkUrl: 'kaspro://',
    deepLinkLabel: 'BUKA APLIKASI',
    description: 'Transfer ke Nomor KasPro Admin',
  },
  {
    id: 'BRI',
    label: 'BRI / BRImo',
    shortLabel: 'BRI',
    deepLinkUrl: 'brimo://',
    deepLinkLabel: 'BUKA APLIKASI',
    description: 'Transfer ke Rekening BRI Admin',
  },
  {
    id: 'BCA',
    label: 'BCA',
    shortLabel: 'BCA',
    deepLinkUrl: 'bca://',
    deepLinkLabel: 'BUKA APLIKASI',
    description: 'Transfer ke Rekening BCA Admin',
  },
  {
    id: 'MANDIRI',
    label: 'Bank Mandiri',
    shortLabel: 'Mandiri',
    deepLinkUrl: 'livin://',
    deepLinkLabel: 'BUKA APLIKASI',
    description: 'Transfer ke Rekening Bank Mandiri Admin',
  },
  {
    id: 'SUMSEL_BABEL',
    label: 'Bank Sumsel Babel',
    shortLabel: 'Sumsel Babel',
    deepLinkUrl: '',
    deepLinkLabel: 'SALIN NOMOR',
    description: 'Transfer ke Rekening Bank Sumsel Babel Admin',
  },
  {
    id: 'BNI',
    label: 'BNI',
    shortLabel: 'BNI',
    deepLinkUrl: '',
    deepLinkLabel: 'SALIN NOMOR',
    description: 'Transfer ke Rekening BNI Admin',
  },
  {
    id: 'BSI',
    label: 'BSI (Bank Syariah Indonesia)',
    shortLabel: 'BSI',
    deepLinkUrl: '',
    deepLinkLabel: 'SALIN NOMOR',
    description: 'Transfer ke Rekening BSI Admin',
  },
  {
    id: 'JAGO',
    label: 'Bank Jago',
    shortLabel: 'Bank Jago',
    deepLinkUrl: 'jago://',
    deepLinkLabel: 'BUKA APLIKASI',
    description: 'Transfer ke Rekening Bank Jago Admin',
  },
];

export function isDriverPackageUnlocked(
  driver?: RegisteredDriverAccount | null,
  nowMs = Date.now(),
): boolean {
  if (!driver) return false;
  if (driver.goOnline === false) return false;
  const hasPermission = Boolean(
    driver.goOnline === true ||
      driver.goOnlineUnlocked === true ||
      driver.isEnabled === true,
  );
  if (!hasPermission) return false;
  if (!driver.activePackage) return false;
  const exp = Number(driver.packageExpiredAtMs || 0);
  return exp > nowMs;
}

export function isPriorityDriverActive(
  driver?: RegisteredDriverAccount | null,
  nowMs = Date.now(),
): boolean {
  return Boolean(
    driver &&
      driver.activePackage === 'PRIORITAS' &&
      isDriverPackageUnlocked(driver, nowMs),
  );
}

export function getPackageOptionById(
  pkgId?: DriverPackageId | '',
): DriverPackageOption | undefined {
  if (!pkgId) return undefined;
  return DRIVER_PACKAGE_CATALOG.find((p) => p.id === pkgId);
}

export function docToPaymentNumbersSettings(
  id: string,
  data: Record<string, unknown>,
): PaymentNumbersSettings {
  return {
    id,
    dana: String(data.dana || ''),
    ovo: String(data.ovo || ''),
    shopeepay: String(data.shopeepay || ''),
    kaspro: String(data.kaspro || ''),
    bri: String(data.bri || ''),
    bca: String(data.bca || ''),
    mandiri: String(data.mandiri || ''),
    sumselBabel: String(data.sumselBabel || ''),
    bni: String(data.bni || ''),
    bsi: String(data.bsi || ''),
    jago: String(data.jago || ''),
    updatedByUid: String(data.updatedByUid || ''),
    updatedAtLabel: String(data.updatedAtLabel || ''),
  };
}

const VALID_ADMIN_PAYMENT_METHOD_SET = new Set<AdminPaymentMethodId>([
  'DANA',
  'OVO',
  'SHOPEEPAY',
  'KASPRO',
  'BRI',
  'BCA',
  'MANDIRI',
  'SUMSEL_BABEL',
  'BNI',
  'BSI',
  'JAGO',
]);

export function docToDriverTopupProof(
  id: string,
  data: Record<string, unknown>,
): DriverTopupProof {
  const pkgRaw = String(data.packageId || 'GEMINI');
  const packageId: DriverPackageId =
    pkgRaw === 'HEMAT' || pkgRaw === 'MUBA' || pkgRaw === 'PRIORITAS'
      ? pkgRaw
      : 'GEMINI';
  const methodRaw = String(data.paymentMethod || 'DANA') as AdminPaymentMethodId;
  const paymentMethod: AdminPaymentMethodId = VALID_ADMIN_PAYMENT_METHOD_SET.has(
    methodRaw,
  )
    ? methodRaw
    : 'DANA';
  const statusRaw = String(data.status || 'MENUNGGU_PERSETUJUAN_ADMIN');
  const status: DriverTopupProofStatus =
    statusRaw === 'DISETUJUI' || statusRaw === 'approved'
      ? 'DISETUJUI'
      : statusRaw === 'DITOLAK' || statusRaw === 'rejected'
        ? 'DITOLAK'
        : 'MENUNGGU_PERSETUJUAN_ADMIN';

  return {
    id,
    driverUid: String(data.driverUid || data.driverId || data.userId || ''),
    driverName: String(data.driverName || 'Driver MUBA'),
    driverPhone: String(data.driverPhone || ''),
    driverPlate: String(data.driverPlate || '-'),
    packageId,
    packageName: String(data.packageName || ''),
    packagePrice: Number(data.packagePrice || 0),
    durationHours: Number(data.durationHours || 48),
    paymentMethod,
    targetNumberSnapshot: String(data.targetNumberSnapshot || ''),
    proofUrl: String(data.proofUrl || ''),
    proofStoragePath: String(data.proofStoragePath || ''),
    proofFileName: String(data.proofFileName || ''),
    proofMimeType: String(data.proofMimeType || ''),
    status,
    adminNote: String(data.adminNote || ''),
    reviewedByUid: String(data.reviewedByUid || ''),
    reviewedAtMs: Number(data.reviewedAtMs || 0),
    reviewedAtLabel: String(data.reviewedAtLabel || ''),
    createdAtMs: Number(data.createdAtMs || 0),
    createdAtLabel: String(data.createdAtLabel || ''),
  };
}

export function docToAdminActivityLog(
  id: string,
  data: Record<string, unknown>,
): AdminActivityLog {
  const typeRaw = String(data.type || 'ORDER_CREATED');
  const type: AdminActivityLog['type'] =
    typeRaw === 'TOPUP_PROOF_UPLOADED' ||
    typeRaw === 'TOPUP_APPROVED' ||
    typeRaw === 'TOPUP_REJECTED' ||
    typeRaw === 'PAYMENT_NUMBERS_UPDATED'
      ? typeRaw
      : 'ORDER_CREATED';

  return {
    id,
    type,
    actorUid: String(data.actorUid || ''),
    actorName: String(data.actorName || 'Pengguna'),
    title: String(data.title || ''),
    description: String(data.description || ''),
    relatedOrderId: data.relatedOrderId ? String(data.relatedOrderId) : undefined,
    relatedProofId: data.relatedProofId ? String(data.relatedProofId) : undefined,
    createdAtMs: Number(data.createdAtMs || 0),
    createdAtLabel: String(data.createdAtLabel || ''),
  };
}

export async function logAdminActivityInFirestore(params: {
  type: AdminActivityLog['type'];
  actorUid: string;
  actorName: string;
  title: string;
  description: string;
  relatedOrderId?: string;
  relatedProofId?: string;
}): Promise<void> {
  if (!params.actorUid || isFirestoreWriteQuotaTripped()) return;
  const activityId = `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const nowMs = Date.now();
  const createdAtLabel = new Date(nowMs)
    .toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })
    .slice(0, 60);

  const payload = stripUndefinedDeep({
    id: activityId,
    type: params.type,
    actorUid: params.actorUid,
    actorName: (params.actorName.trim() || 'Pengguna').slice(0, 120),
    title: (params.title.trim() || 'Aktivitas MUBA DELIVERY FOOD').slice(0, 150),
    description: (params.description.trim() || '-').slice(0, 500),
    relatedOrderId: params.relatedOrderId
      ? params.relatedOrderId.slice(0, 128)
      : undefined,
    relatedProofId: params.relatedProofId
      ? params.relatedProofId.slice(0, 128)
      : undefined,
    createdAtMs: nowMs,
    createdAtLabel,
    createdAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'admin_activities', activityId), payload);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `admin_activities/${activityId}`,
    );
  }
}

export async function adminTulisPembayaran(params: {
  dana: string;
  ovo: string;
  shopeepay: string;
  kaspro: string;
  bri: string;
  bca: string;
  mandiri: string;
  sumselBabel: string;
  bni: string;
  bsi: string;
  jago: string;
  adminUid?: string;
}): Promise<void> {
  const effectiveAdminUid = auth.currentUser?.uid || params.adminUid || '';
  if (!effectiveAdminUid) {
    throw new Error('Admin belum login.');
  }
  if (isFirestoreWriteQuotaTripped()) {
    throw new Error('Kuota tulis Firestore hari ini habis.');
  }
  const nowLabel = new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const payload = {
    id: 'admin_server1',
    dana: params.dana.trim().slice(0, 60),
    ovo: params.ovo.trim().slice(0, 60),
    shopeepay: params.shopeepay.trim().slice(0, 60),
    kaspro: params.kaspro.trim().slice(0, 60),
    bri: params.bri.trim().slice(0, 60),
    bca: params.bca.trim().slice(0, 60),
    mandiri: params.mandiri.trim().slice(0, 60),
    sumselBabel: params.sumselBabel.trim().slice(0, 60),
    bni: params.bni.trim().slice(0, 60),
    bsi: params.bsi.trim().slice(0, 60),
    jago: params.jago.trim().slice(0, 60),
    updatedByUid: effectiveAdminUid,
    updatedAtLabel: nowLabel.slice(0, 60),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'admin_payments', 'admin_server1'), payload, {
      merge: true,
    });
    await logAdminActivityInFirestore({
      type: 'PAYMENT_NUMBERS_UPDATED',
      actorUid: effectiveAdminUid,
      actorName: 'Admin MUBA',
      title: '11 Nomor Pembayaran Top Up Diperbarui',
      description: `DANA: ${payload.dana || '-'} | OVO: ${payload.ovo || '-'} | BRI: ${payload.bri || '-'} | BCA: ${payload.bca || '-'} | Mandiri: ${payload.mandiri || '-'} | Jago: ${payload.jago || '-'}`,
    }).catch(() => {});
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      'admin_payments/admin_server1',
    );
  }
}

export async function submitDriverTopupProofInFirestore(params: {
  driver: RegisteredDriverAccount;
  packageOption: DriverPackageOption;
  paymentMethod: AdminPaymentMethodId;
  targetNumberSnapshot: string;
  file: File;
}): Promise<DriverTopupProof> {
  if (!params.driver?.uid) {
    throw new Error('Akun Driver tidak aktif.');
  }
  if (isFirestoreWriteQuotaTripped()) {
    throw new Error('Kuota tulis Firestore hari ini habis.');
  }
  const cleanTargetNumber = params.targetNumberSnapshot.trim();
  if (!cleanTargetNumber) {
    throw new Error(
      `Nomor tujuan ${params.paymentMethod} belum diatur oleh Admin.`,
    );
  }

  const lowerName = params.file.name.toLowerCase();
  if (params.file.type === 'application/pdf' || lowerName.endsWith('.pdf')) {
    throw new Error(
      'File PDF ditolak. Silakan upload foto bukti transfer dalam format JPG atau PNG.',
    );
  }
  const allowedTypes = new Set(['image/jpeg', 'image/jpg', 'image/png']);
  const extAllowed =
    lowerName.endsWith('.jpg') ||
    lowerName.endsWith('.jpeg') ||
    lowerName.endsWith('.png');
  if (!allowedTypes.has(params.file.type) && !extAllowed) {
    throw new Error('Format bukti pembayaran harus foto JPG, JPEG, atau PNG.');
  }

  const effectiveDriverUid = (auth.currentUser?.uid || params.driver.uid || '').trim();
  if (!effectiveDriverUid || !auth.currentUser?.uid) {
    throw new Error('Sesi login Firebase Driver belum aktif. Silakan login kembali.');
  }

  // Pastikan dokumen drivers/{uid} ada di DRIVER_DB (ojek-online-sekayu) sebelum menulis bukti
  await ensureDriverDbAuth();
  await ensureDriverDoc(effectiveDriverUid, params.driver);

  const proofId = `prf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const safeFileName =
    params.file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) ||
    'bukti_transfer.jpg';

  const uploaded = await uploadPhotoToSecondFirestore({
    file: params.file,
    userId: effectiveDriverUid,
    userType: 'driver',
    photoType: 'bukti_bayar',
  });

  const nowMs = Date.now();
  const createdAtLabel = new Date(nowMs)
    .toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
    .slice(0, 60);

  const payload = {
    id: proofId,
    userId: effectiveDriverUid,
    driverId: effectiveDriverUid,
    driverUid: effectiveDriverUid,
    driverName: (params.driver.fullName || 'Driver MUBA').slice(0, 120),
    driverPhone: (params.driver.phone || '').slice(0, 30),
    driverPlate: (params.driver.plateNumber || '-').slice(0, 30),
    packageId: params.packageOption.id,
    packageName: params.packageOption.name.slice(0, 60),
    packagePrice: params.packageOption.priceRp,
    durationHours: params.packageOption.durationHours,
    paymentMethod: params.paymentMethod,
    targetNumberSnapshot: cleanTargetNumber.slice(0, 60),
    proofUrl: uploaded.referenceUrl.slice(0, 2048),
    proofStoragePath: `ojek-online-sekayu/photos/${uploaded.photoId}`.slice(
      0,
      300,
    ),
    proofFileName: safeFileName.slice(0, 180),
    proofMimeType: uploaded.mimeType.slice(0, 80),
    status: 'MENUNGGU_PERSETUJUAN_ADMIN' as const,
    paymentStatus: 'pending',
    adminNote: '',
    reviewedByUid: '',
    reviewedAtMs: 0,
    reviewedAtLabel: '',
    createdAtMs: nowMs,
    createdAtLabel,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const addedRef = await addDoc(driverProofsRef(), payload);

    await setDoc(
      driverDocRef(effectiveDriverUid),
      {
        uid: effectiveDriverUid,
        paymentStatus: 'pending',
        ...(!params.driver.goOnlineUnlocked
          ? {packageStatus: 'pending'}
          : {}),
        updatedAt: serverTimestamp(),
      },
      {merge: true},
    ).catch((err) => {
      console.warn('Warning update paymentStatus/packageStatus pending:', err);
    });

    await logAdminActivityInFirestore({
      type: 'TOPUP_PROOF_UPLOADED',
      actorUid: effectiveDriverUid,
      actorName: params.driver.fullName || 'Driver MUBA',
      title: `Bukti Transfer Masuk: ${params.packageOption.name}`,
      description: `${params.driver.fullName} mengunggah bukti ${params.paymentMethod} sebesar Rp ${params.packageOption.priceRp.toLocaleString('id-ID')} (${params.packageOption.durationLabel}).`,
      relatedProofId: addedRef.id,
    }).catch(() => {});

    return {
      ...payload,
      id: addedRef.id,
      createdAt: undefined,
      updatedAt: undefined,
    } as unknown as DriverTopupProof;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `driver_topup_proofs/${proofId}`,
    );
    throw error;
  }
}

export async function adminApproveDriver(
  driverId: string,
  paket: DriverPackageId,
  options?: {
    decision?: 'DISETUJUI' | 'DITOLAK';
    adminUid?: string;
    adminNote?: string;
    proof?: DriverTopupProof | null;
  },
): Promise<void> {
  const effectiveAdminUid = auth.currentUser?.uid || options?.adminUid || '';
  if (!effectiveAdminUid) {
    throw new Error('Admin belum login.');
  }
  const cleanDriverId = (driverId || '').trim();
  if (!cleanDriverId) {
    throw new Error('UID Driver tidak valid.');
  }
  if (isFirestoreWriteQuotaTripped()) {
    throw new Error('Kuota tulis Firestore hari ini habis.');
  }

  const decision = options?.decision || 'DISETUJUI';
  const approve = decision === 'DISETUJUI';
  const pkgMeta = getPackageOptionById(paket) || DRIVER_PACKAGE_CATALOG[0];
  const targetPaket = pkgMeta.id;
  const durationHours =
    options?.proof?.durationHours && options.proof.durationHours > 0
      ? options.proof.durationHours
      : pkgMeta.durationHours;
  const cleanNote = (options?.adminNote || '').trim().slice(0, 300);

  const nowMs = Date.now();
  const reviewedAtLabel = new Date(nowMs)
    .toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
    .slice(0, 60);

  await ensureDriverDbAuth();
  const driverRef = driverDocRef(cleanDriverId);
  const pkgRef = doc(db, 'driver_packages', cleanDriverId);
  const proofRef = options?.proof ? driverProofDocRef(options.proof.id) : null;

  try {
    await runTransaction(DRIVER_DB, async (tx) => {
      const driverSnap = await tx.get(driverRef);
      const driverData = driverSnap.exists() ? driverSnap.data() : {};
      const proofSnap = proofRef ? await tx.get(proofRef) : null;

      if (proofSnap && proofSnap.exists()) {
        tx.set(
          proofRef!,
          {
            status: decision,
            paymentStatus: approve ? 'approved' : 'rejected',
            adminNote:
              cleanNote ||
              (approve
                ? 'Disetujui oleh Admin MUBA.'
                : 'Ditolak / dikunci oleh Admin MUBA.'),
            reviewedByUid: effectiveAdminUid,
            reviewedAtMs: nowMs,
            reviewedAtLabel,
            updatedAt: serverTimestamp(),
          },
          {merge: true},
        );
      }

      if (approve) {
        const currentExp = Number(driverData.packageExpiredAtMs || 0);
        const sameActivePkg =
          driverData.activePackage === targetPaket &&
          (driverData.goOnlineUnlocked === true || driverData.isEnabled === true) &&
          currentExp > nowMs;
        const baseStartMs = sameActivePkg ? currentExp : nowMs;
        const durationMs = Math.max(1, durationHours) * 3600 * 1000;
        const nextExpiredAtMs = baseStartMs + durationMs;
        const activatedAtMs = sameActivePkg
          ? Number(driverData.packageActivatedAtMs || nowMs)
          : nowMs;

        tx.set(
          driverRef,
          {
            uid: cleanDriverId,
            ...(driverSnap.exists() ? {} : {createdAt: serverTimestamp()}),
            status: 'disetujui',
            isApproved: true,
            isEnabled: true,
            goOnline: true,
            goOnlineUnlocked: true,
            goOnlineExpiresAt: nextExpiredAtMs,
            paymentStatus: 'approved',
            approvedBy: effectiveAdminUid,
            approvedAt: serverTimestamp(),
            adminApprovedAt: serverTimestamp(),
            adminApprovedBy: effectiveAdminUid,
            paketAktif: targetPaket,
            activePackage: targetPaket,
            packageStatus: 'active',
            packageActivatedAtMs: activatedAtMs,
            packageExpiredAtMs: nextExpiredAtMs,
            updatedAt: serverTimestamp(),
          },
          {merge: true},
        );

        tx.set(
          pkgRef,
          {
            driverId: cleanDriverId,
            driverUid: cleanDriverId,
            paketAktif: targetPaket,
            packageId: targetPaket,
            packageName: pkgMeta.name,
            packagePrice: pkgMeta.priceRp,
            status: 'aktif',
            active: true,
            activatedAtMs,
            expiredAtMs: nextExpiredAtMs,
            approvedBy: effectiveAdminUid,
            updatedAt: serverTimestamp(),
          },
          {merge: true},
        );
      } else {
        tx.set(
          driverRef,
          {
            uid: cleanDriverId,
            ...(driverSnap.exists() ? {} : {createdAt: serverTimestamp()}),
            status: 'offline',
            isEnabled: false,
            goOnline: false,
            goOnlineUnlocked: false,
            goOnlineExpiresAt: 0,
            isOnline: false,
            isAvailable: false,
            paymentStatus: 'rejected',
            packageStatus: 'rejected',
            packageActivatedAtMs: 0,
            packageExpiredAtMs: 0,
            approvedBy: effectiveAdminUid,
            approvedAt: serverTimestamp(),
            adminApprovedBy: effectiveAdminUid,
            updatedAt: serverTimestamp(),
          },
          {merge: true},
        );

        tx.set(
          pkgRef,
          {
            driverId: cleanDriverId,
            driverUid: cleanDriverId,
            status: 'ditolak',
            active: false,
            expiredAtMs: 0,
            approvedBy: effectiveAdminUid,
            updatedAt: serverTimestamp(),
          },
          {merge: true},
        );
      }
    });

    const shortTime = new Date(nowMs).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const driverLabel = options?.proof?.driverName || cleanDriverId;

    await pushNotificationInFirestore(
      cleanDriverId,
      approve
        ? `Akun & ${pkgMeta.name} Disetujui!`
        : `Status Paket ${pkgMeta.name} Dikunci / Ditolak`,
      approve
        ? `Selamat! ${pkgMeta.name} (Rp ${pkgMeta.priceRp.toLocaleString('id-ID')}) telah DISETUJUI Admin. Tombol GO ONLINE / GO OFFLINE sudah TERBUKA!`
        : `Verifikasi paket ${pkgMeta.name} ditolak / dinonaktifkan Admin.${cleanNote ? ` Catatan: ${cleanNote}` : ''}`,
      shortTime,
      'driver',
    ).catch(() => {});

    await logAdminActivityInFirestore({
      type: approve ? 'TOPUP_APPROVED' : 'TOPUP_REJECTED',
      actorUid: effectiveAdminUid,
      actorName: 'Admin MUBA',
      title: approve
        ? `Disetujui: ${pkgMeta.name} (${driverLabel})`
        : `Ditolak / Dikunci: ${pkgMeta.name} (${driverLabel})`,
      description: `${approve ? 'Mengaktifkan' : 'Menonaktifkan'} paket ${pkgMeta.name} untuk driver ${driverLabel}${cleanNote ? ` (${cleanNote})` : ''}.`,
      relatedProofId: options?.proof?.id,
    }).catch(() => {});
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `drivers/${cleanDriverId}`,
    );
    throw error;
  }
}

export async function enforceDriverPackageExpirationInFirestore(
  driverUid: string,
): Promise<void> {
  if (!isAuthenticatedDriverUid(driverUid) || isFirestoreWriteQuotaTripped()) return;
  try {
    await ensureDriverDbAuth();
    await ensureDriverDoc(driverUid);
    await setDoc(
      driverDocRef(driverUid),
      {
        packageStatus: 'expired',
        goOnlineUnlocked: false,
        isEnabled: false,
        isOnline: false,
        isAvailable: false,
        status: 'offline',
        updatedAt: serverTimestamp(),
      },
      {merge: true},
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `drivers/${driverUid}`);
  }
}

export async function saveDriverQrisToFirestore(params: {
  driverUid: string;
  ownerName: string;
  file?: File | null;
  existingQrisImageUrl?: string;
}): Promise<{driverQrisImageUrl: string; driverQrisOwnerName: string}> {
  const effectiveUid = (auth.currentUser?.uid || params.driverUid || '').trim();
  if (!effectiveUid) {
    throw new Error('Akun Driver tidak aktif. Silakan login kembali.');
  }
  if (isFirestoreWriteQuotaTripped()) {
    throw new Error('Kuota tulis Firestore hari ini habis.');
  }

  const cleanOwner = params.ownerName.trim().slice(0, 120);
  if (!cleanOwner) {
    throw new Error('Ketik Atas Nama Pemilik QRIS terlebih dahulu.');
  }

  let finalUrl = (params.existingQrisImageUrl || '').trim();
  let fotoQrisId = '';

  if (params.file) {
    const file = params.file;
    const lowerName = file.name.toLowerCase();
    const isValidExt =
      file.type === 'image/jpeg' ||
      file.type === 'image/jpg' ||
      file.type === 'image/png' ||
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg') ||
      lowerName.endsWith('.png');
    if (!isValidExt) {
      throw new Error('Format foto QRIS harus JPG atau PNG.');
    }

    const uploaded = await uploadPhotoToSecondFirestore({
      file,
      userId: effectiveUid,
      userType: 'driver',
      photoType: 'qris',
      customPhotoId: `${effectiveUid}_qris`,
    });
    finalUrl = uploaded.referenceUrl;
    fotoQrisId = uploaded.photoId;
  }

  if (!finalUrl) {
    throw new Error('Silakan pilih foto QRIS terlebih dahulu.');
  }

  try {
    await ensureDriverDbAuth();
    await ensureDriverDoc(effectiveUid);
    await setDoc(
      driverDocRef(effectiveUid),
      {
        uid: effectiveUid,
        ...(fotoQrisId ? {fotoQrisId, fotoSelfieGudang: 'gudang2'} : {}),
        driverQrisImageUrl: finalUrl.slice(0, 2048),
        driverQrisOwnerName: cleanOwner,
        driverQrisUpdatedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      {merge: true},
    );
    return {
      driverQrisImageUrl: finalUrl,
      driverQrisOwnerName: cleanOwner,
    };
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `drivers/${effectiveUid}`,
    );
    throw error;
  }
}

export async function saveDriverEwalletFieldToFirestore(params: {
  driverUid: string;
  numberField: DriverNumberFieldKey;
  ownerField: DriverOwnerFieldKey;
  updatedField: DriverUpdatedFieldKey;
  accountNumber: string;
  ownerName: string;
  providerLabel: string;
}): Promise<{accountNumber: string; ownerName: string}> {
  const effectiveUid = (auth.currentUser?.uid || params.driverUid || '').trim();
  if (!effectiveUid) {
    throw new Error('Akun Driver tidak aktif. Silakan login kembali.');
  }
  if (isFirestoreWriteQuotaTripped()) {
    throw new Error('Kuota tulis Firestore hari ini habis.');
  }

  const matchedProvider = DRIVER_PAYMENT_PROVIDERS.find(
    (p) => p.numberField === params.numberField,
  );
  if (!matchedProvider) {
    throw new Error('Kolom pembayaran tidak dikenali.');
  }

  const cleanNumber = params.accountNumber.replace(/\D/g, '').slice(0, 40);
  const cleanOwner = params.ownerName.trim().slice(0, 120);

  if (!cleanNumber) {
    throw new Error(
      `Ketik nomor ${params.providerLabel} terlebih dahulu (angka saja).`,
    );
  }
  if (!cleanOwner) {
    throw new Error(
      `Ketik Atas Nama pemilik ${params.providerLabel} terlebih dahulu.`,
    );
  }

  try {
    await ensureDriverDbAuth();
    await ensureDriverDoc(effectiveUid);
    await setDoc(
      driverDocRef(effectiveUid),
      {
        uid: effectiveUid,
        ewalletProvider: matchedProvider.id,
        ewalletNumber: cleanNumber,
        ewalletName: cleanOwner,
        [matchedProvider.numberField]: cleanNumber,
        [matchedProvider.ownerField]: cleanOwner,
        [matchedProvider.updatedField]: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      {merge: true},
    );
    return {
      accountNumber: cleanNumber,
      ownerName: cleanOwner,
    };
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `drivers/${effectiveUid}`,
    );
    throw error;
  }
}

export async function ensureDefaultGuideBookInFirestore(): Promise<GuideBookContent> {
  const fallback: GuideBookContent = {
    id: 'guide_book',
    title: GUIDE_BOOK_COVER_TITLE,
    coverImageUrl: GUIDE_BOOK_DEFAULT_COVER_URL,
    contentText: GUIDE_BOOK_DEFAULT_CONTENT_TEXT,
  };
  if (isFirestoreWriteQuotaTripped() || !auth.currentUser) {
    return fallback;
  }
  const bookRef = doc(db, 'app_content', 'guide_book');
  try {
    const snap = await getDoc(bookRef);
    if (!snap.exists()) {
      await setDoc(bookRef, {
        id: 'guide_book',
        title: GUIDE_BOOK_COVER_TITLE,
        coverImageUrl: GUIDE_BOOK_DEFAULT_COVER_URL,
        contentText: GUIDE_BOOK_DEFAULT_CONTENT_TEXT,
        updatedAt: serverTimestamp(),
      });
    } else {
      const data = snap.data() as Record<string, unknown>;
      return {
        id: 'guide_book',
        title: String(data.title || GUIDE_BOOK_COVER_TITLE),
        coverImageUrl: String(
          data.coverImageUrl || GUIDE_BOOK_DEFAULT_COVER_URL,
        ),
        contentText: String(
          data.contentText || GUIDE_BOOK_DEFAULT_CONTENT_TEXT,
        ),
      };
    }
  } catch {
    // Fallback cleanly to default content if offline or read/bootstrap throttled
  }
  return fallback;
}

// ==================== KONVERTER FOTO GUDANG 2 ====================

export function docToSecondFirestorePhoto(
  id: string,
  data: Record<string, unknown>,
): SecondFirestorePhotoRecord {
  const rawBase64 = typeof data.base64 === 'string' ? data.base64 : '';
  const normalizedBase64 = normalizeBase64DataUrl(rawBase64);
  if (normalizedBase64) {
    resolvedSecondPhotoCache.set(id, normalizedBase64);
  }
  const rawPhotoType = String(data.photoType || 'selfie');
  const validTypes = new Set<SecondFirestorePhotoRecord['photoType']>([
    'selfie',
    'motor',
    'simc',
    'ktp',
    'bukti_bayar',
    'qris',
    'profil',
  ]);
  const photoType: SecondFirestorePhotoRecord['photoType'] = validTypes.has(
    rawPhotoType as SecondFirestorePhotoRecord['photoType'],
  )
    ? (rawPhotoType as SecondFirestorePhotoRecord['photoType'])
    : 'selfie';

  const rawUserType = String(data.userType || 'driver');
  const userType: SecondFirestorePhotoRecord['userType'] =
    rawUserType === 'customer' ? 'customer' : 'driver';

  let createdAtMs = 0;
  let createdAtLabel = '-';
  const rawCreated = data.createdAt as
    | {toMillis?: () => number; toDate?: () => Date}
    | undefined;
  if (rawCreated && typeof rawCreated.toMillis === 'function') {
    createdAtMs = rawCreated.toMillis();
  } else if (typeof data.createdAtMs === 'number') {
    createdAtMs = data.createdAtMs;
  }
  if (rawCreated && typeof rawCreated.toDate === 'function') {
    try {
      createdAtLabel = rawCreated.toDate().toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      createdAtLabel = '-';
    }
  } else if (createdAtMs > 0) {
    createdAtLabel = new Date(createdAtMs).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  return {
    id,
    referenceUrl: `${SECOND_FIRESTORE_PHOTO_REF_PREFIX}${id}`,
    userId: String(data.userId || '').trim(),
    userType,
    photoType,
    base64: normalizedBase64,
    createdAtMs,
    createdAtLabel,
  };
}





