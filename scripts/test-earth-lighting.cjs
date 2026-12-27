// Exercise the production GLSL on a synthetic height map in Chromium/WebGL2.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { chromium } = require('playwright-core');
const component = name => readFileSync('src/scenes/simple/api/components/' + name + '.tsx', 'utf8');
const earth = component('Earth');
const helpers = earth.slice(earth.indexOf('mat3 terrainFrame'), earth.indexOf('uniform sampler2D dayMap;', earth.indexOf('vec3 calculateDEMNormal')));
const cities = earth.slice(earth.indexOf('vec3 nightCol ='), earth.indexOf('#undef CITY_SAMPLE'));
const edges = [...component('AtmosphereEffects').matchAll(/vFresnel = (.*?);/g)].map(m => m[1]);
assert.equal(edges.length, 2);
const shell = readFileSync('src/scenes/simple/api/components/cloudShell.ts', 'utf8');
const weather = shell.split('export const weatherGLSL')[1].split('`')[1];
assert.ok(weather.includes('weatherUV'));
const cloudColumn = shell.split('export const cloudShellFragment')[1].split('`')[1];
const moonlight = shell.slice(shell.indexOf('float moonlightAt'), shell.indexOf('float shellDistance'));
const ocean = readFileSync('src/scenes/simple/api/components/oceanReflection.ts', 'utf8').split('`')[1];
const kernels = readFileSync('src/scenes/simple/api/components/earthSurfaceKernels.ts', 'utf8');
const terrainAO = kernels.split('export const terrainAOGLSL')[1].split('`')[1];
const night = kernels.split('export const nightRadianceGLSL')[1].split('`')[1];

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: process.env.LUBIRTH_METAL ? ['--use-angle=metal', '--enable-gpu'] : ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    const result = await page.evaluate(({ helpers, cities, edges, weather, moonlight, night, ocean, cloudColumn, terrainAO }) => {
      const canvas = document.createElement('canvas');
      canvas.width = 360; canvas.height = 180;
      const gl = canvas.getContext('webgl2');
      let program = gl.createProgram();
      function compile(type, source) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, '#version 300 es\nprecision highp float;\n' + source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program, shader);
      }
      compile(gl.VERTEX_SHADER, 'void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.); }');
      compile(gl.FRAGMENT_SHADER, `
        #define texture2D texture
        uniform sampler2D dem;
        const vec2 demTexel = 1.0 / vec2(2048.,1024.);
        uniform vec3 up, sun;
        out vec4 color;
        uniform float water;
        float reads = 0.;
        vec4 traceElevation(sampler2D field, vec2 uv, vec2 gx, vec2 gy) {
          reads += .0625;
          return textureGrad(field, uv, gx, gy);
        }
        ${helpers.replaceAll('textureGrad(heightMap,', 'traceElevation(heightMap,')}
        ${terrainAO}
        void main(){
          vec2 uv = vec2(1024.5/2048.,512.5/1024.);
          vec3 z = calculateDEMNormal(uv,dem,3.,max(0.,water));
          vec3 blended = normalize(mix(vec3(0,0,1),z,0.05));
          vec3 viewNormal = up, vViewDirection = -sun;
          float shade = calculateDirectionalShadow(uv,sun,up,dem,16,0.0035,1.1,5.,1.5);
          float ao = calculateAO(uv, dem, demTexel * 2., .011, 5., .1, 1.);
          color = vec4(length(blended.xy)*10.,shade,${edges.join(',')});
          if (sun.z < 0.) color = vec4(ao);
          if (water >= 0.) color = vec4(length(z.xy), reads, z.z, 1.);
        }`);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      gl.viewport(0,0,1,1);
      gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
      function draw(dx, dy, up, sun, water = -1) {
        gl.uniform1f(gl.getUniformLocation(program,'water'), water);
        const heights = new Uint8Array(2048*1024);
        if (dx || dy) heights[(512+dy)*2048 + 1024+dx] = 255;
        gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,2048,1024,0,gl.RED,gl.UNSIGNED_BYTE,heights);
        gl.uniform3fv(gl.getUniformLocation(program,'up'),up);
        gl.uniform3fv(gl.getUniformLocation(program,'sun'),sun);
        gl.drawArrays(gl.TRIANGLES,0,3);
        const out = new Uint8Array(4);
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,out);
        return [...out];
      }
      const front = [0,0,1], east = [1,0,0];
      const shore = [0, .5, 1].map(w => draw(1,0,front,east,w));
      const terrain = { shore,
        flat:draw(0,0,front,[.8,0,.6]), grazing:draw(0,0,front,east),
        far:draw(205,0,front,east), near:draw(2,0,front,east),
        opposite:draw(-2,0,[0,0,-1],east), away:draw(2,0,[0,0,-1],east),
        north:draw(0,2,front,[0,1,0]), pole:draw(0,0,[0,1,0],[0,1,0])
      };
      // The AO cache is half the width of this DEM. A ridge two texels
      // away is local. A ridge at the former 0.1 UV step must have no effect.
      const ambient = [0, 2, 4, 205].map(dx => draw(dx, 0, front, [0,0,-1])[0]);
      // Exercise the actual coordinate mapping, including longitude, the
      // polar blend and wraparound of the animation clock. The former wind
      // field could squeeze clouds into streaks or even fold over itself.
      program = gl.createProgram();
      compile(gl.VERTEX_SHADER, 'void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}');
      compile(gl.FRAGMENT_SHADER, `
        ${weather}
        uniform float drift;
        out vec4 color;
        void main() {
          vec2 uv = gl_FragCoord.xy / vec2(360., 180.);
          vec2 p = weatherUV(uv, drift);
          const vec2 d = vec2(.001, 0.);
          vec2 dx = (weatherUV(uv+d.xy, drift) - weatherUV(uv-d.xy, drift)) * 500.;
          vec2 dy = (weatherUV(uv+d.yx, drift) - weatherUV(uv-d.yx, drift)) * 500.;
          float area = dx.x * dy.y - dy.x * dx.y;
          float seam = length(weatherUV(uv + vec2(1,0), drift) - p - vec2(1,0));
          float loop = length(weatherUV(uv, drift + 1.) - p - vec2(1,0));
          bool shape = area > .70 && area < 1.30 && p.y >= 0. && p.y <= 1.;
          color = vec4(shape ? 0. : 1., seam < .00001 ? 0. : 1., loop < .00001 ? 0. : 1., 1.);
        }`);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      gl.viewport(0,0,360,180);
      const pixels = new Uint8Array(360*180*4);
      const failures = [0,0,0];
      for (let i=0; i<8; i++) {
        gl.uniform4f(gl.getUniformLocation(program,'weather'), .71, .75*i, .97*i, .011*Math.cos(i));
        gl.uniform1f(gl.getUniformLocation(program,'drift'), i*.13);
        gl.drawArrays(gl.TRIANGLES,0,3);
        gl.readPixels(0,0,360,180,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        if (gl.getError() !== gl.NO_ERROR) throw Error('Failed to evaluate weather shader');
        for (let j=0; j<pixels.length; j+=4) {
          for (let k=0; k<3; k++) if (pixels[j+k]) failures[k]++;
        }
      }
      // The same Moon can be above one location and below another. The
      // display position never enters this shader. Test RGB fallback too.
      program = gl.createProgram();
      compile(gl.VERTEX_SHADER, 'void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}');
      compile(gl.FRAGMENT_SHADER, `
        uniform vec4 moonHaze;
        out vec4 color;
        ${moonlight}
        ${night}
        void main() {
          color = vec4(moonlightAt(vec3(0,0,1)), moonlightAt(vec3(0,0,-1)),
            nightRadiance(vec3(.0064)) * 100., nightRadiance(vec3(.5)));
        }`);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      gl.viewport(0,0,1,1);
      const lighting = [1, 0].map(exposure => {
        gl.uniform4f(gl.getUniformLocation(program,'moonHaze'), 0, 0, 1, exposure);
        gl.drawArrays(gl.TRIANGLES,0,3);
        const pixel = new Uint8Array(4);
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        return [...pixel];
      });
      // Count both night atlas levels and the glow cache. Their common
      // daylight mask reaches zero at solar cosine .025.
      program = gl.createProgram();
      compile(gl.VERTEX_SHADER, 'void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}');
      compile(gl.FRAGMENT_SHADER, `
        #define NIGHT_LUMA 1
        #define NIGHT_DETAIL 1
        uniform sampler2D nightMap, surfaceCache;
        uniform float sunHeight;
        uniform int hasNight;
        const bool surfaceCacheReady = true;
        const float nightFalloff=1.6, nightGamma=1.1, nightGlowOpacity=.35, nightGlowBlur=.01;
        const float viewTransmission=1., nightHemisphereBrightness=1., nightBoost=2., nightW=1.;
        const float viewCosine=.6, water=0., f=0.;
        float reads=0.;
        vec4 traceCity(sampler2D atlas, vec2 uv, vec2 dx, vec2 dy) {
          reads += .25;
          return textureGrad(atlas, uv, dx, dy);
        }
        out vec4 color;
        ${night}
        void main() {
          vec2 vUv = gl_FragCoord.xy / 16.;
          ${cities.replaceAll('textureGrad(map,', 'traceCity(map,')}
          color = vec4(nightCol + nightGlowCol, reads);
        }`);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,1,1,0,gl.RED,gl.UNSIGNED_BYTE,new Uint8Array([128]));
      const lights = [[-.13,1], [0,1], [.025,1], [.6,1], [-.13,0]].map(([height, available]) => {
        gl.uniform1i(gl.getUniformLocation(program,'hasNight'),available);
        gl.uniform1f(gl.getUniformLocation(program,'sunHeight'),height);
        gl.drawArrays(gl.TRIANGLES,0,3);
        const pixel = new Uint8Array(4);
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        return [...pixel];
      });
      // Sample the actual ocean function with a neutral slope atlas. The light
      // and the eye are mirror images about the surface normal at the glint.
      program = gl.createProgram();
      compile(gl.VERTEX_SHADER, 'void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}');
      compile(gl.FRAGMENT_SHADER, `
        #define texture2D texture
        #define CLOUD_SAMPLES 4
        #define varying uniform
        uniform sampler2D cloudShadowMap;
        const int enableCloudShadow = 1;
        const float cloudShadowStrength = .4;
        uniform vec3 source, eye;
        uniform vec3 surface;
        const vec2 vUv = vec2(.5);
        const vec3 lightColor = vec3(1.);
        const float shininess=80., broadShiny=18., specStrength=.8, broadStrength=.4, specFresnelK=1.8, sunI=2.45;
        out vec4 color;
        ${cloudColumn}
        ${ocean}
        void main() {
          if (surface.z < 0.) {
            float sunPath, viewPath, moonPath;
            vec4 clouds = cloudColumn(vec3(0,0,1),eye,source,sunPath,viewPath,moonPath);
            color = surface.z < -1. ? clouds : vec4(sunPath, viewPath, moonPath, clouds.a);
            return;
          }
          color = vec4(oceanReflection(vec3(0,0,1),eye,source,eye.z,source.z,surface.x,surface.y,surface.z),1.);
        }`);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4).fill(128));
      const above = [.8, 0, .6], below = [0, 0, -1], mirror = [-.8, 0, .6];
      function blue(sun, moon, exposure, water=1, shadow=1, view=mirror, moonPath=1) {
        gl.uniform3fv(gl.getUniformLocation(program,'source'),sun);
        gl.uniform3fv(gl.getUniformLocation(program,'eye'),view);
        gl.uniform4f(gl.getUniformLocation(program,'moonHaze'),...moon,exposure);
        gl.uniform3f(gl.getUniformLocation(program,'surface'),water,shadow,moonPath);
        gl.drawArrays(gl.TRIANGLES,0,3);
        const pixel = new Uint8Array(4);
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        if (gl.getError() !== gl.NO_ERROR) throw Error('Failed to evaluate ocean shader');
        return pixel[2];
      }
      // Move the reflecting half-normal by the same 3° along the viewing
      // plane and across it. The path should taper more sharply across.
      const tilt = 3 * Math.PI / 180;
      function reflectedFrom(half) {
        const cosine = mirror.reduce((sum, n, i) => sum + n * half[i], 0);
        return half.map((n, i) => 2 * n * cosine - mirror[i]);
      }
      const along = reflectedFrom([Math.sin(tilt), 0, Math.cos(tilt)]);
      const across = reflectedFrom([0, Math.sin(tilt), Math.cos(tilt)]);
      const sea = {
        along: blue(below,along,1), across: blue(below,across,1),
        coast: blue(below,above,1,.5),
        day: blue(above,above,0), dayMoon: blue(above,above,1), land: blue(above,above,1,0),
        shade: blue(above,above,0,1,.2), off: blue(above,above,0,1,1,above),
        full: blue(below,above,1), quarter: blue(below,above,.25), eclipsed: blue(below,above,0),
        blocked: blue(below,above,1,1,1,mirror,0), hazy: blue(below,above,1,1,1,mirror,.5),
        set: blue(below,below,1), nightLand: blue(below,above,1,0), nightOff: blue(below,above,1,1,1,above)
      };
      // Put a sharp bank on the Moon side of the mirror point, then on
      // the observer side. A dark-looking cloud can still be optically thick.
      gl.uniform3f(gl.getUniformLocation(program,'cloudField'), .003, 1.6, 0);
      gl.uniform3f(gl.getUniformLocation(program,'vEast'), 1, 0, 0);
      gl.uniform2f(gl.getUniformLocation(program,'vWeather'), .5, .5);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
      gl.uniform1i(gl.getUniformLocation(program,'cloudShadowMap'),1);
      const paths = [[0,255],[255,0],[0,0]].map(row => {
        gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,2,1,0,gl.RED,gl.UNSIGNED_BYTE,new Uint8Array(row));
        blue(below,above,1,1,1,mirror,-1);
        const pixel = new Uint8Array(4);
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        return [...pixel];
      });
      // Use one optically thick deck under noon, low and absent sunlight.
      // The shift in crown tint must leave its optical depth unchanged.
      gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,1,1,0,gl.RED,gl.UNSIGNED_BYTE,new Uint8Array([255]));
      const crowns = [front, [1,0,.03], below].map(source => {
        blue(source,below,0,1,1,front,-2);
        const pixel = new Uint8Array(4);
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        return [...pixel];
      });
      return { ...terrain, lights, ambient, failures, lighting, sea, paths, crowns };
    }, { helpers, cities, edges, weather, moonlight, night, ocean, cloudColumn, terrainAO });
    console.log(result);
    const [lit, twilight, ...dark] = result.lights;
    assert.ok(lit[0] > twilight[0] && twilight[0] > 0);
    assert.deepEqual(result.lights.map(p => Math.round(p[3] / 64)), [3,3,0,0,0]);
    for (const sample of dark) assert.deepEqual(sample,[0,0,0,0], 'daylight or missing city atlas');
    const { sea, paths: [incoming, foreground, clear] } = result;
    assert.deepEqual(clear.slice(0,3), [255,255,255]);
    assert.ok(incoming[1] === 255 && incoming[2] < 120, 'moonward cloud only blocks incoming light');
    assert.ok(foreground[1] < 120 && foreground[2] === 255, 'foreground cloud only blocks the view');
    assert.deepEqual([sea.land, sea.nightLand, sea.eclipsed, sea.set], [0,0,0,0]);
    assert.equal(sea.blocked, 0, 'opaque clouds block moonlight');
    assert.ok(sea.full > sea.along && sea.along > sea.across && sea.across > sea.nightOff,
      'glitter follows the viewing plane and falls away from the mirror normal');
    assert.ok(Math.abs(2 * sea.coast - sea.full) <= 1, 'partial water coverage scales reflected light');
    assert.ok(Math.abs(2 * sea.hazy - sea.full) <= 1, 'halve the reflection, not the surface roughness');
    assert.equal(sea.day, sea.dayMoon, 'no moon path in daylight');
    assert.ok(sea.day > sea.off && sea.day > sea.shade && sea.day < 255, 'solar reflection, clouds and rolloff');
    assert.ok(sea.full > sea.quarter && sea.quarter > sea.nightOff && sea.full < sea.day, 'lunar reflection');
    assert.deepEqual(result.lighting[0].slice(0,3), [255,0,0], 'Moon overhead, below horizon, dark atlas');
    assert.deepEqual(result.lighting[1].slice(0,3), [0,0,0], 'Moon fully eclipsed');
    assert.ok(Math.abs(result.lighting[0][3] - 127.5) < 1, 'retain brighter city signal');
    assert.deepEqual(result.failures, [0,0,0], 'Weather area, longitude seam and drift loop');
    const [noon, dusk, nightCloud] = result.crowns;
    assert.ok(noon[0] > dusk[0] && dusk[0] > nightCloud[0]);
    assert.ok(dusk[0] > dusk[1] && dusk[1] > dusk[2], 'warm low sunlight');
    assert.ok(nightCloud[0] < nightCloud[2], 'cool night cloud');
    assert.ok(noon[3] > 0 && noon[3] === dusk[3] && dusk[3] === nightCloud[3]);
    const [plain, nearby, farther, remote] = result.ambient;
    assert.equal(plain, 255);
    assert.equal(remote, plain, 'distant mountains cannot shade local terrain');
    assert.ok(nearby < farther && farther < plain, 'local ambient occlusion falls with distance');
    // Fractional shoreline keeps the Sobel kernel. Open water is radial,
    // including over a ridge in the height map. Green counts executed reads.
    const [land, coast, water] = result.shore;
    assert.deepEqual(result.shore.map(pixel => Math.round(pixel[1] / 16)), [8, 8, 0]);
    assert.ok(land[0] > coast[0] && coast[0] > 0);
    assert.deepEqual(water, [0,0,255,255]);
    assert.equal(result.flat[0], 0, 'flat terrain must preserve the radial normal');
    for (const key of ['far','away','pole','grazing']) assert.equal(result[key][1],255,key);
    for (const key of ['near','opposite','north']) assert.ok(result[key][1] < 240,key);
    for (const i of [2,3]) assert.ok(result.grazing[i] > result.flat[i]+50, 'shell angle response');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
