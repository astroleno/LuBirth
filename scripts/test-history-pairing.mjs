// Synthetic coverage, not a production audience metric. Compare an invitation
// with an exhaustive scan of event projections, independent of search ranking.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({
  configFile: false, optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error',
});
try {
  const load = name => server.ssrLoadModule('/src/history/' + name + '.ts');
  const { historyCatalog } = await load('historyCatalog');
  const { storyMatches } = await load('moonPairing');
  const { resolveObservation } = await load('observation');
  const { momentMoon } = await load('moonComparison');
  const { historyMoonPhase } = await load('historyMoonPhase');
  const events = historyCatalog.records.filter(record => record.kind === 'event' && record.place.observer
    && historyMoonPhase(record).horizon);
  const place = { name: '上海', latitude: 31.2304, longitude: 121.4737, precision: 'user-selected', note: '测试地点' };
  const counts = { events: events.length, samples: 0, eligible: 0, nearest: 0, sharedPossible: 0, sharedFirst: 0 };
  for (let day = 0; day < 365; day++) {
    const date = new Date(Date.UTC(1998, 0, day + 1)).toISOString().slice(0, 10);
    for (const clock of ['19:30', '22:00', '01:00']) {
      counts.samples++;
      const birth = resolveObservation(date, clock, place, { kind: 'offset', offsetMinutes: 480 },
        { kind: 'birth', label: '测试出生时刻' });
      const moon = momentMoon(birth);
      const distance = record => Math.abs(historyMoonPhase(record).cycleAngleDeg - moon.cycleAngleDeg);
      const sameNight = record => historyMoonPhase(record).horizon.moonUpAtNight;
      const eligible = events.filter(r => (historyMoonPhase(r).cycleAngleDeg < 180) === (moon.cycleAngleDeg < 180)
        && distance(r) <= 30);
      const picked = storyMatches(historyCatalog.records, birth);
      assert.ok(picked.length <= 3 && picked.length === new Set(picked).size);
      assert.ok(picked.every(r => eligible.includes(r)), 'ineligible event for ' + birth.utc);
      if (!eligible.length) continue;
      counts.eligible++;
      const nearest = Math.min(...eligible.map(distance));
      if (picked.some(r => distance(r) === nearest)) counts.nearest++;
      if (moon.horizon.moonUpAtNight && eligible.some(sameNight)) {
        counts.sharedPossible++;
        if (picked.length && sameNight(picked[0])) counts.sharedFirst++;
      }
    }
  }
  console.log(counts);
  assert.equal(counts.samples, 1095);
  assert.ok(counts.eligible && counts.sharedPossible);
  assert.equal(counts.nearest, counts.eligible);
  assert.equal(counts.sharedFirst, counts.sharedPossible);
} finally {
  await server.close();
}
