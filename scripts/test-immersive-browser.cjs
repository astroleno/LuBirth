// Run against a dev server or the public entry with playwright-core on NODE_PATH.
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

async function check(browser, mobile) {
  const viewport = mobile ? { width: 390, height: 844 } : { width: 1152, height: 720 };
  const page = await browser.newPage({ viewport, isMobile: mobile, hasTouch: mobile, locale: 'zh-CN' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const button = name => page.getByRole('button', { name, exact: true }).first();
  const press = name => mobile ? button(name).tap() : button(name).click();
  const background = () => mobile ? page.touchscreen.tap(90, 300) : page.mouse.click(90, 300);
  const silentUI = () => page.waitForFunction(() =>
    getComputedStyle(document.querySelector('.experience-chrome')).opacity === '0');
  const root = page.locator('[data-experience-root]');
  await page.goto(process.argv[2] || 'http://localhost:5173/LuBirth/', { waitUntil: 'domcontentloaded' });
  await page.locator('[data-experience-root]:not([data-opening]):not([data-composing])').waitFor({ timeout: 90000 });
  const audio = await page.locator('audio').elementHandle();
  await press('填写时刻');
  await page.getByLabel('出生日期', { exact: true }).fill('1998-10-05');
  await page.getByLabel('出生钟点', { exact: true }).fill('19:30');
  if (mobile) assert.ok(await audio.evaluate(el => el.paused));
  await press('查看出生合照');
  await page.locator('[data-immersed][data-reveal=intro]').waitFor();
  await page.locator('[data-immersed][data-resting]').waitFor();
  await silentUI();
  await page.waitForFunction(el => el.currentTime > .1 && !el.paused, audio);
  await page.mouse.move(105, 155);
  assert.ok(await root.getAttribute('data-resting'));
  await background();
  await press('暂停音乐');
  assert.ok(await audio.evaluate(el => el.paused));
  await page.locator('.moment-toggle').click();
  await press('从此地观天');
  await page.locator('.sky-years button').first().waitFor({ state: 'attached' });
  await page.locator('.sky-canvas canvas[data-engine]').waitFor({ timeout: 60000 });
  await silentUI();
  await background();
  await press('二十八宿');
  await page.locator('.sky-years button').filter({ hasText: '2058' }).click();
  await page.locator('.sky-epoch').filter({ hasText: '2058.10.02' }).waitFor();
  assert.ok(await audio.evaluate(el => el === document.querySelector('audio') && el.paused));
  await press('播放音乐');
  await page.mouse.move(105, 155);
  await page.mouse.down();
  await page.mouse.move(155, 200, { steps: 6 });
  await page.mouse.move(105, 155, { steps: 6 });
  await page.mouse.up();
  assert.ok(await root.getAttribute('data-quiet'));
  await page.keyboard.press('Tab');
  await press('← 地月');
  await page.locator('[data-view=earth]:not([data-composing]) .moment-caption').waitFor();
  await page.keyboard.press('Escape');
  await button('沉浸').waitFor();
  assert.ok(await audio.evaluate(el => el === document.querySelector('audio') && !el.paused && !el.error));
  assert.deepEqual(errors, []);
  console.log('PASS', viewport.width, 'immersion, gesture isolation, calendar, music and return');
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    await check(browser, false);
    await check(browser, true);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
