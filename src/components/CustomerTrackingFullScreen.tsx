import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AttributionControl,
  GeoJSONSource,
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  setWorkerUrl,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import {ExternalLink, Navigation, Phone, X} from 'lucide-react';
import {db, isFirestoreWriteQuotaTripped} from '../firebase';
import {
  driverDocRef,
  ensureDriverDbAuth,
} from '../services/driverStore';
import {LatLng} from '../types/muba';
import {getOrderHeadlineByStatus} from '../utils/deliverySteps';
import {haversineDistanceKm} from '../utils/deliveryPricing';
import {buildExternalGoogleMapsUrl} from './NavigationActionButtons';
import {useResolvedPhotoUrl} from '../hooks/useResolvedPhotoUrl';

if (typeof window !== 'undefined') {
  try {
    setWorkerUrl('/maplibre-gl-worker.cjs');
  } catch (err) {
    console.warn('Failed to set MapLibre worker URL:', err);
  }
}

const OPENFREEMAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const DEFAULT_FALLBACK_CENTER: [number, number] = [103.8412, -2.8855];

interface CustomerTrackingFullScreenProps {
  orderId: string;
  driverId: string;
  customerId?: string;
  onClose: () => void;
}

function isValidLatLng(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    !(lat === 0 && lng === 0)
  );
}

function strOrMissing(val: unknown): string {
  if (typeof val === 'string' && val.trim().length > 0) {
    return val.trim();
  }
  return 'Belum dilengkapi';
}

