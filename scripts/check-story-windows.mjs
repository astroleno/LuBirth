// Independent epochs near both edges of each civil-time window and off-grid
// on both sides of midnight. Never used to compute the app coefficients.
import { createServer } from 'vite';
import assert from 'node:assert/strict';
import { days, horizons, requests } from './prepare-story-ephemeris.mjs';

// Recreate the previous seven-position interpolant from the same grid,
// including the original rounding. Compare on identical off-grid epochs.
function positionOnly(grid, u) {
  const km = [0, 0, 0];
  for (let i = 0; i < 7; i++) {
    let basis = 1;
    for (let j = 0; j < 7; j++) if (j !== i) basis *= (u - j) / (i - j);
    for (let k = 0; k < 3; k++) km[k] += basis * Math.round(grid[i][k] * 1e4) / 1e4;
  }
  return km;
}

const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
try {
  const { historicalVectors } = await server.ssrLoadModule('/src/astro/storyEphemeris.ts');
  const { angleDegrees, subtract } = await server.ssrLoadModule('/src/astro/referenceFrames.ts');
  const offsets = [-14, -6.25, 5.75, 18.5, 30.25, 38];
  const urls = process.argv.includes('--urls');
  for (const [body, code] of [['sun', 10], ['moon', 301]]) {
    let max = 0, maxMetres = 0, count = 0, positionOnlyMaxDeg = 0, positionOnlyMaxMetres = 0;
    const original = new Map();
    if (!urls) {
      // Verify identical position knots after conversion to forward differences.
      for (const { file, dates } of requests('grid', body)) {
        const times = dates.flatMap(day => [-24, -12, 0, 12, 24, 36, 48].map(h => Date.parse(day) + h * 3600000));
        const states = await horizons(file, code, times.map(t => t / 86400000 + 2440587.5));
        dates.forEach((day, d) => original.set(day, states.slice(d * 7, d * 7 + 7)));
        times.forEach((ms, i) => {
          const grid = historicalVectors(new Date(ms));
          if (i % 7 === 0 || i % 7 === 6) assert.equal(grid, undefined, file);
          else assert.deepEqual(grid[body].map(v => Math.round(v * 1e4)),
            states[i].slice(0, 3).map(v => Math.round(v * 1e4)), file);
        });
      }
    }
    for (const { file, dates } of requests('check', body)) {
      const epochs = dates.flatMap(d => offsets
        .map(h => new Date(Date.parse(d) + h * 3600000)));
      const rows = await horizons(file, code, epochs.map(t => t.getTime() / 86400000 + 2440587.5));
      rows?.forEach((row, i) => {
        const external = row.slice(0, 3);
        const vector = historicalVectors(epochs[i]);
        assert.equal(vector.weight, 1);
        const diff = angleDegrees(vector[body], external);
        max = Math.max(max, diff);
        maxMetres = Math.max(maxMetres, 1000 * Math.hypot(...subtract(vector[body], external)));
        const day = dates[Math.floor(i / offsets.length)];
        const old = positionOnly(original.get(day), offsets[i % offsets.length] / 12 + 2);
        positionOnlyMaxDeg = Math.max(positionOnlyMaxDeg, angleDegrees(old, external));
        positionOnlyMaxMetres = Math.max(positionOnlyMaxMetres, 1000 * Math.hypot(...subtract(old, external)));
        count++;
      });
    }
    if (!urls) {
      console.log({ body, count, max, maxMetres, positionOnlyMaxDeg, positionOnlyMaxMetres });
      if (body === 'moon') assert.ok(max < positionOnlyMaxDeg && maxMetres < positionOnlyMaxMetres);
      assert.equal(count, days.length * offsets.length);
      assert.ok(max < (body === 'sun' ? 1e-9 : 5e-8));
      assert.ok(maxMetres < (body === 'sun' ? 2 : .4));
    }
  }
} finally { await server.close(); }
