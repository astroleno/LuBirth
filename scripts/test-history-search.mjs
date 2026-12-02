import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { createServer } from 'vite';

// Labels are catalog original IDs read from the names, places, dates, IDs, and
// source titles in 529054b2. Every label is within that fixed catalog.
const cases = [
  ['苏轼', ['H002']],
  ['蘇軾', ['H002']],
  ['歐陽修', ['H001']],
  ['歐陽脩', ['H001']],
  ['欧阳脩生日考辨', ['H001']],
  ['記承天寺夜遊', ['H033']],
  ['蘭亭雅集', ['H031']],
  ['書拓定武本蘭亭', []],
  ['紹興', ['H030', 'H031', 'H052', 'N50-006']],
  ['１０８３－１１－３０', ['H033']],
  ['1083年11月30日', ['H033']],
  ['1083/11/30', ['H033']],
  ['353-4-23', ['H031']],
  ['0353 / 04 / 23', ['H031']],
  ['1083年11月30日 承天寺', ['H033']],
  ['1083年10月12日', []],
  ['1083/11/31', []],
  ['Ｈ００２', ['H002']],
  ['Shrewsbury', ['H060']],
  ['new king street', ['H040']],
  ['Washington, D.C.', ['N50-033']],
  ['HerschEL Museum 巴斯', ['H040']],
  ['蘭亭 1083-11-30', []],
  ['欧阳修 爪哇', []],
  ['ZZZ-not-in-archive', []],
];

const regressionCases = [
  ['1863年11月22日', ['N50-003']],
  ['1940年5月14日', ['N50-012']],
  ['1947年6月26日', ['N50-025']],
  ['1863/11/22', []],
  ['1940/5/14', []],
  ['1947/6/26', []],
  // H002 cites 苏轼年谱简编. The introduction gives 字子瞻 and 號東坡,
  // and the 1082 entry gives 東坡居士. https://fns.pdsu.edu.cn/info/1062/1655.htm
  ['苏东坡', ['H002']],
  ['蘇東坡', ['H002']],
  ['东坡居士', ['H002']],
  ['蘇子瞻', ['H002']],
  ['蘇東坡 眉山', ['H002']],
  ['东坡', []],
];

const holdoutCases = [
  ['梁啟超', ['H028']],
  ['魯迅', ['H052']],
  ['錢學森', ['B03-03']],
  ['岳飛', ['H020']],
  ['孫中山', ['H029']],
  ['齊白石', ['N50-003']],
  ['譚嗣同', ['N50-049']],
  ['會稽', ['H031']],
  ['廣州', ['H059', 'B03-08', 'B04-02', 'B02-06', 'X01-05', 'S15-04']],
  ['梁啟超 廣州', []],
  ['魯迅 1863/11/22', []],
];

// These checks use the same evidence-enriched catalog as the directory. The
// original 48 search cases above retain their fixed catalog and recall checks.
async function checkEffectiveCatalog(server, selectHistory, matchedHistorySource) {
  const { historyCatalog } = await server.ssrLoadModule('/src/history/historyCatalog.ts');
  const { records } = historyCatalog;
  assert.equal(records.length, 153);
  const byId = new Map(records.map(record => [record.originalId, record]));
  const ids = options => selectHistory(records, options).map(record => record.originalId);
  const orderedQueries = [
    ['上海', ['B04-08', 'N50-036', 'N50-039', 'X01-04', 'N50-005', 'N50-040', 'N50-037', 'S15-01',
      'S15-08', 'S15-15', 'N50-024', 'N50-031', 'N50-044', 'N50-038', 'B03-03', 'N50-026']],
    ['北京', ['H037', 'N50-049', 'N50-028', 'S15-09', 'S15-12', 'N50-035', 'H042', 'H059']],
    ['观象台', ['S15-09', 'N50-039']], // Place before event title, despite the later date.
    ['大学', ['S15-07', 'S15-12', 'N50-026', 'N50-032']], // Record titles before source titles.
    ['州 文化', ['S15-15', 'H001', 'H059']], // Both terms in record metadata before place + source.
    ['北京 廣州', ['H059']],
    ['兰亭集序', ['H031']],
    ['蘭亭集序', ['H031']],
    ['蘭亭集序 紹興 0353 / 04 / 23', ['H031']],
    ['蘭亭集序 北京', []],
    ['蘭亭 集序', []],
    ['集序', []],
    ['書拓定武本蘭亭', []],
  ];
  for (const [query, expected] of orderedQueries) assert.deepEqual(ids({ query }), expected, query);
  assert.match(matchedHistorySource(byId.get('N50-026'), '上海')?.title, /上海师范大学/);
  assert.match(matchedHistorySource(byId.get('H059'), '北京 廣州')?.title, /北京路/);
  assert.equal(matchedHistorySource(byId.get('H031'), '蘭亭集序'), undefined);

  const favorites = [byId.get('N50-026').id, byId.get('N50-005').id];
  const filterCases = [
    [{ query: '上海', filter: 'saved', favorites }, ['N50-005', 'N50-026']],
    [{ query: '上海', filter: 'today', today: '2026-12-05' }, ['N50-026']],
    [{ query: '上海', filter: 'season', birth: { civilDate: '1990-12-05' } }, ['N50-026', 'N50-039', 'B03-03', 'S15-01']],
    [{ query: '上海', filter: 'season', birth: { civilDate: '1990-12-03' } }, ['N50-039', 'N50-026', 'B03-03', 'S15-01']],
    [{ query: '上海', filter: 'season' }, []],
    [{ query: '蘭亭集序', filter: 'birthday', birth: { civilDate: '1990-04-23' } }, ['H031']],
    [{ query: '蘭亭集序', filter: 'ready' }, ['H031']],
    [{ query: '蘭亭集序', filter: 'birth' }, []],
    [{ query: '蘭亭集序', filter: 'event', period: 'before-qing' }, ['H031']],
    [{ query: '蘭亭集序', period: '世界其他地区' }, []],
    [{ query: ' \t\n', filter: 'saved', favorites }, ['N50-026', 'N50-005']],
  ];
  for (const [options, expected] of filterCases) assert.deepEqual(ids(options), expected, JSON.stringify(options));
  assert.deepEqual(ids({ query: ' \t\n' }), [...records].sort((a, b) => a.date.iso.localeCompare(b.date.iso)).map(record => record.originalId));

  return { records: records.length, orderedQueries: orderedQueries.length, filterQueries: filterCases.length };
}

