import {LatLng} from '../types/muba';

// RUMUS ONGKIR PATEN MUBA DELIVERY FOOD — DIKUNCI SISTEM, TIDAK DAPAT DIUBAH ADMIN/CUSTOMER/DRIVER
export const LOCKED_BASE_DELIVERY_FEE = 5000;
export const LOCKED_PER_KM_DELIVERY_FEE = 2000;

export function haversineDistanceKm(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const c =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;
  return R * 2 * Math.atan2(Math.sqrt(c), Math.sqrt(1 - c));
}

export function normalizeDistanceKm(rawKm: number): number {
  const safe = Number.isFinite(rawKm) ? rawKm : 1;
  return Number(Math.max(0.1, safe).toFixed(1));
}

/**
 * Rumus Paten MUBA DELIVERY FOOD (Terkunci Sistem & Server):
 * Ongkir = Rp 5.000 + (JarakKM - 1) * Rp 2.000
 * Jarak <= 1 KM (termasuk < 1 KM) = Rp 5.000
 * Contoh:
 * - < 1 KM = Rp 5.000
 * - 1 KM   = Rp 5.000
 * - 2 KM   = Rp 7.000
 * - 4 KM   = Rp 11.000
 * - 5 KM   = Rp 13.000
 */
export function calculateLockedDeliveryFee(distanceKm: number): number {
  const safeKm = Math.max(0, Number.isFinite(distanceKm) ? distanceKm : 0);
  const billableKm = Math.max(1, safeKm);
  return Math.round(
    LOCKED_BASE_DELIVERY_FEE + (billableKm - 1) * LOCKED_PER_KM_DELIVERY_FEE,
  );
}

export const MAX_ORDER_DISPATCH_KM = 50;
export const PRIORITY_1_MAX_KM = 5;
export const PRIORITY_2_MAX_KM = 10;
export const PRIORITY_FALLBACK_WAIT_MS = 5 * 60 * 1000;

export function roundKmOneDecimal(rawKm: number): number {
  const safe = Number.isFinite(rawKm) ? rawKm : 0;
  return Number(Math.max(0, safe).toFixed(1));
}

export interface OnlineDriverCoordinateCandidate {
  uid: string;
  lat: number;
  lng: number;
  isOnline: boolean;
  isAvailable?: boolean;
}

export interface DispatchEvaluationResult {
  driverToRestoKm: number;
  restoToCustomerKm: number;
  totalKm: number;
  priorityTier: 1 | 2 | 3;
  priorityLabel: string;
  notificationLine: string;
  isEligibleNow: boolean;
  blockedByMaxDistance: boolean;
  waitRemainingSec: number;
  isClosestDriver: boolean;
}

export function evaluateOrderDispatchForDriver(params: {
  driverUid: string;
  driverCoords: LatLng;
  restoCoords: LatLng;
  dropoffCoords: LatLng;
  orderDistanceKm: number;
  orderCreatedAtMs: number;
  nowMs: number;
  onlineDrivers?: OnlineDriverCoordinateCandidate[];
}): DispatchEvaluationResult {
  const {
    driverUid,
    driverCoords,
    restoCoords,
    dropoffCoords,
    orderDistanceKm,
    orderCreatedAtMs,
    nowMs,
    onlineDrivers = [],
  } = params;

  const hasValidDriverCoords =
    driverCoords.lat !== 0 && driverCoords.lng !== 0;

  const driverToRestoKm = hasValidDriverCoords
    ? roundKmOneDecimal(haversineDistanceKm(driverCoords, restoCoords))
    : 0;

  const restoToCustomerKm = roundKmOneDecimal(
    orderDistanceKm > 0
      ? orderDistanceKm
      : haversineDistanceKm(restoCoords, dropoffCoords),
  );

  const totalKm = roundKmOneDecimal(driverToRestoKm + restoToCustomerKm);
  const notificationLine = `Jarak Kamu ke Resto: ${driverToRestoKm} KM | Jarak Resto ke Customer: ${restoToCustomerKm} KM | Total: ${totalKm} KM`;

  if (hasValidDriverCoords && driverToRestoKm > MAX_ORDER_DISPATCH_KM) {
    return {
      driverToRestoKm,
      restoToCustomerKm,
      totalKm,
      priorityTier: 3,
      priorityLabel: `Di luar batas maksimal ${MAX_ORDER_DISPATCH_KM} KM`,
      notificationLine,
      isEligibleNow: false,
      blockedByMaxDistance: true,
      waitRemainingSec: 0,
      isClosestDriver: false,
    };
  }

  let isClosestDriver = true;
  if (hasValidDriverCoords && onlineDrivers.length > 1) {
    for (const candidate of onlineDrivers) {
      if (
        candidate.uid !== driverUid &&
        candidate.isOnline &&
        candidate.isAvailable !== false &&
        candidate.lat !== 0 &&
        candidate.lng !== 0
      ) {
        const candidateKm = roundKmOneDecimal(
          haversineDistanceKm(
            {lat: candidate.lat, lng: candidate.lng},
            restoCoords,
          ),
        );
        if (candidateKm < driverToRestoKm) {
          isClosestDriver = false;
          break;
        }
      }
    }
  }

  if (driverToRestoKm <= PRIORITY_1_MAX_KM) {
    return {
      driverToRestoKm,
      restoToCustomerKm,
      totalKm,
      priorityTier: 1,
      priorityLabel: isClosestDriver
        ? 'Prioritas Utama 1 (0 - 5 KM · Driver Terdekat)'
        : 'Prioritas Utama 1 (0 - 5 KM)',
      notificationLine,
      isEligibleNow: true,
      blockedByMaxDistance: false,
      waitRemainingSec: 0,
      isClosestDriver,
    };
  }

  if (driverToRestoKm <= PRIORITY_2_MAX_KM) {
    return {
      driverToRestoKm,
      restoToCustomerKm,
      totalKm,
      priorityTier: 2,
      priorityLabel: 'Prioritas Utama 2 (6 - 10 KM)',
      notificationLine,
      isEligibleNow: true,
      blockedByMaxDistance: false,
      waitRemainingSec: 0,
      isClosestDriver,
    };
  }

  const ageMs =
    orderCreatedAtMs > 0 ? Math.max(0, nowMs - orderCreatedAtMs) : PRIORITY_FALLBACK_WAIT_MS;
  if (ageMs >= PRIORITY_FALLBACK_WAIT_MS) {
    return {
      driverToRestoKm,
      restoToCustomerKm,
      totalKm,
      priorityTier: 3,
      priorityLabel: 'Prioritas Lanjutan (11 - 50 KM · Terbuka Setelah 5 Menit)',
      notificationLine,
      isEligibleNow: true,
      blockedByMaxDistance: false,
      waitRemainingSec: 0,
      isClosestDriver,
    };
  }

  const waitRemainingSec = Math.max(
    1,
    Math.ceil((PRIORITY_FALLBACK_WAIT_MS - ageMs) / 1000),
  );
  return {
    driverToRestoKm,
    restoToCustomerKm,
    totalKm,
    priorityTier: 3,
    priorityLabel: `Menunggu Prioritas 0 - 10 KM (${Math.floor(waitRemainingSec / 60)}m ${waitRemainingSec % 60}d)`,
    notificationLine,
    isEligibleNow: false,
    blockedByMaxDistance: false,
    waitRemainingSec,
    isClosestDriver,
  };
}
