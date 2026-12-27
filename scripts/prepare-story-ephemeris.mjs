// Offline importer. Only the 12-hour grid feeds the app. Independent epochs
// use the same metadata validation but separate source files and requests.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { createServer } from 'vite';

const output = 'src/astro/storyVectors.json';
const root = 'reference/sky/';
const json = async file => JSON.parse(await readFile(root + file, 'utf8'));
const ref = await json('celestial-validation.json');
export const batches = await json('story-batches.json');
export const days = Object.values(batches).flat().sort();
assert.equal(new Set(days).size, days.length);
assert.equal(batches['20261227'].length, 44);
for (let i = 1; i < days.length; i++) {
  assert.ok(Date.parse(days[i]) - Date.parse(days[i-1]) >= 3 * 86400000, 'Overlapping ephemeris windows need a shared grid');
}

// Append new batches without renumbering the original Horizons downloads.
export function* requests(kind, body) {
  const size = { grid: 5, check: 8, demo: 44 }[kind];
  for (const [batch, dates] of Object.entries(batches)) {
    assert.ok(dates.length && dates.length <= 44);
    for (let start = 0; start < dates.length; start += size) {
      const suffix = (batch === '20261227' ? '' : batch + '-') + start;
      const file = kind === 'demo' ? 'story-horizons-' + body + '-' + batch + '.json'
        : (kind === 'grid' ? 'story-grid/' : 'story-checks/') + body + '-' + kind + '-' + suffix + '.json';
      yield { file, dates: dates.slice(start, start + size) };
    }
  }
}

export async function verifiedResponse(file, code) {
  const { signature, result } = await json(file);
  assert.equal(signature.source, 'NASA/JPL Horizons API');
  assert.equal(signature.version, '1.2', file + ': review the Horizons response format before importing a new version');
  assert.ok(result?.includes('$$SOE') && result.includes('$$EOE'), file);
  assert.match(result, /Target body name: .*\{source: DE441\}/);
  assert.ok(result.split('Target body name:')[1].split('\n')[0].includes('(' + code + ')'));
  assert.match(result, /Center body name: Earth \(399\).*DE441/);
  assert.match(result, /Calendar mode\s*:\s*Gregorian/);
  return result;
}

export async function horizons(file, code, jd) {
  if (process.argv.includes('--urls')) {
    const opts = { ...ref.options, TLIST: jd.join('\n'), COMMAND: code, OBJ_DATA: 'NO' };
    const query = new URLSearchParams(Object.entries(opts).map(([k,v]) => [k, k === 'format' ? v : "'" + v + "'"]));
    console.log(root + file, ref.endpoint + '?' + query);
    return;
  }
  const result = await verifiedResponse(file, code);
  assert.match(result, /Center-site name: BODY CENTER/);
  assert.match(result, /Output units\s*:\s*KM-S/);
  assert.match(result, /Reference frame\s*:\s*ICRF/);
  assert.match(result, /JDUT\s*,/);
  assert.match(result, /corrected for Newtonian down-leg \(receive\) light-time/);
  const rows = result.split('$$SOE')[1].split('$$EOE')[0].trim().split('\n');
  assert.equal(rows.length, jd.length, file);
  return rows.map((row, i) => {
    const fields = row.split(',');
    assert.ok(Math.abs(Number(fields[0]) - jd[i]) * 86400 < .001, file + ' row ' + i);
    const state = fields.slice(2, 8).map(x => x.trim() ? Number(x) : NaN);
    assert.ok(state.length === 6 && state.every(Number.isFinite), file);
    return state;
  });
}

const delta = a => a.slice(1).map((row, i) => row.map((v,k) => v - a[i][k]));
const integer = km => Math.round(km * 1e4);
function coefficients(grid) {
  // Integral forward differences reproduce the original decimetre knots.
  const result = [];
  let rows = grid.map(row => row.slice(0, 6).map(integer));
  while (rows.length) {
    result.push(...rows[0]);
    rows = delta(rows);
  }
  // The Moon's curvature changes appreciably over three days. Estimate
  // its next two central differences from the same seven velocity samples.
  // Δ⁶v gives the seventh term. Over one step the mean of the endpoint
  // velocities minus the displacement is ≈ 1/12 of the third difference.
  // Applying Δ⁵ gives the eighth term. Use unrounded inputs here.
  let p = grid.map(row => row.slice(3, 6));
  let v = grid.map(row => row.slice(6).map(x => x * 43200));
  for (let i = 0; i < 5; i++) { p = delta(p); v = delta(v); }
  result.push(...delta(v)[0].map(integer));
  result.push(...delta(p)[0].map((x, k) => integer(12 * ((v[0][k] + v[1][k]) / 2 - x))));
  assert.ok(result.length === 48 && result.every(Number.isSafeInteger));
  return result;
}

async function prepare() {
  const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
  try {
    const { historyScenes } = await server.ssrLoadModule('/src/history/historyScenes.ts');
    const { historyCatalog: { records } } = await server.ssrLoadModule('/src/history/historyCatalog.ts');
    const dates = Object.keys(historyScenes).map(id => records.find(r => r.id === id).date.iso).sort();
    assert.deepEqual(dates, days, 'Story dates and archived Horizons batches must match');
  } finally { await server.close(); }

  const table = Object.fromEntries(days.map(day => [day, Array.from({ length: 7 }, () => [])]));
  for (const [body, code] of [['sun', 10], ['moon', 301]]) {
    for (const { file, dates } of requests('grid', body)) {
      const jd = dates.flatMap(day => [-1, -.5, 0, .5, 1, 1.5, 2].map(offset => Date.parse(day) / 86400000 + 2440587.5 + offset));
      const states = await horizons(file, code, jd);
      states?.forEach((state, i) => table[dates[Math.floor(i / 7)]][i % 7].push(...state.slice(0, body === 'moon' ? 6 : 3)));
    }
  }
  if (process.argv.includes('--urls')) return;
  const serialize = row => '{\n' + days.map(d => '  "' + d + '": ' + JSON.stringify(row(table[d]))).join(',\n') + '\n}\n';
  const oldData = serialize(grid => grid.map(row => row.slice(0, 6).map(integer)));
  const data = serialize(coefficients);
  if (process.argv.includes('--write')) await writeFile(output, data);
  else assert.equal((await readFile(output, 'utf8')) === data, true, 'Rebuild with --write after checking the source data');
  console.log('DE441', days.length, 'dates,', days.length * 7, 'epochs, gzip bytes', gzipSync(oldData).length, '→', gzipSync(data).length);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await prepare();