const modulePath = '/src/history/historyRelations.ts';
const baseline = process.argv.includes('--baseline');
const readBaseline = file => execFileSync('git', ['show', `529054b2:${file}`], { encoding: 'utf8' });
const recordsPath = 'src/history/data/records.json';
const records = JSON.parse(baseline ? readBaseline(recordsPath) : await fs.readFile(recordsPath, 'utf8'));
const server = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: 'custom',
  logLevel: 'error',
  plugins: baseline ? [{
    name: 'history-search-baseline',
    enforce: 'pre',
    transform(_, id) {
      if (id.endsWith(modulePath)) return readBaseline(modulePath.slice(1));
    },
  }] : [],
});

try {
  const { selectHistory, matchedHistorySource } = await server.ssrLoadModule(modulePath);
  const recordById = new Map(records.map(record => [record.originalId, record]));
  const queryIds = query => selectHistory(records, { query }).map(record => record.originalId);
  const firstRuns = [];
  for (let trial = 0; trial < 25; trial++) {
    // Use fresh objects each time to measure the first search against a catalog.
    const fresh = structuredClone(records);
    const start = performance.now();
    selectHistory(fresh, { query: '蘭亭雅集' });
    firstRuns.push(performance.now() - start);
  }
  function evaluate(group) {
    const expectedTargets = group.reduce((sum, [, ids]) => sum + ids.length, 0);
    let foundTargets = 0;
    let extraHits = 0;
    let emptyQueryLeaks = 0;
    const differences = [];
    for (const [query, ids] of group) {
      for (const id of ids) assert.ok(recordById.has(id), id);
      const found = queryIds(query);
      foundTargets += found.filter(id => ids.includes(id)).length;
      extraHits += found.filter(id => !ids.includes(id)).length;
      if (!ids.length && found.length) emptyQueryLeaks++;
      if (found.length !== ids.length || ids.some(id => !found.includes(id))) {
        differences.push({ query, expected: ids, found });
      }
    }
    return {
      queries: group.length,
      noMatchQueries: group.filter(([, ids]) => !ids.length).length,
      foundTargets,
      expectedTargets,
      recall: foundTargets / expectedTargets,
      extraHits,
      emptyQueryLeaks,
      differences,
    };
  }
  const targeted = evaluate(cases);
  const regressions = evaluate(regressionCases);
  const holdout = evaluate(holdoutCases);
  const warmRuns = [];
  const sameQueryRuns = [];
  for (let trial = 0; trial < 25; trial++) {
    const start = performance.now();
    for (let repetition = 0; repetition < 20; repetition++) {
      for (const [query] of cases) queryIds(query);
    }
    warmRuns.push((performance.now() - start) / (20 * cases.length));
    const sameQueryStart = performance.now();
    for (let repetition = 0; repetition < 500; repetition++) queryIds('蘭亭雅集');
    sameQueryRuns.push((performance.now() - sameQueryStart) / 500);
  }
  const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
  const effectiveCatalog = baseline ? undefined : await checkEffectiveCatalog(server, selectHistory, matchedHistorySource);
  console.log(JSON.stringify({
    revision: baseline ? '529054b2' : 'working tree',
    records: records.length,
    targeted,
    regressions,
    holdout,
    effectiveCatalog,
    medianFirstCatalogQueryMs: median(firstRuns),
    medianWarmQueryMs: median(warmRuns),
    medianWarmSameQueryMs: median(sameQueryRuns),
  }, null, 2));

  if (!baseline) {
    assert.deepEqual(targeted.differences, []);
    assert.deepEqual(regressions.differences, []);
    assert.deepEqual(holdout.differences, []);
    assert.deepEqual(queryIds('紹興'), ['H031', 'H030', 'H052', 'N50-006']);
    assert.deepEqual(selectHistory(records, { query: '紹興', filter: 'saved', favorites: [recordById.get('H031').id] }),
      [recordById.get('H031')]);
    assert.deepEqual(selectHistory(records, { query: '歐陽修', filter: 'event' }), []);
    assert.equal(matchedHistorySource(recordById.get('H033'), '1083年11月30日 記承天寺夜遊')?.title, '记承天寺夜游');
    assert.equal(matchedHistorySource(recordById.get('H033'), '1083年11月30日 承天寺'), undefined);
    assert.equal(matchedHistorySource(recordById.get('H001'), '歐陽脩')?.title, '王瑞来：欧阳脩生日考辨');
    assert.equal(matchedHistorySource(recordById.get('H002'), '蘇東坡'), undefined);
    const record = structuredClone(recordById.get('H033'));
    const source = { url: 'https://example.invalid/archive', title: '题录：1083年10月12日' };
    record.sources.push(source);
    assert.deepEqual(selectHistory([record], { query: '承天寺 1083年10月12日' }), [record]);
    assert.equal(matchedHistorySource(record, '承天寺 1083年10月12日'), source);
    assert.deepEqual(selectHistory([record], { query: '1083/10/12' }), []);
  }
} finally {
  await server.close();
}
