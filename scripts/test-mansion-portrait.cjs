// Run against preview or production with playwright-core on NODE_PATH.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const path = require('node:path');

async function check(browser, width) {
  const viewport = { width, height: ({ 320: 568, 390: 844, 844: 390, 1200: 700 })[width] };
  const page = await browser.newPage({ viewport, locale: 'zh-CN', reducedMotion: 'reduce' });
  await page.route('**/*.mp3*', route => route.abort());
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on('console', message => {
    if (/Shader Error|VALIDATE_STATUS false/.test(message.text())) errors.push(message.text());
  });
  page.on('pageerror', e => errors.push(e.message));
  const press = name => page.getByRole('button', { name, exact: true }).first().click();
  const shot = async name => {
    if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, name + '-' + width + '.png') });
  };
  try {
    await page.clock.setFixedTime(new Date('2026-12-24T14:00:00Z'));
    await page.goto(process.argv[2] || 'http://localhost:4199/LuBirth/', { waitUntil: 'domcontentloaded' });
    await page.locator('[data-experience-root]:not([data-opening]):not([data-composing])').waitFor({ timeout: 90000 });
    await press('填写时刻');
    await page.locator('input[type=date]').fill('2000-01-21');
    await page.locator('input[type=time]').fill('22:00');
    await press('查看出生合照');
    await page.locator('[data-immersed][data-resting]').waitFor({ timeout: 60000 });
    await page.keyboard.press('Escape');
    const earth = await page.evaluate(() => window.getLuBirthSpatialState());
    await press('观天');
    await page.waitForFunction(() => window.getLuBirthSkySpatialState?.().skyReady, undefined, { timeout: 60000 });
    await page.waitForTimeout(3500);
    await shot('sky');
    await page.mouse.move(width / 2, 330);
    await page.mouse.wheel(0, -450);
    await page.waitForTimeout(2200);
    await shot('zoom');
    const spatial = () => page.evaluate(() => window.getLuBirthSkySpatialState());
    const before = await spatial();
    await press('探索');
    await page.getByRole('tab', { name: '星空', exact: true }).click();
    await page.locator('.sky-feature-link').filter({ hasText: '二十八宿' }).click();
    assert.equal(await page.locator('.sky-mansion-index button').count(), 28);
    await press('查看心月狐原型');
    const image = page.locator('.sky-portrait-figure img');
    await image.evaluate(img => img.decode());
    await page.waitForTimeout(800);
    await shot('detail');
    const fits = await image.evaluate(img => {
      const box = img.getBoundingClientRect();
      const panel = img.closest('.experience-panel').getBoundingClientRect();
      const tabs = document.querySelector('.experience-panel-heading').getBoundingClientRect();
      return box.height > 0 && box.top >= tabs.bottom - 1 && box.bottom <= panel.bottom + 1;
    });
    await press('全部二十八宿');
    assert.ok(earth.starSamples.length > 0);
    for (const star of earth.starSamples) {
      const sky = before.starSamples.find(s => s.hip === star.hip);
      assert.ok(sky && Math.hypot(...star.local.map((x, i) => x - sky.position[i])) < 1e-5,
        'Earth and observation agree for HIP ' + star.hip);
    }
    await press('同看心月狐与尾火虎');
    await page.locator('.sky-pair-notice:visible').waitFor();
    // A loaded label or a successful image request alone doesn't guarantee
    // the drawing was decoded, compiled and painted. Sample the warm strokes
    // away from labels and blue star lines in the two reference compositions.
    const regions = {
      390: [[45, 320, 140, 390], [105, 388, 340, 495]],
      1200: [[200, 120, 450, 305], [365, 300, 988, 562]],
    }[width];
    if (regions) {
      const deadline = Date.now() + 30000;
      for (;;) {
        const bytes = await page.screenshot();
        const counts = await page.evaluate(async ([png, regions]) => {
          const image = await createImageBitmap(new Blob([new Uint8Array(png)], { type: 'image/png' }));
          const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d');
          ctx.drawImage(image, 0, 0);
          image.close();
          return regions.map(([x, y, right, bottom]) => {
            const { data } = ctx.getImageData(x, y, right - x, bottom - y);
            let ink = 0;
            for (let i = 0; i < data.length; i += 4) {
              if (data[i] > 65 && data[i] > data[i+2] + 2 && Math.abs(data[i] - data[i+1]) < 20) ink++;
            }
            return ink;
          });
        }, [Array.from(bytes), regions]);
        if (counts.every(n => n >= 100)) break;
        assert.ok(Date.now() < deadline, 'Missing line art (heart, tail): ' + counts);
        await page.waitForTimeout(250);
      }
    } else await page.waitForTimeout(3200);
    await shot('pair');
    assert.ok(await page.locator('#experience-panel').isHidden(), 'Outer panel should close');
    assert.ok(await page.locator('.experience-moon-bearing').isHidden(), 'Moon position is unrelated to the star diagram');
    const demo = await spatial();
    assert.equal(demo.ground, false);
    assert.equal(demo.key, before.key);
    assert.deepEqual(demo.starSamples, before.starSamples);
    const notice = page.locator('.sky-pair-notice:visible');
    assert.match(await notice.innerText(), /地平线/);
    const banner = await notice.boundingBox();
    assert.ok(banner && banner.x >= 0 && banner.x + banner.width <= width);
    for (const name of ['心月狐', '尾火虎']) {
      const box = await page.locator('.sky-labels').getByText(name, { exact: true }).boundingBox();
      assert.ok(box && box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= viewport.height, name);
      assert.ok(box.y >= banner.y + banner.height || box.x + box.width <= banner.x ||
        box.x >= banner.x + banner.width || box.y + box.height <= banner.y, name + ' clear of notice');
    }
    async function checkReturn(origin) {
      await press('恢复原观测视野');
      await page.waitForFunction(() => window.getLuBirthSkySpatialState().skyReady && !document.querySelector('.sky-pair-notice'));
      await page.waitForTimeout(700);
      const restored = await spatial();
      assert.equal(restored.key, origin.key);
      assert.equal(restored.ground, origin.ground);
      assert.equal(restored.cameraFov, origin.cameraFov);
      assert.ok(restored.cameraQuaternion.every((n, i) => Math.abs(n - origin.cameraQuaternion[i]) < 1e-6));
    }
    await checkReturn(before);
    assert.ok(await page.locator('.experience-moon-bearing').isVisible(), 'return restores lunar bearing');
    await shot('restored');

    // Entering the prototype already focuses its figure. Record the camera first.
    const origin = await spatial();
    await press('探索');
    await page.getByRole('tab', { name: '星空', exact: true }).click();
    await page.locator('.sky-feature-link').filter({ hasText: '二十八宿' }).click();
    await press('查看心月狐原型');
    await page.getByRole('button', { name: /看线稿/ }).click();
    await page.waitForTimeout(2500);
    await shot('single');
    const single = await spatial();
    assert.equal(single.key, origin.key);
    assert.deepEqual(single.starSamples, origin.starSamples);
    assert.equal(single.ground, false);
    assert.match(await notice.innerText(), /地平线/);
    const selected = page.locator('.sky-labels button[data-selected]:visible');
    assert.equal(await selected.count(), 1);
    assert.match(await selected.innerText(), /心月狐/);
    if (width === 390) {
      // Reframe an untouched diagram on rotation. After a manual zoom the
      // same resize must leave the user's camera alone.
      await page.setViewportSize({ width: 844, height: 390 });
      await page.waitForFunction(fov => Math.abs(window.getLuBirthSkySpatialState().cameraFov - fov) > .1,
        single.cameraFov, { timeout: 10000 });
      await page.waitForTimeout(500);
      const wide = await spatial();
      assert.deepEqual(wide.starSamples, origin.starSamples);
      const wideLabel = await selected.boundingBox();
      assert.ok(wideLabel && wideLabel.y >= 0 && wideLabel.y + wideLabel.height <= 390);
      await page.mouse.move(422, 185);
      await page.mouse.wheel(0, 180);
      await page.waitForFunction(fov => window.getLuBirthSkySpatialState().cameraFov > fov, wide.cameraFov);
      const manual = await spatial();
      await page.setViewportSize(viewport);
      await page.waitForTimeout(700);
      const portrait = await spatial();
      assert.equal(portrait.cameraFov, manual.cameraFov);
      assert.ok(portrait.cameraQuaternion.every((n, i) => Math.abs(n - manual.cameraQuaternion[i]) < 1e-6));
    }
    await checkReturn(origin);

    // Cancel a visit, then reframe by hand. The next preview must not
    // restore the camera from the cancelled catalog session.
    const openCatalog = async () => {
      await press('探索');
      await page.getByRole('tab', { name: '星空', exact: true }).click();
      const link = page.locator('.sky-feature-link').filter({ hasText: '二十八宿' });
      const catalog = page.locator('.sky-mansion-index');
      await link.or(catalog).first().waitFor();
      if (await link.isVisible()) await link.click();
      await catalog.waitFor();
    };
    await openCatalog();
    await page.keyboard.press('Escape');
    await page.locator('#experience-panel').waitFor({ state: 'hidden' });
    await page.mouse.move(width * .52, viewport.height * .51);
    await page.mouse.wheel(0, 230);
    await page.waitForFunction(oldFov => window.getLuBirthSkySpatialState().cameraFov !== oldFov, origin.cameraFov);
    const reframed = await spatial();
    await openCatalog();
    await press('查看觜火猴原型');
    await page.getByRole('button', { name: /看线稿/ }).click();
    await notice.waitFor();
    await selected.getByText('觜火猴', { exact: true }).waitFor();
    assert.equal((await spatial()).ground, true, 'Above the horizon should keep the ground');
    await checkReturn(reframed);
    assert.ok(fits, 'Full portrait should be visible on entry');
    assert.deepEqual(errors, []);
    console.log('PASS', width, 'catalog, portrait, pair, labels, single, star positions and return');
  } finally { await page.close(); }
}

(async () => {
  const angle = process.env.LUBIRTH_METAL ? ['--use-angle=metal', '--enable-gpu'] : ['--enable-unsafe-swiftshader'];
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: [...angle, '--mute-audio'] });
  try {
    const widths = process.env.SMALL ? [320, 844] : [390, 1200];
    for (const width of widths) await check(browser, width);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
