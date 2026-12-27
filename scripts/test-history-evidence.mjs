import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const read = async path => JSON.parse(await fs.readFile(path, 'utf8'));
const sha = async path => createHash('sha256').update(await fs.readFile(path)).digest('hex');
const data = 'src/history/data/';
const [raw, supplements, overlay, manifest, calendars] = await Promise.all([
  read(data + 'records.json'), read(data + 'supplemental-events.json'), read(data + 'evidence.json'),
  read(data + 'manifest.json'), read('reference/history/qing-calendar-sample.json'),
]);
assert.equal(await sha(data + 'records.json'), manifest.recordsSha256);
assert.equal(await sha(data + 'supplemental-events.json'), 'ee073064fab261c9ccd3e9a2dfe4b59ee42ef1bb3ec45d8690ed0ea6e133d5b6');
const server = await createServer({
  configFile: false, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, ws: false },
  appType: 'custom', logLevel: 'error',
  plugins: [{
    name: 'history-evidence-static-form',
    enforce: 'pre',
    transform(code, id) {
      if (!/\/src\/history\/(HistoricalObservation|ObservationForm)\.tsx$/.test(id)) return;
      return code.replace('journeyStore.subscribe, journeyStore.getSnapshot)',
        'journeyStore.subscribe, journeyStore.getSnapshot, journeyStore.getSnapshot)').replaceAll('useLayoutEffect(', 'useEffect(');
    },
  }],
});

