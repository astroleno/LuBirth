// Production preview with playwright-core on NODE_PATH. No device location is read.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const url = process.argv[2] || process.env.LOCAL_URL || 'http://localhost:4199/LuBirth/';
const instant = '2026-04-21T10:20:00.000Z';
const cases = ['granted', 'prompt', 'denied', 'unavailable', 'timeout', 'invalid', 'blocked', 'ink',
  'hangzhou', 'cancel', 'restricted', 'slowClock'];

async function test(browser, mode) {
  const wide = ['prompt', 'unavailable', 'blocked'].includes(mode);
  const width = wide ? 1200 : 390, height = wide ? 700 : 844;
  const motion = ['granted', 'prompt'].includes(mode);
  const page = await browser.newPage({ viewport: { width, height }, locale: 'zh-CN',
    isMobile: !wide, hasTouch: !wide, reducedMotion: motion ? 'no-preference' : 'reduce',
    timezoneId: mode === 'hangzhou' ? 'Asia/Shanghai' : 'America/New_York',
    ...(mode === 'granted' ? { permissions: ['geolocation'], geolocation: { latitude: 40.7128, longitude: -74.006 } } : {}) });
  page.setDefaultTimeout(45000);
  const errors = [], requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (/Shader Error|VALIDATE_STATUS false/.test(msg.text())) errors.push(msg.text()); });
  await page.route('**/*.mp3*', route => route.abort());
  page.on('request', r => requests.push(r.url()));
  // On production builds, warm-up starts as soon as the phase caption
  // opens. The subsequent tap must not mount the sky without its stylesheet.
  const slowSky = mode === 'hangzhou' && process.env.SLOW_SKY_CSS === '1';
  let delayed = false;
  if (slowSky) await page.route(/\/main-[^/]+\.css(?:\?.*)?$/, async route => {
    await page.waitForTimeout(2300);
    delayed = true;
    await route.continue();
  });
  // Hold only the optional portrait sky. Earth and Moon must still open
  // at the chosen location. Saving must wait for the matching star frame.
  const slowStars = mode === 'granted' && process.env.SLOW_BACKGROUND === '1';
  let resumeStars, heldStars = false;
  if (slowStars) {
    const pause = new Promise(resolve => { resumeStars = resolve; });
    await page.route(/\/skyModel-[^/]+\.js$/, async route => {
      heldStars = true;
      await pause;
      await route.continue();
    });
  }
  let resumeClock;
  const overlapped = new Set();
  if (mode === 'timeout') {
    await page.exposeFunction('checkOverlap', () => [...overlapped]);
    page.on('request', request => {
      const chunk = /\/(SimpleTest|AstronomicalSky)(?:-|\.)/.exec(new URL(request.url()).pathname);
      if (chunk) overlapped.add(chunk[1]);
    });
  }
  if (mode === 'slowClock') {
    // Hold the on-demand Temporal module while the user revises the date.
    const pending = new Promise(resolve => { resumeClock = resolve; });
    await page.route(/\/assets\/index\.esm-[^/]+\.js/, async route => {
      await pending;
      await route.continue();
    });
  }
  await page.addInitScript(mode => {
    window.locateCalls = 0;
    if (mode !== 'granted') {
      Object.defineProperty(navigator, 'permissions', { value: mode === 'blocked' ? undefined : {
        query: async () => ({ state: ['prompt', 'ink', 'cancel'].includes(mode) ? 'prompt'
          : ['denied', 'slowClock'].includes(mode) ? 'denied' : 'granted' }),
      } });
      Object.defineProperty(navigator, 'geolocation', mode === 'restricted'
        ? { get() { throw new DOMException('Blocked', 'SecurityError'); } } : { value: {
        getCurrentPosition(success, error) {
          window.locateCalls++;
          if (mode === 'timeout') setTimeout(async () => {
            window.loadingWhileLocating = await window.checkOverlap();
          }, 1200);
          if (mode === 'unavailable') return error({ code: 2 });
          if (mode === 'hangzhou') return success({ coords: { latitude: 30.2815, longitude: 120.1522 } });
          if (mode === 'cancel') {
            window.completePosition = () => success({ coords: { latitude: 40.7128, longitude: -74.006 } });
            return;
          }
          setTimeout(() => success({ coords: { latitude: mode === 'invalid' ? 95 : 40.7128, longitude: -74.006 } }),
            mode === 'timeout' ? 2500 : 20);
        },
      } });
    }
    if (mode === 'hangzhou') {
      const sky = new MutationObserver(() => {
        const el = document.querySelector('.sky-spike');
        if (!el) return;
        window.firstSkyStyle = getComputedStyle(el).position;
        sky.disconnect();
      });
      sky.observe(document, { childList: true, subtree: true });
    }
    // Read both lines in one browser task. On a warm GPU the opening can
    // finish between Playwright calls, detaching nodes from computed style.
    const opening = new MutationObserver(() => {
      const wordmark = document.querySelector('.opening-wordmark');
      if (!wordmark?.querySelector('small')) return;
      window.titleSample = ['b', 'small'].map(tag => {
        const el = wordmark.querySelector(tag), style = getComputedStyle(el);
        return { text: el.textContent, font: style.fontFamily, animation: style.animationName };
      });
      opening.disconnect();
    });
    if (mode !== 'ink') opening.observe(document, { childList: true, subtree: true });
    new MutationObserver(() => {
      if (window.firstObserver || !document.querySelector('[data-experience-root]:not([data-opening]):not([data-composing])')) return;
      window.firstObserver = window.getLuBirthSpatialState?.().observer;
    }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-opening', 'data-composing'] });
  }, mode);
  const shot = async key => {
    if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, key + '-' + width + '.png') });
  };
  const press = name => page.getByRole('button', { name, exact: true }).first().click();
  const verify = async local => {
    const [e, framing] = await page.evaluate(() => [getLuBirthSpatialState(), getLuBirthPerformance().framing]);
    assert.equal(e.utc, instant);
    assert.equal(e.observer.latitude, mode === 'hangzhou' ? 30.28 : local ? 40.71 : 31.2304);
    assert.equal(e.observer.longitude, mode === 'hangzhou' ? 120.15 : local ? -74.01 : 121.4737);
    assert.ok(e.earthReady && e.moonCount === 1 && e.portraitProjection === 1);
    assert.equal(e.moonFrameKey, e.observerKey);
    assert.ok(Math.abs(framing.earthCenterNdc[0]) < .002 && Math.abs(framing.moonNdc[0]) < .002);
    assert.ok(e.markerNdc && Math.abs(e.markerNdc[0]) < .002 && e.markerNdc[1] > -.9 && e.markerNdc[1] < .1);
    assert.ok(Math.abs((1 + e.moonSunDirectionView[2]) / 2 - e.phaseFraction) < .00001,
      'portrait lighting ' + e.moonSunDirectionView + ' for fraction ' + e.phaseFraction);
    const text = await page.locator('.current-moment').innerText();
    assert.ok(text.includes(local ? '06:20' : '18:20'), text);
    assert.ok(text.includes(mode === 'hangzhou' ? '杭州附近' : local ? '当前位置' : '上海'), text);
    assert.ok(text.includes('蛾眉月'), text);
    return e;
  };
  try {
    await page.clock.setFixedTime(new Date(instant));
    await page.goto(url + (mode === 'ink' ? '?opening=ink' : ''), { waitUntil: 'commit' });
    if (mode === 'ink') await page.locator('.loading-handwriting').first().waitFor({ state: 'attached' });
    else {
      const heading = await (await page.waitForFunction(() => window.titleSample)).jsonValue();
      assert.equal(heading[0].text, 'LuBirth');
      assert.equal(heading[1].text, 'Moon Earth You');
      for (const { font } of heading) {
        assert.match(font, /sans-serif$/);
        assert.doesNotMatch(font, /Georgia|Times New Roman|(?:^|,\s*)serif\b/i);
      }
      if (!motion) assert.equal(heading[0].animation, 'none');
      if (motion) {
        await page.waitForFunction(() => {
          const tag = document.querySelector('.opening-wordmark small');
          return tag && Number(getComputedStyle(tag).opacity) > .94;
        });
        await shot('opening');
      }
    }
    const ready = page.locator('[data-experience-root]:not([data-opening]):not([data-composing])');
    await ready.waitFor({ timeout: 90000 });
    if (process.env.RELEASE) assert.ok(await page.locator('script[src*="' + process.env.RELEASE + '/assets/"]').count());
    const initial = await verify(mode === 'granted');
    if (slowStars) {
      assert.ok(heldStars, 'the star module is still waiting');
      assert.equal(initial.backgroundKey, null);
      assert.equal(initial.starCount, 0);
      assert.equal(await page.evaluate(() => window.__luBirthCaptureReady), false);
      await shot('waiting-for-stars');
      resumeStars();
      await page.waitForFunction(() => {
        const state = getLuBirthSpatialState();
        return window.__luBirthCaptureReady && state.starCount > 0
          && state.backgroundKey === state.frame.key && state.starFrameKey === state.frame.key;
      });
      assert.equal((await verify(true)).observerKey, initial.observerKey);
      console.log('Correct portrait before star response, matching sky before capture');
    }
    if (mode === 'timeout') {
      assert.deepEqual((await page.evaluate(() => window.loadingWhileLocating))?.sort(),
        ['AstronomicalSky', 'SimpleTest'], 'Earth and stars should start before location times out');
      assert.ok(!requests.some(s => /\/(?:main-|JourneyPanel-).*\.js/.test(s)), 'secondary views loaded before interaction');
    }
    if (mode === 'hangzhou') assert.ok(!requests.some(s => s.includes('simple.csv')), 'location name waited on the CSV');
    const first = await page.evaluate(() => window.firstObserver);
    assert.deepEqual(first, initial.observer);
    if (mode !== 'granted') assert.equal(await page.evaluate(() => window.locateCalls),
      ['timeout', 'unavailable', 'invalid', 'hangzhou'].includes(mode) ? 1 : 0);
    if (mode === 'restricted') assert.equal(await page.locator('.current-locate').count(), 0);
    await page.waitForTimeout(1200);
    await verify(mode === 'granted');
    await shot('landing-' + mode);
    if (mode === 'slowClock') {
      await press('填写时刻');
      const date = page.locator('input[type=date]');
      const time = page.locator('input[type=time]');
      await date.fill('2026-04-21');
      await time.fill('12:30');
      const submit = page.getByRole('button', { name: '查看出生合照', exact: true });
      await page.locator('.birth-submit [role=status]').filter({ hasText: '正在核对当地钟点' }).waitFor();
      assert.ok(await submit.isDisabled());
      await date.fill('2000-01-21');
      await time.fill('22:00');
      assert.equal(await submit.getAttribute('aria-busy'), 'true');
      assert.ok(requests.some(s => s.includes('/assets/index.esm-')));
      resumeClock();
      await submit.click();
      await page.locator('[data-immersed][data-resting]').waitFor();
      const saved = '2000-01-21T14:00:00.000Z';
      assert.equal(await page.evaluate(() => getLuBirthSpatialState().utc), saved);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await ready.waitFor({ timeout: 90000 });
      assert.equal(await page.evaluate(() => getLuBirthSpatialState().utc), saved);
      assert.equal(await page.evaluate(() => window.__luBirthJourney.state.current.source.kind), 'birth');
    }
    if (mode === 'cancel') {
      await press('使用当前位置');
      await press('填写时刻');
      await page.locator('input[type=date]').waitFor();
      await page.evaluate(() => window.completePosition());
      await page.waitForTimeout(500);
      assert.equal(await page.evaluate(() => window.__luBirthJourney.state.current.observer.name), '上海');
      assert.ok(await page.locator('input[type=date]').isVisible());
    }
    if (mode === 'prompt') {
      await press('使用当前位置');
      await page.waitForFunction(() => window.getLuBirthSpatialState?.().observer.latitude === 40.71);
      await ready.waitFor();
      await verify(true);
      assert.equal(await page.evaluate(() => window.locateCalls), 1);
    }
    if (mode === 'hangzhou') {
      await page.locator('.current-phase').click();
      await press('查看真实月位');
      const aimed = fov => page.waitForFunction(angle => {
        const sky = window.getLuBirthSkySpatialState?.();
        return sky?.skyReady && sky.cameraFov === angle && sky.moonNdc && Math.hypot(...sky.moonNdc.slice(0, 2)) < .002;
      }, fov);
      await aimed(25);
      await page.locator('.sky-moon-guide').waitFor();
      const canvas = page.locator('.sky-canvas canvas[data-engine]').first();
      const rect = await canvas.boundingBox();
      if (slowSky) await shot('dusk-layout');
      assert.equal(await page.evaluate(() => window.firstSkyStyle), 'relative',
        'the first sky mount must already have its styles');
      assert.ok(rect && rect.width >= width - 1 && rect.height >= height - 1,
        'sky should fill the viewport on its first ready frame, got ' + JSON.stringify(rect));
      if (slowSky) assert.ok(delayed, 'the sky CSS response must finish before presenting the Moon');
      const close = await page.evaluate(() => getLuBirthSkySpatialState());
      assert.equal(close.placement, 'physical');
      assert.match(await page.locator('.experience-moon-bearing').innerText(), /高度 \d+°/);
      // Sample the unlit portion and nearby sky at equal altitude in the
      // known dusk crescent. The Moon can mask stars but not foreground air.
      const pixels = await page.screenshot({ clip: { x: width/2 - 16, y: height/2 - 4, width: 32, height: 8 } });
      const [dark, air] = await page.evaluate(async bytes => {
        const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
        const ctx = new OffscreenCanvas(32,8).getContext('2d');
        ctx.drawImage(image,0,0);
        return [16,3].map(x => ctx.getImageData(x,2,1,1).data[2]);
      }, Array.from(pixels));
      assert.ok(air > 40 && dark >= air - 2, 'dark face must not cut a hole in the twilight sky');
      await press('看周围星空');
      await aimed(85);
      assert.equal(await page.locator('.sky-moon-guide').count(), 0);
      const wideSky = await page.evaluate(() => getLuBirthSkySpatialState());
      assert.equal(wideSky.moonAngularRadius, close.moonAngularRadius);
      assert.deepEqual(wideSky.moonDirection, close.moonDirection);
      await press('对准月亮');
      await aimed(25);
      await press('地月');
      await page.locator('.current-phase').waitFor();
      // Returning from the sky can present a centered preview before both
      // base maps have decoded. Check that frame as well as the textured one.
      const [preview, frame] = await page.evaluate(() => [getLuBirthSpatialState(), getLuBirthPerformance().framing]);
      assert.ok(preview.geometryReady && preview.moonCount === 1 && preview.portraitProjection === 1);
      assert.equal(preview.utc, instant);
      assert.equal(preview.moonFrameKey, initial.observerKey);
      assert.ok(Math.abs(frame.earthCenterNdc[0]) < .002 && Math.abs(frame.moonNdc[0]) < .002);
      await page.waitForFunction(() => window.getLuBirthSpatialState?.().earthReady);
      await verify(false);
      await press('观天');
      await aimed(85);
    }
    if (motion) {
      const phase = page.locator('.current-phase');
      assert.equal(await phase.getAttribute('aria-expanded'), 'false');
      const homeMoon = await page.evaluate(() => getLuBirthPerformance().framing.moonNdc);
      const cx = (1 + homeMoon[0]) * width / 2, cy = (1 - homeMoon[1]) * height / 2;
      assert.ok((await phase.boundingBox()).height >= 44);
      if (wide) {
        const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await page.mouse.move(cx, cy);
        await page.locator('canvas[data-moment-hit]').waitFor();
        await page.mouse.down();
        await page.mouse.move(cx + 22, cy + 4, { steps: 3 });
        await page.mouse.move(cx, cy);
        await page.mouse.up();
        await settle();
        assert.equal(await phase.getAttribute('aria-expanded'), 'false', 'out-and-back drag');
        await page.mouse.down();
        await page.waitForTimeout(850);
        await page.mouse.up();
        await settle();
        assert.equal(await phase.getAttribute('aria-expanded'), 'false', 'long press');
        await page.mouse.click(cx, cy);
      } else await page.touchscreen.tap(cx, cy);
      await page.locator('.current-phase[aria-expanded=true]').waitFor();
      assert.match(await page.locator('.current-moon').innerText(), /受光 21%/);
      await page.waitForTimeout(400);
      await shot('home-facts');
      await page.keyboard.press('Escape');
      await page.locator('.current-phase[aria-expanded=false]').waitFor();
      await phase.click();
      await page.locator('.current-moon').waitFor();
      await phase.click();
      await page.locator('.current-moon').waitFor({ state: 'hidden' });
      await press('沉浸');
      await page.locator('[data-immersed][data-reveal=intro]').waitFor();
      await page.waitForTimeout(1100);
      await shot('immersion');
      await page.locator('[data-immersed][data-resting]').waitFor();
      await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('.experience-chrome')).opacity) < .005);
      const ndc = await page.evaluate(() => getLuBirthPerformance().framing.moonNdc);
      const x = (1 + ndc[0]) * width / 2, y = (1 - ndc[1]) * height / 2;
      if (wide) await page.mouse.click(x, y); else await page.touchscreen.tap(x, y);
      await page.locator('[data-reveal=moment] .current-moon').waitFor();
      await page.waitForTimeout(900);
      await shot('moon-facts');
      await page.keyboard.press('Escape');
      await verify(true);
      if (await phase.getAttribute('aria-expanded') !== 'true') await phase.click();
      assert.match(await page.locator('.current-moon').innerText(), /当地月亮在地平线下，合影展示此刻月相/);
      await press('查看真实月位');
      await page.waitForFunction(() => window.getLuBirthSkySpatialState?.().skyReady);
      const sky = await page.evaluate(() => getLuBirthSkySpatialState());
      assert.equal(sky.placement, 'physical');
      assert.equal(+new Date(sky.utc), +new Date(instant));
      await page.getByText(/查看地平线下的天空/).first().waitFor();
      assert.match(await page.locator('.experience-moon-bearing').innerText(), /高度 -.*地平线下/);
      await shot('real-moon');
      await press('地月');
      await page.locator('[data-view=earth]:not([data-composing]) .current-phase').waitFor();
      await page.waitForFunction(() => window.getLuBirthSpatialState?.().earthReady);
      await verify(true);
    }
    assert.ok(!requests.some(s => /40\.71|-74\.00|-74\.01|30\.28|120\.15/.test(s)), 'coordinates in network request');
    if (mode !== 'ink') assert.ok(!requests.some(s => s.includes('/keepsake/')), 'unexpected ink download');
    assert.deepEqual(errors, []);
    console.log('PASS', mode, width, initial.observer, initial.phaseFraction, initial.markerNdc[0]);
  } catch (error) {
    console.log('failed', mode, errors, await page.evaluate(() => document.body.innerText.slice(0, 270)));
    await shot('failed-' + mode);
    throw error;
  } finally {
    resumeClock?.();
    resumeStars?.();
    if (slowSky || slowStars) await page.unrouteAll({ behavior: 'wait' });
    await page.close();
  }
}
(async () => {
  const angle = process.env.LUBIRTH_METAL ? ['--use-angle=metal', '--enable-gpu'] : ['--enable-unsafe-swiftshader'];
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: [...angle, '--mute-audio'] });
  try { for (const mode of cases) if (!process.env.SCENARIOS || process.env.SCENARIOS.split(',').includes(mode)) await test(browser, mode); }
  finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
