import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Map as MapLibreMap,
  Marker,
  Popup,
  LngLatBounds,
  NavigationControl,
  AttributionControl,
  GeoJSONSource,
  setWorkerUrl,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {LatLng, LocationPoint} from '../types/muba';

// Configure same-origin MapLibre worker once at module initialization
if (typeof window !== 'undefined') {
  try {
    setWorkerUrl('/maplibre-gl-worker.cjs');
  } catch (err) {
    console.warn('Failed to set MapLibre worker URL:', err);
  }
}

export interface LiveDeliveryMapProps {
  pickupLocation: LocationPoint;
  dropoffLocation: LocationPoint;
  routePath: LatLng[];
  height?: number | string;
  routeDistanceKm?: number;
  routeEtaMinutes?: number;
  deliveryFeeEstimate?: number;
  isCalculatingRoute?: boolean;
  routeError?: string | null;
  isCustomerPinLocked?: boolean;
  fullBleed?: boolean;
  focusInfo?: 'pickup' | 'dropoff' | null;
  onOpenFullscreenGps?: () => void;
  className?: string;
}

const OPENFREEMAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const DEFAULT_CENTER: [number, number] = [103.8412, -2.8855];

function isValidCoords(pt: LatLng | null | undefined): pt is LatLng {
  return Boolean(
    pt &&
      typeof pt.lat === 'number' &&
      typeof pt.lng === 'number' &&
      Number.isFinite(pt.lat) &&
      Number.isFinite(pt.lng) &&
      !(pt.lat === 0 && pt.lng === 0),
  );
}

function buildPinElement(kind: 'warung' | 'customer', title: string): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.style.display = 'flex';
  wrapper.style.flexDirection = 'column';
  wrapper.style.alignItems = 'center';
  wrapper.style.pointerEvents = 'auto';

  const badge = document.createElement('span');
  badge.textContent = title;
  badge.style.padding = '3px 9px';
  badge.style.borderRadius = '9999px';
  badge.style.fontSize = '11px';
  badge.style.fontWeight = '800';
  badge.style.color = '#ffffff';
  badge.style.backgroundColor = kind === 'warung' ? '#DC2626' : '#16A34A';
  badge.style.boxShadow = '0 4px 10px rgba(15, 23, 42, 0.25)';
  badge.style.whiteSpace = 'nowrap';
  badge.style.marginBottom = '4px';

  const dot = document.createElement('span');
  dot.style.width = '18px';
  dot.style.height = '18px';
  dot.style.borderRadius = '9999px';
  dot.style.backgroundColor = kind === 'warung' ? '#DC2626' : '#16A34A';
  dot.style.border = '3px solid #ffffff';
  dot.style.boxShadow = '0 4px 12px rgba(15, 23, 42, 0.35)';

  wrapper.appendChild(badge);
  wrapper.appendChild(dot);
  return wrapper;
}

