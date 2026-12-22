import React from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  ShieldCheck,
  Star,
  User,
  Video,
  X,
} from 'lucide-react';
import {calculateLockedDeliveryFee} from '../utils/deliveryPricing';
import {ActiveOrder, DriverProfile, LatLng, LocationPoint} from '../types/muba';
import {LiveDeliveryMap} from './LiveDeliveryMap';
import {MUBA_LOGO_SRC} from './MubaLogo';
import {
  buildExternalGoogleMapsUrl,
  buildExternalWazeUrl,
} from './NavigationActionButtons';
import {useResolvedPhotoUrl} from '../hooks/useResolvedPhotoUrl';

interface FullscreenGpsTrackerModalProps {
  isOpen: boolean;
  onClose: () => void;
  pickup: LocationPoint;
  dropoff: LocationPoint;
  routePath: LatLng[];
  routeDistanceKm: number;
  routeEtaMinutes: number;
  deliveryFeeEstimate: number;
  isCalculatingRoute?: boolean;
  routeError?: string | null;
  isCustomerPinLocked?: boolean;
  driver: DriverProfile;
  activeOrder: ActiveOrder | null;
  hasActiveOrder: boolean;
  onOpenChat: () => void;
  onOpenVideoCall: () => void;
}

const DEFAULT_MOTOR_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160" fill="none">
    <rect width="240" height="160" rx="20" fill="#F0FDFA"/>
    <circle cx="66" cy="112" r="24" stroke="#0F766E" stroke-width="6" fill="#FFFFFF"/>
    <circle cx="174" cy="112" r="24" stroke="#0F766E" stroke-width="6" fill="#FFFFFF"/>
    <path d="M66 112L98 72H144L174 112M116 72L106 50H84M144 72L156 54H172" stroke="#0D9488" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="86" y="44" width="38" height="12" rx="6" fill="#0F766E"/>
  </svg>`,
)}`;

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export const FullscreenGpsTrackerModal: React.FC<
  FullscreenGpsTrackerModalProps
