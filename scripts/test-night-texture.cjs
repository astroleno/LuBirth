// Run against a production preview with playwright-core on NODE_PATH.
const assert = require('node:assert/strict');
const { gzipSync } = require('node:zlib');
const { readFileSync } = require('node:fs');
const { chromium } = require('playwright-core');

async function check(browser, mode, expected) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const errors = [], requests = new Set();
  const day = mode.startsWith('day');
  const compact = '4k_earth_nightmap.r8.gz';
  const compactAllowed = !['legacy', 'saveData', 'slow'].includes(mode);
  const strip = '4k_earth_daystrip_7.webp';
  const globalDay = '4k_earth_daymap.webp';
  const water = '4k_earth_water.r8.gz';
  const clouds = '4k_earth_clouds.webp';
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => {
    if (/Shader Error|VALIDATE_STATUS false/.test(msg.text())) errors.push(msg.text());
  });
  await page.route('**/*.mp3*', request => request.abort());
  await page.route(/\/textures\/\dk_earth_/, route => {
    const name = new URL(route.request().url()).pathname.split('/').pop();
    requests.add(name);
    if (mode === 'base' && name === compact) return route.abort();
    if (mode === 'dayGlobal' && name === strip) return route.abort();
    if (mode === 'dayBase' && [strip, globalDay, water, clouds].includes(name)) return route.abort();
    if (name === '8k_earth_nightmap.r8.gz') {
      // A static file server may send the gzip file itself, unlike Vite preview.
      if (mode === 'file') return route.fulfill({
        body: readFileSync('public/textures/' + name), contentType: 'application/gzip',
        headers: { 'access-control-allow-origin': '*' },
      });
      if (mode === 'offline' || mode === 'base') return route.abort();
      if (mode === 'corrupt') return route.fulfill({ body: Buffer.from('invalid gzip') });
      if (mode === 'short') return route.fulfill({ body: gzipSync(new Uint8Array(4096)) });
    }
    if (mode === 'base' && name === '4k_earth_nightmap.webp') return route.abort();
    return route.continue();
  });
  const press = name => page.getByRole('button', { name, exact: true }).first().click();
  try {
    if (mode === 'legacy') await page.addInitScript(() => { window.DecompressionStream = undefined; });
    if (mode === 'saveData' || mode === 'slow') await page.addInitScript(slow => {
      const value = slow ? { effectiveType: 'slow-2g' } : { saveData: true };
      Object.defineProperty(navigator, 'connection', { value });
    }, mode === 'slow');
    // Entry already upgrades textures for the observer. Keep its illumination
    // consistent with the test so a previous night does not prefetch 8K by day.
    await page.clock.setFixedTime(new Date(day ? '2026-04-21T04:30:00Z' : '2026-12-24T14:00:00Z'));
    await page.goto(process.argv[2] || 'http://localhost:4199/LuBirth/', { waitUntil: 'domcontentloaded' });
    await page.locator('[data-experience-root]:not([data-opening]):not([data-composing])').waitFor({ timeout: 90000 });
    await page.waitForFunction(compact => {
      const light = window.getLuBirthSpatialState?.().earthNightLighting;
      // A fast device may already have the upgraded atlas at first paint.
      return light?.hasNightMap && light.nightMapSize >= (compact ? 4096 : 2048)
        && light.singleChannelNight === compact;
    }, compactAllowed && mode !== 'base', { timeout: 60000 });
    assert.equal(requests.has(compact), compactAllowed);
    await press('填写时刻');
    await page.locator('input[type=date]').fill(day ? '2026-04-21' : '2000-01-21');
    await page.locator('input[type=time]').fill(day ? '12:30' : '22:00');
    await press('查看出生合照');
    await page.locator('[data-immersed][data-resting]').waitFor({ timeout: 90000 });
    const expectedRequests = day ? [strip, water, clouds] : [];
    if (mode === 'dayBase' || mode === 'dayGlobal') expectedRequests.push(globalDay);
    if (mode === 'base') expectedRequests.push('2k_earth_nightmap.webp');
    for (const file of expectedRequests) {
      for (let i = 0; !requests.has(file) && i < 180; i++) await page.waitForTimeout(250);
      assert.ok(requests.has(file), file);
    }
    if (day) await page.waitForFunction(mode => {
      const light = window.getLuBirthSpatialState?.().earthNightLighting;
      const size = mode === 'dayBase' ? 2048 : 4096;
      return light?.waterMapSize === size && light.cloudMapSize === size
        && (mode === 'dayStrip' ? light.dayStripCenter === 135
          : light.dayStripCenter === null && light.dayMapSize === size);
    }, mode, { timeout: 60000 });
    const scalar = compactAllowed && mode !== 'base';
    await page.waitForFunction(({ size, scalar }) => {
      const state = window.getLuBirthSpatialState?.();
      const light = state?.earthNightLighting;
      return state?.earthReady && light?.hasNightMap && light.nightMapSize === size
        && light.singleChannelNight === scalar && light.surfaceCacheReady;
    }, { size: expected, scalar }, { timeout: 60000 });
    assert.equal(requests.has('8k_earth_nightmap.r8.gz'), !day && compactAllowed);
    assert.equal(requests.has(globalDay), mode === 'dayGlobal' || mode === 'dayBase');
    assert.equal(requests.has(water), day);
    assert.equal(requests.has('8k_earth_nightmap.webp'), false);
    assert.equal(requests.has('4k_earth_nightmap.webp'), !compactAllowed);
    assert.deepEqual(errors, []);
    console.log('PASS', mode, expected, [...requests]);
  } finally { await page.close(); }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--enable-unsafe-swiftshader', '--mute-audio'] });
  try {
    for (const [mode, expected] of Object.entries({
      full: 8192, file: 8192, offline: 4096, corrupt: 4096, short: 4096,
      legacy: 4096, saveData: 4096, slow: 4096, base: 2048,
      dayStrip: 4096, dayGlobal: 4096, dayBase: 4096,
    })) await check(browser, mode, expected);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
