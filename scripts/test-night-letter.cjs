// A second page shares the same origin's localStorage, never the first
// page's sessionStorage. Synthetic Shanghai data only. Keep audio offline.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const url = process.argv[2] || 'http://127.0.0.1:5391/LuBirth/';
const key = 'lubirth.kept-night.v1';

async function test(browser, width) {
  const mobile = width < 600;
  const summer = width !== 320;
  const context = await browser.newContext({
    viewport: { width, height: width === 320 ? 568 : mobile ? 844 : 800 },
    hasTouch: mobile, isMobile: mobile, reducedMotion: 'reduce',
    locale: 'zh-CN', timezoneId: 'Asia/Shanghai',
  });
  const errors = [];
  await context.route('**/*.mp3*', route => route.abort());
  const shots = process.env.SHOTS;
  const person = summer ? '陈芸与沈复' : '苏轼与张怀民';
  const star = summer ? '天津四' : '参宿七';
  const hip = summer ? 102098 : 24436;
  const id = summer ? 'curated:shen-qixi' : 'dsh:H033';
  const date = summer ? '1998-07-01' : '1998-01-01';
  const clock = summer ? '22:00' : '19:30';
  const ready = '[data-experience-root]:not([data-opening]):not([data-composing])';
  let page;
  const open = async () => {
    page = await context.newPage();
    page.setDefaultTimeout(25000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (/Shader Error|VALIDATE_STATUS false/.test(m.text())) errors.push(m.text()); });
    await page.goto(url, { waitUntil: 'commit' });
    await page.locator(ready).waitFor({ timeout: 120000 });
  };
  const click = name => page.getByRole('button', { name, exact: true }).first().click();
  const verifySky = async () => {
    await page.waitForFunction(() => {
      const sky = window.getLuBirthSkySpatialState?.();
      return sky?.skyReady && sky.utc === window.__luBirthJourney.state.current.utc && sky.starSamples.length;
    });
    await page.locator('.moment-dissolve canvas').waitFor({ state: 'detached' });
    await page.waitForTimeout(160);
  };
  const shot = async name => {
    if (shots) await page.screenshot({ path: join(shots, 'night-' + name + '-' + width + '.png') });
  };
  const portrait = async () => {
    await page.locator(ready + ' .portrait-thread:visible').waitFor({ timeout: 70000 });
    const line = page.locator('.portrait-thread:visible');
    const text = await line.innerText();
    assert.ok(text.includes(star) && text.includes(person), text);
    assert.ok(await line.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return rect.left >= -1 && rect.right <= innerWidth + 1 && rect.bottom <= innerHeight;
    }));
    return text;
  };
  const save = async (name, file, ext = 'png') => {
    const link = page.getByRole('link', { name, exact: true });
    await link.waitFor();
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    assert.equal(await download.failure(), null);
    if (shots) await download.saveAs(join(shots, file + '-' + width + '.' + ext));
  };
  const stored = () => page.evaluate(k => localStorage.getItem(k), key);
  try {
    await open();
    await click('填写时刻');
    await page.getByLabel('出生日期', { exact: true }).fill(date);
    await page.getByLabel('出生钟点', { exact: true }).fill(clock);
    await click('查看出生合照');
    await page.locator('.moment-intro .intro-sky').click({timeout: 70000});
    const utc = await page.evaluate(() => window.__luBirthJourney.state.birth.utc);
    for (let i = 0; i < (summer ? 5 : 1); i++) {
      const before = await page.evaluate(() => window.__luBirthJourney.state.current.utc);
      await page.locator('.step-on').click();
      await page.waitForFunction(t => window.__luBirthJourney.state.current.utc !== t, before);
      await page.locator('.star-passage').waitFor();
    }
    assert.equal(await page.evaluate(() => window.__luBirthJourney.state.current.source.recordId), id);
    await page.locator('.passage-save button').click();
    await verifySky();
    const next = await page.locator('.step-on').innerText();
    const previous = await page.locator('.step-back').allTextContents();
    await shot('pinned');
    await page.locator('.passage-portrait').click();
    const original = await portrait();
    assert.equal(await stored(), null);
    assert.equal(await page.evaluate(() => window.__luBirthJourney.state.current.utc), utc);
    await shot('portrait');
    await click('将出生资料与此夜存到本机');
    await page.getByText('已存本机', { exact: true }).first().waitFor();
    const mark = JSON.parse(await stored());
    assert.equal(mark.hip, hip);
    assert.equal(mark.moment.source.recordId, id);
    assert.equal(mark.birth.utc, utc);
    await click('留念');
    const preview = page.getByRole('link', { name: '保存 PNG' });
    await preview.waitFor();
    assert.equal(await page.getByLabel('钟点', {exact:true}).isChecked(), false);
    assert.equal(await page.getByLabel('地点', {exact:true}).isChecked(), false);
    const toggle = page.getByLabel('印上' + star + '与' + person + '的那一夜');
    assert.ok(await toggle.isChecked());
    await shot('editor');
    await save('保存 PNG', 'scroll');
    await click('明信片 · 4∶5');
    await preview.waitFor();
    await shot('postcard');
    await save('保存 PNG', 'print');
    await toggle.uncheck();
    await save('保存 PNG', 'plain');
    await toggle.check();
    if (width === 375) {
      await click('导出三套');
      await save('保存三套 ZIP', 'three', 'zip');
    }
    await click('原图');
    await page.getByRole('link', { name: '保存原图' }).waitFor();
    assert.equal(await preview.count(), 0);
    await page.close();
    await open();
    assert.equal(await page.evaluate(() => window.__luBirthJourney.state.birth), null);
    assert.ok(!(await page.locator('body').innerText()).includes('1998'));
    await shot('landing');
    await click('重温留住的那一夜');
    assert.equal(await portrait(), original);
    await shot('restored');
    await page.locator('.portrait-thread:visible').click();
    await page.locator('.star-passage').waitFor();
    assert.equal(await page.locator('.passage-save button').getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await page.evaluate(() => {
      const {state,transfer} = window.__luBirthJourney;
      return [state.current.source.recordId,state.current.utc,state.birth.utc,transfer.targetId];
    }), [id,mark.moment.utc,utc,'hip:' + hip]);
    await verifySky();
    assert.equal(await page.locator('.step-on').innerText(), next);
    assert.deepEqual(await page.locator('.step-back').allTextContents(), previous);
    assert.equal(await page.locator('.passage-save button').getAttribute('aria-label'), '从本机移除这一夜');
    await shot('reread');
    await page.locator('.passage-portrait').click();
    await portrait();
    await click('从本机移除');
    assert.equal(await stored(), null);
    assert.equal(await page.locator('.portrait-thread').count(), 0);
    assert.deepEqual(errors, []);
    console.log('PASS', width, star, person, 'portrait, cards, opt-in, reopen, read and clear');
  } catch (e) {
    console.error(errors, (await page.locator('body').innerText()).slice(-700));
    await shot('error');
    throw e;
  } finally { await context.close(); }
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--mute-audio',
    ...(process.env.LUBIRTH_METAL ? ['--use-angle=metal', '--enable-gpu'] : ['--enable-unsafe-swiftshader'])] });
  try { for (const w of (process.env.WIDTHS || '375,320,1200').split(',')) await test(browser, Number(w)); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