> = ({
  isOpen,
  onClose,
  pickup,
  dropoff,
  routePath,
  routeDistanceKm,
  routeEtaMinutes,
  deliveryFeeEstimate,
  isCalculatingRoute = false,
  routeError = null,
  isCustomerPinLocked = true,
  driver,
  activeOrder,
  hasActiveOrder,
  onOpenChat,
  onOpenVideoCall,
}) => {
  if (!isOpen) return null;

  const showDriverDetails = Boolean(activeOrder?.driverAccepted);
  const lockedOngkir =
    deliveryFeeEstimate || calculateLockedDeliveryFee(routeDistanceKm);

  const displayName =
    activeOrder?.driverFullName ||
    driver.fullName ||
    activeOrder?.driverName ||
    driver.name;
  const displayPlate = activeOrder?.driverPlate || driver.plateNumber || '-';
  const displayVehicle =
    activeOrder?.driverVehicleName ||
    driver.vehicleName ||
    driver.vehicleLabel ||
    '-';
  const displayColor =
    activeOrder?.driverVehicleColor || driver.vehicleColor || '-';
  const displayPhone = activeOrder?.driverPhone || driver.phone || '-';
  const displayBirthPlace =
    activeOrder?.driverBirthPlace || driver.birthPlace || '-';
  const displayBirthDate =
    activeOrder?.driverBirthDate || driver.birthDate || '-';
  const displayEmail = activeOrder?.driverEmail || driver.email || '-';
  const displayRating = activeOrder?.driverRating || driver.rating || 5.0;
  const rawSelfie = activeOrder?.driverPhotoUrl || driver.photoUrl || '';
  const rawMotorPhoto =
    activeOrder?.driverMotorPhotoUrl || driver.motorPhotoUrl || '';
  const displaySelfie = useResolvedPhotoUrl(rawSelfie);
  const displayMotorPhoto = useResolvedPhotoUrl(rawMotorPhoto);

  const googleMapsUrl = buildExternalGoogleMapsUrl(dropoff.coords);
  const wazeUrl = buildExternalWazeUrl(dropoff.coords);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Layar Penuh Rute Geoapify & OpenFreeMap MUBA DELIVERY FOOD"
      className="fixed inset-0 z-50 w-screen h-[100dvh] flex flex-col bg-white overflow-hidden"
    >
      {/* Header Modal Fullscreen */}
      <header className="shrink-0 bg-teal-700 text-white px-4 py-3 flex items-center justify-between gap-3 border-b border-teal-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={MUBA_LOGO_SRC}
            alt="Logo MUBA DELIVERY FOOD"
            className="w-9 h-9 rounded-full object-contain bg-white border border-white/50 p-0.5 shrink-0"
          />
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold tracking-wide text-teal-100 truncate">
              RUTE GEOAPIFY + OPENFREEMAP · MUBA DELIVERY FOOD
            </p>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-400 text-slate-950 tabular-nums">
                <Lock className="w-3 h-3" />
                <span>
                  {routeDistanceKm} KM · {formatRupiah(lockedOngkir)}
                </span>
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white text-teal-900 hover:bg-teal-50 rounded-xl text-xs font-extrabold cursor-pointer shrink-0 shadow-xs"
        >
          <X className="w-4 h-4" />
          <span>Tutup</span>
        </button>
      </header>

      {/* Peta Fullscreen Atas */}
      <div className="flex-1 min-h-[45dvh] relative bg-slate-100">
        <LiveDeliveryMap
          pickupLocation={pickup}
          dropoffLocation={dropoff}
          routePath={routePath}
          routeDistanceKm={routeDistanceKm}
          routeEtaMinutes={routeEtaMinutes}
          deliveryFeeEstimate={lockedOngkir}
          isCalculatingRoute={isCalculatingRoute}
          routeError={routeError}
          isCustomerPinLocked={isCustomerPinLocked}
          fullBleed={true}
        />
      </div>

      {/* Panel Bawah: Rute Terkunci, Navigasi Eksternal & Info Driver */}
      <div className="max-h-[46dvh] overflow-y-auto bg-white border-t-2 border-teal-200 p-4 sm:p-5 space-y-4">
        <div className="max-w-4xl mx-auto space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 bg-red-50/70 border border-red-200 rounded-xl">
              <p className="font-bold text-red-700 inline-flex items-center gap-1">
                <Lock className="w-3.5 h-3.5" />
                <span>Pin Warung (Terkunci Mati)</span>
              </p>
              <p className="font-extrabold text-slate-900 mt-0.5">
                {pickup.name}
              </p>
              <p className="text-slate-600 mt-0.5">{pickup.address}</p>
            </div>
            <div className="p-3 bg-green-50/70 border border-green-200 rounded-xl">
              <p className="font-bold text-green-700 inline-flex items-center gap-1">
                <Lock className="w-3.5 h-3.5" />
                <span>Pin Customer (Terkunci · Snap to Road)</span>
              </p>
              <p className="font-extrabold text-slate-900 mt-0.5">
                {dropoff.name}
              </p>
              <p className="text-slate-600 mt-0.5">{dropoff.address}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[46px] px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-display font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <ExternalLink className="w-4 h-4 shrink-0" />
              <span>Buka di Google Maps</span>
            </a>
            <a
              href={wazeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[46px] px-4 py-2.5 bg-sky-600 hover:bg-sky-700 text-white rounded-xl font-display font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <ExternalLink className="w-4 h-4 shrink-0" />
              <span>Buka di Waze</span>
            </a>
          </div>

          {showDriverDetails && (
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="border border-slate-200 rounded-2xl p-3 bg-slate-50 flex items-center gap-3">
                  {displaySelfie ? (
                    <img
                      src={displaySelfie}
                      alt={`Foto Selfie ${displayName}`}
                      referrerPolicy="no-referrer"
                      className="w-20 h-20 rounded-2xl object-cover border-2 border-teal-500 shrink-0"
                    />
                  ) : (
                    <div className="w-20 h-20 rounded-2xl bg-teal-600 text-white font-display font-extrabold text-2xl flex items-center justify-center shrink-0">
                      {displayName.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                      <ShieldCheck className="w-3 h-3" />
                      <span>AKTIF · DRIVER RESMI</span>
                    </span>
                    <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900 truncate mt-1">
                      {displayName}
                    </h2>
                    <p className="text-xs font-bold text-amber-600 inline-flex items-center gap-1 tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                      <span>{Number(displayRating).toFixed(1)} · MUBA DELIVERY FOOD</span>
                    </p>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-2xl p-3 bg-slate-50 flex items-center gap-3">
                  <img
                    src={displayMotorPhoto || DEFAULT_MOTOR_SVG}
                    alt={`Foto Motor ${displayVehicle}`}
                    referrerPolicy="no-referrer"
                    className="w-24 h-20 rounded-xl object-cover border border-teal-300 bg-white shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-slate-500">
                      Foto &amp; Identitas Motor
                    </p>
                    <p className="font-display text-sm sm:text-base font-extrabold text-slate-900 truncate">
                      {displayVehicle}
                    </p>
                    <p className="text-xs font-semibold text-slate-700">
                      Warna: {displayColor}
                    </p>
                    <p className="text-sm font-extrabold text-teal-700 tabular-nums mt-0.5">
                      Plat: {displayPlate}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-teal-600 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-slate-500 font-semibold">No. HP / WhatsApp</p>
                    <p className="font-extrabold text-slate-900 tabular-nums truncate">
                      {displayPhone}
                    </p>
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-2.5">
                  <User className="w-4 h-4 text-teal-600 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-slate-500 font-semibold">TTL</p>
                    <p className="font-extrabold text-slate-900 truncate">
                      {displayBirthPlace}, {displayBirthDate}
                    </p>
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-teal-600 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-slate-500 font-semibold">Email Driver</p>
                    <p className="font-extrabold text-slate-900 truncate">
                      {displayEmail}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={!hasActiveOrder}
                  onClick={() => {
                    onClose();
                    onOpenChat();
                  }}
                  className="min-h-[46px] px-4 py-2.5 bg-teal-50 hover:bg-teal-100 disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-teal-800 border-2 border-teal-600 font-display font-extrabold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4 text-teal-600" />
                  <span>{hasActiveOrder ? 'Chat Driver' : 'Chat (Butuh Order)'}</span>
                </button>

                <button
                  type="button"
                  disabled={!hasActiveOrder}
                  onClick={() => {
                    onClose();
                    onOpenVideoCall();
                  }}
                  className="min-h-[46px] px-4 py-2.5 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-display font-extrabold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Video className="w-4 h-4" />
                  <span>
                    {hasActiveOrder
                      ? 'Video Call Driver'
                      : 'Video Call (Butuh Order)'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[46px] px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-display font-extrabold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Tutup</span>
                </button>
              </div>
            </div>
          )}

          {!showDriverDetails && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[46px] px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-display font-extrabold text-xs sm:text-sm rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <MapPin className="w-4 h-4" />
                <span>Tutup Peta Rute</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
