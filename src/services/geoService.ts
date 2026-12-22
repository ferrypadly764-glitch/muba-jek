import {LatLng} from '../types/muba';

export interface ServerGeoRouteResult {
  ok: true;
  snappedPickup: LatLng;
  snappedDropoff: LatLng;
  distanceMeters: number;
  distanceKm: number;
  etaMinutes: number;
  deliveryFeeEstimate: number;
  routePath: LatLng[];
}

export interface ServerGeocodeResult {
  name: string;
  address: string;
  coords: LatLng;
  offsetMeters?: number;
}

export interface ServerReverseGeocodeResult {
  coords: LatLng;
  offsetMeters: number;
  name: string;
  address: string;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & {
    ok?: boolean;
    error?: string;
  };
  if (!res.ok || data.ok === false) {
    throw new Error(
      data.error || `Gagal menghubungi layanan peta server (${res.status}).`,
    );
  }
  return data;
}

export async function calculateServerRouteAndFee(
  pickup: LatLng,
  dropoff: LatLng,
): Promise<ServerGeoRouteResult> {
  return postJson<ServerGeoRouteResult>('/api/geo/route-and-fee', {
    pickup,
    dropoff,
  });
}

export async function geocodeManualAddressOnServer(query: string): Promise<{
  best: ServerGeocodeResult;
  results: ServerGeocodeResult[];
}> {
  return postJson<{
    ok: true;
    best: ServerGeocodeResult;
    results: ServerGeocodeResult[];
  }>('/api/geo/geocode', {query});
}

export async function reverseGeocodeAndSnapOnServer(
  coords: LatLng,
): Promise<ServerReverseGeocodeResult> {
  return postJson<ServerReverseGeocodeResult & {ok: true}>(
    '/api/geo/reverse-geocode',
    coords,
  );
}

export async function snapCoordsToRoadOnServer(
  coords: LatLng,
): Promise<{snappedCoords: LatLng; offsetMeters: number}> {
  return postJson<{
    ok: true;
    snappedCoords: LatLng;
    offsetMeters: number;
  }>('/api/geo/snap', coords);
}
