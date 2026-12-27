import vectors from './storyVectors.json';
import type { Vec3 } from './referenceFrames';

// Frozen Horizons DE441, Earth centre, ICRF down-leg light time, nominal UT.
// One window is shared by all observations at the same instant. Each row
// stores flat integer forward differences (see prepare-story-ephemeris.mjs).
const STEP = 43200000;
const days = Object.entries(vectors).map(([day, row]) => ({
  midnight: Date.parse(day + 'T00:00:00Z'), row,
}));

export function historicalVectors(date: Date) {
  const ms = date.getTime();
  if (ms >= days[days.length - 1].midnight + 4 * STEP || ms <= days[0].midnight - 2 * STEP) return;
  let lo = 0, hi = days.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (ms >= days[mid].midnight + 4 * STEP) lo = mid + 1;
    else hi = mid;
  }
  const { midnight, row } = days[lo];
  const u = (ms - midnight) / STEP + 2;
  if (!(u > 0 && u < 6)) return;

  // Newton forward interpolation in twelve-hour steps. The last two
  // terms are centred on the middle knot and vanish at all seven knots.
  const sun: Vec3 = [0, 0, 0], moon: Vec3 = [0, 0, 0];
  let basis = 1;
  for (let i = 0; i < 7; i++) {
    for (let k = 0; k < 3; k++) {
      sun[k] += row[6*i+k] * basis;
      moon[k] += row[6*i+3+k] * basis;
    }
    basis *= (u - i) / (i + 1);
  }
  for (let k = 0; k < 3; k++) {
    sun[k] /= 10000;
    moon[k] = (moon[k] + basis * (row[42+k] + (u - 3) / 8 * row[45+k])) / 10000;
  }
  // All civil clocks on the story date (UTC−14 to UTC+14) fall inside the
  // untapered range. Blend only in the outer 8 hours to avoid boundary jumps.
  const f = Math.min(1, Math.min(u, 6 - u) * 1.5);
  return { sun, moon, weight: f * f * (3 - 2 * f) };
}
