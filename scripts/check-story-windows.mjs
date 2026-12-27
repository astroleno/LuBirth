// Independent checks near both ends of every civil-time window, plus
// off-grid times on both sides of midnight. Never consumed by the app.
import { createServer } from 'vite';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const json = async path => JSON.parse(await readFile(path, 'utf8'));
const days = Object.keys(await json('src/astro/storyVectors.json'));
const ref = await json('reference/sky/celestial-validation.json');
const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
try {
  const { historicalVectors } = await server.ssrLoadModule('/src/astro/storyEphemeris.ts');
  const { angleDegrees } = await server.ssrLoadModule('/src/astro/referenceFrames.ts');
  for (const [body, code] of [['sun', 10], ['moon', 301]]) {
    let max = 0, count = 0;
    for (let start = 0; start < days.length; start += 8) {
      const epochs = days.slice(start, start + 8).flatMap(d => [-14, -6.25, 5.75, 18.5, 30.25, 38]
        .map(h => new Date(Date.parse(d + 'T00:00:00Z') + h * 3600000)));
      const jd = epochs.map(t => t.getTime() / 86400000 + 2440587.5);
      const name = body + '-check-' + start + '.json';
      if (process.argv.includes('--urls')) {
        const opts = { ...ref.options, TLIST: jd.join('\n'), COMMAND: code, OBJ_DATA: 'NO' };
        const params = new URLSearchParams(Object.entries(opts).map(([k, v]) => [k, k === 'format' ? v : "'" + v + "'"]));
        console.log(name, ref.endpoint + '?' + params);
        continue;
      }
      const file = await json('reference/sky/story-checks/' + name);
      assert.equal(file.signature.source, 'NASA/JPL Horizons API');
      assert.match(file.result, /Center body name: Earth \(399\).*DE441/);
      assert.ok(file.result.split('Target body name:')[1].split('\n')[0].includes('(' + code + ')'));
      assert.match(file.result, /Reference frame\s*:\s*ICRF/);
      assert.match(file.result, /corrected for Newtonian down-leg \(receive\) light-time/);
      const rows = file.result.split('$$SOE')[1].split('$$EOE')[0].trim().split('\n');
      assert.equal(rows.length, epochs.length);
      rows.forEach((row, i) => {
        const [time, , x, y, z] = row.split(',').map(Number);
        assert.ok(Math.abs(time - jd[i]) * 86400 < .001);
        const vector = historicalVectors(epochs[i]);
        assert.equal(vector.weight, 1);
        const diff = angleDegrees(vector[body], [x, y, z]);
        max = Math.max(max, diff);
        count++;
      });
    }
    if (!process.argv.includes('--urls')) {
      console.log({ body, count, max });
      assert.equal(count, 264);
      assert.ok(max < (body === 'sun' ? 1e-9 : 1e-6));
    }
  }
} finally { await server.close(); }
