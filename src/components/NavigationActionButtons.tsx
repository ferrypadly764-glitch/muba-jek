import React, {useState} from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Map as MapIcon,
  Navigation,
} from 'lucide-react';
import {LatLng} from '../types/muba';

interface NavigationActionButtonsProps {
  customerCoords: LatLng;
  customerLabel?: string;
  onOpenInAppRoute: () => void;
  compact?: boolean;
}

export function buildExternalGoogleMapsUrl(coords: LatLng): string {
  const dest = `${coords.lat},${coords.lng}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}&travelmode=driving`;
}

export function buildExternalWazeUrl(coords: LatLng): string {
  const ll = `${coords.lat},${coords.lng}`;
  return `https://waze.com/ul?ll=${encodeURIComponent(ll)}&navigate=yes`;
}

export const NavigationActionButtons: React.FC<
  NavigationActionButtonsProps
> = ({customerCoords, customerLabel, onOpenInAppRoute, compact = false}) => {
  const [showExternalChoices, setShowExternalChoices] = useState(false);

  const hasValidCoords =
    Number.isFinite(customerCoords.lat) &&
    Number.isFinite(customerCoords.lng) &&
    !(customerCoords.lat === 0 && customerCoords.lng === 0);

  const googleMapsUrl = buildExternalGoogleMapsUrl(customerCoords);
  const wazeUrl = buildExternalWazeUrl(customerCoords);

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onOpenInAppRoute}
          className={`${
            compact ? 'min-h-[46px] py-2.5 px-3.5 text-xs sm:text-sm' : 'min-h-[52px] py-3 px-4 text-sm sm:text-base'
          } bg-teal-600 hover:bg-teal-700 text-white font-display font-extrabold rounded-2xl flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer whitespace-nowrap`}
        >
          <MapIcon className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
          <span>LIHAT RUTE DI APLIKASI</span>
        </button>

        <button
          type="button"
          onClick={() => setShowExternalChoices((prev) => !prev)}
          aria-expanded={showExternalChoices}
          className={`${
            compact ? 'min-h-[46px] py-2.5 px-3.5 text-xs sm:text-sm' : 'min-h-[52px] py-3 px-4 text-sm sm:text-base'
          } bg-slate-900 hover:bg-slate-800 text-white font-display font-extrabold rounded-2xl flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer whitespace-nowrap`}
        >
          <Navigation className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
          <span>NAVIGASI DI GOOGLE MAPS / WAZE</span>
          {showExternalChoices ? (
            <ChevronUp className="w-4 h-4 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 shrink-0" />
          )}
        </button>
      </div>

      {showExternalChoices && (
        <div className="bg-slate-50 border-2 border-slate-200 rounded-2xl p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-800">
              Tujuan Pin Customer (Otomatis Terisi):{' '}
              <span className="text-teal-700">
                {customerLabel || 'Pin Customer'}
              </span>
            </span>
            {hasValidCoords && (
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                {customerCoords.lat.toFixed(5)}, {customerCoords.lng.toFixed(5)}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-4 py-2.5 bg-white hover:bg-teal-50 text-slate-900 hover:text-teal-800 border-2 border-teal-600 rounded-xl font-display font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-4 h-4 text-teal-600 shrink-0" />
              <span>Buka di Google Maps</span>
            </a>

            <a
              href={wazeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-4 py-2.5 bg-white hover:bg-sky-50 text-slate-900 hover:text-sky-800 border-2 border-sky-600 rounded-xl font-display font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-4 h-4 text-sky-600 shrink-0" />
              <span>Buka di Waze</span>
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