export const LiveDeliveryMap: React.FC<LiveDeliveryMapProps> = ({
  pickupLocation,
  dropoffLocation,
  routePath,
  height = 320,
  focusInfo = null,
  className,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const pickupMarkerRef = useRef<Marker | null>(null);
  const dropoffMarkerRef = useRef<Marker | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const effectivePath = useMemo<LatLng[]>(() => {
    if (routePath && routePath.length >= 2) {
      return routePath;
    }
    if (
      isValidCoords(pickupLocation.coords) &&
      isValidCoords(dropoffLocation.coords)
    ) {
      return [pickupLocation.coords, dropoffLocation.coords];
    }
    return [];
  }, [routePath, pickupLocation.coords, dropoffLocation.coords]);

  // Initialize OpenFreeMap MapLibre instance once
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;

    let disposed = false;
    let map: MapLibreMap;
    try {
      const startLng = isValidCoords(pickupLocation.coords)
        ? pickupLocation.coords.lng
        : DEFAULT_CENTER[0];
      const startLat = isValidCoords(pickupLocation.coords)
        ? pickupLocation.coords.lat
        : DEFAULT_CENTER[1];

      map = new MapLibreMap({
        container,
        style: OPENFREEMAP_STYLE_URL,
        center: [startLng, startLat],
        zoom: 14,
        attributionControl: false,
      });

      map.addControl(
        new NavigationControl({showCompass: false}),
        'bottom-right',
      );
      map.addControl(
        new AttributionControl({compact: true}),
        'bottom-left',
      );
    } catch (err) {
      console.error('MapLibre initialization error:', err);
      return;
    }

    mapRef.current = map;

    map.on('load', () => {
      if (disposed) return;

      // Add route source
      if (!map.getSource('geoapify-route')) {
        map.addSource('geoapify-route', {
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

      // Add white outline for contrast
      if (!map.getLayer('geoapify-route-outline')) {
        map.addLayer({
          id: 'geoapify-route-outline',
          type: 'line',
          source: 'geoapify-route',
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

      // Add vivid blue route line
      if (!map.getLayer('geoapify-route-line')) {
        map.addLayer({
          id: 'geoapify-route-line',
          type: 'line',
          source: 'geoapify-route',
          layout: {
            'line-join': 'round',
            'line-cap': 'round',
          },
          paint: {
            'line-color': '#2563EB', // 1 garis rute biru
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
      if (pickupMarkerRef.current) {
        pickupMarkerRef.current.remove();
        pickupMarkerRef.current = null;
      }
      if (dropoffMarkerRef.current) {
        dropoffMarkerRef.current.remove();
        dropoffMarkerRef.current = null;
      }
      try {
        map.remove();
      } catch {}
      mapRef.current = null;
    };
  }, []);

  // Update 1 Pin Warung (red), 1 Pin Customer (green), blue route line, and bounds
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const validPickup = isValidCoords(pickupLocation.coords);
    const validDropoff = isValidCoords(dropoffLocation.coords);

    // 1 Pin Warung Merah (Terkunci)
    if (pickupMarkerRef.current) {
      pickupMarkerRef.current.remove();
      pickupMarkerRef.current = null;
    }
    if (validPickup) {
      const el = buildPinElement(
        'warung',
        `Warung: ${pickupLocation.name.slice(0, 18)}`,
      );
      pickupMarkerRef.current = new Marker({
        element: el,
        anchor: 'bottom',
        draggable: false,
      })
        .setLngLat([pickupLocation.coords.lng, pickupLocation.coords.lat])
        .setPopup(
          new Popup({offset: 16}).setHTML(
            `<div style="font-size:12px;max-width:220px;"><strong style="color:#DC2626;">PIN WARUNG (TERKUNCI)</strong><br/><strong>${pickupLocation.name.replace(/[<>&]/g, '')}</strong><br/><span style="color:#475569;">${pickupLocation.address.replace(/[<>&]/g, '')}</span></div>`,
          ),
        )
        .addTo(map);
    }

    // 1 Pin Customer Hijau (Terkunci)
    if (dropoffMarkerRef.current) {
      dropoffMarkerRef.current.remove();
      dropoffMarkerRef.current = null;
    }
    if (validDropoff) {
      const el = buildPinElement('customer', 'Pin Customer (Terkunci)');
      dropoffMarkerRef.current = new Marker({
        element: el,
        anchor: 'bottom',
        draggable: false,
      })
        .setLngLat([dropoffLocation.coords.lng, dropoffLocation.coords.lat])
        .setPopup(
          new Popup({offset: 16}).setHTML(
            `<div style="font-size:12px;max-width:220px;"><strong style="color:#16A34A;">PIN CUSTOMER (TERKUNCI)</strong><br/><strong>${dropoffLocation.name.replace(/[<>&]/g, '')}</strong><br/><span style="color:#475569;">${dropoffLocation.address.replace(/[<>&]/g, '')}</span></div>`,
          ),
        )
        .addTo(map);
    }

    // Update blue route GeoJSON
    if (mapReady) {
      const source = map.getSource('geoapify-route') as
        | GeoJSONSource
        | undefined;
      if (source) {
        const lineCoords = effectivePath.map((pt) => [pt.lng, pt.lat]);
        source.setData({
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: lineCoords,
          },
        });
      }
      try {
        map.resize();
      } catch {}
    }

    // Fit bounds to show both pins & route cleanly
    if (validPickup && validDropoff) {
      const bounds = new LngLatBounds();
      bounds.extend([pickupLocation.coords.lng, pickupLocation.coords.lat]);
      bounds.extend([dropoffLocation.coords.lng, dropoffLocation.coords.lat]);
      for (const pt of effectivePath) {
        bounds.extend([pt.lng, pt.lat]);
      }
      try {
        map.fitBounds(bounds, {padding: 50, maxZoom: 16, duration: 400});
      } catch {}
    } else if (validPickup) {
      try {
        map.flyTo({
          center: [pickupLocation.coords.lng, pickupLocation.coords.lat],
          zoom: 15,
        });
      } catch {}
    }
  }, [
    mapReady,
    pickupLocation.coords.lat,
    pickupLocation.coords.lng,
    dropoffLocation.coords.lat,
    dropoffLocation.coords.lng,
    pickupLocation.name,
    dropoffLocation.name,
    pickupLocation.address,
    dropoffLocation.address,
    effectivePath,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusInfo) return;
    const target =
      focusInfo === 'pickup' ? pickupLocation.coords : dropoffLocation.coords;
    if (!isValidCoords(target)) return;
    try {
      map.flyTo({center: [target.lng, target.lat], zoom: 16, duration: 450});
    } catch {}
  }, [focusInfo, pickupLocation.coords, dropoffLocation.coords]);

  const heightStyle = typeof height === 'number' ? `${height}px` : height;

  return (
    <div
      className={`w-full rounded-2xl overflow-hidden border-2 border-slate-300 relative bg-slate-100 ${className || ''}`}
      style={{height: heightStyle}}
    >
      <div ref={mapContainerRef} className="w-full h-full" />
    </div>
  );
};
