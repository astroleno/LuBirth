// Run against the local site with playwright-core on NODE_PATH, like test-immersive-browser.cjs.
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true });
    await page.route('**/*.mp3*', route => route.abort());
    await page.goto(process.argv[2] || 'http://localhost:5173/LuBirth/', { waitUntil: 'domcontentloaded' });
    await page.locator('[data-experience-root]:not([data-opening]):not([data-composing])').waitFor({timeout: 90000});
    for (const name of ['留念', '纪念卡']) await page.getByRole('button', { name, exact: true }).first().tap();
    const png = page.getByRole('link', { name: '保存 PNG' });
    const large = page.getByRole('link', { name: '查看大图' });
    const previous = await png.getAttribute('href');
    assert.equal(await large.getAttribute('href'), previous);

    // Inspect the frame after hiding the location, before the debounced render.
    const staleTargets = await page.getByLabel('地点', {exact: true}).evaluate(async checkbox => {
      checkbox.click();
      await new Promise(requestAnimationFrame);
      return [...document.querySelectorAll('.keepsake-downloads a, .keepsake-preview img')]
        .filter(element => getComputedStyle(element).pointerEvents !== 'none')
        .map(element => element.textContent || element.alt);
    });
    assert.deepEqual(staleTargets, [], 'old links and touch previews must be unavailable while editing');
    const edited = await png.getAttribute('href');
    assert.notEqual(edited, previous);
    assert.equal(await large.getAttribute('href'), edited);
    assert.equal(await page.locator('.keepsake-preview img').getAttribute('src'), edited);
    const [download] = await Promise.all([page.waitForEvent('download'), png.tap()]);
    assert.equal(await download.failure(), null);
    assert.match(download.suggestedFilename(), /\.png$/);
    console.log('PASS mobile keepsake links and PNG download after editing');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
