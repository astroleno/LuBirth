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
  // The interior also has a sample on either side. The cubic's error
  // vanishes twice at each endpoint. Fit the two remaining coefficients
  // to those adjacent positions, retaining continuous endpoint velocities.
  const prev = day.rows[i - 1], next = day.rows[i + 2];
  const factor = (t * (1 - t)) ** 2 / 12;
  const component = (k: number) => {
    const value = ((1 - h) * a[k] + h * b[k]) / 1000 + left * a[k+3] + right * b[k+3];
    if (!prev || !next) return value;
    const v0 = a[k+3] * STEP / 1000, v1 = b[k+3] * STEP / 1000;
    const before = prev[k] + 4 * a[k] - 5 * b[k] + 4 * v0 + 2 * v1;
    const after = next[k] - 5 * a[k] + 4 * b[k] - 2 * v0 - 4 * v1;
    return value + factor * ((2 - t) * before + (1 + t) * after) / 1000;
  };
  const vector = (k: number): Vec3 => [component(k), component(k+1), component(k+2)];
  // All civil clocks on the story date (UTC−14 to UTC+14) fall inside the
  // untapered range. Blend only in the outer 8 hours to avoid boundary jumps.
  const f = Math.min(1, Math.min(u, 6 - u) * 1.5);
  return { sun: vector(0), moon: vector(6), weight: f * f * (3 - 2 * f) };
}
