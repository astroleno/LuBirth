import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { PerspectiveCamera, Vector3 } from 'three';

const server = await createServer({
  configFile: false, optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error',
});
const load = path => server.ssrLoadModule('/src/' + path + '.ts');
try {
  const { createCelestialState, createObserverState } = await load('astro/celestialState');
  const { observationStory, moonBearingText } = await load('astro/observationStory');
  const { resolveObservation, readObservation } = await load('history/observation');
  const { historyCatalog } = await load('history/historyCatalog');
  const { defaultPhaseObservation, historyMoonPhase, moonCycleDistance } = await load('history/historyMoonPhase');
  const { personalPhase, storyMatches } = await load('history/moonPairing');
  const place = { name: '上海', latitude: 31.2304, longitude: 121.4737, precision: 'user-selected', note: '测试地点' };
  const birth = resolveObservation('1998-10-05', '19:30', place, { kind: 'offset', offsetMinutes: 480 },
    { kind: 'birth', label: '我的出生时刻' });
  const local = utc => {
    const sky = createCelestialState(utc);
    const observer = createObserverState(sky, place);
    return { ...observationStory(sky, observer), bearing: moonBearingText(observer.moon) };
  };
  const photo = local(birth.utc);
  assert.deepEqual(photo.phase, personalPhase(birth));
  assert.equal(photo.phase.name, '满月');
  assert.match(photo.position, /东方/);
  assert.equal(photo.belowHorizon, false);
  const low = local('2026-11-25T08:43:00Z');
  assert.ok(low.belowHorizon);
  assert.match(low.bearing, /地平线下/);
  assert.match(low.position, /地平线下/);
  assert.equal(local('2022-11-08T11:00:00Z').light, '月全食');
  assert.match(moonBearingText({ azimuthDeg: null, altitudeDeg: 90 }), /天顶/);
  console.log('PASS local Moon position, eclipse and visibility');
  const { apparentHorizonDisk } = await load('astro/apparentHorizon');
  const isMoonUpAtNight = o => {
    const observer = createObserverState(createCelestialState(o.utc), o.observer);
    return apparentHorizonDisk(observer.sun).visibility === 'below' && apparentHorizonDisk(observer.moon).visibility === 'above';
  };
  const { historyReadings } = await load('history/historyReadings');
  const { momentMoon, compareMoons, phaseDifference } = await load('history/moonComparison');
  const { selectHistory } = await load('history/historyRelations');
  const snapshot = JSON.parse(await readFile('reference/history/snapshot/output/history-dsh-parallel-20261022/export-stage/export/records.json', 'utf8'));
  for (const [id, passage] of Object.entries(historyReadings)) {
    const record = snapshot.find(r => r.id === id.split(':')[1]);
    assert.ok(record.sources[0].quote.join('').includes(passage.quote), id);
    assert.equal(record.sources[0].url, historyCatalog.records.find(r => r.id === id).sources[0].url);
  }
  const invitation = storyMatches(historyCatalog.records, birth);
  assert.equal(invitation[0].originalId, 'H033');
  assert.equal(historyMoonPhase(invitation[0]).horizon.moonUpAtNight, true);
  assert.equal(historyMoonPhase(invitation[1]).horizon.visibility, 'below');
  const noon = resolveObservation(birth.civilDate, '12:00', place, birth.timeBasis, birth.source);
  assert.equal(storyMatches(historyCatalog.records, noon)[0].originalId, 'luxun-moon');
  for (const date of ['1998-10-05', '1998-10-06', '1998-10-18', '1998-10-22']) {
    const sample = resolveObservation(date, birth.clock, place, birth.timeBasis, birth.source);
    const phase = personalPhase(sample).cycleAngleDeg;
    const records = storyMatches(historyCatalog.records, sample);
    assert.equal(new Set(records.map(record => record.id)).size, 3);
    const distanceTo = r => moonCycleDistance(phase, historyMoonPhase(r).cycleAngleDeg);
    const ordered = [...records].sort((a,b) => distanceTo(a) - distanceTo(b));
    const all = selectHistory(historyCatalog.records, { birth: sample, similarMoonPhase: true, moonLimit: historyCatalog.records.length });
    assert.ok(records.includes(all[0]), 'nearest match missing');
    const shared = isMoonUpAtNight(sample) && all.some(r => distanceTo(r) <= 30 && isMoonUpAtNight(defaultPhaseObservation(r)));
    if (shared) {
      assert.ok(isMoonUpAtNight(defaultPhaseObservation(records[0])));
      assert.deepEqual(records.slice(1), ordered.filter(record => record !== records[0]));
    } else assert.deepEqual(records, ordered);
    assert.ok(records.every(item => distanceTo(item) <= 30));
    for (const record of records) {
      const { cycleAngleDeg: historical } = historyMoonPhase(record);
      assert.equal(phase < 180, historical < 180);
      assert.ok(record.place.observer);
    }
  }
  const missed = resolveObservation('1998-09-11', '22:00', place, birth.timeBasis, birth.source);
  const recovered = storyMatches(historyCatalog.records, missed);
  assert.equal(recovered[0].originalId, 'S15-10');
  assert.equal(recovered[1].originalId, 'H053');
  const nightMoon = momentMoon(defaultPhaseObservation(invitation[0]));
  assert.match(compareMoons(momentMoon(birth), nightMoon).comparison, /太阳在地平线下/);
  assert.doesNotMatch(compareMoons(momentMoon(noon), nightMoon).comparison, /太阳在地平线下/);
  assert.equal(phaseDifference({cycleAngleDeg: 359.7}, {cycleAngleDeg: .2}), '月相进度相差不足 1°');
  assert.ok(storyMatches([recovered[0]], noon).length === 0, 'a distant phase must not fill a vacant slot');
  console.log('PASS cited passages, closest phase, shared nights, angular wrap, clock changes and daytime fallback');

  const { findLunarForecast, forecastObservation } = await load('astro/lunarForecast');
  const { angleDegrees, wrapDegrees } = await load('astro/referenceFrames');
  const { createJourneyStore } = await load('history/journeyStore');
  const now = new Date('2026-12-12T21:00:00Z');
  const forecast = findLunarForecast(birth, now);
  assert.equal(forecast.civilDate, '2027-09-15');
  assert.equal(forecast.clock, '19:25');
  assert.deepEqual(readObservation(forecast), forecast);
  assert.equal(readObservation({ ...forecast, timeSelection: birth.timeSelection }), null);
  assert.equal(findLunarForecast(birth, new Date(birth.utc)), null);
  const originalSky = createCelestialState(birth.utc), futureSky = createCelestialState(forecast.utc);
  const futureView = createObserverState(futureSky, place);
  assert.ok(futureView.sun.altitudeDeg < -6 && futureView.moon.altitudeDeg > 5);
  const separation = angleDegrees(createObserverState(originalSky, place).moon.direction, futureView.moon.direction);
  assert.ok(separation < 3 && Math.abs(wrapDegrees(originalSky.cycleAngleDeg - futureSky.cycleAngleDeg)) < 1);
  const zone = { kind: 'iana', timeZone: 'America/New_York', offsetSeconds: -14400 };
  const ny = resolveObservation(birth.civilDate, birth.clock, { ...place, name: '纽约', longitude: -74, latitude: 40.7 }, zone, birth.source);
  for (const [month, expected] of [['01', '07:00'], ['07', '08:00']]) {
    const instant = new Date(`2027-${month}-20T12:00:00Z`);
    const observation = forecastObservation(ny, instant);
    assert.equal(observation.clock, expected);
    assert.equal(observation.utc, instant.toISOString());
  }
  const values = new Map();
  const session = { getItem: key => values.get(key), setItem: (key,value) => values.set(key,value) };
  const journey = createJourneyStore({ session, now });
  assert.throws(() => journey.showForecast(forecast));
  journey.setBirth(birth);
  assert.throws(() => journey.showForecast(forecastObservation(ny, now)));
  journey.showForecast(forecast);
  const restored = createJourneyStore({ session, now });
  assert.deepEqual(restored.getSnapshot().current, forecast);
  assert.deepEqual(restored.getSnapshot().birth, birth);
  restored.returnToPersonal();
  assert.deepEqual(restored.getSnapshot().current, birth);
  console.log('PASS future Moon visibility, local time and return to birth', separation.toFixed(2), 'deg');

  const { initialCardOptions, cardContext } = await load('keepsake/draft');
  const notes = observation => {
    const card = { observation, moonPlacement: 'portrait' };
    return cardContext(card, initialCardOptions(card)).inscriptionNotes;
  };
  assert.deepEqual(notes(birth), []);
  const historical = defaultPhaseObservation(historyCatalog.records.find(item => item.id === 'dsh:H033'));
  assert.match(notes(historical).join(''), /演示/);

  const { approachBirthplace } = await load('performance/useParallaxCamera');
  const { solveCloseupShot, BIRTH_POINT_ANCHOR_RADIUS_SCALE } = await load('scenes/simple/utils/closeupShot');
  const radius = 15 * 1.68 * Math.tan(Math.PI/8), rad = Math.PI/180;
  for (const latitudeDeg of [-90, -33.8, 0, 31.2, 90]) {
    const shot = solveCloseupShot({ latitudeDeg, longitudeDeg: -90, earthYawDeg: 0,
      cameraDistance: 15, earthRadius: radius, targetLatitudeDeg: 70, lookAtDistanceRatio: 1.08 });
    const original = new PerspectiveCamera(45, 390/844, .01, 400);
    const right = new Vector3(1, 0, 0);
    const anchor = new Vector3(0, 0, radius * BIRTH_POINT_ANCHOR_RADIUS_SCALE).applyAxisAngle(right, -latitudeDeg * rad);
    original.position.set(0,0,15).applyAxisAngle(right, -shot.cameraElevationDeg * rad);
    original.rotateX((shot.cameraViewPitchDeg - shot.cameraElevationDeg) * rad);
    let previous = Infinity;
    for (let i=0; i<=42; i++) {
      const camera = original.clone();
      approachBirthplace(camera, right, radius, i/10);
      camera.updateMatrixWorld(true);
      const distance = camera.position.length(), pin = anchor.clone().project(camera);
      assert.ok(distance <= previous && distance > radius);
      assert.ok(Math.abs(pin.x) < 1e-6 && pin.y > -.56 && pin.y < 0);
      if (i===42) {
        assert.deepEqual(camera.position, original.position);
        assert.deepEqual(camera.quaternion.toArray(), original.quaternion.toArray());
      }
      previous = distance;
    }
  }
  const { lunarReunion } = await load('calendar/lunarReunion');
  const { gregorianToLunar, lunarDateLabel } = await load('calendar/lunarCalendar');
  const { iauConstellation } = await load('astro/iauConstellations');
  assert.equal(iauConstellation(createObserverState(originalSky, place).moon.directionEqj).symbol, 'Cet');
  assert.equal(iauConstellation(futureView.moon.directionEqj).symbol, 'Psc');
  for (const [direction, expected] of [[-1, '1938-10-08'], [1, '2058-10-02']]) {
    const other = await lunarReunion(birth, direction);
    assert.equal(other.civilDate, expected);
    assert.equal(other.clock, birth.clock);
    assert.equal(lunarDateLabel(gregorianToLunar(expected)), '戊寅年八月十五');
    assert.equal(other.utc, expected + 'T11:30:00.000Z');
  }
  assert.equal(await lunarReunion(forecast, 1), null);
  const leap = resolveObservation('2023-03-22', birth.clock, place, birth.timeBasis, birth.source);
  assert.equal(gregorianToLunar(leap.civilDate).leap, true);
  assert.equal(await lunarReunion(leap, 1), null);
  const out = resolveObservation('1905-01-02', birth.clock, place, birth.timeBasis, birth.source);
  assert.equal(await lunarReunion(out, -1), null);
  const shifted = await lunarReunion(ny, 1);
  assert.equal(shifted.clock, ny.clock);
  assert.deepEqual(readObservation(shifted), shifted);
  console.log('PASS sexagenary calendar, leap months, local wall clock and IAU Moon regions');
  const { cloudWeather } = await load('scenes/simple/api/components/cloudShell');
  const pattern = cloudWeather(new Date(birth.utc));
  assert.deepEqual(pattern, cloudWeather(new Date('1998-10-05T19:30:00+08:00')));
  assert.notDeepEqual(pattern, cloudWeather(new Date(forecast.utc)));
  for (const utc of [birth.utc, historical.utc, '1970-01-01T00:00:00Z', '2000-01-01T00:00:00Z']) {
    const before = cloudWeather(new Date(Date.parse(utc) - 1));
    cloudWeather(new Date(utc)).forEach((n,i) => {
      const delta = Math.abs(n - before[i]);
      assert.ok(delta < 1e-6 || (i === 0 && Math.abs(delta - 1) < 1e-6));
    });
  }
  console.log('PASS UTC weather continuity and repeatability');

  const { cloudMoon } = await load('scenes/simple/api/components/cloudShell');
  const { createEarthSceneFrame, applyFrame, unit } = await load('astro/referenceFrames');
  for (const utc of [birth.utc, historical.utc, '2022-11-08T11:00:00Z']) {
    const sky = createCelestialState(utc);
    const frame = createEarthSceneFrame(sky);
    const moon = cloudMoon(sky, frame);
    assert.deepEqual(moon.slice(0, 3), unit(applyFrame(frame.eqjToScene, sky.moonEqjKm)));
    assert.ok(utc.startsWith('2022') ? moon[3] === 0 : moon[3] > 0.5 && moon[3] <= 1);
  }
  console.log('PASS cloud moonlight follows the celestial frame and fades during totality');
  const { moonlitHaze } = await load('spikes/sky/skyLight');
  assert.equal(moonlitHaze(-5, 1), 0);
  assert.equal(moonlitHaze(80, 0), 0);
  assert.equal(moonlitHaze(65, 1, {offset:[0, 0, 0], umbra:2}), 0);
  assert.ok(moonlitHaze(45, 1) > moonlitHaze(10, 1));
  console.log('PASS birth closeup trajectory, final pose, horizon and lunar light');

  const { postcardLayout } = await load('keepsake/layout');
  for (const [w, h] of [[390, 844], [320, 568], [800, 800], [1366, 820], [3840, 2160]]) {
    const layout = postcardLayout(w, h);
    assert.equal(layout.width * 5, layout.height * 4);
    const mark = layout.height * .89, text = layout.width * .28;
    const photo = layout.fitPhoto(text, mark);
    assert.ok(photo.w <= w && photo.h <= h);
    assert.ok(Math.abs(photo.w / photo.h - w / h) < 1e-8);
    assert.ok(photo.x >= 0 && photo.y >= 0 && photo.y + photo.h <= layout.height);
    assert.ok(layout.side ? photo.x + photo.w < layout.textX : photo.y + photo.h < photo.textY);
    assert.ok(photo.textY + text <= mark);
    assert.throws(() => layout.fitPhoto(layout.height, mark), /长笺/);
  }
  console.log('PASS uncropped 4:5 postcards and long-text fallback');

  const { holdSceneForPreview, previewIsOpen, subscribePreview } = await load('performance/captureStatus');
  const changes = [];
  const stop = subscribePreview(() => changes.push(previewIsOpen()));
  const first = holdSceneForPreview(), second = holdSceneForPreview();
  first();
  assert.ok(previewIsOpen());
  second();
  stop();
  assert.deepEqual(changes, [true, false]);
  console.log('PASS only resume after the last preview closes');

  const { packStars, unpackStars } = await load('spikes/sky/packedCatalog');
  const { stars } = JSON.parse(await readFile('src/spikes/sky/data/catalog.json', 'utf8'));
  const edge = [null, -0, 1/3, -1/3, 0, -2147483648, 2147483648, 1e-14, 1, -1, 0, 0];
  const input = [...stars, edge];
  const { bytes, patches } = packStars(input);
  const encoded = Buffer.from(bytes).toString('base64');
  assert.deepEqual(unpackStars(encoded, JSON.parse(JSON.stringify(patches))), input);
  assert.throws(() => packStars([[0]]), /schema/);
  console.log('PASS lossless star catalogue', stars.length);
} finally {
  await server.close();
}
