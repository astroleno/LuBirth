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
// Keep all routed dates covered, including nights already in the archive
// before direct topocentric checks were introduced.
const trailDates = ['0809-11-13', '1007-08-12', '1083-11-30', '1084-07-20', '1236-06-13',
  '1781-03-13', '1801-01-01', '1811-11-26', '1812-11-10', '1845-07-04', '1846-09-23',
  '1847-10-01', '1912-09-25'];
const days = [...anchors, ...trailDates, ...batches.echo, ...batches.home, ...batches.ink].sort();
const urls = process.argv.includes('--urls');
const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });

try {
  const load = path => server.ssrLoadModule('/src/' + path + '.ts');
  const { createCelestialState, createObserverState } = await load('astro/celestialState');
  const R = await load('astro/referenceFrames');
  const { DEG, angleDegrees, wrapDegrees } = R;
  const { historicalVectors } = await load('astro/storyEphemeris');
  const { exampleObservation } = await load('history/observation');
  const { storyMoments } = await load('history/birthStories');
  const { nightStars } = await load('history/skyConnections');
  const { birthHorizon } = await load('history/birthHorizon');
  const cases = [], births = [];
  const directionLimitDeg = .01;
  assert.equal(new Set(days).size, days.length);
  const routed = storyMoments.filter(n => n.record.time.precision !== 'date-only' && nightStars(n.observation).length);
  for (const { record, observation } of routed) {
    assert.ok(days.includes(observation.civilDate), 'Missing site reference for ' + record.id);
  }
  const sites = days.map(day => {
    const { record, observation: moment } = storyMoments.find(n => n.record.date.iso === day);
    assert.equal(moment.civilDate, day);
    // Preserve echo's original single-epoch responses. One request per body
    // suffices for a full sweep plus the exact demo, with no duplicate epochs.
    const sweep = !batches.echo.includes(day);
    const demo = Date.parse(moment.utc);
    const times = new Set([demo]);
    if (sweep) for (let h = -14; h <= 38; h++) times.add(Date.parse(day) + h * 3600000);
    const epochs = [...times].sort((a, b) => a - b);
    return { key: record.originalId, id: record.id, site: moment.observer, demo, epochs, sweep };
  });

  // Compare the synthetic Shanghai birthdays at each end of a saved
  // journey, independently of the historical DE441 grid.
  const winter = Date.parse('1998-01-01T11:30:00Z'), summer = Date.parse('1998-07-01T14:00:00Z');
  const shanghai = exampleObservation(new Date(winter)).observer;
  sites.push({ key: 'birth-shanghai', id: 'birth:shanghai', site: shanghai, epochs: [winter, summer] });
  for (const [epoch, key, hip] of [[winter, 'H033', 24436], [summer, 'shen-qixi', 102098]]) {
    const night = storyMoments.find(n => n.record.originalId === key);
    const birth = exampleObservation(new Date(epoch));
    const guide = nightStars(birth).find(star => star.hip === hip);
    assert.ok(guide && nightStars(night.observation).some(star => star.hip === hip), key);
    const home = birthHorizon(birth, guide, night);
    sites.push({ key: 'birth-' + key, id: night.record.id, site: night.observation.observer,
      epochs: [epoch], sunAtBirth: home.sun });
  }
  for (const { key, site, id: recordId, epochs, demo, sweep, sunAtBirth } of sites) {
    const { longitude, latitude } = site;
    const birth = demo === undefined;
    const jd = epochs.map(ms => ms / 86400000 + 2440587.5);
    for (const [body, id] of [['sun', 10], ['moon', 301]]) {
      const file = 'story-observers/' + key + '-' + body + '.json';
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
        assert.equal(historicalVectors(state.date)?.weight, birth ? undefined : 1, file);
        const observer = createObserverState(state, site);
        if (sunAtBirth !== undefined) assert.equal(observer.sun.altitudeDeg, sunAtBirth, file);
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
        const sameSide = observer[body].aboveHorizon === (altitude > 0);
        if (Math.abs(altitude) > directionLimitDeg) assert.ok(sameSide, file);
        const phasePP = body === 'moon' ? Math.abs(100 * observer.phaseFraction - percent) : null;
        const rangeErrorKm = Math.abs(observer[body].distanceKm - rangeKm);
        const diameterArcsec = sweep ? Math.abs(7200 * observer[body].angularRadiusDeg - values[columns.indexOf('Ang-diam')]) : null;
        // Topocentric sky separation, distinct from the geocentric phase cycle.
        const separationDeg = sweep && body === 'moon'
          ? Math.abs(angleDegrees(observer.sun.direction, observer.moon.direction) - values[columns.indexOf('S-O-T')]) : null;
        const sample = { id: recordId, utc: state.utc, demo: epochs[i] === demo, body, azimuth, altitude, percent, sameSide,
          angleDeg, globeDeg, altitudeErrorDeg, phasePP, rangeErrorKm, diameterArcsec, separationDeg };
        // Birthdays exercise the ordinary Astronomy Engine path. Use the
        // same independent range limits as compare-local-horizons.mjs.
        // Keep the tighter DE441 limits for every historic sample.
        const relativeRange = birth && body === 'moon' ? .001 : .00005;
        assert.ok(Math.max(angleDeg, globeDeg, altitudeErrorDeg) < directionLimitDeg && (phasePP === null || phasePP < .01)
          && rangeKm > 0 && rangeErrorKm / rangeKm < relativeRange && (diameterArcsec === null || diameterArcsec < .01)
          && (separationDeg === null || separationDeg < .02), JSON.stringify(sample));
        (birth ? births : cases).push(sample);
      });
    }
  }
  if (!urls) {
    assert.equal(cases.filter(s => s.demo).length, days.length * 2);
    assert.equal(births.length, 8);
    const summary = ['sun', 'moon'].map(body => {
      const sample = cases.filter(s => s.body === body);
      const widths = sample.filter(s => s.diameterArcsec !== null);
      return { body, count: sample.length, demos: days.length, diskCount: widths.length,
        nearHorizonCount: sample.filter(s => Math.abs(s.altitude) < 1).length,
        horizonSideDifferences: sample.filter(s => !s.sameSide).length,
        maxAltitudeDeg: Math.max(...sample.map(s => s.altitudeErrorDeg)),
        maxDeg: Math.max(...sample.map(s => s.angleDeg)), maxGlobeDeg: Math.max(...sample.map(s => s.globeDeg)),
        maxDiameterArcsec: Math.max(...widths.map(s => s.diameterArcsec)),
        maxSeparationDeg: body === 'moon' ? Math.max(...widths.map(s => s.separationDeg)) : null,
        maxPhasePP: body === 'moon' ? Math.max(...sample.map(s => s.phasePP)) : null };
    });
    const coverage = { routed: routed.length, dates: days.length,
      locations: new Set(sites.filter(s => s.demo !== undefined).map(s => s.site.longitude + ',' + s.site.latitude)).size };
    console.log(JSON.stringify({ summary, coverage, births, cases }, null, 2));
  }
} finally { await server.close(); }
