// Frozen NASA/JPL Horizons DE441 vectors for the exact demonstration clocks.
// These exact-epoch checks are separate from the application’s 12-hour grid.
// Re-check when a date, clock,
// site longitude (local mean time) or historical time basis changes.
import assert from 'node:assert/strict';
import { days, horizons, requests } from './prepare-story-ephemeris.mjs';
import { MoonPhase } from 'astronomy-engine';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
try {
  const load = name => server.ssrLoadModule('/src/' + name + '.ts');
  const { historyCatalog: { records } } = await load('history/historyCatalog');
  const { historyScenes } = await load('history/historyScenes');
  const { defaultPhaseObservation } = await load('history/historyMoonPhase');
  const { createCelestialState, createObserverState } = await load('astro/celestialState');
  const { angleDegrees, subtract, applyFrame } = await load('astro/referenceFrames');
  const moments = records.filter(r => Object.hasOwn(historyScenes, r.id)).map(defaultPhaseObservation)
    .sort((a,b) => a.utc.localeCompare(b.utc));
  assert.deepEqual(moments.map(moment => moment.civilDate), days);
  const byDate = new Map(moments.map(moment => [moment.civilDate, moment]));
  const urls = process.argv.includes('--urls');
  const { historicalVectors } = await load('astro/storyEphemeris');
  if (!urls) {
    for (const moment of moments) {
      const midnight = Date.parse(moment.civilDate + 'T00:00:00Z');
      const at = hours => new Date(midnight + hours * 3600000);
      for (const hour of [-14, 0, 12, 24, 38]) {
        assert.equal(historicalVectors(at(hour))?.weight, 1, moment.source.recordId);
      }
      // No step at either boundary or a knot in the middle.
      for (const h of [-24, -12, 0, 12, 24, 36, 48]) {
        const ms = +at(h);
        const a = createCelestialState(new Date(ms - 10)), b = createCelestialState(new Date(ms + 10));
        assert.ok(angleDegrees(a.moonEqjKm, b.moonEqjKm) < .00001);
        assert.ok(angleDegrees(a.sunEqjKm, b.sunEqjKm) < .00001);
      }
    }
    for (const utc of ['0050-01-01', '1037-01-14', '1998-10-05', '2026-01-01', '2999-12-31']) {
      const when = new Date(utc + 'T12:00:00Z');
      assert.equal(historicalVectors(when), undefined);
      assert.equal(createCelestialState(when).cycleAngleDeg, MoonPhase(when));
    }
  }
  const cases = [];
  for (const [body, code] of [['sun', 10], ['moon', 301]]) {
    for (const { file, dates } of requests('demo', body)) {
      const batch = dates.map(date => byDate.get(date));
      const jd = batch.map(moment => Date.parse(moment.utc) / 86400000 + 2440587.5);
      const rows = await horizons(file, code, jd);
      rows?.forEach((row, i) => {
        const moment = batch[i];
        const external = row.slice(0, 3);
        const state = createCelestialState(moment.utc);
        const observer = createObserverState(state, moment.observer);
        const geoDeg = angleDegrees(external, state[body + 'EqjKm']);
        // This additional projection reuses our own site and frame. It does
        // not replace the independent airless observer table in compare-local-horizons.
        const projected = applyFrame(observer.eqjToSky, subtract(external, observer.positionEqjKm));
        const localDeg = angleDegrees(projected, observer[body].direction);
        const relativeRange = Math.abs(Math.hypot(...external) / state[body + 'DistanceKm'] - 1);
        const sample = { id: moment.source.recordId, utc: moment.utc, body, geoDeg, localDeg, relativeRange };
        cases.push(sample);
        assert.equal(historicalVectors(state.date)?.weight, 1);
        const limit = body === 'sun' ? 1e-9 : 5e-8;
        assert.ok(Math.max(geoDeg, localDeg) < limit && relativeRange < (body === 'moon' ? 1e-9 : 1e-10), JSON.stringify(sample));
      });
    }
  }
  if (!urls) assert.equal(cases.length, 2 * days.length);
  const summary = ['sun','moon'].map(body => {
    const sample = cases.filter(row => row.body === body);
    return { body, count: sample.length, maxDeg: Math.max(...sample.map(r => r.geoDeg)),
      maxProjectedDeg: Math.max(...sample.map(r => r.localDeg)) };
  });
  if (!urls) console.log(JSON.stringify({ summary, cases }, null, 2));
} finally { await server.close(); }
