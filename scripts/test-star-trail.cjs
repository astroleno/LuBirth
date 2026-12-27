// A synthetic Shanghai birth and a real historical record. No personal location.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const url = process.argv[2] || 'http://127.0.0.1:5327/LuBirth/';

async function test(browser, width) {
  const summer = width === 375;
  const direct = summer || width === 320 || process.env.DIRECT === '1';
  const mobile = width < 600;
  const page = await browser.newPage({
    viewport: { width, height: mobile ? (width < 360 ? 568 : 844) : 740 },
    isMobile: mobile, hasTouch: mobile, reducedMotion: mobile ? 'reduce' : 'no-preference',
    locale: 'zh-CN', timezoneId: 'Asia/Shanghai',
  });
  const errors = [];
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
    await page.screenshot({ path: join(process.env.SHOTS, 'trail-' + name + '-' + width + '.png') });
  };
  const wake = async () => {
    if (!await page.locator('[data-reveal]:not([data-quiet]) .star-steps').count())
      await (mobile ? page.touchscreen.tap(44, 175) : page.mouse.click(44, 175));
    await page.locator('.star-steps .step-on').waitFor();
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
    await page.getByLabel('出生日期', { exact: true }).fill(summer ? '1998-07-01' : '1998-01-01');
    await page.getByLabel('出生钟点', { exact: true }).fill(summer ? '22:00' : '19:30');
    await click('查看出生合照');
    const lead = page.locator('.moment-intro .moon-invitation');
    await lead.waitFor();
    await page.locator('[data-reveal=intro]:not([data-quiet]) .moon-invitation').first().waitFor();
    const birth = await page.evaluate(() => window.__luBirthJourney.state.birth.utc);
    if (direct) {
      await page.locator('.moment-intro .intro-sky').click();
      await verifySky(birth);
      await page.locator('.star-steps .step-on').waitFor();
      const memory = page.locator('.birth-sky-reading');
      await memory.waitFor();
      if (summer) {
        assert.match(await memory.innerText(), /再过约 37 分钟/);
        assert.match(await memory.innerText(), /22:37/);
      } else assert.match(await memory.innerText(), /相差不到一度/);
      assert.equal(await page.evaluate(() => window.getLuBirthSkySpatialState().utc), birth);
      await shot('first');
      await page.locator('.star-steps .step-on').click();
    } else {
      await lead.click();
      await click('去黄州看天空 →');
      await page.locator('.moment-intro .intro-sky').click();
    }
    await page.locator('.star-passage').waitFor();
    const original = await page.locator('.sky-canvas canvas[data-engine]').first().elementHandle();
    const stops = [];
    async function check(remember = true) {
      const moment = await page.evaluate(() => window.__luBirthJourney.state.current);
      await verifySky(moment.utc);
      await wake();
      const id = moment.source.recordId;
      const locked = await page.evaluate(() => window.__luBirthJourney.transfer.targetId);
      const name = await page.locator('.sky-guide').innerText();
      console.log(width, id, locked, name, await page.locator('.step-on').innerText());
      assert.ok(await original.evaluate(node => node.isConnected), 'canvas kept through travel');
      assert.equal(await page.locator('.experience-sky-notes:visible').count(), 0,
        'a separate lunar notice must never cover the story');
      assert.equal(locked, stops[0]?.locked ?? (summer ? 'hip:102098' : 'hip:24436'));
      assert.match(name, summer ? /天津四/ : /参宿七/);
      assert.equal(await page.locator('.sky-guide').getAttribute('aria-pressed'), 'true');
      assert.equal(await page.evaluate(() => window.__luBirthJourney.state.birth.utc), birth);
      assert.ok(await page.locator('.star-steps, .sky-epoch, .star-passage').evaluateAll(nodes =>
        nodes.length === 3 && nodes.every(n => {
          const r = n.getBoundingClientRect();
          return r.left >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && r.top >= -1;
        })), 'reading and controls inside viewport');
      const link = page.locator('.passage-echo');
      assert.match(await link.innerText(), /你/);
      if (page.viewportSize().height > 510) {
        assert.ok(await link.isVisible());
        assert.ok(await page.locator('.star-passage').evaluate(el =>
          el.getBoundingClientRect().bottom < innerHeight * .5 - 3), 'reading clear of the guide star ' + id);
      }
      const hint = await page.locator('.step-on .star-thread').innerText();
      assert.ok(hint.trim());
      if (page.viewportSize().height > 510) {
        const tail = page.locator('.star-passage .passage-tail');
        if (await tail.count()) assert.ok(await tail.isVisible(), 'show the ending in portrait');
      }
      assert.ok(await page.locator('.star-destination').evaluate(n =>
        n.getBoundingClientRect().height < 2 * parseFloat(getComputedStyle(n).fontSize)), 'destination and arrow stay together');
      assert.ok(await page.locator('.step-on').evaluate(el =>
        el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth + 1));
      assert.equal(await page.locator('.birth-sky-reading').count(), 0);
      if (remember) {
        assert.ok(!stops.some(n => n.id === id));
        stops.push({ id, locked, utc: moment.utc });
      }
      return id;
    }
    const hop = async (back = false) => {
      await wake();
      const old = await page.evaluate(() => window.__luBirthJourney.state.current.utc);
      await page.locator(back ? '.step-back' : '.step-on').click();
      await page.waitForFunction(utc => window.__luBirthJourney.state.current.utc !== utc, old);
    };
    const finish = async image => {
      assert.equal(await page.locator('.step-on').getAttribute('data-return'), 'true');
      assert.ok((await page.locator('.star-thread').innerText()).includes(image));
      await shot('last');
      await hop();
      await verifySky(birth);
      await page.locator('.star-homecoming').waitFor();
      assert.ok((await page.locator('.star-homecoming').innerText()).includes(image));
      const restored = await page.evaluate(() => {
        const { current, birth, beforeHistory } = window.__luBirthJourney.state;
        return [current.source.kind, current.utc, current === birth, beforeHistory,
          window.__luBirthJourney.transfer?.targetId];
      });
      assert.deepEqual(restored, ['birth', birth, true, null, stops[0].locked]);
      assert.equal(await page.locator('.star-passage').count(), 0);
      assert.match(await page.locator('.home-angles').innerText(), summer ? /天津四/ : /参宿七/);
      assert.ok(await page.locator('.star-homecoming').evaluate(el => el.getBoundingClientRect().bottom < innerHeight * .5 - 3));
      assert.ok(await original.evaluate(node => node.isConnected));
      await shot('return');
    };
    if (summer) {
      assert.equal(await check(), 'curated:shizhong-boat');
      assert.match(await page.locator('.star-thread').innerText(), /舟中的父子，海岛上的父女/);
      await shot('boat');
      while (!await page.locator('.step-on[data-return]').count()) {
        await hop();
        const id = await check();
        if (id === 'curated:shen-qixi') {
          const pin = page.locator('.passage-save button');
          await pin.click();
          assert.equal(await pin.getAttribute('aria-pressed'), 'true');
          assert.match(await page.locator('.passage-echo').innerText(), /苏州/);
        }
        if (id.startsWith('curated:') && !['curated:tycho-star','curated:mitchell-comet','curated:luxun-moon','curated:hubble-plate'].includes(id))
          await shot(id.split(':')[1]);
        if (['curated:tycho-star','curated:mitchell-comet','curated:luxun-moon','curated:hubble-plate'].includes(id)) {
          await page.locator('.star-passage > button').click();
          if (id === 'curated:mitchell-comet') {
            await page.locator('.passage-moon .sky-feature-link').waitFor();
            await shot('moon-note');
            await page.locator('.passage-moon .sky-feature-link').click();
            assert.match(await page.locator('.passage-moon').innerText(), /已关闭地平线遮挡/);
          }
          const ref = page.locator('.passage-sources a').first();
          assert.match(await ref.getAttribute('href'), /^https:/);
          await page.locator('.star-passage > button').click();
          await shot(id.split(':')[1]);
        }
      }
      assert.equal(stops[1].id, 'curated:mitchell-comet');
      assert.ok(stops.length === 20);
      assert.ok(['shizhong-boat','tycho-star','walden','mitchell-comet','caroline-comet','mizhou-moon','shen-qixi','zhang-feast','brassey-hilo','luxun-moon','hubble-plate','luyou-lamp','bingxin-letter','moon-goodnight']
        .every(id => stops.some(s => s.id === 'curated:' + id)));
      await finish('七夕的两方印');
      await click('‹ 重读所留');
      assert.equal(await check(false), 'curated:shen-qixi');
      assert.equal(await page.locator('.passage-save button').getAttribute('aria-pressed'), 'true');
      await page.locator('.passage-save button').click();
      assert.equal(await page.locator('.passage-save button').getAttribute('aria-pressed'), 'false');
      await click('我出生时');
      await verifySky(birth);
      await wake();
      await click('← 地月');
      await lead.waitFor();
      assert.equal(await page.evaluate(() => window.__luBirthJourney.state.current.utc), birth);
      assert.deepEqual(errors, []);
      console.log('PASS', width, { direct, stops });
      return;
    }
    assert.equal(await check(), 'dsh:H033');
    await shot('start');
    await page.locator('.star-passage > button').click();
    await page.locator('.passage-sources a').first().waitFor();
    assert.match(await page.locator('.passage-calc').innerText(), /黄州.*太阳仰角/);
    await shot('source');
    await hop();
    assert.equal(await check(), 'dsh:H054');
    assert.equal(await page.locator('.passage-sources').count(), 0);
    await shot('second');
    if (width === 320) {
      await page.setViewportSize({width: 568, height: 320});
      await page.waitForTimeout(350);
      await check(false);
      assert.match(await page.locator('.star-passage button').first().innerText(), /续读/);
      await shot('landscape');
      await page.locator('.star-passage > button').click();
      await shot('landscape-ref');
      await page.setViewportSize({width: 320, height: 568});
    }
    await hop();
    assert.equal(await check(), 'curated:dorothy-lake');
    await shot('third');
    await hop(true);
    assert.equal(await check(false), 'dsh:H054');
    await click('我出生时');
    await verifySky(birth);
    assert.equal(await page.locator('.star-passage').count(), 0);
    const memory = page.locator('.birth-sky-reading');
    await memory.waitFor();
    assert.match(await memory.innerText(), /巴勒莫/);
    assert.equal(await page.evaluate(() => window.__luBirthJourney.state.current.source.recordId), 'dsh:H054');
    await shot('home');
    await click('1801 年');
    await verifySky(stops[1].utc);
    assert.equal(await check(false), 'dsh:H054');
    await hop();
    assert.equal(await check(false), stops[2].id);
    while (!await page.locator('.step-on[data-return]').count()) {
      await hop();
      const id = await check();
      if (id === 'curated:luxun-roof') await shot('roof');
    }
    assert.equal(stops.length, 9);
    await finish('庭中如水的月光');
    await hop();
    assert.equal(await check(false), stops[0].id);
    await click('我出生时');
    await verifySky(birth);
    await wake();
    await click('← 地月');
    await lead.waitFor();
    assert.equal(await page.evaluate(() => window.__luBirthJourney.state.current.utc), birth);
    assert.deepEqual(errors, []);
    console.log('PASS', width, { direct, stops });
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
    for (const w of (process.env.WIDTHS || '390,320,375,1200').split(',')) await test(browser, Number(w));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