function buildMotorMarkerElement(): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.style.display = 'flex';
  wrapper.style.flexDirection = 'column';
  wrapper.style.alignItems = 'center';
  wrapper.style.pointerEvents = 'auto';

  const badge = document.createElement('span');
  badge.textContent = 'Driver Live';
  badge.style.padding = '3px 9px';
  badge.style.borderRadius = '9999px';
  badge.style.fontSize = '11px';
  badge.style.fontWeight = '800';
  badge.style.color = '#ffffff';
  badge.style.backgroundColor = '#0D9488';
  badge.style.boxShadow = '0 4px 10px rgba(15, 23, 42, 0.25)';
  badge.style.whiteSpace = 'nowrap';
  badge.style.marginBottom = '4px';

  const iconWrap = document.createElement('div');
  iconWrap.style.width = '36px';
  iconWrap.style.height = '36px';
  iconWrap.style.borderRadius = '9999px';
  iconWrap.style.backgroundColor = '#0D9488';
  iconWrap.style.border = '3px solid #ffffff';
  iconWrap.style.boxShadow = '0 4px 12px rgba(15, 23, 42, 0.35)';
  iconWrap.style.display = 'flex';
  iconWrap.style.alignItems = 'center';
  iconWrap.style.justifyContent = 'center';
  iconWrap.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/></svg>`;

  wrapper.appendChild(badge);
  wrapper.appendChild(iconWrap);
  return wrapper;
}

function buildCustomerMarkerElement(): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.style.display = 'flex';
  wrapper.style.flexDirection = 'column';
  wrapper.style.alignItems = 'center';
  wrapper.style.pointerEvents = 'auto';

  const badge = document.createElement('span');
  badge.textContent = 'Lokasi Customer';
  badge.style.padding = '3px 9px';
  badge.style.borderRadius = '9999px';
  badge.style.fontSize = '11px';
  badge.style.fontWeight = '800';
  badge.style.color = '#ffffff';
  badge.style.backgroundColor = '#16A34A';
  badge.style.boxShadow = '0 4px 10px rgba(15, 23, 42, 0.25)';
  badge.style.whiteSpace = 'nowrap';
  badge.style.marginBottom = '4px';

  const dot = document.createElement('span');
  dot.style.width = '18px';
  dot.style.height = '18px';
  dot.style.borderRadius = '9999px';
  dot.style.backgroundColor = '#16A34A';
  dot.style.border = '3px solid #ffffff';
  dot.style.boxShadow = '0 4px 12px rgba(15, 23, 42, 0.35)';

  wrapper.appendChild(badge);
  wrapper.appendChild(dot);
  return wrapper;
}

export const CustomerTrackingFullScreen: React.FC<
  CustomerTrackingFullScreenProps
> = ({orderId, driverId, customerId, onClose}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const driverMarkerRef = useRef<Marker | null>(null);
  const customerMarkerRef = useRef<Marker | null>(null);
  const hasFittedInitialBoundsRef = useRef(false);

  const [mapReady, setMapReady] = useState(false);
  const [driver, setDriver] = useState<Record<string, unknown> | null>(null);
  const [driverLoc, setDriverLoc] = useState<Record<string, unknown> | null>(
    null,
  );
  const [order, setOrder] = useState<Record<string, unknown> | null>(null);

  const resolvedDriverId = useMemo(() => {
    const fromOrder =
      typeof order?.driverId === 'string' && order.driverId.trim()
        ? order.driverId.trim()
        : typeof order?.driverUid === 'string' && order.driverUid.trim()
          ? order.driverUid.trim()
          : '';
    return fromOrder || driverId.trim();
  }, [order?.driverId, order?.driverUid, driverId]);

  const resolvedCustomerId = useMemo(() => {
    const fromOrder =
      typeof order?.customerId === 'string' && order.customerId.trim()
        ? order.customerId.trim()
        : typeof order?.customerUid === 'string' && order.customerUid.trim()
          ? order.customerUid.trim()
          : '';
    return fromOrder || (customerId || '').trim();
  }, [order?.customerId, order?.customerUid, customerId]);

  const logTrackingClick = async (
    action: 'open_tracking' | 'click_open_google_maps' | 'click_call_driver',
  ) => {
    if (!orderId || !resolvedCustomerId || isFirestoreWriteQuotaTripped()) {
      return;
    }
    try {
      await addDoc(collection(db, 'tracking_clicks'), {
        orderId,
        customerId: resolvedCustomerId,
        driverId: resolvedDriverId || '',
        action,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      console.error('[TRACKING_CLICK_LOG_ERR]', err);
    }
  };

  // Subscribe REAL TIME (3 listener, tanpa polling)
  useEffect(() => {
    if (!orderId) return;

    let cancelled = false;
    let unsub1: () => void = () => {};
    if (resolvedDriverId) {
      void ensureDriverDbAuth().then(() => {
        if (cancelled) return;
        unsub1 = onSnapshot(
          driverDocRef(resolvedDriverId),
          (snap) => {
            setDriver(snap.exists() ? (snap.data() as Record<string, unknown>) : null);
          },
          (err) => {
            console.error('[TRACKING_DRIVER_LISTENER_ERR]', err);
          },
        );
      });
    }

    const unsub2 = resolvedDriverId
      ? onSnapshot(
          doc(db, 'driverLocations', resolvedDriverId),
          (snap) => {
            setDriverLoc(
              snap.exists() ? (snap.data() as Record<string, unknown>) : null,
            );
          },
          (err) => {
            console.error('[TRACKING_DRIVER_LOC_LISTENER_ERR]', err);
          },
        )
      : () => {};

    const unsub3 = onSnapshot(
      doc(db, 'orders', orderId),
      (snap) => {
        setOrder(snap.exists() ? (snap.data() as Record<string, unknown>) : null);
      },
      (err) => {
        console.error('[TRACKING_ORDER_LISTENER_ERR]', err);
      },
    );

    return () => {
      cancelled = true;
      unsub1();
      unsub2();
      unsub3();
    };
  }, [resolvedDriverId, orderId]);

  // Log when tracking screen is opened
  useEffect(() => {
    if (!orderId || !resolvedCustomerId) return;
    void logTrackingClick('open_tracking');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId, resolvedCustomerId]);

  // Extract coordinates strictly from Firestore documents
  const driverPos = useMemo<LatLng | null>(() => {
    const locLat = driverLoc?.lat;
    const locLng = driverLoc?.lng;
    if (isValidLatLng(locLat, locLng)) {
      return {lat: locLat as number, lng: locLng as number};
    }
    const orderDriverLat = order?.driverLat;
    const orderDriverLng = order?.driverLng;
    if (isValidLatLng(orderDriverLat, orderDriverLng)) {
      return {lat: orderDriverLat as number, lng: orderDriverLng as number};
    }
    return null;
  }, [driverLoc?.lat, driverLoc?.lng, order?.driverLat, order?.driverLng]);

  const dropoffPos = useMemo<LatLng | null>(() => {
    const rawDropoffLoc =
      order?.dropoffLocation &&
      typeof order.dropoffLocation === 'object' &&
      'coords' in order.dropoffLocation
        ? (order.dropoffLocation as {coords?: {lat?: unknown; lng?: unknown}})
            .coords
        : undefined;
    const lat = order?.dropoffLat ?? order?.customerLat ?? rawDropoffLoc?.lat;
    const lng = order?.dropoffLng ?? order?.customerLng ?? rawDropoffLoc?.lng;
    if (isValidLatLng(lat, lng)) {
      return {lat: lat as number, lng: lng as number};
    }
    return null;
  }, [
    order?.dropoffLat,
    order?.dropoffLng,
    order?.customerLat,
    order?.customerLng,
    order?.dropoffLocation,
  ]);

  // Initialize OpenFreeMap MapLibre instance full screen
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;

    let disposed = false;
    let map: MapLibreMap;

    const initialCenter: [number, number] = driverPos
      ? [driverPos.lng, driverPos.lat]
      : dropoffPos
        ? [dropoffPos.lng, dropoffPos.lat]
        : DEFAULT_FALLBACK_CENTER;

    try {
      map = new MapLibreMap({
        container,
        style: OPENFREEMAP_STYLE_URL,
        center: initialCenter,
        zoom: 15,
        attributionControl: false,
      });

      map.addControl(
        new NavigationControl({showCompass: false}),
        'top-left',
      );
      map.addControl(
        new AttributionControl({compact: true}),
        'bottom-left',
      );
    } catch (err) {
      console.error('CustomerTrackingFullScreen MapLibre init error:', err);
      return;
    }

    mapRef.current = map;

    map.on('load', () => {
      if (disposed) return;

      if (!map.getSource('live-tracking-line')) {
        map.addSource('live-tracking-line', {
          type: 'geojson',
          data: {
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: [],
            },
          },
        });
      }

      if (!map.getLayer('live-tracking-line-outline')) {
        map.addLayer({
          id: 'live-tracking-line-outline',
          type: 'line',
          source: 'live-tracking-line',
          layout: {
            'line-join': 'round',
            'line-cap': 'round',
          },
          paint: {
            'line-color': '#ffffff',
            'line-width': 8,
            'line-opacity': 0.9,
          },
        });
      }

      if (!map.getLayer('live-tracking-line-stroke')) {
        map.addLayer({
          id: 'live-tracking-line-stroke',
          type: 'line',
          source: 'live-tracking-line',
          layout: {
            'line-join': 'round',
            'line-cap': 'round',
          },
          paint: {
            'line-color': '#0D9488',
            'line-width': 5,
            'line-opacity': 0.95,
          },
        });
      }

      setMapReady(true);
      window.setTimeout(() => {
        try {
          map.resize();
        } catch {}
      }, 100);
    });

    return () => {
      disposed = true;
      setMapReady(false);
      hasFittedInitialBoundsRef.current = false;
      if (driverMarkerRef.current) {
        driverMarkerRef.current.remove();
        driverMarkerRef.current = null;
      }
      if (customerMarkerRef.current) {
        customerMarkerRef.current.remove();
        customerMarkerRef.current = null;
      }
      try {
        map.remove();
      } catch {}
      mapRef.current = null;
    };
  }, []);

  // Update Marker Driver (real-time), Marker Customer, and Polyline [driverPos, customerPos]
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (driverPos) {
      if (!driverMarkerRef.current) {
        driverMarkerRef.current = new Marker({
          element: buildMotorMarkerElement(),
          anchor: 'bottom',
          draggable: false,
        })
          .setLngLat([driverPos.lng, driverPos.lat])
          .addTo(map);
      } else {
        driverMarkerRef.current.setLngLat([driverPos.lng, driverPos.lat]);
      }
    } else if (driverMarkerRef.current) {
      driverMarkerRef.current.remove();
      driverMarkerRef.current = null;
    }

    if (dropoffPos) {
      if (!customerMarkerRef.current) {
        customerMarkerRef.current = new Marker({
          element: buildCustomerMarkerElement(),
          anchor: 'bottom',
          draggable: false,
        })
          .setLngLat([dropoffPos.lng, dropoffPos.lat])
          .addTo(map);
      } else {
        customerMarkerRef.current.setLngLat([dropoffPos.lng, dropoffPos.lat]);
      }
    } else if (customerMarkerRef.current) {
      customerMarkerRef.current.remove();
      customerMarkerRef.current = null;
    }

    if (mapReady) {
      const source = map.getSource('live-tracking-line') as
        | GeoJSONSource
        | undefined;
      if (source) {
        const coords =
          driverPos && dropoffPos
            ? [
                [driverPos.lng, driverPos.lat],
                [dropoffPos.lng, dropoffPos.lat],
              ]
            : [];
        source.setData({
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: coords,
          },
        });
      }
    }

    if (!hasFittedInitialBoundsRef.current) {
      if (driverPos && dropoffPos) {
        const bounds = new LngLatBounds();
        bounds.extend([driverPos.lng, driverPos.lat]);
        bounds.extend([dropoffPos.lng, dropoffPos.lat]);
        try {
          map.fitBounds(bounds, {
            padding: {top: 70, left: 50, right: 50, bottom: 260},
            maxZoom: 16,
            duration: 450,
          });
          hasFittedInitialBoundsRef.current = true;
        } catch {}
      } else if (driverPos) {
        try {
          map.flyTo({center: [driverPos.lng, driverPos.lat], zoom: 15});
          hasFittedInitialBoundsRef.current = true;
        } catch {}
      } else if (dropoffPos) {
        try {
          map.flyTo({center: [dropoffPos.lng, dropoffPos.lat], zoom: 15});
          hasFittedInitialBoundsRef.current = true;
        } catch {}
      }
    }
  }, [mapReady, driverPos, dropoffPos]);

  // Extract Driver Identity strictly from Firestore drivers/{driverId}
  const driverFullName = strOrMissing(driver?.fullName ?? order?.driverFullName ?? order?.driverName);
  const driverPhone = strOrMissing(driver?.phone ?? order?.driverPhone);
  const hasValidPhone = driverPhone !== 'Belum dilengkapi';
  const driverVehicleName = strOrMissing(driver?.vehicleName ?? order?.driverVehicleName);
  const driverVehicleColor = strOrMissing(driver?.vehicleColor ?? order?.driverVehicleColor);
  const driverPlateNumber = strOrMissing(driver?.plateNumber ?? order?.driverPlate);
  const rawDriverPhotoUrl =
    (typeof driver?.photoURL === 'string' && driver.photoURL.trim()) ||
    (typeof driver?.selfiePhotoUrl === 'string' && driver.selfiePhotoUrl.trim()) ||
    (typeof driver?.photoUrl === 'string' && driver.photoUrl.trim()) ||
    (typeof order?.driverPhotoUrl === 'string' && order.driverPhotoUrl.trim()) ||
    '';
  const driverPhotoUrl = useResolvedPhotoUrl(rawDriverPhotoUrl);

  const driverStatus = order?.status
    ? getOrderHeadlineByStatus(String(order.status))
    : strOrMissing(order?.driverStatus);

  // Haversine distance & ETA (30 km/jam)
  const distanceKm = useMemo<number | null>(() => {
    if (!driverPos || !dropoffPos) return null;
    return Number(haversineDistanceKm(driverPos, dropoffPos).toFixed(1));
  }, [driverPos, dropoffPos]);

  const etaMinutes = useMemo<number | null>(() => {
    if (distanceKm === null) return null;
    return Math.max(1, Math.round((distanceKm / 30) * 60));
  }, [distanceKm]);

  // REUSE Google Maps URL builder targeting last static driver position
  const googleMapsUrl = driverPos ? buildExternalGoogleMapsUrl(driverPos) : '';

  const openGoogleMaps = () => {
    if (!driverPos) return;
    void logTrackingClick('click_open_google_maps');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Lacak GPS Driver Full Layar"
      className="fixed inset-0 z-[9999] h-[100dvh] w-full bg-slate-100 overflow-hidden"
    >
      {/* Tombol Tutup Mengambang (Tanpa Header/Navbar yang Memakan Peta) */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Tutup Lacak GPS Layar Penuh"
        className="absolute top-4 right-4 z-[1001] w-11 h-11 rounded-full bg-white/95 hover:bg-white text-slate-900 border border-slate-200 shadow-lg flex items-center justify-center cursor-pointer"
      >
        <X className="w-5 h-5" />
      </button>

      {/* Peta Full Layar OpenFreeMap */}
      <div ref={mapContainerRef} className="w-full h-full" />

      {/* Bottom Sheet Identitas Driver + Tracking Real-Time */}
      <div className="absolute bottom-0 left-0 right-0 z-[1000] rounded-t-3xl bg-white p-4 shadow-2xl border-t border-slate-200 max-h-[48dvh] overflow-y-auto">
        <div className="max-w-xl mx-auto space-y-3">
          <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto" />

          {/* Avatar + Nama Lengkap + HP */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {driverPhotoUrl ? (
                <img
                  src={driverPhotoUrl}
                  alt={`Foto Driver ${driverFullName}`}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full object-cover border-2 border-teal-500 shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-teal-600 text-white font-display font-extrabold text-base flex items-center justify-center shrink-0">
                  {driverFullName !== 'Belum dilengkapi'
                    ? driverFullName.slice(0, 2).toUpperCase()
                    : 'DR'}
                </div>
              )}

              <div className="min-w-0">
                <p className="font-display text-sm sm:text-base font-extrabold text-slate-900 truncate">
                  {driverFullName}
                </p>
                <p className="text-xs text-slate-600 truncate">
                  {driverVehicleName} - {driverVehicleColor}
                </p>
                <p className="text-xs text-slate-800 mt-0.5">
                  Plat:{' '}
                  <span className="font-mono font-bold">
                    {driverPlateNumber}
                  </span>
                </p>
              </div>
            </div>

            {hasValidPhone ? (
              <a
                href={`tel:${driverPhone.replace(/\s+/g, '')}`}
                onClick={() => void logTrackingClick('click_call_driver')}
                className="px-3 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>TELP DRIVER</span>
              </a>
            ) : (
              <span className="px-3 py-2 bg-slate-100 text-slate-500 rounded-xl text-xs font-bold shrink-0">
                HP: Belum dilengkapi
              </span>
            )}
          </div>

          {/* HP & Status + Jarak + ETA */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-slate-50 border border-slate-200 rounded-2xl p-3">
            <div>
              <span className="block text-[10px] font-semibold text-slate-500">
                No. HP Driver
              </span>
              <span className="font-bold text-slate-900 tabular-nums truncate block">
                {driverPhone}
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-semibold text-slate-500">
                Status
              </span>
              <span className="font-extrabold text-teal-700 truncate block">
                {driverStatus}
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-semibold text-slate-500">
                Jarak Driver
              </span>
              <span className="font-extrabold text-slate-900 tabular-nums block">
                {distanceKm !== null ? `${distanceKm} km` : 'Belum dilengkapi'}
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-semibold text-slate-500">
                ETA (30 km/jam)
              </span>
              <span className="font-extrabold text-teal-700 tabular-nums block">
                {etaMinutes !== null ? `~${etaMinutes} menit` : 'Belum dilengkapi'}
              </span>
            </div>
          </div>

          {/* 1 Tombol Google Maps (REUSE Logic Lama, tanpa duplikasi) */}
          <div className="space-y-1.5">
            {driverPos ? (
              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={openGoogleMaps}
                className="w-full min-h-[46px] px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-display font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <ExternalLink className="w-4 h-4 shrink-0" />
                <span>Buka di Google Maps</span>
              </a>
            ) : (
              <div className="w-full min-h-[46px] px-4 py-2.5 bg-slate-100 text-slate-500 rounded-xl font-display font-bold text-xs flex items-center justify-center gap-2">
                <Navigation className="w-4 h-4 shrink-0" />
                <span>Menunggu posisi GPS real-time driver...</span>
              </div>
            )}
            <p className="text-[11px] text-slate-500 text-center leading-snug">
              Di Google Maps hanya tampil titik terakhir driver (statis). Posisi bergerak live hanya di peta OpenFreeMap di aplikasi ini.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
