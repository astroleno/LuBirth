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
  // A single degree-six polynomial through the seven 12 h positions.
  // No velocity rounding or joins inside the window. Use product form so
  // that a request at a grid point has no vanishing denominator.
  const km = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 7; i++) {
    let basis = 1;
    for (let j = 0; j < 7; j++) if (j !== i) basis *= (u - j) / (i - j);
    for (let k = 0; k < km.length; k++) km[k] += basis * day.rows[i][k] / 10000;
  }
  const vector = (k: number): Vec3 => [km[k], km[k+1], km[k+2]];
  // All civil clocks on the story date (UTC−14 to UTC+14) fall inside the
  // untapered range. Blend only in the outer 8 hours to avoid boundary jumps.
  const f = Math.min(1, Math.min(u, 6 - u) * 1.5);
  return { sun: vector(0), moon: vector(3), weight: f * f * (3 - 2 * f) };
}
