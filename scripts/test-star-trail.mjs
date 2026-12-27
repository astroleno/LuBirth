// Synthetic birthdays only. All stars in a trail are positions of the same
// Hipparcos entry, checked independently against the per-observation sky.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
try {
  const load = name => server.ssrLoadModule('/src/history/' + name + '.ts');
  const { matchingHeight } = await load('starEcho');
  const { sharedReading } = await load('nightThreads');
  const { starTrail } = await load('starTrail');
  const { nightStars } = await load('skyConnections');
  const { resolveObservation } = await load('observation');
  const { storyMoments, birthStories } = await load('birthStories');
  const birth = (date, clock) => resolveObservation(date, clock,
    { name: '上海', latitude: 31.2304, longitude: 121.4737, precision: 'user-selected', note: '模拟' },
    { kind: 'offset', offsetMinutes: 480 }, { kind: 'birth', label: '模拟出生时刻' });
  const stats = { samples: 0, stars: 0, routes: 0, longest: 0 };
  const has = (o, hip) => nightStars(o).some(s => s.hip === hip);
  const dated = storyMoments.filter(n => n.record.time.precision !== 'date-only');
  const count = hip => dated.filter(n => has(n.observation, hip)).length;
  for (let d = 0; d < 365; d++) {
    for (const hour of ['01:00','04:00','05:05','12:00','17:10','19:30','22:00']) {
      const sample = birth(new Date(Date.UTC(1998, 0, d + 1)).toISOString().slice(0, 10), hour);
      stats.samples++;
      const stars = nightStars(sample);
      if (stars.length) stats.stars++;
      const route = starTrail(sample, sample);
      assert.equal(!!route, stars.some(s => count(s.hip) >= 2));
      if (!route) continue;
      stats.routes++;
      const { star, nights } = route;
      assert.ok(has(sample, star.hip));
      assert.ok(nights.length >= 2);
      assert.equal(nights.length, count(star.hip));
      assert.equal(new Set(nights.map(n => n.record.id)).size, nights.length);
      assert.equal(route.bridges.length, nights.length - 1);
      route.bridges.forEach((line, i) => {
        assert.ok(line.trim());
        const link = sharedReading(nights[i], nights[i + 1]);
        if (link) assert.equal(line, link);
      });
      stats.longest = Math.max(stats.longest, nights.length);
      for (const n of nights) {
        assert.notEqual(n.record.time.precision, 'date-only');
        assert.ok(has(n.observation, star.hip), n.record.id);
        assert.ok(n.record.sources[n.scene.source ?? 0].url.startsWith('https://'));
      }
    }
  }
  const january = birth('1998-01-05', '21:00');
  for (const m of birthStories(january)) {
    if (m.record.time.precision === 'date-only') assert.notEqual(m.link?.kind, 'star');
  }
  const rigel = birth('1998-01-01', '19:30');
  const route = starTrail(rigel, rigel);
  assert.equal(route.star.hip, 24436);
  assert.deepEqual(route.nights.map(n => n.record.originalId), ['H033','H054','dorothy-lake','luxun-roof','brassey-hilo','H023','H024','H001','moon-goodnight']);
  assert.equal(starTrail(rigel, rigel, 0), undefined);
  const edited = { ...route.nights[0].observation, clock: '21:01', utc: new Date(Date.parse(route.nights[0].observation.utc) + 60000).toISOString() };
  assert.equal(starTrail(rigel, edited, 24436).nights[0].observation, edited);
  const away = { ...edited, observer: { ...edited.observer, latitude: edited.observer.latitude + 0.1 } };
  const custom = starTrail(rigel, away, 24436);
  assert.equal(custom.nights[0].observation, away);
  assert.match(custom.echo(custom.nights[0]).memory, /自选地点/);
  const summer = birth('1998-07-01','22:00');
  const [invitation] = birthStories(summer);
  const swan = starTrail(summer, summer, invitation.link.hip);
  assert.equal(swan.star.name, '天津四');
  assert.equal(swan.nights[0].record.id, invitation.record.id);
  const recent = swan.nights.filter(n => n.record.id.startsWith('curated:')).map(n => n.record.originalId);
  assert.deepEqual(recent, ['shizhong-boat','mitchell-comet','caroline-comet','mizhou-moon',
    'shen-qixi','zhang-feast','luxun-moon','luyou-lamp','walden','brassey-hilo','hubble-plate','tycho-star',
    'bingxin-letter','moon-goodnight']);
  const dawn = dated.find(n => n.record.originalId === 'matariki-dawn').observation;
  const kiwi = resolveObservation(dawn.civilDate, dawn.clock, dawn.observer, dawn.timeBasis, { kind: 'birth', label: '模拟' });
  const canopus = nightStars(kiwi).find(s => s.name === '老人星');
  assert.equal(count(canopus.hip), 2);
  const south = starTrail(kiwi, kiwi, canopus.hip);
  assert.deepEqual(south.nights.map(n => n.record.originalId), ['matariki-dawn', 'duhalde-coffee']);
  assert.match(south.bridges[0], /咖啡.*地炉/);
  for (const trail of [swan, route, south]) {
    for (let i = 1; i < trail.nights.length; i++) {
      assert.equal(trail.bridges[i - 1], sharedReading(trail.nights[i], trail.nights[i - 1]));
    }
  }
  // Check the second horizon against direct catalogue positions at the
  // original UTC, even where daylight hides the star or it lies below ground.
  const { createCelestialState, createObserverState } = await server.ssrLoadModule('/src/astro/celestialState.ts');
  const { applyFrame, horizonCoordinates } = await server.ssrLoadModule('/src/astro/referenceFrames.ts');
  const { starDirection } = await server.ssrLoadModule('/src/spikes/sky/skyModel.ts');
  const guides = (await server.ssrLoadModule('/src/history/guideStars.json')).default;
  const { observationSky, shareObservationSky } = await server.ssrLoadModule('/src/astro/observationSky.ts');
  for (const [trail, start] of [[swan, summer], [route, rigel], [south, kiwi], [custom, rigel]]) {
    const state = createCelestialState(start.utc);
    const [, row] = guides.find(([, item]) => item[1] === trail.star.hip);
    const direction = starDirection(row, state.years, true);
    for (const n of trail.nights) {
      const observer = createObserverState(state, n.observation.observer);
      const expected = horizonCoordinates(applyFrame(observer.eqjToSky, direction));
      const { home } = trail.echo(n);
      assert.ok(Math.abs(expected.altitudeDeg - home.altitude) < 1e-8, n.record.id);
      assert.equal(home.sun, observer.sun.altitudeDeg);
      assert.ok(home.image && home.line);
    }
  }
  const noon = route.echo(route.nights[1]).home;
  assert.ok(noon.altitude < 0 && noon.sun > 1);
  assert.match(noon.line, /白昼.*地平线下/);
  assert.equal(custom.echo(custom.nights[0]).home.place, '所选地点');
  assert.equal(Math.round(swan.echo(swan.nights[4]).home.altitude), 42);
  assert.equal(Math.round(swan.star.altitudeDeg), 42);
  const same = south.echo(south.nights[0]).home;
  assert.ok(same.sameSite);
  assert.match(same.line, /还是这片天空/);
  const fixed = swan.nights[0].observation;
  const sky = observationSky(fixed);
  for (const change of ['none', 'utc', 'latitude', 'longitude']) {
    const copy = structuredClone(fixed);
    if (change === 'utc') copy.utc = summer.utc;
    else if (change !== 'none') copy.observer[change] += 0.01;
    shareObservationSky(fixed, copy);
    assert.equal(observationSky(copy) === sky, change === 'none', change);
  }
  assert.equal(swan.nights.length, 20);
  const { readMark, sameMoment } = await load('nightMemory');
  const { nightLetter } = await load('nightLetter');
  const { verseLines } = await server.ssrLoadModule('/src/keepsake/compose.ts');
  const measure = { measureText: s => ({ width: [...s].length }) };
  for (const [trail, start] of [[swan, summer], [route, rigel], [south, kiwi]]) {
    const ids = trail.nights.map(n => n.record.id);
    for (const night of trail.nights) {
      const value = {birth:start, moment:night.observation, hip:trail.star.hip, firstId:ids[0]};
      const mark = readMark(JSON.stringify(value));
      assert.ok(mark && sameMoment(mark.birth, start), trail.star.name + night.record.id);
      const restored = starTrail(start, mark.moment, mark.hip, mark.firstId);
      assert.deepEqual(restored.nights.map(n => n.record.id), ids);
      assert.deepEqual(restored.bridges, trail.bridges);
      const letter = nightLetter(mark);
      assert.ok(letter && letter.person && letter.detail && letter.star === trail.star.name);
      assert.ok(!JSON.stringify(letter).includes(start.clock.slice(0,5)));
      assert.match(verseLines(measure, letter.sky, 17).at(-1), /[0-9]+°。$/);
      const invalid = {...mark.moment,source:{...mark.moment.source,recordHash:'changed'}};
      assert.equal(nightLetter({...mark,moment:invalid}), undefined);
      assert.equal(nightLetter({...mark,hip:999999}), undefined);
    }
  }
  const reset = {birth:summer, moment:swan.nights[0].observation, hip:swan.star.hip};
  for (const value of [null, '', '{', 'null', '0', JSON.stringify({...reset,hip:-1}),
    JSON.stringify({...reset,birth:reset.moment}), JSON.stringify({...reset,moment:summer}),
    JSON.stringify({...reset,birth:{...summer,utc:rigel.utc}})]) assert.equal(readMark(value), undefined);
  assert.ok(!sameMoment(rigel,summer));
  assert.ok(!sameMoment(summer,{...summer,observer:{...summer.observer,latitude:0}}));
  assert.equal(starTrail(rigel, away, route.star.hip, 'dsh:H054').nights[0].observation, away);
  const boat = swan.nights[0], first = swan.echo(boat);
  assert.equal(first, swan.echo(boat));
  assert.equal(first.meeting.minutes, 37);
  assert.equal(first.meeting.clock, '22:37');
  assert.equal(first.meeting.utc, '1998-07-01T14:37:00.000Z');
  const target = nightStars(boat.observation).find(g => g.hip === swan.star.hip);
  assert.ok(Math.abs(first.meeting.altitude - target.altitudeDeg) < .15);
  assert.equal(summer.utc, '1998-07-01T14:00:00.000Z');
  assert.equal(matchingHeight(summer, swan.star, route.star), undefined);
  assert.equal(matchingHeight(summer, swan.star, { ...target, direction: [0, -1, 0] }), undefined);
  assert.equal(matchingHeight({ ...summer, timeBasis: { kind: 'iana', timeZone: 'Example/Missing', offsetSeconds: 28800 } },
    swan.star, target), undefined);
  // Fixed offset, midnight crossing, and New York's spring clock change
  // (01:30 EST plus 60 minutes is 03:30 EDT). Verify via a second actual sky.
  function roundtrip(start, end, delta, clock) {
    for (const guide of nightStars(start)) {
      const other = nightStars(end).find(g => g.hip === guide.hip);
      const near = other && matchingHeight(start, guide, other);
      if (near?.minutes !== delta) continue;
      assert.equal(near.utc, end.utc);
      assert.equal(near.clock, clock);
      return;
    }
    assert.fail('No matching guide ' + start.utc);
  }
  const before = birth('1998-07-01', '23:45'), after = birth('1998-07-02', '00:15');
  roundtrip(before, after, 30, '次日00:15');
  roundtrip(after, before, -30, '前一日23:45');
  const ny = (time, hours) => resolveObservation('2024-03-10', time,
    { name: '纽约', latitude: 40.71, longitude: -74, precision: 'user-selected', note: '模拟' },
    { kind: 'iana', timeZone: 'America/New_York', offsetSeconds: hours * 3600 },
    { kind: 'birth', label: '模拟' });
  roundtrip(ny('01:30', -5), ny('03:30', -4), 60, '03:30');
  console.log('PASS', stats, { recent });
} finally { await server.close(); }
