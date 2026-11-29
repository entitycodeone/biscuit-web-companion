// Geolocation adapter for live wardriving.
import { bus } from './bus.js';
import { state, patch } from './store.js';

let watchId = null;
let lastGood = null;
let errorCount = 0;

export function geoSupported() {
  return typeof navigator !== 'undefined' && !!navigator.geolocation;
}

export async function requestGeoPermission() {
  if (!geoSupported()) return false;
  return new Promise(resolve => {
    navigator.geolocation.getCurrentPosition(
      () => resolve(true),
      () => resolve(false),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  });
}

export function startGeo() {
  if (!geoSupported() || watchId !== null) return;
  watchId = navigator.geolocation.watchPosition(
    pos => {
      const { latitude, longitude, accuracy, altitude, speed, heading } = pos.coords;
      // Reject obviously bad fixes; log the gap for the UI.
      if (accuracy > 250 || latitude === 0 && longitude === 0) {
        patch('geoFix', { ok: false, accuracy, reason: 'Poor fix' });
        return;
      }
      errorCount = 0;
      lastGood = { lat: latitude, lon: longitude, accuracy, altitude, speed, heading, ts: pos.timestamp };
      state.geoLast = lastGood;
      patch('geoFix', { ok: true, ...lastGood });
      bus.emit('geo', lastGood);
    },
    err => {
      errorCount++;
      patch('geoFix', { ok: false, reason: err.message || 'Location error', errors: errorCount });
    },
    { enableHighAccuracy: true, maximumAge: 2000, timeout: 12000 },
  );
}

export function stopGeo() {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
}

export function distanceM(a, b) {
  if (!a || !b) return 0;
  const R = 6371000;
  const dLat = (b.lat - a.lat) * Math.PI / 180;
  const dLon = (b.lon - a.lon) * Math.PI / 180;
  const la1 = a.lat * Math.PI / 180, la2 = b.lat * Math.PI / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function fmtDistance(meters, unit = 'km') {
  const m = Number(meters) || 0;
  if (unit === 'mi') {
    const mi = m / 1609.34;
    return mi < 0.1 ? `${Math.round(m * 3.28084)} ft` : `${mi.toFixed(1)} mi`;
  }
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`;
}