try {
  const { historyCatalog } = await server.ssrLoadModule('/src/history/historyCatalog.ts');
  const { historicalCalendarText } = await server.ssrLoadModule('/src/history/historyModel.ts');
  const { selectHistory, historyViewingNeeds, matchedHistorySource } = await server.ssrLoadModule('/src/history/historyRelations.ts');
  const { historyObservation, readObservation } = await server.ssrLoadModule('/src/history/observation.ts');
  const { resolveHistoryChoices } = await server.ssrLoadModule('/src/history/historyObservationPolicy.ts');
  const { createHistoricalDraft, createHistoryDraftCache, historicalDraftObserver } = await server.ssrLoadModule('/src/history/observationDraft.ts');
  const { default: HistoryForm } = await server.ssrLoadModule('/src/history/HistoricalObservation.tsx');
  const { ObservationSummary } = await server.ssrLoadModule('/src/history/ObservationForm.tsx');
  const { records } = historyCatalog;
  const byId = new Map(records.map(record => [record.id, record]));
  const find = id => byId.get('dsh:' + id);
  const noop = () => {};
  const markup = record => renderToStaticMarkup(React.createElement(HistoryForm, {
    record, initialDraft: { ...createHistoricalDraft(record), sourceOpen: true },
    onDraftChange: noop, onObserve: noop, onCulture: noop,
  }));

  assert.equal(byId.size, 175);
  let dates = 0;
  for (const original of [...raw, ...supplements]) {
    const current = byId.get(original.id);
    assert.equal(current.date.original, original.date.original, original.id);
    assert.equal(current.date.originalCalendar, original.date.originalCalendar, original.id);
    assert.equal(current.date.iso, original.date.iso, original.id);
    assert.equal(current.date.jdn, original.date.jdn, original.id);
    assert.equal(current.place.original, original.place.original, original.id);
    assert.deepEqual(current.sources, original.sources, original.id);
    if (!overlay.records[original.id]) assert.deepEqual(current, original, original.id);
    else {
      assert.equal(current.provenance.baseRecordHash, original.provenance.recordHash, original.id);
      assert.equal(current.provenance.recordHash, overlay.revisions[original.id].recordHash, original.id);
      assert.notEqual(current.provenance.recordHash, original.provenance.recordHash, original.id);
    }
    const lunar = current.date.evidence?.lunar;
    if (lunar) {
      const monthStart = calendars.regularMonthStarts[lunar.year][lunar.month - 1];
      const iso = new Date(Date.UTC(lunar.year, 0, monthStart + lunar.day - 1)).toISOString().slice(0, 10);
      assert.equal(current.date.iso, iso, original.id);
      assert.ok(current.date.evidence.sources.some(source => source.url === calendars.source), original.id);
      dates++;
    }
  }
  assert.equal(dates, 12);
  const emperor = find('H018');
  assert.equal(emperor.date.iso, '1871-08-12');
  assert.equal(emperor.date.evidence.disputed, true);
  assert.equal(emperor.place.observer, null);
  assert.equal(emperor.time.precision, 'date-only');
  const detail = markup(emperor);
  assert.match(detail.split('<details')[0], /六月廿六日.*8 月 12 日.*六月廿八日.*8 月 14 日.*沿用前者/);
  assert.ok(detail.includes('https://www.dpm.org.cn/court/lineage/226254.html'));
  assert.ok(detail.includes('https://www.dpm.org.cn/court/event/159203.html'));
  assert.equal(raw.filter(record => record.date.status === 'conditional_gregorian_interpretation').length, 85);
  assert.equal(records.filter(record => record.date.status === 'conditional_gregorian_interpretation').length, 79);
  assert.equal(raw.filter(record => !record.place.observer).length, 34);
  assert.equal(records.filter(record => !record.place.observer).length, 25);
  for (const id of ['H006', 'H017', 'H040', 'H054', 'N50-033', 'N50-034', 'N50-048']) {
    const { place } = find(id);
    assert.equal(place.observer.precision, 'historical-site', id);
    assert.equal(place.evidence.coordinateSystem, 'WGS84', id);
    assert.ok(place.evidence.radiusMeters > 0 && place.evidence.sources.length >= 2, id);
  }
  for (const id of ['H026', 'X01-01', 'N50-026', 'N50-035']) assert.equal(find(id).place.observer, null, id);
  const refinedLocations = raw.filter(record => record.place.observer?.precision === 'representative'
    && byId.get(record.id).place.observer?.precision === 'historical-site');
  assert.deepEqual(refinedLocations.map(record => record.id), ['dsh:S15-09', 'dsh:N50-044']);
  const [oldBeijing, oldShanghai] = refinedLocations;
  const beijing = byId.get(oldBeijing.id), shanghai = byId.get(oldShanghai.id);
  for (const [previous, coordinates, radiusMeters, urls] of [
    [oldBeijing, [39.9061804, 116.4283525], 70, [
      'https://www.bjp.org.cn/ggxt/index.shtml',
      'https://web.astronomicalheritage.net/show-entity?identity=000018&idsubentity=001',
      'https://www.openstreetmap.org/node/269693885',
    ]],
    [oldShanghai, [31.240619, 121.48479], 60, [
      'https://mzj.sh.gov.cn/lnb-wsws/20200518/MZ_LNB12_9195.html',
      'https://www.swatch-art-peace-hotel.com/zh-hans/history',
      'https://www.openstreetmap.org/way/177998982',
    ]],
  ]) {
    const current = byId.get(previous.id);
    const { evidence, observer } = current.place;
    assert.deepEqual(current.date, previous.date, current.id);
    assert.deepEqual(current.time, previous.time, current.id);
    assert.deepEqual([evidence.scope, evidence.coordinateSystem, evidence.radiusMeters], ['site', 'WGS84', radiusMeters], current.id);
    assert.deepEqual([observer.latitude, observer.longitude], coordinates, current.id);
    assert.deepEqual(evidence.sources.map(source => source.url), urls, current.id);
    assert.match(markup(current), new RegExp(`WGS84 · 约 ${radiusMeters} 米范围`), current.id);
  }

  function confirm(record, draft = createHistoricalDraft(record)) {
    const timeBasis = draft.basis === 'recorded' || draft.basis === 'offset'
      ? { kind: 'offset', offsetMinutes: draft.offset } : { kind: 'local-mean-solar' };
    return historyObservation(record, { ...draft.clockChoice, timeBasis,
      observer: historicalDraftObserver(record, draft), dateAcknowledged: true, placeConfirmed: true });
  }
  for (const [id, name, latitude, longitude, radiusMeters, clock] of [
    ['H041', '唐长安（今西安）', 34.261004, 108.9423363, 8000, '20:00'],
    ['H055', '柏林林登街旧天文台一带', 52.50337, 13.39302, 300, '21:00'],
  ]) {
    const record = find(id);
    const { observer, evidence } = record.place;
    assert.deepEqual([observer.name, observer.latitude, observer.longitude, observer.precision],
      [name, latitude, longitude, 'representative'], id);
    assert.deepEqual([evidence.scope, evidence.coordinateSystem, evidence.radiusMeters], ['area', 'WGS84', radiusMeters], id);
    assert.equal(evidence.sources.length, 3, id);
    assert.equal(createHistoricalDraft(record).placeOpen, false, id);
    assert.match(markup(record), /代表点.*观看地月合照/s, id);
    assert.equal(confirm(record).clock, clock, id);

    const original = raw.find(row => row.id === record.id);
    const previous = id === 'H055' ? { ...original, time: record.time, provenance: {
      ...original.provenance, recordHash: '9b528db00ed99918b8606aca7aae953c403ea29cb7a640b5fb5d30cd1e73c221',
    } } : original;
    const saved = historyObservation(previous, {
      ...resolveHistoryChoices(previous),
      observer: { name: '此前选的地点', latitude: 22, longitude: 120, precision: 'user-selected' },
      timeBasis: { kind: 'local-mean-solar' }, dateAcknowledged: true, placeConfirmed: true,
    });
    const restored = confirm(record, createHistoricalDraft(record, readObservation(saved)));
    assert.deepEqual(restored.observer, saved.observer, id);
    assert.equal(restored.utc, saved.utc, id);
  }
  const library = find('N50-033'), bath = find('H040'), whiteCity = find('N50-048'), school = find('S15-12');
  assert.equal(confirm(library).utc, '1897-11-01T14:00:00.000Z');
  assert.equal(confirm(library).timeSelection.origin, 'history-recorded-point');
  assert.deepEqual(confirm(library).timeBasis, { kind: 'offset', offsetMinutes: -300 });
  assert.equal(library.time.clockBasis.kind, 'fixed-offset');
  assert.equal(library.time.clockBasis.sources[0].url, 'https://www.govinfo.gov/content/pkg/STATUTE-23/pdf/STATUTE-23-Pg4-2.pdf');
  assert.equal(confirm(bath).utc, '1781-03-13T22:39:28.000Z');
  assert.equal(confirm(bath).timeSelection.origin, 'history-window-midpoint');
  assert.deepEqual([bath.time.start, bath.time.end, bath.time.example], ['22:00', '23:00', '22:30']);
  assert.equal(find('H021').time.dayBoundary, 'unverified');
  for (const [id, clock] of [['H001', '04:00'], ['H021', '00:00'], ['H023', '22:00'], ['H024', '04:00']]) {
    assert.equal(confirm(find(id)).clock, clock);
    assert.equal(confirm(find(id)).timeSelection.origin, 'history-window-midpoint');
    assert.equal(historyViewingNeeds(find(id)).clock, false);
  }
  for (const [id, clock, scope] of [
    ['B04-02', '07:00', 'related'], ['B04-05', '00:00', 'event'], ['B04-06', '06:00', 'event'], ['B04-10', '07:00', 'related'],
    ['H032', '18:00', 'related'], ['H033', '21:00', 'event'], ['H043', '06:00', 'event'], ['H049', '21:00', 'event'],
    ['H054', '21:00', 'event'], ['H055', '21:00', 'event'], ['H056', '18:00', 'event'],
  ]) {
    const record = find(id), { time } = record;
    assert.equal(time.precision, 'window', id);
    assert.equal(time.scope, scope, id);
    assert.equal(time.start, undefined, id);
    assert.equal(time.end, undefined, id);
    assert.equal(time.clockBasis.kind, 'unverified', id);
    const choice = resolveHistoryChoices(record);
    assert.equal(choice.clock, clock, id);
    assert.equal(choice.timeSelection.origin, 'history-window-example', id);
    assert.match(choice.timeSelection.label, scope === 'related' ? /史载相关时段/ : /史载时段/, id);
    assert.throws(() => resolveHistoryChoices(record, { clock: '20:00', useDefault: true }));
  }
  const midnight = find('B04-05');
  assert.equal(confirm(midnight).civilDate, '1860-05-20');
  assert.equal(midnight.time.dayBoundary, 'unverified');
  assert.match(markup(midnight), /午夜开城出走.*以换算日期 00:00 演示/);
  assert.match(markup(find('B04-02')), /史载相关时段.*逼近炮台、诱敌至牛栏岗/);
  assert.match(markup(find('H032')), /史载相关时段.*山上饮宴至日落、暮色渐深.*离家钟点和当时时制待考/);
  const uprising = find('H059');
  assert.equal(uprising.time.scope, 'event');
  assert.equal(uprising.time.clockBasis.kind, 'unverified');
  assert.equal(confirm(uprising).clock, '17:30');
  assert.equal(confirm(uprising).timeSelection.origin, 'history-recorded-point');
  assert.match(markup(uprising), /17:30 当地.*史载钟点.*下午 5 时 30 分开始/);
  assert.equal(confirm(school).clock, '07:00');
  assert.equal(confirm(school).timeSelection.origin, 'history-related-point');
  assert.equal(confirm(whiteCity).utc, '1908-07-13T15:30:00.000Z');
  assert.equal(confirm(whiteCity).timeSelection.origin, 'history-related-point');
  const louvre = find('N50-034');
  assert.equal(louvre.name, '卢浮宫中央艺术博物馆开馆');
  assert.equal(louvre.date.iso, '1793-08-10');
  assert.equal(confirm(louvre).timeSelection.origin, 'event-default-20');
  assert.match(markup(louvre), /8 月 10 日创建并向公众开放.*象征性开馆.*11 月 18 日/);
  assert.deepEqual(louvre.eventEvidence.sources.map(source => source.url), [
    'https://musee.louvre.fr/decouvrir/le-palais/la-peinture-italienne-en-perspective',
    'https://presse.louvre.fr/les-230-ans-du-musee-du-louvre-1063000213715/?lang=fr',
  ]);
  const constitution = byId.get('curated:us-constitution-signing');
  assert.equal(constitution.time.scope, 'related');
  assert.equal(constitution.time.clockBasis.kind, 'unverified');
  assert.equal(confirm(constitution).timeSelection.origin, 'history-window-example');
  assert.equal(confirm(constitution).utc, '1787-09-17T21:00:36.000Z');
  assert.match(markup(constitution), /史载相关时段.*约下午 4 点散会.*签署的具体钟点待考/);
  assert.deepEqual(constitution.eventEvidence.sources.map(source => source.url), [
    'https://www.archives.gov/founding-docs/more-perfect-union',
    'https://tile.loc.gov/storage-services/service/ll/llscd/llfr003/llfr003.pdf#page=86',
  ]);
  assert.equal(resolveHistoryChoices(find('N50-003')).clock, '');
  assert.throws(() => resolveHistoryChoices(library, { clock: '20:00', useDefault: true }));

  const search = query => selectHistory(records, { query }).map(record => record.id);
  assert.deepEqual(search('同治二年 癸亥年'), ['dsh:N50-003']);
  assert.deepEqual(search('陈桥兵变 甲辰日'), ['dsh:H043']);
  assert.deepEqual(search('陈桥兵变 甲辰年'), []);
  assert.deepEqual(search('景仁宫 康熙帝'), ['dsh:H006']);
  assert.equal(matchedHistorySource(bath, '赫歇尔 Account').url, bath.time.source.url);
  assert.match(markup(library), /09:00 当年时制.*史载钟点.*按有史料依据的时制换算/);
  assert.match(markup(library), /单独的馆钟校准资料待核/);
  assert.match(markup(bath), /22:30 当地.*时段中点演示/);
  assert.match(markup(school), /史载相关钟点.*赛前钟响/);
  assert.match(renderToStaticMarkup(React.createElement(ObservationSummary, { observation: confirm(library) })), /史载钟点 · 上午 9 点正式对公众开放/);
  assert.match(markup(find('N50-003')), /原载干支年<\/dt><dd>癸亥年/);
  assert.match(markup(find('H043')), /原载干支日<\/dt><dd>癸卯日、甲辰日/);
  const suShi = find('H002'), qiBaishi = find('N50-003');
  assert.equal(suShi.date.evidence, undefined);
  assert.equal(historicalCalendarText(suShi), suShi.date.original);
  assert.equal(historicalCalendarText(qiBaishi), qiBaishi.date.evidence.originalLabel);
  assert.equal(historicalCalendarText(library), undefined);
  const unexpandedChineseDates = records.filter(record => record.date.originalCalendar === 'chinese-historical' && !record.date.evidence);
  assert.equal(unexpandedChineseDates.length, 45);
  assert.equal(historicalCalendarText(byId.get('curated:luyou-lamp')), '乾道六年六月二十九日');
  const goodnight = byId.get('curated:moon-goodnight');
  assert.equal(goodnight.time.clockBasis.offsetMinutes, -360);
  assert.equal(confirm(goodnight).timeSelection.origin, 'history-window-example');
  assert.ok(unexpandedChineseDates.every(record => historicalCalendarText(record) === record.date.original));
  assert.match(markup(suShi), /journey-watch-date"><strong>景祐三年十二月十九日（中国原历）<\/strong><span>换算公历 1037 年 1 月 14 日/);
  assert.match(markup(qiBaishi), /journey-watch-date"><strong>同治二年（癸亥）十一月廿二<\/strong><span>换算公历 1864 年 1 月 1 日/);
  const tangFounding = byId.get('curated:tang-founding');
  assert.match(markup(tangFounding), /journey-watch-date"><strong>[^<]+<\/strong><span>换算公历 618 年 6 月 21 日 · 20:00 当地/);
  assert.match(markup(tangFounding), /<button class="journey-primary" type="submit" aria-describedby="[^"]+">观看地月合照<\/button>/);

  const oldRecord = raw.find(record => record.id === library.id);
  const oldDraft = createHistoricalDraft(oldRecord);
  const oldObservation = historyObservation(oldRecord, { ...oldDraft.clockChoice,
    observer: { name: '旧地点', longitude: -77, latitude: 38, precision: 'user-selected', note: '旧演示地点' },
    timeBasis: { kind: 'offset', offsetMinutes: -300 }, dateAcknowledged: true, placeConfirmed: true,
  });
  assert.equal(oldObservation.utc, '1897-11-02T01:00:00.000Z');
  assert.deepEqual(readObservation(oldObservation), oldObservation);
  const resumed = createHistoricalDraft(library, oldObservation), replay = confirm(library, resumed);
  assert.equal(resumed.clockChoice.timeSelection.origin, 'legacy-demo');
  assert.equal(replay.utc, oldObservation.utc);
  assert.deepEqual(replay.observer, oldObservation.observer);
  const manualObservation = historyObservation(oldRecord, {
    ...resolveHistoryChoices(oldRecord, { clock: '09:00' }), observer: library.place.observer,
    timeBasis: { kind: 'local-mean-solar' }, dateAcknowledged: true, placeConfirmed: true,
  });
  assert.equal(manualObservation.utc, '1897-11-01T14:08:01.000Z');
  assert.deepEqual(readObservation(manualObservation), manualObservation);
  assert.equal(confirm(library, createHistoricalDraft(library, manualObservation)).utc, manualObservation.utc);
  const previousLouvre = { ...louvre, eventEvidence: undefined, name: '卢浮宫中央艺术博物馆正式对公众开放', provenance: {
    ...louvre.provenance, recordHash: '4e7607889c7346763580b72bb8cd6d6a9604a11b1eeb68cd1ecc53f8149379bf',
  } };
  const previousVisit = confirm(previousLouvre);
  assert.notEqual(previousVisit.source.recordHash, louvre.provenance.baseRecordHash);
  assert.notEqual(previousVisit.source.recordHash, louvre.provenance.recordHash);
  assert.deepEqual(readObservation(previousVisit), previousVisit);
  const previousDraft = createHistoryDraftCache().get(louvre, previousVisit);
  assert.equal(previousDraft.clockChoice.timeSelection.origin, 'legacy-demo');
  assert.equal(confirm(louvre, previousDraft).utc, previousVisit.utc);
  const ceres = find('H054');
  const previousCeres = { ...ceres, time: raw.find(record => record.id === ceres.id).time, provenance: {
    ...ceres.provenance, recordHash: 'bfaa677e930dc034147efe461761a07664b4acbac42d3afb27371490dc3a2169',
  } };
  const earlierCeresVisit = confirm(previousCeres);
  assert.equal(earlierCeresVisit.clock, '20:00');
  assert.equal(confirm(ceres).clock, '21:00');
  const savedCeresDraft = createHistoricalDraft(ceres, readObservation(earlierCeresVisit));
  assert.equal(savedCeresDraft.clockChoice.timeSelection.origin, 'legacy-demo');
  assert.equal(confirm(ceres, savedCeresDraft).utc, earlierCeresVisit.utc);
  const previousConstitution = supplements.find(record => record.id === constitution.id);
  const earlierConstitutionVisit = confirm(previousConstitution);
  assert.equal(earlierConstitutionVisit.clock, '20:00');
  assert.equal(earlierConstitutionVisit.utc, '1787-09-18T01:00:36.000Z');
  const savedConstitution = readObservation(earlierConstitutionVisit);
  assert.deepEqual(savedConstitution, earlierConstitutionVisit);
  const savedConstitutionDraft = createHistoricalDraft(constitution, savedConstitution);
  assert.equal(savedConstitutionDraft.clockChoice.timeSelection.origin, 'legacy-demo');
  assert.equal(confirm(constitution, savedConstitutionDraft).utc, earlierConstitutionVisit.utc);
  for (const [previous, current, oldUtc, newUtc] of [
    [oldBeijing, beijing, '1900-12-02T12:14:23.000Z', '1900-12-02T12:14:17.000Z'],
    [oldShanghai, shanghai, '1909-02-01T11:54:07.000Z', '1909-02-01T11:54:04.000Z'],
  ]) {
    const oldVisit = confirm(previous);
    const newVisit = confirm(current);
    assert.equal(newVisit.timeSelection.origin, 'event-default-20', current.id);
    assert.equal(newVisit.utc, newUtc, current.id);
    const resumed = createHistoricalDraft(current, readObservation(oldVisit));
    const replayed = confirm(current, resumed);
    assert.equal(replayed.utc, oldUtc, current.id);
    assert.equal(replayed.utc, oldVisit.utc, current.id);
    assert.deepEqual(replayed.observer, oldVisit.observer, current.id);
  }
  const storage = new Map();
  const port = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  const cache = createHistoryDraftCache(port);
  cache.set(bath, { ...createHistoricalDraft(bath), watched: true });
  cache.flush();
  assert.equal(createHistoryDraftCache(port).get(bath).clockChoice.timeSelection.origin, 'history-window-midpoint');
  console.log(JSON.stringify({ count: byId.size, enriched: Object.keys(overlay.records).length, dates,
    remainingConditionalDates: 79, suppliedLocations: 9, refinedLocations: refinedLocations.length, stillRequiringPlace: 25,
    clockEvidence: records.filter(record => record.time.precision !== 'date-only').length, legacyUtc: replay.utc }));
} finally {
  await server.close();
}
