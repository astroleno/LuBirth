import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
const results = [];
try {
  const { resolveObservation, historyObservation, parseAbsoluteInstant, exampleObservation, readObservation } = await server.ssrLoadModule('/src/history/observation.ts');
  const { createJourneyStore } = await server.ssrLoadModule('/src/history/journeyStore.ts');
  const { selectHistory, relationLabel, monthDayDistance, matchedHistorySource, historyViewingNeeds, EARLY_PERIODS, WORLD_PERIOD } = await server.ssrLoadModule('/src/history/historyRelations.ts');
  const { toUTCFromLocal, computeEphemeris } = await server.ssrLoadModule('/src/astro/ephemeris.ts');
  const { getEarthState } = await server.ssrLoadModule('/src/scenes/simple/api/earthState.ts');
  const { createSkyFrame } = await server.ssrLoadModule('/src/spikes/sky/skyModel.ts');
  const { seasonalSunDirWorldYUp } = await server.ssrLoadModule('/src/scenes/simple/utils/lightingUtils.ts');
  const { calculateMoonPhase } = await server.ssrLoadModule('/src/scenes/simple/utils/moonPhaseCalculator.ts');
  const records = JSON.parse(await fs.readFile('src/history/data/records.json', 'utf8'));
  const catalog = JSON.parse(await fs.readFile('src/spikes/sky/data/catalog.json', 'utf8'));
  const shanghai = { name: '上海', latitude: 31.2304, longitude: 121.4737, precision: 'user-selected', note: '测试地点' };
  const birth = { kind: 'birth', label: '我的出生时刻' };
  const offset = minutes => ({ kind: 'offset', offsetMinutes: minutes });
  const test = (name, fn) => { fn(); results.push(name); console.log('PASS', name); };
  const { historyMoonPhase, moonCycleDistance } = await server.ssrLoadModule('/src/history/historyMoonPhase.ts');
  const { createCelestialState, createObserverState } = await server.ssrLoadModule('/src/astro/celestialState.ts');
  const { createHistoricalDraft } = await server.ssrLoadModule('/src/history/observationDraft.ts');
  const { historyCatalog } = await server.ssrLoadModule('/src/history/historyCatalog.ts');
  test('Historical Moon icons use the same observer and instant as the sky when documented', () => {
    const precise = historyCatalog.records.find(record => record.place.observer && record.time.precision === 'point'
      && record.time.scope === 'event' && record.time.clockBasis.kind === 'fixed-offset');
    assert.ok(precise);
    const observation = historyObservation(precise, { clock: precise.time.clock, observer: precise.place.observer,
      timeBasis: offset(precise.time.clockBasis.offsetMinutes), dateAcknowledged: true, placeConfirmed: true });
    const celestial = createCelestialState(observation.utc);
    const observer = createObserverState(celestial, observation.observer);
    const phase = historyMoonPhase(precise);
    assert.equal(phase.estimated, false);
    assert.equal(phase.illumination, observer.phaseFraction);
    assert.equal(phase.rotationDeg, observer.brightLimbAngleDeg - 90);
    assert.equal(historyMoonPhase({ ...precise, place: { ...precise.place, observer: null } }).estimated, true);
    assert.equal(historyMoonPhase({ ...precise, time: { precision: 'date-only', note: '' } }).estimated, true);
  });
  test('All directly viewable icons reproduce the unedited history form defaults', () => {
    const ready = selectHistory(historyCatalog.records, { filter: 'ready' });
    assert.ok(ready.length >= 57);
    for (const record of ready) {
      const draft = createHistoricalDraft(record);
      const observation = historyObservation(record, { ...draft.clockChoice, observer: record.place.observer,
        timeBasis: draft.basis === 'recorded' ? offset(draft.offset) : { kind: 'local-mean-solar' },
        dateAcknowledged: true, placeConfirmed: true });
      const celestial = createCelestialState(observation.utc);
      const observer = createObserverState(celestial, observation.observer);
      const phase = historyMoonPhase(record);
      assert.equal(phase.illumination, observer.phaseFraction, record.name);
      assert.equal(phase.cycleAngleDeg, celestial.cycleAngleDeg, record.name);
      if (phase.estimated) assert.ok(phase.label.includes(`默认演示钟点 ${observation.clock}`), record.name);
    }
    for (const [name, clock] of [['左宗棠', '04:00'], ['京师大学堂第一届运动会', '07:00']]) {
      const record = ready.find(row => row.name === name);
      assert.ok(record, name);
      assert.ok(historyMoonPhase(record).label.includes(`默认演示钟点 ${clock}`), name);
    }
  });
  test('Birth Moon filter ranks up to three eligible events after the existing filters', () => {
    const savedBirth = resolveObservation('2000-01-01', '00:05', shanghai, offset(480), birth);
    const angle = createCelestialState(savedBirth.utc).cycleAngleDeg;
    const archive = historyCatalog.records;
    const options = { birth: savedBirth, similarMoonPhase: true };
    const candidates = archive.filter(record => record.kind === 'event' && record.place.observer
      && (historyMoonPhase(record).cycleAngleDeg < 180) === (angle < 180));
    const distance = record => moonCycleDistance(historyMoonPhase(record).cycleAngleDeg, angle);
    const hits = selectHistory(archive, options);
    assert.equal(hits.length, 3);
    assert.ok(hits.every(record => candidates.includes(record)));
    assert.deepEqual(hits.map(distance), candidates.map(distance).sort((a, b) => a - b).slice(0, 3));
    assert.deepEqual(selectHistory(archive, { ...options, query: hits[0].id, period: hits[0].period, filter: 'saved', favorites: [hits[0].id] }), hits.slice(0, 1));
    assert.deepEqual(selectHistory(archive, { ...options, filter: 'birth' }), []);
    assert.deepEqual(selectHistory(archive, { ...options, birth: null }), []);
    assert.equal(moonCycleDistance(359, 1), 2);
  });
  test('UTC offsets cross civil dates without applying host timezone', () => {
    assert.equal(resolveObservation('2000-01-01', '00:30', shanghai, offset(480), birth).utc, '1999-12-31T16:30:00.000Z');
    assert.equal(resolveObservation('2000-12-31', '23:30', shanghai, offset(-300), birth).utc, '2001-01-01T04:30:00.000Z');
  });
  test('Legacy longitude input preserves four-digit early years across day and year boundaries', () => {
    for (const [local, longitude, utc] of [
      ['0001-01-02T00:15', 120, '0001-01-01T16:15:00.000Z'],
      ['0053-08-23T00:30', 121.5, '0053-08-22T16:30:00.000Z'],
      ['0099-12-31T20:00', -75, '0100-01-01T01:00:00.000Z'],
      ['0100-01-01T00:15', 120, '0099-12-31T16:15:00.000Z'],
      ['1900-01-01T00:15', 120, '1899-12-31T16:15:00.000Z'],
      ['0053-08-23T00:45:18.250+05:30', -75, '0053-08-22T19:15:18.250Z'],
      ['0053-08-23T00:45:18.250Z', 121.5, '0053-08-23T00:45:18.250Z'],
    ]) assert.equal(toUTCFromLocal(local, longitude).toISOString(), utc, local);
  });
  test('Local mean solar time uses continuous longitude and preserves seconds', () => {
    const value = resolveObservation('1037-01-14', '20:00', shanghai, { kind: 'local-mean-solar' }, birth);
    assert.equal(value.utc, '1037-01-14T11:54:06.000Z');
    assert.equal(readObservation(value).utc, value.utc);
  });
  test('Early years, leap years and invalid civil/clock inputs are handled explicitly', () => {
    assert.equal(resolveObservation('0007-01-01', '12:00', shanghai, offset(0), birth).utc, '0007-01-01T12:00:00.000Z');
    assert.equal(resolveObservation('2000-02-29', '12:00', shanghai, offset(0), birth).civilDate, '2000-02-29');
    for (const date of ['1900-02-29', '2025-02-29', '2026-04-31', '0000-01-01'])
      assert.throws(() => resolveObservation(date, '12:00', shanghai, offset(0), birth));
    for (const clock of ['', '24:00', '12:60', '00:00:60']) assert.throws(() => resolveObservation('2026-01-01', clock, shanghai, offset(0), birth));
    assert.throws(() => resolveObservation('0001-01-01', '00:00', shanghai, offset(840), birth));
    assert.throws(() => resolveObservation('2000-01-01', '12:00', { ...shanghai, latitude: 91 }, offset(0), birth));
  });
  test('History requires clock, date acknowledgement and explicit observer selection', () => {
    const record = records.find(row => row.originalId === 'B03-01');
    const choices = { clock: '20:00', observer: record.place.observer, timeBasis: offset(480), dateAcknowledged: true, placeConfirmed: true };
    const value = historyObservation(record, choices);
    assert.equal(value.source.recordId, record.id);
    assert.ok(value.assumptions.some(item => item.includes('条件性')));
    assert.throws(() => historyObservation(record, { ...choices, clock: '' }));
    assert.throws(() => historyObservation(record, { ...choices, dateAcknowledged: false }));
    assert.throws(() => historyObservation(record, { ...choices, placeConfirmed: false }));
    assert.throws(() => historyObservation(record, { ...choices, observer: null }));
  });
  test('Absolute instants pass unchanged through Earth, Moon-compatible adapter and sky', () => {
    for (const value of ['1037-01-14T11:54:06.000Z', '0099-12-31T23:00:00Z', '2000-01-01T00:30:15+08:00']) {
      const instant = parseAbsoluteInstant(value);
      assert.equal(toUTCFromLocal(value, 121.5).getTime(), instant.getTime());
      assert.equal(toUTCFromLocal(value, -75).getTime(), instant.getTime());
      const earth = getEarthState(value, shanghai.latitude, shanghai.longitude);
      const direct = computeEphemeris(instant, shanghai.latitude, shanghai.longitude);
      const frame = createSkyFrame(catalog, instant, shanghai);
      assert.equal(frame.date.getTime(), instant.getTime());
      assert.equal(earth.illumination, direct.illumination);
      assert.ok(Number.isFinite(frame.sunAlt));
    }
    assert.throws(() => parseAbsoluteInstant('1900-02-29T00:00:00Z'));
    assert.throws(() => parseAbsoluteInstant('2000-01-01T00:00+14:01'));
  });
  test('Birthday matching follows local date; nearby season wraps the year and keeps leap day distinct', () => {
    const personal = resolveObservation('2000-01-14', '00:05', shanghai, offset(480), birth);
    const matches = selectHistory(records, { filter: 'birthday', birth: personal });
    assert.ok(matches.some(row => row.originalId === 'H002'));
    assert.ok(matches.every(row => row.date.iso.endsWith('-01-14')));
    assert.equal(monthDayDistance('2000-12-31', '2000-01-01'), 1);
    assert.equal(monthDayDistance('2000-02-28', '2000-02-29'), 1);
    assert.equal(selectHistory(records, { filter: 'birthday', birth: null }).length, 0);
    assert.match(relationLabel(matches[0], personal), /换算公历/);
    assert.ok(selectHistory(records, { query: '苏轼', filter: 'birth' }).length === 1);
  });
  test('Seasonal sun keeps fixed azimuth and correct early-year day numbers', () => {
    let yaw;
    for (const year of ['0007', '2007']) for (const [day, expected] of [['06-21', 23.44], ['12-21', -23.44]]) {
      const direction = seasonalSunDirWorldYUp(new Date(`${year}-${day}T12:00:00Z`), 0, 23.44, 0, 270);
      const altitude = Math.asin(direction.y) * 180 / Math.PI;
      const azimuth = Math.atan2(direction.z, direction.x);
      assert.ok(Math.abs(altitude - expected) < .1);
      if (yaw !== undefined) assert.ok(Math.abs(azimuth - yaw) < 1e-12);
      yaw = azimuth;
    }
    assert.deepEqual(seasonalSunDirWorldYUp(new Date('0007-06-21T12:00:00Z'), 121, 23.44, 0, 180),
      seasonalSunDirWorldYUp(new Date('2007-06-21T12:00:00Z'), 121, 23.44, 0, 180));
    assert.equal(calculateMoonPhase(new Date('0007-06-21T12:00:00Z'), 0, 0).moonRotation,
      calculateMoonPhase(new Date('2007-06-21T12:00:00Z'), 0, 0).moonRotation);
  });
  test('Catalog filters keep counts, era, favorites and an uncollected today honest', () => {
    assert.equal(selectHistory(records, { filter: 'birth' }).length, 90);
    assert.equal(selectHistory(records, { filter: 'event' }).length, 60);
    assert.equal(selectHistory(records, { period: '宋代' }).length, 7);
    assert.equal(selectHistory(records, { filter: 'today', today: '2000-02-29' }).length, 0);
    assert.equal(selectHistory(records, { query: '不存在的记录' }).length, 0);
    assert.deepEqual(selectHistory(records, { filter: 'saved', favorites: ['dsh:H002'] }).map(row => row.name), ['苏轼']);
  });
  test('Searching by source, era, region and full-width ID finds the actual records', () => {
    const [su] = selectHistory(records, { query: '宋代 年谱简编' });
    assert.equal(su.id, 'dsh:H002');
    assert.equal(matchedHistorySource(su, '宋代 年谱简编').title, '苏轼年谱简编');
    assert.equal(matchedHistorySource(su, '宋代 苏轼'), undefined);
    assert.deepEqual(selectHistory(records, { query: 'Ｈ０３３' }).map(row => row.id), ['dsh:H033']);
    assert.ok(selectHistory(records, { query: '海外 Neptune Fact Sheet' }).some(row => row.id === 'dsh:H055'));
    assert.deepEqual(selectHistory(records, { query: '年谱简编', period: WORLD_PERIOD }), []);
  });
  test('Discovery exposes ready events and the supported early and world records', () => {
    const ready = selectHistory(records, { filter: 'ready' });
    assert.equal(ready.length, 45);
    assert.ok(ready.every(row => row.kind === 'event' && row.place.observer));
    const early = selectHistory(records, { period: EARLY_PERIODS });
    assert.equal(early.length, 18);
    assert.ok(['dsh:H031','dsh:H032','dsh:H033','dsh:H013','dsh:H037'].every(id => early.some(row => row.id === id)));
    const world = selectHistory(records, { period: WORLD_PERIOD });
    assert.equal(world.length, 11);
    assert.ok(world.every(row => row.region === 'world'));
    assert.deepEqual(historyViewingNeeds(records.find(row => row.id === 'dsh:H013')), { place: true, clock: true });
    assert.deepEqual(historyViewingNeeds(records.find(row => row.id === 'dsh:H040')), { place: true, clock: false });
  });
  test('Culture choice preserves observation; history return restores personal baseline', () => {
    const store = createJourneyStore({ now: new Date('2000-01-01T00:00Z') });
    const personal = resolveObservation('1993-08-01', '11:00', shanghai, offset(480), birth);
    store.setBirth(personal);
    store.setCulture('chenzhuo');
    assert.deepEqual(store.getSnapshot().current, personal);
    const record = records[0];
    store.enterHistory(historyObservation(record, { clock: '20:00', observer: record.place.observer,
      timeBasis: { kind: 'local-mean-solar' }, dateAcknowledged: true, placeConfirmed: true }));
    assert.equal(store.getSnapshot().birth.utc, personal.utc);
    store.returnToPersonal();
    assert.deepEqual(store.getSnapshot().current, personal);
    assert.equal(store.getSnapshot().culture, 'chenzhuo');
  });
  test('Browsing history before entering a birth preserves the prior example', () => {
    const store = createJourneyStore({ now: new Date('2000-01-01T00:00Z') }), original = store.getSnapshot().current;
    const record = records[0];
    const value = historyObservation(record, { clock: '20:00', observer: shanghai,
      timeBasis: offset(480), dateAcknowledged: true, placeConfirmed: true });
    store.enterHistory(value); store.enterHistory(value); store.returnToPersonal();
    assert.deepEqual(store.getSnapshot().current, original);
    assert.equal(store.getSnapshot().birth, null);
  });
  test('Session persistence, favorites and rejected storage retain a usable state', () => {
    const values = new Map(), storage = { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value) };
    const store = createJourneyStore({ session: storage, preferences: storage });
    store.setBirth(resolveObservation('2000-01-01', '12:00', shanghai, offset(480), birth));
    store.toggleFavorite('dsh:H002'); store.setCulture('yuan');
    const restored = createJourneyStore({ session: storage, preferences: storage });
    assert.equal(restored.getSnapshot().culture, 'yuan');
    assert.deepEqual(restored.getSnapshot().favorites, ['dsh:H002']);
    assert.equal(restored.getSnapshot().birth.utc, store.getSnapshot().birth.utc);
    const failed = createJourneyStore({ preferences: { getItem: () => '{bad', setItem: () => { throw new Error('denied'); } } });
    failed.toggleFavorite('dsh:H002'); assert.ok(failed.getSnapshot().storageWarning);
    assert.deepEqual(failed.getSnapshot().favorites, ['dsh:H002']);
    assert.equal(readObservation({ ...exampleObservation(), utc: 'invalid' }), null);
  });
  console.log(JSON.stringify({ passed: results.length, checks: results }));
} finally { await server.close(); }
