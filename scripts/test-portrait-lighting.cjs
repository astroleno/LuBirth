// Compare the actual shader inputs at the same Shanghai date and time across layouts.
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

async function checkEclipseTransition(page, press, portrait, kind) {
  await page.keyboard.press('Escape');
  await press('观天');
  await page.waitForFunction(() => window.getLuBirthSkySpatialState?.().skyReady, undefined, { timeout: 60000 });
  await press('探索');
  await page.getByRole('tab', { name: '画面', exact: true }).click();
  await press('定位月球');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => {
    const s = window.getLuBirthSkySpatialState();
    return s.moonNdc && Math.hypot(...s.moonNdc.slice(0, 2)) < .001;
  });
  const sky = await page.evaluate(() => window.getLuBirthSkySpatialState());
  assert.equal(sky.placement, 'physical');
  assert.equal(sky.moonCount, 1);
  assert.equal(sky.portraitProjection, 0);
  assert.equal(sky.eclipseEnabled, 1);
  assert.equal(sky.eclipseKind, kind);
  assert.equal(+new Date(sky.utc), +new Date(portrait.utc));
  assert.ok(Math.abs(sky.moonFraction - portrait.phaseFraction) < 1e-8);

  await press('地月');
  await page.locator('[data-view=earth]:not([data-composing])').first().waitFor();
  await page.waitForFunction(() => window.getLuBirthSpatialState?.().earthReady);
  const [restored, framing] = await page.evaluate(() =>
    [getLuBirthSpatialState(), getLuBirthPerformance().framing]);
  assert.equal(restored.portraitProjection, 1);
  assert.equal(restored.eclipseEnabled, 1);
  assert.equal(restored.utc, portrait.utc);
  assert.ok(Math.abs(framing.earthCenterNdc[0]) < .002 && Math.abs(framing.moonNdc[0]) < .002);
  // The day, cloud and night textures can replace the shader between frames.
  // A fresh material must never expose the default (0, 0, 0, 1) light.
  const samples = await page.evaluate(async () => {
    const readings = [];
    const until = performance.now() + 1200;
    do {
      const { moonExposure, surfaceMoon } = getLuBirthSpatialState().earthNightLighting;
      readings.push([moonExposure, ...surfaceMoon]);
      await new Promise(resolve => setTimeout(resolve, 16));
    } while (performance.now() < until);
    return readings;
  });
  const expected = portrait.earthNightLighting;
  for (const [exposure, ...direction] of [
    [restored.earthNightLighting.moonExposure, ...restored.earthNightLighting.surfaceMoon], ...samples,
  ]) {
    assert.ok(Math.abs(exposure - expected.moonExposure) < 1e-6);
    assert.ok(direction.every((v, i) => Math.abs(v - expected.surfaceMoon[i]) < 1e-6));
  }
}

async function sample(browser, date, time, mobile) {
  const width = mobile ? 390 : 1200, height = mobile ? 844 : 700;
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
  await page.route('**/*.mp3*', route => route.abort());
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (/Shader Error|VALIDATE_STATUS false/.test(m.text())) errors.push(m.text()); });
  const press = name => page.getByRole('button', { name, exact: true }).first().click();
  const capture = async name => {
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + name + '-' + width + '.png' });
  };
  try {
    await page.clock.setFixedTime(new Date('2026-12-24T14:00:00Z'));
    await page.goto(process.argv[2] || 'http://localhost:4199/LuBirth/', { waitUntil:'domcontentloaded' });
    await page.locator('[data-experience-root]:not([data-opening]):not([data-composing])').waitFor({ timeout:90000 });
    if (time === '22:00') {
      await page.waitForTimeout(2600);
      await capture('home');
    }
    await press('填写时刻');
    await page.locator('input[type=date]').fill(date);
    await page.locator('input[type=time]').fill(time);
    await press('查看出生合照');
    await page.locator('[data-immersed][data-resting]').waitFor({ timeout:60000 });
    await page.waitForFunction(() => window.getLuBirthSpatialState?.().earthReady && window.getLuBirthPerformance().framing.hasNightMap);
    await page.waitForTimeout(2400);
    const { e, f, az, season } = await page.evaluate(() => ({
      e:getLuBirthSpatialState(), f:getLuBirthPerformance().framing,
      az:runFixedSunAzimuthLockTest().ok, season:runSeasonalAutoTest().ok
    }));
    assert.ok(az && season && e.directionalLights === 1);
    assert.equal(+new Date(e.utc), +new Date(date+'T'+time+':00+08:00'));
    assert.ok(Math.hypot(...e.shaderSunDirection.map((x,i) => x-e.frame.sunDirectionScene[i])) < 1e-6);
    assert.equal(e.moonFrameKey,e.observerKey);
    assert.equal(e.portraitProjection,1);
    const { moonExposure, surfaceMoon } = e.earthNightLighting;
    assert.ok(Math.abs(Math.hypot(...surfaceMoon) - 1) < 1e-6);
    assert.ok(moonExposure >= 0 && moonExposure <= 1);
    if (date === '2026-03-03') {
      assert.equal(e.eclipseEnabled, 1);
      assert.equal(moonExposure, 0, 'total eclipse must suppress reflected moonlight');
    }
    if (date === '2022-11-08') assert.ok(moonExposure > .1 && moonExposure < .9, 'partial eclipse');
    if (date === '2026-04-17') assert.ok(moonExposure < .001, 'new Moon');
    if (date === '2000-01-21') assert.ok(moonExposure > .95, 'full Moon outside eclipse');
    const [lx,ly,lz] = e.moonSunDirectionView;
    let lit=0, total=0;
    for (let j=0;j<256;j++) for (let i=0;i<256;i++) {
      const x=(i+.5)/128-1, y=(j+.5)/128-1, z2=1-x*x-y*y;
      if (z2<0) continue;
      total++;
      if (x*lx+y*ly+Math.sqrt(z2)*lz>0) lit++;
    }
    assert.ok(Math.abs(lit/total-e.phaseFraction)<.002);
    assert.ok(Math.abs(f.earthCenterNdc[0])<.002 && Math.abs(f.moonNdc[0])<.002);
    const eclipse = { '2026-03-03': 'total', '2022-11-08': 'partial' }[date];
    console.log(date,time,width,'lit',lit/total,'expected',e.phaseFraction,'moonY',(1-f.moonNdc[1])/2,'marker',e.markerNdc);
    await capture(date+'-'+time.replace(':',''));
    if (eclipse) await checkEclipseTransition(page, press, e, eclipse);
    assert.deepEqual(errors,[]);
    return [e.phaseFraction, ...e.moonSunDirectionView, ...e.shaderSunDirection, ...surfaceMoon, moonExposure];
  } finally { await page.close(); }
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader','--mute-audio']});
  try {
    for (const [date, time] of [
      ['2026-04-21','12:30'], ['2026-04-21','18:20'], ['2026-04-21','22:00'],
      ['2000-01-23','12:30'], ['2000-01-21','22:00'], ['2026-04-17','08:30'],
      ['2026-03-03','19:30'], ['2022-11-08','20:15'],
    ]) {
      const a = await sample(browser, date, time, false);
      const b = await sample(browser, date, time, true);
      assert.ok(a.every((v,i)=>Math.abs(v-b[i])<1e-8));
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
