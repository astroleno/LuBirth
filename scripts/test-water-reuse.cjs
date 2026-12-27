// Run against a local production preview with playwright-core on NODE_PATH.
// For the old build (b1e9acab), use BASELINE=1 MODES=journey.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const url = process.argv[2] || 'http://127.0.0.1:4199/LuBirth/';

async function check(browser, mode) {
  const page = await browser.newPage({
    isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2,
    reducedMotion: 'reduce', timezoneId: 'Asia/Shanghai', locale: 'zh-CN',
  });
  page.setDefaultTimeout(60000);
  const requests = [], errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => {
    if (/Shader Error|VALIDATE_STATUS false|WebGL: INVALID/.test(e.text())) errors.push(e.text());
  });
  await page.route('**/*.mp3*', route => route.abort());
  let release;
  const unblock = new Promise(resolve => { release = resolve; });
  await page.route(/\/textures\/\dk_earth_(specular_map|water)\./, async route => {
    const name = new URL(route.request().url()).pathname.split('/').pop();
    requests.push(name);
    if (name.includes('_water.')) {
      if (mode === 'missing') return route.abort();
      if (mode === 'slow') await unblock;
    }
    await route.continue();
  });
  await page.addInitScript(() => {
    window.coastUploads = [];
    const gl = WebGL2RenderingContext.prototype;
    const upload = gl.texSubImage2D;
    gl.texSubImage2D = function (...args) {
      const data = args[8] || args[6];
      if (data?.src?.includes('earth_specular_map')) window.coastUploads.push('2K');
      // Distinguish equal-size R8 maps using a pixel in the Southern Ocean
      // (row 400 from the south, column 0): water 255, night radiance 0.
      if (args[4] === 4096 && args[5] === 2048 && data instanceof Uint8Array &&
          data.length === 4096 * 2048 && data[4096 * 400] > 200) window.coastUploads.push('4K');
      return upload.apply(this, args);
    };
  });
  const button = name => page.getByRole('button', { name, exact: true }).first().click();
  const frame = async (year, size) => {
    await page.waitForFunction(({year, size}) => {
      const scene = window.getLuBirthSpatialState?.();
      const light = scene?.earthNightLighting;
      return scene?.earthReady && scene.utc.startsWith(year) && light?.waterMapSize === size;
    }, {year, size});
    console.log(mode, year, size, requests, await page.evaluate(() => window.coastUploads));
    if (process.env.SHOTS) await page.locator('canvas').first().screenshot({path: join(process.env.SHOTS, mode + '-' + year.slice(0, 4) + '.png')});
  };
  const open = async () => {
    const root = page.locator('[data-experience-root]:not([data-opening]):not([data-composing])');
    await root.locator('.moment-caption').waitFor();
    await page.waitForFunction(() => document.querySelector('[data-immersed][data-reveal]'));
    if (await root.evaluate(el => el.hasAttribute('data-quiet') || el.dataset.reveal === 'intro'))
      await page.touchscreen.tap(55, 255);
    if (!await page.locator('.moment-body').isVisible()) await page.locator('.moment-toggle').click();
    await page.locator('.moment-body').waitFor();
  };
  try {
    await page.clock.setFixedTime(new Date(mode === 'night' ? '2026-04-21T15:30:00Z' : '2026-04-21T04:30:00Z'));
    await page.goto(url, { waitUntil: 'commit' });
    await page.locator('[data-experience-root]:not([data-opening]):not([data-composing])').waitFor();
    if (mode !== 'journey') {
      await frame('2026-', 2048);
      if (mode === 'night') {
        await page.waitForFunction(() => window.getLuBirthSpatialState().earthNightLighting.nightMapSize === 8192);
        assert.deepEqual(requests, ['2k_earth_specular_map.webp']);
      }
      release();
    }
    if (mode === 'journey' || mode === 'slow') await frame('2026-', 4096);
    if (mode === 'journey') {
      // A busy disk / slow route can legitimately trigger the 2K fallback
      // before the first 4K frame. Neither map should be requested again.
      const first = requests.slice();
      const initial = await page.evaluate(() => window.coastUploads);
      assert.equal(first.filter(name => name.includes('water')).length, 1);
      assert.equal(initial.at(-1), '4K');
      await button('填写时刻');
      await page.getByLabel('出生日期', { exact: true }).fill('1998-10-05');
      await page.getByLabel('出生钟点', { exact: true }).fill('12:00');
      await button('查看出生合照');
      await open();
      await frame('1998-', 4096);
      await button('相近月相');
      await page.locator('.moon-pairing-rows > button').filter({ hasText: '承天寺夜游' }).first().click();
      await button('观看地月合照');
      await open();
      await frame('1083-', process.env.BASELINE ? 2048 : 4096);
      await button('回到我的天空');
      await open();
      await frame('1998-', 4096);
      if (process.env.BASELINE) {
        assert.deepEqual(await page.evaluate(() => window.coastUploads), ['2K', '4K', '2K', '4K']);
      } else {
        assert.deepEqual(requests, first);
        assert.deepEqual(await page.evaluate(() => window.coastUploads), initial);
      }
    }
    assert.deepEqual(errors, []);
    console.log('PASS', mode);
  } finally { release(); await page.close(); }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--mute-audio',
    ...(process.env.LUBIRTH_METAL ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-unsafe-swiftshader'])] });
  try {
    for (const mode of (process.env.MODES || 'journey,night,missing,slow').split(',')) await check(browser, mode);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
