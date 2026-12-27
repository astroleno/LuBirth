// Check the actual catalog, original texts and time labels. The exhaustive
// reference search below is deliberately offline and never runs on a phone.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { SearchMoonPhase } from 'astronomy-engine';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
try {
  const load = name => server.ssrLoadModule('/src/history/' + name + '.ts');
  const { birthStories } = await load('birthStories');
  const { historyScenes } = await load('historyScenes');
  const { historyReadings } = await load('historyReadings');
  const { historyCatalog: { records } } = await load('historyCatalog');
  const { historyMoonPhase, defaultPhaseObservation, moonCycleDistance } = await load('historyMoonPhase');
  const { momentMoon } = await load('moonComparison');
  const { fullMoonsBetween, moonInterval } = await load('moonInterval');
  const { resolveObservation } = await load('observation');
  const passages = new Map();
  const originalText = text => text.replace(/\s/g, '');
  const stories = Object.entries(historyScenes);
  assert.equal(stories.length, 19);
  for (const [id, scene] of stories) {
    const record = records.find(r => r.id === id);
    assert.equal(record.kind, 'event');
    const file = record.provenance.file;
    if (!passages.has(file)) passages.set(file, JSON.parse(await readFile('reference/history/snapshot/' + file)));
    const snapshot = passages.get(file).find(item => item.id === record.originalId);
    const index = scene.source ?? 0;
    const source = snapshot.sources?.[index] ?? snapshot.evidence[index];
    const url = record.sources[index].url;
    if (source.url) assert.equal(url, source.url);
    else assert.equal(createHash('sha256').update(url).digest('hex').slice(0, 20), source.source_id);
    const text = originalText((source.quote ?? source.quotes).join(''));
    for (const excerpt of [scene.arrival, historyReadings[id]?.quote, ...Array.from(scene.line.matchAll(/「(.*?)」/g), m => m[1])])
      if (excerpt) assert.ok(text.includes(originalText(excerpt)), id + ' excerpt');
    const demo = defaultPhaseObservation(record);
    assert.ok(demo?.observer && demo.source.recordHash === record.provenance.recordHash);
    if (record.time.precision === 'date-only') assert.equal(demo.timeSelection.origin, 'event-default-20');
  }

  const place = { name: '上海', latitude: 31.2304, longitude: 121.4737, precision: 'user-selected', note: '模拟' };
  const birth = (date, clock) => resolveObservation(date, clock, place,
    { kind: 'offset', offsetMinutes: 480 }, { kind: 'birth', label: '模拟出生时刻' });
  const events = records.filter(r => r.kind === 'event' && r.place.observer);
  let samples = 0, nights = 0;
  const seen = new Set(), first = new Set();
  for (let d = 0; d < 365; d++) {
    for (const hour of ['01:00', '12:00', '19:30', '22:00']) {
      const sample = birth(new Date(Date.UTC(1998, 0, 1 + d)).toISOString().slice(0, 10), hour);
      const list = birthStories(sample), moon = momentMoon(sample);
      const close = phase => (phase.cycleAngleDeg < 180) === (moon.cycleAngleDeg < 180)
        && moonCycleDistance(phase.cycleAngleDeg, moon.cycleAngleDeg) <= 30;
      assert.ok(list.length);
      first.add(list[0].record.id);
      for (const item of list) {
        assert.ok(close(momentMoon(item.observation)));
        seen.add(item.record.id);
      }
      if (moon.horizon.moonUpAtNight && events.some(r => {
        const phase = historyMoonPhase(r);
        return close(phase) && phase.horizon?.moonUpAtNight;
      })) {
        assert.ok(momentMoon(list[0].observation).horizon.moonUpAtNight);
        nights++;
      }
      samples++;
    }
  }
  assert.equal(seen.size, stories.length);
  console.log('PASS invitations', { samples, nights, reached: seen.size, featured: first.size });

  const personal = birth('1998-10-05', '19:30');
  const [firstStory] = birthStories(personal);
  assert.equal(firstStory.record.id, 'dsh:H033');
  const historic = firstStory.observation;
  let cursor = new Date(historic.utc), fulls = 0;
  while (cursor < new Date(personal.utc)) {
    const next = SearchMoonPhase(180, cursor, 32).date;
    if (next > new Date(personal.utc)) break;
    fulls++;
    cursor = new Date(+next + 86400000);
  }
  assert.equal(fulls, 11315);
  assert.equal(fullMoonsBetween(personal, historic), fulls);
  assert.equal(fullMoonsBetween(historic, personal), fulls);
  assert.equal(fullMoonsBetween(personal, personal), 0);
  assert.match(moonInterval(birth('1000-04-17', '10:00'), historic), /从你出生到那时/);
  for (const angle of [0, 180]) {
    const instant = SearchMoonPhase(angle, new Date('2026-04-01T00:00Z'), 32).date;
    const offset = minutes => ({ ...personal, utc: new Date(+instant + minutes * 60000).toISOString() });
    assert.equal(fullMoonsBetween(offset(-1), offset(1)), Number(angle === 180));
    assert.equal(fullMoonsBetween(offset(1), offset(2)), 0);
  }
  console.log('PASS all original quotes and sources, new/full boundaries and sequential full Moon count', fulls);
} finally { await server.close(); }
