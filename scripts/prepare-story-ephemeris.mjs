// Offline importer. The independent validation epochs are never used here.
// To repeat the original requests one at a time, use --urls in the project root.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { createServer } from 'vite';

const output = 'src/astro/storyVectors.json';
const json = async file => JSON.parse(await readFile(file, 'utf8'));
const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
try {
  const { historyScenes } = await server.ssrLoadModule('/src/history/historyScenes.ts');
  const { historyCatalog: { records } } = await server.ssrLoadModule('/src/history/historyCatalog.ts');
  const ref = await json('reference/sky/celestial-validation.json');
  const dates = Object.keys(historyScenes).map(id => records.find(r => r.id === id).date.iso).sort();
  assert.equal(dates.length, 38);
  assert.equal(new Set(dates).size, dates.length);
  const table = Object.fromEntries(dates.map(day => [day, Array.from({ length: 7 }, () => [])]));
  const jd = day => Date.parse(day + 'T00:00:00Z') / 86400000 + 2440587.5;
  for (const [body, code] of [['sun', 10], ['moon', 301]]) {
    for (let start = 0; start < dates.length; start += 5) {
      const batch = dates.slice(start, start + 5);
      const grid = batch.flatMap(date => [-1, -.5, 0, .5, 1, 1.5, 2].map(offset => jd(date) + offset));
      if (process.argv.includes('--urls')) {
        const opts = { ...ref.options, TLIST: grid.join('\n'), COMMAND: code, OBJ_DATA: 'NO' };
        const query = new URLSearchParams(Object.entries(opts).map(([k, v]) => [k, k === 'format' ? v : "'" + v + "'"]));
        console.log(body, start, ref.endpoint + '?' + query);
        continue;
      }
      const file = await json('reference/sky/story-grid/' + body + '-grid-' + start + '.json');
      assert.equal(file.signature.source, 'NASA/JPL Horizons API');
      const text = file.result;
      assert.ok(text.split('Target body name:')[1].split('\n')[0].includes('(' + code + ')'));
      assert.match(text, /Center body name: Earth \(399\).*DE441/);
      assert.match(text, /Reference frame\s*:\s*ICRF/);
      assert.match(text, /corrected for Newtonian down-leg \(receive\) light-time/);
      const rows = text.split('$$SOE')[1].split('$$EOE')[0].trim().split('\n');
      assert.equal(rows.length, grid.length);
      rows.forEach((row, i) => {
        const fields = row.split(',');
        assert.equal(Number(fields[0]), grid[i]);
        // Store integer metres and millimetres per second.
        const values = fields.slice(2, 8).map((n,j) => Math.round(Number(n) * (j < 3 ? 1e3 : 1e6)));
        assert.ok(values.every(Number.isSafeInteger));
        table[batch[Math.floor(i / 7)]][i % 7].push(...values);
      });
    }
  }
  if (!process.argv.includes('--urls')) {
    const data = '{\n' + dates.map(d => '  "' + d + '": ' + JSON.stringify(table[d])).join(',\n') + '\n}\n';
    if (process.argv.includes('--write')) await writeFile(output, data);
    else assert.ok((await readFile(output, 'utf8')) === data, 'Rebuild with --write after checking the source data');
    console.log('DE441', dates.length, 'dates,', dates.length * 7, 'epochs,', gzipSync(data).length, 'bytes gzip');
  }
} finally { await server.close(); }
