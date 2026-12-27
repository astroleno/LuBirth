// Synthetic birthdays only. All stars in a trail are positions of the same
// Hipparcos entry, checked independently against the per-observation sky.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
try {
  const load = name => server.ssrLoadModule('/src/history/' + name + '.ts');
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
  assert.deepEqual(route.nights.map(n => n.record.originalId), ['H033','H054','H023','H024','H001']);
  assert.equal(starTrail(rigel, rigel, 0), undefined);
  const edited = { ...route.nights[0].observation, clock: '21:01', utc: new Date(Date.parse(route.nights[0].observation.utc) + 60000).toISOString() };
  assert.equal(starTrail(rigel, edited, 24436).nights[0].observation, edited);
  const summer = birth('1998-07-01','22:00');
  const [invitation] = birthStories(summer);
  const swan = starTrail(summer, summer, invitation.link.hip);
  assert.equal(swan.star.name, '天津四');
  assert.equal(swan.nights[0].record.id, invitation.record.id);
  const recent = swan.nights.filter(n => n.record.id.startsWith('curated:')).map(n => n.record.originalId);
  assert.deepEqual(recent, ['shizhong-boat','tycho-star','walden','mitchell-comet','luxun-moon','hubble-plate']);
  const dawn = dated.find(n => n.record.originalId === 'matariki-dawn').observation;
  const kiwi = { ...dawn, source: { kind: 'birth', label: '模拟' } };
  const canopus = nightStars(kiwi).find(s => s.name === '老人星');
  assert.equal(count(canopus.hip), 1);
  assert.equal(starTrail(kiwi, kiwi, canopus.hip), undefined);
  console.log('PASS', stats, { recent });
} finally { await server.close(); }
