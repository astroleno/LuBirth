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
  const { defaultPhaseObservation, moonCycleDistance } = await load('historyMoonPhase');
  const { momentMoon, momentSky } = await load('moonComparison');
  const { fullMoonsBetween, moonInterval } = await load('moonInterval');
  const { resolveObservation } = await load('observation');
  const passages = new Map();
  const originalText = text => text.replace(/\s/g, '');
  const stories = Object.entries(historyScenes);
  assert.equal(stories.length, 44);
  for (const [id, scene] of stories) {
    const record = records.find(r => r.id === id);
    assert.ok(record.kind === 'event' || record.kind === 'birth' && record.time.precision === 'window');
    if (scene.retellingUrl) assert.equal(new URL(scene.retellingUrl).protocol, 'https:');
    const demo = defaultPhaseObservation(record);
    assert.ok(demo?.observer && demo.source.recordHash === record.provenance.recordHash);
    if (record.time.precision === 'date-only') assert.equal(demo.timeSelection.origin, 'event-default-20');
    if (id.startsWith('curated:')) {
      assert.equal(record.provenance.dataset, 'curated-events-v1');
      assert.ok(record.sources[scene.source ?? 0].url.startsWith('https://'));
      assert.equal(historyReadings[id], undefined);
      continue;
    }
    const file = record.provenance.file;
    if (!passages.has(file)) passages.set(file, JSON.parse(await readFile('reference/history/snapshot/' + file)));
    const snapshot = passages.get(file).find(item => item.id === record.originalId);
    const index = scene.source ?? 0;
    const source = snapshot.sources?.[index] ?? snapshot.evidence[index];
    const url = record.sources[index].url;
    if (source.url) assert.equal(url, source.url);
    else assert.equal(createHash('sha256').update(url).digest('hex').slice(0, 20), source.source_id);
    const text = originalText((source.quote ?? source.quotes).join(''));
    for (const excerpt of [historyReadings[id] && scene.arrival, historyReadings[id]?.quote, ...Array.from(scene.line.matchAll(/「(.*?)」/g), m => m[1])])
      if (excerpt) assert.ok(text.includes(originalText(excerpt)), id + ' excerpt');

  }

  const place = { name: '上海', latitude: 31.2304, longitude: 121.4737, precision: 'user-selected', note: '模拟' };
  const birth = (date, clock) => resolveObservation(date, clock, place,
    { kind: 'offset', offsetMinutes: 480 }, { kind: 'birth', label: '模拟出生时刻' });
  const { sharedGuide, skyLinks } = await load('skyConnections');
  const catalog = JSON.parse(await readFile('src/spikes/sky/data/catalog.json'));
  const guides = JSON.parse(await readFile('src/history/guideStars.json'));
  for (const [, row] of guides) assert.deepEqual(row, catalog.stars.find(s => s[1] === row[1]));
  const { apparentHorizonDisk } = await server.ssrLoadModule('/src/astro/apparentHorizon.ts');
  const demos = records.filter(r => historyScenes[r.id]).map(defaultPhaseObservation);
  let samples = 0, beyondPhase = 0, firstBeyond = 0;
  const seen = new Set(), first = new Set(), kinds = new Set();
  for (let d = 0; d < 365; d++) {
    for (const hour of ['01:00', '04:00', '05:05', '12:00', '17:10', '19:30', '22:00']) {
      const sample = birth(new Date(Date.UTC(1998, 0, 1 + d)).toISOString().slice(0, 10), hour);
      const list = birthStories(sample), moon = momentMoon(sample);
      const close = phase => (phase.cycleAngleDeg < 180) === (moon.cycleAngleDeg < 180)
        && moonCycleDistance(phase.cycleAngleDeg, moon.cycleAngleDeg) <= 30;
      assert.ok(list.length);
      assert.equal(new Set(list.map(m => m.record.id)).size, list.length);
      first.add(list[0].record.id);
      if (!list[0].close) firstBeyond++;
      if (list.some(m => !m.close)) beyondPhase++;
      for (const item of list) {
        const other = momentMoon(item.observation);
        assert.equal(item.close, close(other));
        assert.ok(item.close || item.link);
        seen.add(item.record.id);
        if (!item.link) continue;
        const kind = item.link.kind;
        kinds.add(kind);
        if (kind === 'star') {
          assert.notEqual(item.record.time.precision, 'date-only');
          const guide = sharedGuide(sample, item.observation);
          assert.ok(guide.birth.hip === guide.other.hip && guide.separation <= 10);
          for (const g of [guide.birth, guide.other]) assert.ok(g.altitudeDeg >= 18);
          for (const m of [sample, item.observation]) assert.ok(momentSky(m).observer.sun.altitudeDeg <= -10);
        }
        if (kind === 'twilight') {
          const a = momentSky(sample).observer.sun, b = momentSky(item.observation).observer.sun;
          for (const sun of [a, b]) assert.equal(apparentHorizonDisk(sun).visibility, 'below');
          assert.ok(a.direction[0] * b.direction[0] > 0 && Math.abs(a.altitudeDeg - b.altitudeDeg) < 3);
        }
        if (kind === 'hour') assert.equal(item.record.kind, 'birth');
        if (kind === 'date') assert.equal(sample.civilDate.slice(5), item.observation.civilDate.slice(5));
        if (kind === 'moon') assert.ok(moon.horizon.moonUpAtNight && other.horizon.moonUpAtNight);
      }
      // None of the original same-phase stories may disappear.
      for (const demo of demos) if (close(momentMoon(demo)))
        assert.ok(list.some(item => item.record.id === demo.source.recordId));
      samples++;
    }
  }
  assert.equal(seen.size, stories.length);
  assert.ok(firstBeyond > 0);
  for (const kind of ['star','hour','twilight','date','moon','season','latitude']) assert.ok(kinds.has(kind), kind);
  const personalNoon = birth('1998-09-12', '12:00');
  assert.ok(!sharedGuide(personalNoon, personalNoon));
  assert.ok(skyLinks(personalNoon, personalNoon).some(link => link.kind === 'sun'));
  console.log('PASS invitations', { samples, beyondPhase, firstBeyond, reached: seen.size, featured: first.size, kinds: [...kinds] });

  const personal = birth('1998-10-05', '19:30');
  assert.equal(birthStories(personal)[0].record.id, 'curated:hubble-plate');
  const [firstStory] = birthStories(birth('1998-10-04', '19:30'));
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
