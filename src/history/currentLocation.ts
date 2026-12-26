import { assetUrl } from '../utils/assetUrl';
import { ianaOffsetSeconds } from './ianaTime';
import { resolveObservation, type Observation, type TimeBasis } from './observation';

export const DEVICE_PLACE = 'browser-location';

// A nearby name is only a caption. Keep the actual observer anchored to
// the device reading, never to a city centroid or a time-zone capital.
export function nearbyCity(csv: string, latitude: number, longitude: number) {
  const lonScale = Math.cos(latitude * Math.PI / 180);
  let nearest = 18 ** 2, name = '';
  for (const row of csv.split('\n')) {
    const [city, , x, y] = row.split(',');
    const distance = ((Number(x) - longitude) * 111 * lonScale) ** 2 + ((Number(y) - latitude) * 111) ** 2;
    if (distance < nearest && city && city.length <= 18) {
      name = city.trim().replace(/市$/, '');
      nearest = distance;
    }
  }
  return name ? name + '附近' : '当前位置';
}

async function placeName(latitude: number, longitude: number) {
  if (latitude < 17 || latitude > 54 || longitude < 73 || longitude > 136) return '当前位置';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 450);
  try {
    // Only the static catalogue URL leaves the browser, with no location query.
    const response = await fetch(assetUrl('data/全国各地方省市经纬度及地方行政区号simple.csv'), {
      credentials: 'omit', signal: controller.signal,
    });
    if (response.ok) return nearbyCity(await response.text(), latitude, longitude);
  } catch { /* The coordinates work offline too. */ }
  finally { clearTimeout(timeout); }
  return '当前位置';
}

export function currentObservation(latitude: number, longitude: number, name: string, now: Date,
  zone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  let basis: TimeBasis;
  try {
    basis = { kind: 'iana', timeZone: zone, offsetSeconds: ianaOffsetSeconds(zone, now) };
  } catch {
    basis = { kind: 'offset', offsetMinutes: -now.getTimezoneOffset() };
  }
  const seconds = basis.kind === 'iana' ? basis.offsetSeconds : basis.offsetMinutes * 60;
  const civil = new Date(now.getTime() + seconds * 1000).toISOString();
  return resolveObservation(civil.slice(0, 10), civil.slice(11, 19), {
    latitude, longitude, name, source: DEVICE_PLACE, precision: 'user-selected',
    timeZone: basis.kind === 'iana' ? zone : undefined, note: '设备定位的近似位置，钟点采用设备时区。',
  }, basis, { kind: 'example', label: '此刻 · ' + name });
}

export function canLocate(nav: Navigator = navigator) {
  try { return typeof nav.geolocation?.getCurrentPosition === 'function'; }
  catch { return false; }
}

// Startup must never trigger a permission dialog or move the camera later.
// A user action can request permission explicitly with a longer deadline.
export async function locateCurrent(explicit: boolean, nav: Navigator = navigator): Promise<Observation | null> {
  if (!canLocate(nav)) return null;
  const timeout = explicit ? 10000 : 1450;
  return new Promise(resolve => {
    let settled = false;
    const finish = (value: Observation | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      resolve(value);
    };
    const deadline = setTimeout(() => finish(null), timeout + 500);
    const start = async () => {
      if (!explicit) {
        const access = await nav.permissions?.query({ name: 'geolocation' });
        if (settled || access?.state !== 'granted') return finish(null);
      }
      nav.geolocation.getCurrentPosition(async ({ coords }) => {
        if (settled) return;
        try {
          if (!Number.isFinite(coords.latitude) || !Number.isFinite(coords.longitude)
            || Math.abs(coords.latitude) > 90 || Math.abs(coords.longitude) > 180) return finish(null);
          const latitude = Math.round(coords.latitude * 100) / 100;
          const longitude = Math.round(coords.longitude * 100) / 100;
          const name = await placeName(latitude, longitude);
          finish(currentObservation(latitude, longitude, name, new Date()));
        } catch { finish(null); }
      }, () => finish(null), { maximumAge: 300000, enableHighAccuracy: false, timeout });
    };
    void start().catch(() => finish(null));
  });
}
