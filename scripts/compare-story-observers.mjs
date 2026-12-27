// Six documented nights. Independently projected airless local coordinates,
// not a second projection of a geocentric vector in the browser's own frame.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';

const json = async file => JSON.parse(await readFile('reference/sky/' + file, 'utf8'));
const { endpoint } = await json('celestial-validation.json');
const { request } = await json('horizons-observer-2026-11-25.json');
const { echo } = await json('story-batches.json');
const urls = process.argv.includes('--urls');
const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });

try {
  const load = path => server.ssrLoadModule('/src/' + path + '.ts');
  const { historyCatalog: { records } } = await load('history/historyCatalog');
  const { historyScenes } = await load('history/historyScenes');
  const { defaultPhaseObservation } = await load('history/historyMoonPhase');
  const { createCelestialState, createObserverState } = await load('astro/celestialState');
  const R = await load('astro/referenceFrames');
  const { DEG, angleDegrees, wrapDegrees } = R;
  const cases = [];
  for (const day of echo) {
    const record = records.find(r => r.date.iso === day && Object.hasOwn(historyScenes, r.id));
    const moment = defaultPhaseObservation(record);
    assert.equal(moment.civilDate, day);
    const { longitude, latitude } = moment.observer;
    const jd = Date.parse(moment.utc) / 86400000 + 2440587.5;
    const state = createCelestialState(moment.utc);
    const observer = createObserverState(state, moment.observer);
    const globe = R.createEarthSceneFrame(state);
    const up = R.applyFrame(globe.ecefToScene, R.geographicNormal(latitude, longitude));
    const east = R.unit(R.cross([0, 1, 0], up));
    const north = R.cross(up, east);
    for (const [body, id] of [['sun', 10], ['moon', 301]]) {
      const file = 'story-observers/' + record.originalId + '-' + body + '.json';
      if (urls) {
        const opts = { format: 'json', ...request, COMMAND: id, OBJ_DATA: 'NO', TLIST: jd,
          SITE_COORD: [longitude, latitude, 0].join(','), CAL_FORMAT: 'BOTH', EXTRA_PREC: 'YES', CSV_FORMAT: 'YES' };
        const params = new URLSearchParams(Object.entries(opts).map(([k,v]) => [k, k === 'format' ? v : "'" + v + "'"]));
        console.log('reference/sky/' + file, endpoint + '?' + params);
        continue;
      }
      const { signature, result } = await json(file);
      assert.equal(signature.source, 'NASA/JPL Horizons API');
      assert.match(result, /Target body name: .*\{source: DE441\}/);
      assert.ok(result.split('Target body name:')[1].split('\n')[0].includes('(' + id + ')'));
      assert.match(result, /Center body name: Earth \(399\).*DE441/);
      assert.match(result, /Atmos refraction: NO \(AIRLESS\)/);
      assert.match(result, /Calendar mode\s*:\s*Gregorian/);
      assert.match(result, /JDUT,.*Azimuth_\(a-app\),\s*Elevation_\(a-app\),\s*Illu%,\s*delta,/);
      const [lon, lat, height] = result.match(/Center geodetic\s*:\s*([^{]+)/)[1].split(',').map(Number);
      assert.ok(Math.abs(wrapDegrees(lon - longitude)) < 1e-6 && Math.abs(lat - latitude) < 1e-6
        && Math.abs(height) < 1e-6, file);
      const rows = result.split('$$SOE')[1].split('$$EOE')[0].trim().split('\n');
      assert.equal(rows.length, 1);
      const [, tag, , , azimuth, altitude, percent, rangeKm] = rows[0].split(',').map(v => v.trim() ? Number(v) : NaN);
      assert.ok(Math.abs(tag - jd) * 86400 < .001, file);
      // Horizons azimuth is clockwise from north. Our sky points north along -Z.
      const az = azimuth * DEG, alt = altitude * DEG;
      const expected = [Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)];
      const angleDeg = angleDegrees(observer[body].direction, expected);
      // Independently reconstruct the tangent frame at the portrait's pin.
      // Use celestial directions, not the deliberately centred portrait Moon.
      const direction = R.applyFrame(globe.eqjToScene, R.subtract(state[body + 'EqjKm'], observer.positionEqjKm));
      const local = [R.dot(direction, east), R.dot(direction, up), -R.dot(direction, north)];
      const globeDeg = angleDegrees(local, expected);
      assert.ok(angleDegrees(local, observer[body].direction) < 1e-9, file);
      const phasePP = body === 'moon' ? Math.abs(100 * observer.phaseFraction - percent) : null;
      const rangeErrorKm = Math.abs(observer[body].distanceKm - rangeKm);
      const sample = { id: record.id, utc: moment.utc, body, azimuth, altitude, percent, angleDeg, globeDeg, phasePP, rangeErrorKm };
      assert.ok(Math.max(angleDeg, globeDeg) < .02 && (phasePP === null || phasePP < .05)
        && rangeErrorKm / rangeKm < .00005, JSON.stringify(sample));
      cases.push(sample);
    }
  }
  if (!urls) {
    assert.equal(cases.length, 12);
    const summary = ['sun', 'moon'].map(body => {
      const sample = cases.filter(s => s.body === body);
      return { body, count: sample.length, maxDeg: Math.max(...sample.map(s => s.angleDeg)),
        maxGlobeDeg: Math.max(...sample.map(s => s.globeDeg)),
        maxPhasePP: body === 'moon' ? Math.max(...sample.map(s => s.phasePP)) : null };
    });
    console.log(JSON.stringify({ summary, cases }, null, 2));
  }
} finally { await server.close(); }
