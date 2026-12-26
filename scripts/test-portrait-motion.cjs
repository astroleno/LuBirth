// Run against a preview or the public entry, with playwright-core on NODE_PATH.
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

async function check(browser, mobile) {
  const viewport = mobile ? { width: 390, height: 844 } : { width: 1200, height: 700 };
  const page = await browser.newPage({ viewport, isMobile: mobile, hasTouch: mobile, reducedMotion: 'no-preference' });
  await page.route('**/*.mp3*', route => route.abort());
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const press = name => page.getByRole('button', { name, exact: true }).first().click();
  const sample = async label => {
    const f = await page.evaluate(() => window.getLuBirthPerformance().framing);
    assert.ok(Math.abs(f.earthCenterNdc[0]) < .002 && Math.abs(f.moonNdc[0]) < .002, label);
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + viewport.width + '-' + label + '.png' });
    return f;
  };
  async function measure(label, spin, moving) {
    const a = await sample(label + '-a');
    await page.waitForTimeout(4100);
    const b = await sample(label + '-b');
    const sky = Math.hypot(...a.skyQuaternion.map((v, i) => v - b.skyQuaternion[i]));
    const earth = Math.abs(b.earthYaw - a.earthYaw);
    const clouds = b.cloudDrift - a.cloudDrift;
    console.log(viewport.width, label, { sky, earth, clouds });
    assert.ok(moving ? sky > .001 && clouds > .0003 : sky < 1e-7 && clouds === 0);
    assert.ok(spin ? earth > .001 : earth < 1e-7);
  }
  await page.clock.setFixedTime(new Date('2026-12-24T14:00:00Z'));
  await page.goto(process.argv[2] || 'http://localhost:4197/LuBirth/', { waitUntil: 'domcontentloaded' });
  await page.locator('[data-experience-root]:not([data-opening]):not([data-composing])').waitFor({ timeout: 90000 });
  // The home observer stays fixed while the stars and weather drift.
  await measure('home', false, true);
  await press('填写时刻');
  await page.locator('input[type=date]').fill('2000-01-21');
  await page.locator('input[type=time]').fill('22:00');
  await press('查看出生合照');
  await page.locator('[data-immersed][data-resting]').waitFor({ timeout: 60000 });
  await page.waitForTimeout(4500);
  await measure('birth', false, true);
  await page.keyboard.press('Escape');
  await press('观天');
  const sky = () => page.evaluate(() => window.getLuBirthSkySpatialState());
  await page.waitForFunction(() => window.getLuBirthSkySpatialState?.().skyReady, undefined, { timeout: 60000 });
  await page.waitForTimeout(1200);
  const a = await sky();
  assert.equal(a.placement, 'physical');
  assert.ok(a.moonNdc && a.starSamples.length);
  await page.waitForTimeout(2000);
  assert.deepEqual((await sky()).moonNdc, a.moonNdc);
  const { width, height } = viewport;
  await page.mouse.move(width * .5, height * .52);
  await page.mouse.down();
  await page.mouse.move(width * .63, height * .55, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  const b = await sky();
  assert.ok(Math.abs(a.moonNdc[0] - b.moonNdc[0]) > .03);
  assert.deepEqual(a.moonPosition, b.moonPosition);
  assert.deepEqual(a.starSamples, b.starSamples);
  await press('地月');
  // Test the preference on the presented scene, after the texture/preview swap.
  await page.locator('[data-view=earth]:not([data-composing])').first().waitFor();
  await page.waitForFunction(() => {
    const d = window.getLuBirthPerformance?.();
    return d?.backgroundFrameKey && d.framing.hasNightMap && d.framing.moonNdc;
  }, undefined, { timeout: 60000 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(2000);
  await measure('reduced', false, false);
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--enable-unsafe-swiftshader', '--mute-audio'] });
  try {
    await check(browser, false);
    await check(browser, true);
  }
  finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
