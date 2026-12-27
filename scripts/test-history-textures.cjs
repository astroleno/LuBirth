// Use a local production preview and playwright-core. Real assets, simulated Shanghai birth.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const url = process.argv[2] || 'http://127.0.0.1:4199/LuBirth/';

async function check(browser, fallback) {
  const page = await browser.newPage({
    isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2,
    reducedMotion: 'reduce', timezoneId: 'Asia/Shanghai', locale: 'zh-CN',
  });
  const errors = [], files = [];
  const releases = new Set();
  page.setDefaultTimeout(60000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (/Shader Error|VALIDATE_STATUS false|WebGL: INVALID/.test(message.text())) errors.push(message.text());
  });
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.includes('/textures/')) {
      files.push(path.split('/').pop());
      const release = path.match(/\/releases\/aitoshuu-me\/(lubirth-[a-f0-9]{16})\//);
      if (release) releases.add(release[1]);
    }
  });
  await page.route('**/*.mp3*', route => route.abort());
  if (fallback) await page.route('**/nasa-moon-topo-128.glb', route => route.abort());
  const button = name => page.getByRole('button', { name, exact: true }).first();
  const press = name => button(name).click();
  const root = page.locator('[data-experience-root]:not([data-opening]):not([data-composing])');
  const open = async () => {
    await root.locator('.moment-caption').waitFor();
    await page.waitForFunction(() => document.querySelector('[data-immersed][data-reveal]'));
    if (await root.evaluate(el => el.hasAttribute('data-quiet') || el.dataset.reveal === 'intro')) {
      await page.touchscreen.tap(55, 255);
    }
    await page.locator('[data-reveal]:not([data-quiet]) .moment-toggle').waitFor();
    if (!await page.locator('.moment-body').isVisible()) await page.locator('.moment-toggle').click();
    await page.locator('.moment-body').waitFor();
  };
  const stable = async historical => {
    await page.waitForFunction(historical => {
      const state = window.getLuBirthSpatialState?.(), light = state?.earthNightLighting;
      return state?.earthReady && light?.surfaceCacheReady && (historical
        ? state.utc.startsWith('1083-') && !light.hasNightMap && light.boost === 0
        : state.utc.startsWith('1998-') && light.boost > 0 && light.hasNightMap && light.nightMapSize === 8192);
    }, historical);
  };
  const cityMaps = () => files.filter(name => name.includes('_nightmap.'));
  try {
    await page.clock.setFixedTime(new Date('2026-04-21T04:30:00Z'));
    const sphere = fallback && page.waitForResponse('**/2k_moon.webp');
    await page.goto(url, { waitUntil: 'commit' });
    await root.waitFor();
    console.log('Texture source', page.url(), [...releases], { fallback });
    if (process.env.EXPECTED_RELEASE) assert.deepEqual([...releases], [process.env.EXPECTED_RELEASE]);
    if (fallback) {
      assert.ok((await sphere).ok());
      assert.ok(files.includes('2k_moon_displacement.webp'));
      assert.ok(files.includes('2k_moon_normal.jpg'));
      assert.deepEqual(errors, []);
      console.log('PASS missing lunar terrain still loads sphere maps');
      return;
    }
    await press('填写时刻');
    await page.getByLabel('出生日期', { exact: true }).fill('1998-10-05');
    await page.getByLabel('出生钟点', { exact: true }).fill('19:30');
    await press('查看出生合照');
    await open();
    await stable(false);
    await press('相近月相');
    await page.locator('.moon-pairing-rows > button').filter({ hasText: '承天寺夜游' }).first().click();
    await press('观看地月合照');
    await open();
    await stable(true);
    await page.locator('.moment-actions').getByRole('button', { name: '从此地观天' }).click();
    await page.waitForFunction(() => window.getLuBirthSkySpatialState?.().skyReady);
    if (!await button('← 地月').isVisible() || await root.getAttribute('data-quiet')) {
      await page.touchscreen.tap(55, 255);
    }
    files.length = 0;
    await press('← 地月');
    await open();
    await stable(true);
    // The active NASA model supplies its own lunar map. Let the sibling
    // day map finish the normal five-second upgrade window before checking.
    await page.waitForFunction(() => window.getLuBirthSpatialState().earthNightLighting.dayMapSize === 2048);
    assert.ok((await page.evaluate(() => window.getLuBirthPerformance().moonTriangles)) > 1000);
    assert.ok(!files.includes('2k_moon.webp'));
    assert.deepEqual(cityMaps(), []);
    // The upgrade timer plus network time can outlast the controls. A
    // quiet caption remains in the DOM, so wake it by touch before tapping.
    await open();
    await press('回到我的天空');
    await open();
    await stable(false);
    assert.ok(cityMaps().includes('8k_earth_nightmap.r8.gz'));
    files.length = 0;
    await press('再看 1083 年');
    await open();
    await stable(true);
    await press('回到我的天空');
    await open();
    await stable(false);
    assert.deepEqual(cityMaps(), [], 'preserve the resident atlas across direct revisits');
    assert.deepEqual(errors, []);
    console.log('PASS historic cold return, city lights restored, no redownload on revisit');
  } finally { await page.close(); }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--mute-audio',
    ...(process.env.LUBIRTH_METAL ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-unsafe-swiftshader'])] });
  try {
    for (const fallback of [true, false]) await check(browser, fallback);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
