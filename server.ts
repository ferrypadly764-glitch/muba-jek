import 'dotenv/config';
import http from 'http';
import express from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';

interface LatLngPoint {
  lat: number;
  lng: number;
}

interface GeoapifyWaypoint {
  location?: [number, number];
  original_location?: [number, number];
  lat?: number;
  lon?: number;
}

interface GeoapifyRouteFeature {
  properties?: {
    distance?: number;
    time?: number;
    waypoints?: GeoapifyWaypoint[];
  };
  geometry?: {
    type?: string;
    coordinates?: unknown;
  };
}

interface GeoapifyFeatureCollection {
  features?: GeoapifyRouteFeature[];
  properties?: {
    waypoints?: GeoapifyWaypoint[];
  };
}

interface GeoapifyGeocodeFeature {
  properties?: {
    formatted?: string;
    name?: string;
    street?: string;
    housenumber?: string;
    suburb?: string;
    village?: string;
    city?: string;
    county?: string;
    state?: string;
    lat?: number;
    lon?: number;
  };
  geometry?: {
    coordinates?: [number, number];
  };
}

interface GeoapifyGeocodeResponse {
  features?: GeoapifyGeocodeFeature[];
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const LOCKED_BASE_DELIVERY_FEE = 5000;
const LOCKED_PER_KM_DELIVERY_FEE = 2000;

// Bias Sekayu, Musi Banyuasin, Sumatera Selatan
const SEKAYU_BIAS_LON = 103.8412;
const SEKAYU_BIAS_LAT = -2.8855;

function getGeoapifyApiKey(): string {
  return String(process.env.GEOAPIFY_API_KEY || '').trim();
}

function isValidLatLng(pt: unknown): pt is LatLngPoint {
  if (!pt || typeof pt !== 'object') return false;
  const candidate = pt as {lat?: unknown; lng?: unknown};
  if (typeof candidate.lat !== 'number' || typeof candidate.lng !== 'number') {
    return false;
  }
  if (!Number.isFinite(candidate.lat) || !Number.isFinite(candidate.lng)) {
    return false;
  }
  if (candidate.lat < -90 || candidate.lat > 90) return false;
  if (candidate.lng < -180 || candidate.lng > 180) return false;
  if (candidate.lat === 0 && candidate.lng === 0) return false;
  return true;
}

function sanitizeText(raw: unknown, maxLen = 240): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function haversineMeters(a: LatLngPoint, b: LatLngPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const c =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;
  return R * 2 * Math.atan2(Math.sqrt(c), Math.sqrt(1 - c));
}

function calculateLockedDeliveryFee(distanceKm: number): number {
  const safeKm = Math.max(0, Number.isFinite(distanceKm) ? distanceKm : 0);
  const billableKm = Math.max(1, safeKm);
  return Math.round(
    LOCKED_BASE_DELIVERY_FEE + (billableKm - 1) * LOCKED_PER_KM_DELIVERY_FEE,
  );
}

function extractWaypointLatLng(
  wp: GeoapifyWaypoint | undefined,
  fallback: LatLngPoint,
): LatLngPoint {
  if (!wp) return fallback;
  if (
    Array.isArray(wp.location) &&
    wp.location.length >= 2 &&
    Number.isFinite(wp.location[0]) &&
    Number.isFinite(wp.location[1])
  ) {
    return {lat: Number(wp.location[1]), lng: Number(wp.location[0])};
  }
  if (
    typeof wp.lat === 'number' &&
    typeof wp.lon === 'number' &&
    Number.isFinite(wp.lat) &&
    Number.isFinite(wp.lon)
  ) {
    return {lat: wp.lat, lng: wp.lon};
  }
  return fallback;
}

function extractRoutePath(
  geometry: GeoapifyRouteFeature['geometry'] | undefined,
  fallbackStart: LatLngPoint,
  fallbackEnd: LatLngPoint,
): LatLngPoint[] {
  const points: LatLngPoint[] = [];
  if (geometry && Array.isArray(geometry.coordinates)) {
    if (geometry.type === 'LineString') {
      for (const pair of geometry.coordinates as unknown[]) {
        if (
          Array.isArray(pair) &&
          pair.length >= 2 &&
          typeof pair[0] === 'number' &&
          typeof pair[1] === 'number'
        ) {
          points.push({lat: pair[1], lng: pair[0]});
        }
      }
    } else if (geometry.type === 'MultiLineString') {
      for (const segment of geometry.coordinates as unknown[]) {
        if (!Array.isArray(segment)) continue;
        for (const pair of segment) {
          if (
            Array.isArray(pair) &&
            pair.length >= 2 &&
            typeof pair[0] === 'number' &&
            typeof pair[1] === 'number'
          ) {
            points.push({lat: pair[1], lng: pair[0]});
          }
        }
      }
    }
  }
  return points.length >= 2 ? points : [fallbackStart, fallbackEnd];
}

async function snapCoordToNearestRoad(
  point: LatLngPoint,
  apiKey: string,
): Promise<{snapped: LatLngPoint; offsetMeters: number}> {
  const url = `https://api.geoapify.com/v1/routing?waypoints=${encodeURIComponent(
    `${point.lat},${point.lng}|${point.lat},${point.lng}`,
  )}&mode=drive&apiKey=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {signal: AbortSignal.timeout(8000)});
  if (!res.ok) {
    throw new Error(`Geoapify Snap HTTP ${res.status}`);
  }
  const data = (await res.json()) as GeoapifyFeatureCollection;
  const wp =
    data.features?.[0]?.properties?.waypoints?.[0] ??
    data.properties?.waypoints?.[0];
  const snapped = extractWaypointLatLng(wp, point);
  const offsetMeters = Math.round(haversineMeters(point, snapped));
  return {snapped, offsetMeters};
}

async function createApp() {
  const app = express();
  const httpServer = http.createServer(app);
  app.disable('x-powered-by');
  app.use(express.json({limit: '256kb'}));

  const ASSET_LINKS_FALLBACK = JSON.stringify(
    [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: 'app.vercel.muba_food.twa',
          sha256_cert_fingerprints: [
            '44:5C:CA:D7:BB:F2:07:5D:8B:75:75:AD:A0:86:D8:52:34:0C:CB:BB:0E:34:33:A9:87:C9:FB:50:0C:34:39:F8',
          ],
        },
      },
    ],
    null,
    2,
  );

  app.get('/.well-known/assetlinks.json', (_req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.setHeader('Access-Control-Allow-Origin', '*');
    const candidates = [
      path.resolve(__dirname, 'public/.well-known/assetlinks.json'),
      path.resolve(__dirname, 'dist/.well-known/assetlinks.json'),
    ];
    for (const filePath of candidates) {
      if (fs.existsSync(filePath)) {
        res.status(200).send(fs.readFileSync(filePath, 'utf8'));
        return;
      }
    }
    res.status(200).send(ASSET_LINKS_FALLBACK);
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geoapifyConfigured: Boolean(getGeoapifyApiKey()),
    });
  });

  // Snap coordinate to nearest drivable road using Geoapify
  app.post('/api/geo/snap', async (req, res) => {
    const apiKey = getGeoapifyApiKey();
    if (!apiKey) {
      res.status(503).json({
        ok: false,
        error: 'GEOAPIFY_API_KEY belum diatur di server Secrets.',
      });
      return;
    }
    const {lat, lng} = req.body || {};
    const candidate = {lat, lng};
    if (!isValidLatLng(candidate)) {
      res.status(400).json({ok: false, error: 'Koordinat tidak valid.'});
      return;
    }
    try {
      const {snapped, offsetMeters} = await snapCoordToNearestRoad(
        candidate,
        apiKey,
      );
      res.json({
        ok: true,
        snappedCoords: snapped,
        offsetMeters,
      });
    } catch (err) {
      console.error('Geoapify snap failed:', err);
      res.status(502).json({
        ok: false,
        error: 'Gagal snap titik koordinat ke jalan terdekat.',
      });
    }
  });

  // Geocode manual address + snap to nearest road
  app.post('/api/geo/geocode', async (req, res) => {
    const apiKey = getGeoapifyApiKey();
    if (!apiKey) {
      res.status(503).json({
        ok: false,
        error: 'GEOAPIFY_API_KEY belum diatur di server Secrets.',
      });
      return;
    }
    const queryText = sanitizeText(req.body?.query, 240);
    if (queryText.length < 3) {
      res.status(400).json({
        ok: false,
        error: 'Alamat manual minimal 3 karakter untuk dicari di peta.',
      });
      return;
    }

    try {
      const searchUrl =
        `https://api.geoapify.com/v1/geocode/search?` +
        `text=${encodeURIComponent(queryText)}` +
        `&filter=countrycode:id` +
        `&bias=proximity:${SEKAYU_BIAS_LON},${SEKAYU_BIAS_LAT}` +
        `&limit=5&lang=id&apiKey=${encodeURIComponent(apiKey)}`;

      const geoRes = await fetch(searchUrl, {
        signal: AbortSignal.timeout(8000),
      });
      if (!geoRes.ok) {
        throw new Error(`Geoapify Geocode HTTP ${geoRes.status}`);
      }
      const data = (await geoRes.json()) as GeoapifyGeocodeResponse;
      const features = Array.isArray(data.features) ? data.features : [];
      if (features.length === 0) {
        res.status(404).json({
          ok: false,
          error:
            'Alamat tidak ditemukan di peta. Tambahkan nama jalan, kecamatan, atau kota (misal Sekayu).',
        });
        return;
      }

      const mapped = features
        .map((f) => {
          const coordsArr = f.geometry?.coordinates;
          const rawLat =
            typeof coordsArr?.[1] === 'number'
              ? coordsArr[1]
              : f.properties?.lat;
          const rawLng =
            typeof coordsArr?.[0] === 'number'
              ? coordsArr[0]
              : f.properties?.lon;
          if (
            typeof rawLat !== 'number' ||
            typeof rawLng !== 'number' ||
            !Number.isFinite(rawLat) ||
            !Number.isFinite(rawLng)
          ) {
            return null;
          }
          const formatted =
            f.properties?.formatted ||
            [f.properties?.street, f.properties?.suburb, f.properties?.city]
              .filter(Boolean)
              .join(', ') ||
            queryText;
          return {
            name: f.properties?.name || f.properties?.street || 'Rumah Customer',
            address: formatted,
            coords: {lat: rawLat, lng: rawLng},
          };
        })
        .filter((x): x is {name: string; address: string; coords: LatLngPoint} =>
          Boolean(x),
        );

      if (mapped.length === 0) {
        res.status(404).json({
          ok: false,
          error: 'Koordinat alamat tidak ditemukan.',
        });
        return;
      }

      const first = mapped[0];
      let snapped = first.coords;
      let offsetMeters = 0;
      try {
        const snapRes = await snapCoordToNearestRoad(first.coords, apiKey);
        snapped = snapRes.snapped;
        offsetMeters = snapRes.offsetMeters;
      } catch {
        // Keep geocoded coordinate if snap call times out
      }

      res.json({
        ok: true,
        best: {
          ...first,
          coords: snapped,
          offsetMeters,
        },
        results: mapped,
      });
    } catch (err) {
      console.error('Geoapify geocode failed:', err);
      res.status(502).json({
        ok: false,
        error: 'Gagal mencari alamat melalui server Geoapify.',
      });
    }
  });

  // Reverse geocode GPS coords + snap to nearest road
  app.post('/api/geo/reverse-geocode', async (req, res) => {
    const apiKey = getGeoapifyApiKey();
    if (!apiKey) {
      res.status(503).json({
        ok: false,
        error: 'GEOAPIFY_API_KEY belum diatur di server Secrets.',
      });
      return;
    }
    const {lat, lng} = req.body || {};
    const candidate = {lat, lng};
    if (!isValidLatLng(candidate)) {
      res.status(400).json({ok: false, error: 'Koordinat GPS tidak valid.'});
      return;
    }

    try {
      let snappedCoords = candidate;
      let offsetMeters = 0;
      try {
        const snapRes = await snapCoordToNearestRoad(candidate, apiKey);
        snappedCoords = snapRes.snapped;
        offsetMeters = snapRes.offsetMeters;
      } catch {
        // Keep raw GPS coordinate if snap call fails
      }

      const revUrl =
        `https://api.geoapify.com/v1/geocode/reverse?` +
        `lat=${encodeURIComponent(String(snappedCoords.lat))}` +
        `&lon=${encodeURIComponent(String(snappedCoords.lng))}` +
        `&lang=id&apiKey=${encodeURIComponent(apiKey)}`;

      const revRes = await fetch(revUrl, {signal: AbortSignal.timeout(8000)});
      let address = `Lokasi GPS (${snappedCoords.lat.toFixed(5)}, ${snappedCoords.lng.toFixed(5)})`;
      let name = 'Lokasi GPS Saya';
      if (revRes.ok) {
        const revData = (await revRes.json()) as GeoapifyGeocodeResponse;
        const props = revData.features?.[0]?.properties;
        if (props?.formatted) {
          address = props.formatted;
        }
        if (props?.street || props?.suburb || props?.village) {
          name =
            props.name ||
            props.street ||
            props.village ||
            props.suburb ||
            'Lokasi GPS Saya';
        }
      }

      res.json({
        ok: true,
        coords: snappedCoords,
        offsetMeters,
        name,
        address,
      });
    } catch (err) {
      console.error('Geoapify reverse geocode failed:', err);
      res.status(502).json({
        ok: false,
        error: 'Gagal memproses koordinat GPS di server Geoapify.',
      });
    }
  });

  // Server-side Road Routing + Snap-to-Road + Locked Delivery Fee calculation
  app.post('/api/geo/route-and-fee', async (req, res) => {
    const apiKey = getGeoapifyApiKey();
    if (!apiKey) {
      res.status(503).json({
        ok: false,
        error: 'GEOAPIFY_API_KEY belum diatur di server Secrets.',
      });
      return;
    }
    const pickup = req.body?.pickup;
    const dropoff = req.body?.dropoff;
    if (!isValidLatLng(pickup) || !isValidLatLng(dropoff)) {
      res.status(400).json({
        ok: false,
        error: 'Koordinat Pin Warung atau Pin Customer tidak valid.',
      });
      return;
    }

    try {
      const routeUrl =
        `https://api.geoapify.com/v1/routing?` +
        `waypoints=${encodeURIComponent(
          `${pickup.lat},${pickup.lng}|${dropoff.lat},${dropoff.lng}`,
        )}` +
        `&mode=drive&apiKey=${encodeURIComponent(apiKey)}`;

      const routeRes = await fetch(routeUrl, {
        signal: AbortSignal.timeout(10000),
      });
      if (!routeRes.ok) {
        throw new Error(`Geoapify Routing HTTP ${routeRes.status}`);
      }
      const data = (await routeRes.json()) as GeoapifyFeatureCollection;
      const feature = data.features?.[0];
      if (!feature) {
        res.status(404).json({
          ok: false,
          error: 'Rute jalan antara Warung dan Customer tidak ditemukan.',
        });
        return;
      }

      const waypoints =
        feature.properties?.waypoints ?? data.properties?.waypoints ?? [];
      const snappedPickup = extractWaypointLatLng(waypoints[0], pickup);
      const snappedDropoff = extractWaypointLatLng(waypoints[1], dropoff);
      const distanceMeters = Number(feature.properties?.distance || 0);
      const timeSeconds = Number(feature.properties?.time || 0);

      const distanceKm =
        distanceMeters > 0
          ? Math.max(0.1, Number((distanceMeters / 1000).toFixed(1)))
          : 0.1;
      const etaMinutes =
        timeSeconds > 0
          ? Math.max(3, Math.round(timeSeconds / 60))
          : Math.max(4, Math.round(distanceKm * 3));
      const deliveryFeeEstimate = calculateLockedDeliveryFee(distanceKm);
      const routePath = extractRoutePath(
        feature.geometry,
        snappedPickup,
        snappedDropoff,
      );

      res.json({
        ok: true,
        snappedPickup,
        snappedDropoff,
        distanceMeters: Math.round(distanceMeters),
        distanceKm,
        etaMinutes,
        deliveryFeeEstimate,
        routePath,
      });
    } catch (err) {
      console.error('Geoapify routing failed:', err);
      res.status(502).json({
        ok: false,
        error: 'Gagal menghitung rute jalan & ongkir dari server Geoapify.',
      });
    }
  });

  app.get('/maplibre-gl-worker.cjs', (_req, res) => {
    res.setHeader('Content-Type', 'application/javascript');
    const workerFile = path.resolve(__dirname, 'public/maplibre-gl-worker.cjs');
    if (fs.existsSync(workerFile)) {
      res.sendFile(workerFile);
    } else {
      res.status(404).send('Worker not found');
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // Vite 8 @vite/client unconditionally opens HMR WebSockets even when hmr: false.
    // Serve a lightweight zero-WebSocket module preserving CSS injection & module helpers.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => {
        lastInsertedStyle = void 0;
      }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
const BaseHTMLElement = typeof HTMLElement !== "undefined" ? HTMLElement : class {};
export class ErrorOverlay extends BaseHTMLElement {}
`.trimStart());
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath, {dotfiles: 'allow'}));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`MUBA DELIVERY FOOD server listening on http://0.0.0.0:${PORT}`);
  });
}

void createApp();
