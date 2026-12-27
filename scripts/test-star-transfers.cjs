// Exercise the production star renderer on the Shanghai–Huangzhou route.
// Use BASELINE=1 with the build from 208e40d7 to record its former cost.
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { join } = require('node:path');
const url = process.argv[2] || 'http://127.0.0.1:5388/LuBirth/';
const baseline = process.env.BASELINE === '1';
const count = require('../src/spikes/sky/data/catalog.json').stars.length
  + require('../src/spikes/sky/data/historical-cultures.json').extraStars.length;

async function test(browser) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2,
    isMobile: true, hasTouch: true, reducedMotion: 'reduce',
    locale: 'zh-CN', timezoneId: 'Asia/Shanghai',
  });
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (/Shader Error|VALIDATE_STATUS false/.test(m.text())) errors.push(m.text()); });
  await page.route('**/*.mp3*', r => r.abort());
  const slowReading = process.env.SLOW_READING === '1';
  let delayed = false;
  let resumeReading;
  if (slowReading) {
    const pause = new Promise(resolve => { resumeReading = resolve; });
    await page.route(/\/SkyAlmanac-[^/]+\.js$/, async route => {
      delayed = true;
      await pause;
      await route.continue();
    });
  }
  await page.addInitScript(size => {
    // Only count complete attribute transfers matching this catalog. Both
    // position and tint are vec3, distinguished below by their contents.
    const uploads = window.__starUploads = [];
    for (const ctx of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
      if (!ctx) continue;
      for (const method of ['bufferData', 'bufferSubData']) {
        const send = ctx.prototype[method];
        ctx.prototype[method] = function (...args) {
          const data = args[method === 'bufferData' ? 1 : 2];
          const result = send.apply(this, args);
          if (args[0] !== this.ARRAY_BUFFER || !ArrayBuffer.isView(data)) return result;
          const bytes = data.byteLength;
          const kind = data instanceof Uint8Array && bytes === size ? 'emphasis'
            : data instanceof Float32Array && bytes === size * 4 ? 'magnitude'
            : data instanceof Float32Array && bytes === size * 12 ? (data.some(v => v < 0) ? 'position' : 'tint')
            : null;
          if (kind) uploads.push({ method, kind, bytes });
          return result;
        };
      }
    }
  }, count);
  const click = name => page.getByRole('button', { name, exact: true }).first().click();
  const shot = async id => {
    if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, id + '.png') });
  };
  const frameAt = async utc => {
    await page.waitForFunction(instant => {
      const state = window.getLuBirthSkySpatialState?.();
      return state?.skyReady && state.utc === instant;
    }, utc);
    await page.locator('.moment-dissolve canvas').waitFor({ state: 'detached' });
    return page.evaluate(() => {
      const { starSamples, rendererMemory } = window.getLuBirthSkySpatialState();
      return { starSamples, rendererMemory, uploads: window.__starUploads.splice(0) };
    });
  };
  try {
    await page.goto(url, { waitUntil: 'commit' });
    await page.locator('[data-experience-root]:not([data-opening]):not([data-composing])').waitFor({ timeout: 120000 });
    await click('填写时刻');
    await page.getByLabel('出生日期', { exact: true }).fill('1998-01-01');
    await page.getByLabel('出生钟点', { exact: true }).fill('19:30');
    await click('查看出生合照');
    await page.locator('[data-reveal=intro] .moment-intro .moon-invitation').click();
    await click('去黄州看天空 →');
    await page.locator('.moment-intro .intro-sky').click();
    const [birth, then] = await page.evaluate(() => {
      const state = window.__luBirthJourney.state;
      return [state.birth.utc, state.current.utc];
    });
    const initial = await frameAt(then);
    if (slowReading) {
      // Wait for auto-hide after the first sky frame, even on a slow GPU.
      await page.locator('[data-story][data-has-birth][data-quiet]').waitFor({ state: 'attached' });
      assert.ok(delayed, 'the production reading must still be pending');
      assert.equal(await page.locator('.sky-pair').count(), 0);
      console.log('Sky controls auto-hidden before reading arrived');
      resumeReading();
    }
    // Do not tap the background to wake a reading that has not mounted
    // yet. Such a tap would instead deliberately hide the sky controls.
    await page.locator('.sky-pair').waitFor({ state: 'attached' });
    if (slowReading) {
      await page.locator('[data-reveal]:not([data-quiet]) .sky-pair').waitFor({ timeout: 4000 });
    }
    assert.ok(initial.starSamples.length);
    const samples = new Map([[then, initial.starSamples]]);
    const transfers = [];
    await shot('huangzhou');
    for (let index = 0; index < 6; index++) {
      const historic = index % 2 === 1;
      const utc = historic ? then : birth;
      if (!await page.locator('[data-reveal]:not([data-quiet]) .sky-pair').count())
        await page.touchscreen.tap(44, 175);
      await click(historic ? '1083 年' : '我出生时');
      const { starSamples, rendererMemory, uploads } = await frameAt(utc);
      if (index === 0) {
        assert.notDeepEqual(starSamples, initial.starSamples);
        samples.set(utc, starSamples);
        await shot('shanghai');
      }
      assert.deepEqual(starSamples, samples.get(utc));
      assert.equal(uploads.filter(item => item.kind === 'position').length, 1, JSON.stringify(uploads));
      const bytes = uploads.reduce((total, item) => total + item.bytes, 0);
      console.log(JSON.stringify({ index, utc, bytes, uploads, rendererMemory }));
      assert.equal(bytes, count * (baseline ? 29 : 12));
      if (!baseline) assert.equal(uploads[0].method, 'bufferSubData');
      transfers.push(bytes);
    }
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ baseline, count, transfers, total: transfers.reduce((a, b) => a + b),
      firstFrameSamples: initial.starSamples, birthSamples: samples.get(birth) }));
  } catch (error) {
    console.error(errors, await page.locator('body').innerText().catch(() => ''));
    await shot('error');
    throw error;
  } finally {
    resumeReading?.();
    if (slowReading) await page.unrouteAll({ behavior: 'wait' });
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH,
    args: ['--mute-audio', ...(process.env.LUBIRTH_METAL ? ['--use-angle=metal', '--enable-gpu'] : ['--enable-unsafe-swiftshader'])] });
  try { await test(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
