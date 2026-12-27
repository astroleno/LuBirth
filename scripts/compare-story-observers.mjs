// Independent Horizons topocentric projections, including the hours before
// and after nominal midnight that can be reached by editing a local clock.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { batches, verifiedResponse } from './prepare-story-ephemeris.mjs';

const json = async file => JSON.parse(await readFile('reference/sky/' + file, 'utf8'));
const { endpoint } = await json('celestial-validation.json');
const { request } = await json('horizons-observer-2026-11-25.json');
// Oldest and newest dates in the original archive, high northern latitude,
// western longitude crossing midnight, and a southern UTC-era observation.
const anchors = ['0353-04-23', '1572-11-21', '1923-10-05', '1969-07-21', '2022-06-24'];
const days = [...anchors, ...batches.echo, ...batches.home].sort();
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
  const { historicalVectors } = await load('astro/storyEphemeris');
  const cases = [];
  const directionLimitDeg = .01;
  for (const day of days) {
    const record = records.find(r => r.date.iso === day && Object.hasOwn(historyScenes, r.id));
    const moment = defaultPhaseObservation(record);
    assert.equal(moment.civilDate, day);
    const { longitude, latitude } = moment.observer;
    // Preserve echo's original single-epoch responses. One request per body
    // suffices for a full sweep plus the exact demo, with no duplicate epochs.
    const sweep = !batches.echo.includes(day);
    const demo = Date.parse(moment.utc);
    const times = new Set([demo]);
    if (sweep) for (let h = -14; h <= 38; h++) times.add(Date.parse(day) + h * 3600000);
    const epochs = [...times].sort((a, b) => a - b);
    const jd = epochs.map(ms => ms / 86400000 + 2440587.5);
    for (const [body, id] of [['sun', 10], ['moon', 301]]) {
      const file = 'story-observers/' + record.originalId + '-' + body + '.json';
      if (urls) {
        const quantities = sweep ? (body === 'moon' ? '4,10,13,20,23' : '4,10,13,20') : request.QUANTITIES;
        const opts = { format: 'json', ...request, QUANTITIES: quantities, COMMAND: id, OBJ_DATA: 'NO', TLIST: jd.join('\n'),
          SITE_COORD: [longitude, latitude, 0].join(','), CAL_FORMAT: 'BOTH', EXTRA_PREC: 'YES', CSV_FORMAT: 'YES' };
        const params = new URLSearchParams(Object.entries(opts).map(([k,v]) => [k, k === 'format' ? v : "'" + v + "'"]));
        console.log('reference/sky/' + file, endpoint + '?' + params);
        continue;
      }
      const result = await verifiedResponse(file, id);
      assert.match(result, /Atmos refraction: NO \(AIRLESS\)/);
      const columns = result.split('\n').find(line => line.includes('JDUT,')).split(',').map(c => c.trim());
      assert.deepEqual(columns.slice(4), ['Azimuth_(a-app)', 'Elevation_(a-app)', 'Illu%',
        ...(sweep ? ['Ang-diam'] : []), 'delta', 'deldot', ...(sweep && body === 'moon' ? ['S-O-T', '/r'] : []), ''], file);
      const [lon, lat, height] = result.match(/Center geodetic\s*:\s*([^{]+)/)[1].split(',').map(Number);
      assert.ok(Math.abs(wrapDegrees(lon - longitude)) < 1e-6 && Math.abs(lat - latitude) < 1e-6
        && Math.abs(height) < 1e-6, file);
      const rows = result.split('$$SOE')[1].split('$$EOE')[0].trim().split('\n');
      assert.equal(rows.length, epochs.length, file);
      rows.forEach((row, i) => {
        const values = row.split(',').map(v => v.trim() ? Number(v) : NaN);
        const [, tag, , , azimuth, altitude, percent] = values;
        assert.ok(Math.abs(tag - jd[i]) * 86400 < .001, file + ' row ' + i);
        const rangeKm = values[columns.indexOf('delta')];
        const state = createCelestialState(new Date(epochs[i]));
        assert.equal(historicalVectors(state.date)?.weight, 1, file);
        const observer = createObserverState(state, moment.observer);
        // Horizons azimuth is clockwise from north. Our sky points north along -Z.
        const az = azimuth * DEG, alt = altitude * DEG;
        const expected = [Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)];
        const angleDeg = angleDegrees(observer[body].direction, expected);
        // Independently reconstruct the tangent frame at the portrait's pin.
        // Use celestial directions, not the deliberately centred portrait Moon.
        const globe = R.createEarthSceneFrame(state);
        const up = R.applyFrame(globe.ecefToScene, R.geographicNormal(latitude, longitude));
        const east = R.unit(R.cross([0, 1, 0], up));
        const north = R.cross(up, east);
        const direction = R.applyFrame(globe.eqjToScene, R.subtract(state[body + 'EqjKm'], observer.positionEqjKm));
        const local = [R.dot(direction, east), R.dot(direction, up), -R.dot(direction, north)];
        const globeDeg = angleDegrees(local, expected);
        assert.ok(angleDegrees(local, observer[body].direction) < 1e-9, file);
        // Compare the numeric altitude as well as the sky vector. Only check
        // the centre's horizon side outside the angular uncertainty band.
        const altitudeErrorDeg = Math.abs(observer[body].altitudeDeg - altitude);
        if (Math.abs(altitude) > directionLimitDeg) assert.equal(observer[body].aboveHorizon, altitude > 0, file);
        const phasePP = body === 'moon' ? Math.abs(100 * observer.phaseFraction - percent) : null;
        const rangeErrorKm = Math.abs(observer[body].distanceKm - rangeKm);
        const diameterArcsec = sweep ? Math.abs(7200 * observer[body].angularRadiusDeg - values[columns.indexOf('Ang-diam')]) : null;
        // Topocentric sky separation, distinct from the geocentric phase cycle.
        const separationDeg = sweep && body === 'moon'
          ? Math.abs(angleDegrees(observer.sun.direction, observer.moon.direction) - values[columns.indexOf('S-O-T')]) : null;
        const sample = { id: record.id, utc: state.utc, demo: epochs[i] === demo, body, azimuth, altitude, percent,
          angleDeg, globeDeg, altitudeErrorDeg, phasePP, rangeErrorKm, diameterArcsec, separationDeg };
        assert.ok(Math.max(angleDeg, globeDeg, altitudeErrorDeg) < directionLimitDeg && (phasePP === null || phasePP < .01)
          && rangeKm > 0 && rangeErrorKm / rangeKm < .00005 && (diameterArcsec === null || diameterArcsec < .01)
          && (separationDeg === null || separationDeg < .02), JSON.stringify(sample));
        cases.push(sample);
      });
    }
  }
  if (!urls) {
    assert.equal(cases.filter(s => s.demo).length, days.length * 2);
    const summary = ['sun', 'moon'].map(body => {
      const sample = cases.filter(s => s.body === body);
      const widths = sample.filter(s => s.diameterArcsec !== null);
      return { body, count: sample.length, demos: days.length, diskCount: widths.length,
        nearHorizonCount: sample.filter(s => Math.abs(s.altitude) < 1).length,
        maxAltitudeDeg: Math.max(...sample.map(s => s.altitudeErrorDeg)),
        maxDeg: Math.max(...sample.map(s => s.angleDeg)), maxGlobeDeg: Math.max(...sample.map(s => s.globeDeg)),
        maxDiameterArcsec: Math.max(...widths.map(s => s.diameterArcsec)),
        maxSeparationDeg: body === 'moon' ? Math.max(...widths.map(s => s.separationDeg)) : null,
        maxPhasePP: body === 'moon' ? Math.max(...sample.map(s => s.phasePP)) : null };
    });
    console.log(JSON.stringify({ summary, cases }, null, 2));
  }
} finally { await server.close(); }
