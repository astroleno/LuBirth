// Real scene, synthetic local birth. Pass the production preview or public URL.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const url = process.argv[2] || 'http://localhost:4272/LuBirth/';

async function check(browser, width) {
  const mobile = width < 600;
  const page = await browser.newPage({
    viewport: { width, height: mobile ? 844 : 740 }, isMobile: mobile, hasTouch: mobile,
    reducedMotion: mobile ? 'reduce' : 'no-preference', locale: 'zh-CN', timezoneId: 'Asia/Shanghai',
  });
  page.setDefaultTimeout(60000);
  const errors = [];
  // Exercise the existing local soundtrack in all environments.
  await page.route('**/*.mp3*', route => route.fulfill({
    path: join(__dirname, '..', 'public', 'bgm', 'Epic Mountain - The Egg.mp3'),
    headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'audio/mpeg',
  }));
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => {
    if (msg.type() === 'error' || /Shader Error|VALIDATE_STATUS false/.test(msg.text())) errors.push(msg.text());
  });
  const button = name => page.getByRole('button', { name, exact: true }).first();
  const click = name => { console.log(width, name); return button(name).click({ timeout:15000 }); };
  const shot = async name => {
    if (!process.env.SHOTS) return;
    if (name !== 'failed') {
      await page.locator('.moment-dissolve canvas').waitFor({ state: 'detached' });
      await page.evaluate(() => Promise.allSettled(Array.from(document.querySelectorAll('.moment-body, .experience-panel'))
        .flatMap(el => el.getAnimations().map(animation => animation.finished))));
    }
    await page.screenshot({ path: join(process.env.SHOTS, name + '-' + width + '.png') });
  };
  const root = page.locator('[data-experience-root]:not([data-opening]):not([data-composing])');
  const checkPanel = async () => assert.ok(await page.locator('.experience-panel-content').evaluate(
    e => e.clientWidth + 1 >= e.scrollWidth && e.getBoundingClientRect().right <= innerWidth + 1));
  const openMoment = async () => {
    await root.locator('.moment-caption').waitFor();
    await page.waitForFunction(() => document.querySelector('[data-immersed][data-reveal]'));
    const sleeping = await root.evaluate(el => el.hasAttribute('data-quiet') || el.dataset.reveal === 'intro');
    if (sleeping) await (mobile ? page.touchscreen.tap(60, 280) : page.mouse.click(60, 280));
    await page.locator('[data-reveal]:not([data-quiet]) .moment-toggle').waitFor();
    if (!await page.locator('.moment-body').isVisible()) await page.locator('.moment-toggle').click({timeout: 5000});
    await page.locator('.moment-body').waitFor();
  };
  try {
    await page.goto(url, { waitUntil: 'commit' });
    await root.waitFor({ timeout: 90000 });
    assert.match(await page.title(), /LuBirth/);
    assert.ok(page.url().includes('/LuBirth/'));
    assert.equal(await page.locator('vite-error-overlay,[role=alert]').count(), 0);
    await click('填写时刻');
    await page.getByLabel('出生日期', { exact: true }).fill('1998-10-05');
    await page.getByLabel('出生钟点', { exact: true }).fill('19:30');
    await click('查看出生合照');
    await openMoment();
    const origin = await page.evaluate(() => window.__luBirthJourney.state.current.utc);
    assert.equal(Date.parse(origin), Date.parse('1998-10-05T11:30Z'));
    await click('相近月相');
    const rows = page.locator('.moon-pairing-rows > button');
    await rows.first().waitFor();
    assert.equal(await rows.count(), 3);
    assert.match(await rows.first().innerText(), /承天寺夜游[\s\S]+月相进度[\s\S]+太阳在地平线下/);
    await checkPanel();
    await shot('pair');
    await rows.first().click();
    const result = page.locator('.journey-comparison');
    assert.match(await result.innerText(), /太阳在地平线下/);
    assert.match(await page.locator('.journey-passage').innerText(), /月色入戶/);
    await checkPanel();
    await shot('passage');
    await page.locator('.journey-time-settings summary').click();
    await page.locator('input[name=history-clock]').fill('12:00');
    await page.waitForFunction(() => !document.querySelector('.journey-comparison')?.textContent.includes('太阳在地平线下'));
    assert.doesNotMatch(await result.innerText(), /太阳在地平线下/);
    await click('恢复演示钟点');
    assert.match(await result.innerText(), /太阳在地平线下/);
    await page.keyboard.press('Escape');
    await rows.first().waitFor();
    assert.ok(await rows.first().evaluate(el => el === document.activeElement));
    await click('查看全部相近月相 →');
    await page.locator('#history-search').waitFor();
    assert.ok(await page.locator('.journey-records > button').count() > 3);
    await click('清除筛选');
    await page.locator('#history-search').fill('王羲之');
    await page.locator('.journey-record-source').filter({hasText:'王羲之'}).first().waitFor();
    await checkPanel();
    await shot('search');
    await page.locator('#history-search').fill('月色入户');
    await page.locator('.journey-record-source').filter({hasText:'月色入戶'}).first().waitFor();
    await page.locator('.journey-records > button').first().click();
    await click('观看地月合照');
    await openMoment();
    assert.match(await page.locator('.moment-connection').innerText(), /月面受光 · 出生时/);
    assert.match(await page.locator('.moment-passage').innerText(), /月色入戶/);
    const historic = await page.evaluate(() => window.__luBirthJourney.state.current.utc);
    assert.match(historic, /^1083-/);
    await shot('history');
    await page.evaluate(() => {
      window.covers = [];
      new MutationObserver(records => {
        for (const record of records) for (const node of record.addedNodes) {
          if (node.tagName === 'CANVAS') window.covers.push([node.width, node.height]);
        }
      }).observe(document.querySelector('.moment-dissolve'), { childList: true });
    });
    await click('从此地观天');
    await page.waitForFunction(() => window.getLuBirthSkySpatialState?.().skyReady);
    await page.locator('.moment-dissolve canvas').waitFor({ state:'detached' });
    assert.equal(await page.evaluate(() => window.getLuBirthSkySpatialState().utc), historic);
    if (!await button('← 地月').isVisible() || await root.getAttribute('data-quiet')) await (mobile ? page.touchscreen.tap(65, 275) : page.mouse.click(65, 275));
    await click('← 地月');
    await openMoment();
    const frames = await page.evaluate(() => window.covers);
    assert.equal(frames.length, mobile ? 0 : 2, 'one still per direction, none with reduced motion');
    assert.ok(frames.every(([w, h]) => w * h > 0 && w * h <= 1502000));
    await click('回到我的天空');
    await openMoment();
    assert.equal(await page.evaluate(() => window.__luBirthJourney.state.current.utc), origin);
    assert.ok(await button('相近月相').isVisible() && await button('再看 1083 年').isVisible());
    await shot('return');
    assert.deepEqual(errors, []);
    console.log('PASS', width, page.url(), 'birth, pairing, source, hour correction, focus, search, sky and return');
  } catch (error) {
    console.error(width, errors.slice(0,4), (await page.locator('body').innerText()).slice(0,500));
    await shot('failed');
    throw error;
  } finally { await page.close(); }
}
// At night a black gap in the snapshot can be hard to see. Use noon and
// aim below the horizon to expose the sky surface's CSS background.
async function checkDaylightReturn(browser) {
  const page = await browser.newPage({
    viewport: { width: 1152, height: 740 }, locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai', reducedMotion: 'no-preference',
  });
  try {
    await page.route('**/*.mp3*', route => route.abort());
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(60000);
    await page.clock.setFixedTime(new Date('2026-04-21T04:30:00Z'));
    const earth = page.locator('[data-view=earth]:not([data-composing]):not([data-opening])');
    const click = name => page.getByRole('button', { name, exact: true }).first().click();
    const openSky = async () => {
      await click('观天');
      await page.waitForFunction(() => window.getLuBirthSkySpatialState?.().skyReady);
      await page.locator('.moment-dissolve canvas').waitFor({ state: 'detached' });
    };
    const orientation = () => page.evaluate(() => window.__luBirthJourney.skyView.orientation);
    await page.goto(url, { waitUntil: 'commit' });
    await earth.waitFor();
    await openSky();
    await page.locator('.sky-canvas canvas').focus();
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowRight');
    for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowDown');
    await page.waitForFunction(() => window.__luBirthJourney.skyView?.orientation.altitude === -30);
    const before = await orientation();
    const ground = await page.evaluate(() => {
      const rgb = getComputedStyle(document.querySelector('.sky-spike')).backgroundColor;
      const observer = new MutationObserver(() => {
        const still = document.querySelector('.moment-dissolve canvas');
        if (!still) return;
        observer.disconnect();
        window.returnPixel = [...still.getContext('2d')
          .getImageData(Math.floor(still.width / 2), still.height - 3, 1, 1).data];
      });
      observer.observe(document.querySelector('.moment-dissolve'), { childList: true });
      return rgb.match(/\d+/g).map(Number);
    });
    assert.ok(ground.some(channel => channel > 0));
    await click('地月');
    await earth.waitFor();
    assert.deepEqual(await page.evaluate(() => window.returnPixel), [...ground, 255]);
    await openSky();
    assert.deepEqual(await orientation(), before);
    assert.deepEqual(errors, []);
    console.log('PASS daytime ground and restored camera', ground, before);
  } finally { await page.close(); }
}

(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH, args: ['--mute-audio',
    ...(process.env.LUBIRTH_METAL ? ['--use-angle=metal', '--enable-gpu'] : ['--enable-unsafe-swiftshader'])]});
  try {
    for (const width of [390, 1200]) await check(browser, width);
    await checkDaylightReturn(browser);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
