// Compare the actual shader inputs at the same Shanghai date and time across layouts.
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

async function sample(browser, date, time, mobile) {
  const width = mobile ? 390 : 1200, height = mobile ? 844 : 700;
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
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
    assert.deepEqual(errors,[]);
    console.log(date,time,width,'lit',lit/total,'expected',e.phaseFraction,'moonY',(1-f.moonNdc[1])/2,'marker',e.markerNdc);
    await capture(date+'-'+time.replace(':',''));
    return [e.phaseFraction,...e.moonSunDirectionView,...e.shaderSunDirection];
  } finally { await page.close(); }
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader','--mute-audio']});
  try {
    for(const [date,time] of [['2026-04-21','12:30'],['2026-04-21','18:20'],['2026-04-21','22:00'],['2000-01-23','12:30'],['2000-01-21','22:00']]){
      const [a,b]=await Promise.all([sample(browser,date,time,false),sample(browser,date,time,true)]);
      assert.ok(a.every((v,i)=>Math.abs(v-b[i])<1e-8));
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
