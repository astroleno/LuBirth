// A synthetic Shanghai birth and a real historical record. No personal location.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const url = process.argv[2] || 'http://127.0.0.1:5327/LuBirth/';

async function test(browser, width) {
  const star = process.env.BIRTH_GUIDE === '1';
  const mobile = width < 600;
  const page = await browser.newPage({
    viewport: { width, height: mobile ? (width < 360 ? 568 : 844) : 740 },
    isMobile: mobile, hasTouch: mobile, reducedMotion: mobile ? 'reduce' : 'no-preference',
    locale: 'zh-CN', timezoneId: 'Asia/Shanghai',
  });
  const errors = [];
  let delayed = false;
  // Deliberately deliver the invitation after the original idle interval.
  if (width < 360) {
    await page.route(/\/birthStories[-.].*js$/, async route => {
      await page.locator('[data-reveal=intro] .moment-caption').waitFor();
      await page.waitForTimeout(8100);
      delayed = true;
      await route.continue();
    });
  }
  await page.route('**/*.mp3*', r => r.fulfill({
    path: join(__dirname, '..', 'public', 'bgm', 'Epic Mountain - The Egg.mp3'),
    headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'audio/mpeg',
  }));
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (/Shader Error|VALIDATE_STATUS false/.test(m.text())) errors.push(m.text()); });
  page.setDefaultTimeout(60000);
  const click = async name => {
    console.log(width, name);
    await page.getByRole('button', { name, exact: true }).first().click({ timeout: 18000 });
  };
  const shot = async name => {
    if (!process.env.SHOTS) return;
    if (name !== 'error') await page.waitForTimeout(mobile ? 120 : 1450);
    await page.screenshot({ path: join(process.env.SHOTS, (star ? 'guide-' : 'story-') + name + '-' + width + '.png') });
  };
  const wake = async () => {
    if (!await page.locator('[data-reveal]:not([data-quiet]) .sky-pair').count())
      await (mobile ? page.touchscreen.tap(44, 175) : page.mouse.click(44, 175));
    await page.locator('.sky-pair button').first().waitFor();
  };
  const verifySky = async utc => {
    await page.waitForFunction(epoch => {
      const sky = window.getLuBirthSkySpatialState?.();
      return sky?.skyReady && sky.utc === epoch;
    }, utc);
    await page.locator('.moment-dissolve canvas').waitFor({ state: 'detached' });
  };
  try {
    await page.goto(url, { waitUntil: 'commit' });
    await page.locator('[data-experience-root]:not([data-opening]):not([data-composing])').waitFor({ timeout: 120000 });
    await click('填写时刻');
    await page.getByLabel('出生日期', { exact: true }).fill(star ? '1998-01-01' : '1998-10-04');
    await page.getByLabel('出生钟点', { exact: true }).fill('19:30');
    await click('查看出生合照');
    const lead = page.locator('.moment-intro .moon-invitation');
    await lead.waitFor();
    await page.locator('[data-reveal=intro]:not([data-quiet]) .moon-invitation').first().waitFor();
    assert.match(await lead.innerText(), /苏轼的黄州之夜/);
    const birth = await page.evaluate(() => window.__luBirthJourney.state.birth.utc);
    await shot('invite');
    await lead.click();
    const story = page.locator('.birth-story');
    await story.waitFor();
    assert.match(await story.innerText(), /月色入戶/);
    assert.match(await story.innerText(), /黄州（地区代表点）/);
    assert.match(await story.innerText(), /21:00 演示/);
    assert.match(await story.innerText(), /月圆了 [\d,]+ 回/);
    if (star) assert.match(await story.innerText(), /参宿七都在东南方/);
    assert.equal(await story.locator('svg').count(), 2);
    assert.ok(await story.evaluate(e => e.scrollWidth <= innerWidth && e.getBoundingClientRect().right <= innerWidth + 1));
    if (width < 360) {
      assert.ok(delayed, 'the production chunk was actually delayed');
      assert.ok(await story.evaluate(e => e.getBoundingClientRect().top >= innerHeight * .37 && e.scrollHeight <= e.clientHeight + 1),
        'keep the entire short story below the Moon on the 320px portrait');
    }
    await shot('reading');
    if (mobile) {
      await click('换一篇');
      const other = await story.innerText();
      assert.doesNotMatch(other, /苏轼的黄州之夜|月色入戶|去黄州看天空/);
      if (star) assert.doesNotMatch(other, /苏轼/);
      else {
        // The new Mid-Autumn entry is another night by the same writer.
        assert.match(other, /密州月下的兄弟/);
        assert.match(other, /1076\.09\.21/);
        assert.match(other, /月亮都在东南方/);
        assert.match(other, /去密州看天空/);
      }
      assert.equal(await page.evaluate(() => window.__luBirthJourney.state.birth.utc), birth);
      await shot('other');
      await click('‹ 回到出生题记');
      await page.locator('.moment-body .moon-invitation').click();
    }
    await click('去黄州看天空 →');
    await page.locator('.moment-intro .intro-sky').waitFor();
    const old = await page.evaluate(() => window.__luBirthJourney.state.current.utc);
    assert.match(old, /^1083-/);
    assert.match(await page.locator('.moment-intro').innerText(), /相與步於中庭/);
    await shot('arrival');
    await page.locator('.intro-sky').click();
    const verifyGuide = async (azimuth, altitude) => {
      await page.waitForFunction(([az, alt]) => {
        const sky = window.__skySpike;
        return window.__luBirthJourney.transfer?.targetId === 'hip:24436' && sky?.orientation
          && Math.abs(sky.orientation.azimuth - az) < 0.1 && Math.abs(sky.orientation.altitude - alt) < 0.1;
      }, [azimuth, altitude], { timeout: 10000 });
      assert.equal(await page.locator('.sky-guide').getAttribute('aria-pressed'), 'true');
    };
    await verifySky(old);
    await wake();
    if (star) await verifyGuide(126.51, 31.85);
    await shot('then');
    await wake();
    await click('我出生时');
    await verifySky(birth);
    assert.match(await page.locator('.sky-epoch').innerText(), /你出生时的天空/);
    assert.doesNotMatch(await page.locator('.sky-epoch').innerText(), /演示/);
    if (star) await verifyGuide(125.78, 32.52);
    await shot('birth');
    await wake();
    await click('1083 年');
    await verifySky(old);
    assert.match(await page.locator('.sky-epoch').innerText(), /黄州/);
    if (star) {
      await verifyGuide(126.51, 31.85);
      await click('定位月亮');
      assert.equal(await page.locator('.sky-guide').getAttribute('aria-pressed'), 'false');
      await click('定位参宿七');
      await verifyGuide(126.51, 31.85);
    }
    await wake();
    await click('我出生时');
    await verifySky(birth);
    await wake();
    await click('← 地月');
    await lead.waitFor();
    assert.equal(await page.evaluate(() => window.__luBirthJourney.state.current.utc), birth);
    await lead.click();
    await click('史料与钟点');
    await page.locator('[data-history-record="dsh:H033"]').waitFor();
    await shot('source');
    assert.deepEqual(errors, []);
    console.log('PASS', width, 'birth → historical night → both skies → birth → sources');
  } catch (e) {
    console.log(errors, await page.locator('body').innerText().catch(() => ''));
    await shot('error');
    throw e;
  } finally { await page.close(); }
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--mute-audio',
    ...(process.env.LUBIRTH_METAL ? ['--use-angle=metal', '--enable-gpu'] : ['--enable-unsafe-swiftshader'])] });
  try {
    for (const w of (process.env.WIDTHS || '390,1200').split(',')) await test(browser, Number(w));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
