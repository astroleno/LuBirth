import vectors from './storyVectors.json';
import type { Vec3 } from './referenceFrames';

// Frozen JPL Horizons DE441, Earth centre, ICRF down-leg light time, nominal UT.
// See scripts/prepare-story-ephemeris.mjs. A time window is shared by *all*
// observations at the same instant, regardless of page, record or location.
const STEP = 43200;
const days = Object.entries(vectors).map(([day, rows]) => ({
  midnight: Date.parse(day + 'T00:00:00Z'), rows,
}));

export function historicalVectors(date: Date) {
  const ms = date.getTime();
  if (ms >= days[days.length - 1].midnight + 172800000 || ms <= days[0].midnight - 86400000) return;
  const day = days.find(d => ms > d.midnight - 86400000 && ms < d.midnight + 172800000);
  if (!day) return;
  const u = (ms - day.midnight) / (STEP * 1000) + 2;
  const i = Math.floor(u), t = u - i;
  const a = day.rows[i], b = day.rows[i + 1];
  // Cubic Hermite between 12-hour state vectors. Data use m and mm/s.
  const h = t * t * (3 - 2 * t);
  const left = t * (1 - t) * (1 - t) * STEP / 1e6;
  const right = t * t * (t - 1) * STEP / 1e6;
  const component = (k: number) =>
    ((1 - h) * a[k] + h * b[k]) / 1000 + left * a[k+3] + right * b[k+3];
  const vector = (k: number): Vec3 => [component(k), component(k+1), component(k+2)];
  // All civil clocks on the story date (UTC−14 to UTC+14) fall inside the
  // untapered range. Blend only in the outer 8 hours to avoid boundary jumps.
  const f = Math.min(1, Math.min(u, 6 - u) * 1.5);
  return { sun: vector(0), moon: vector(6), weight: f * f * (3 - 2 * f) };
}
