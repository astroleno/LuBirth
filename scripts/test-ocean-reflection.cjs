// Exercise the production ocean shader on either side of a shoreline.
// WebGL 2 alpha and green count executed relief and coverage lookups,
// respectively (green only for clouds). These are not GPU transactions.
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

const component = name => readFileSync('src/scenes/simple/api/components/' + name + '.ts', 'utf8');
const ocean = component('oceanReflection').split('`')[1];
const shell = component('cloudShell');
const cloud = shell.split('export const cloudShellFragment')[1].split('`')[1];

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH,
    args: process.env.LUBIRTH_METAL ? ['--use-angle=metal', '--enable-gpu'] : ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    const checks = await page.evaluate(({ ocean, cloud }) => {
      function sample(version, tier) {
        const canvas = document.createElement('canvas');
        canvas.width = 2;
        canvas.height = 2;
        const gl = canvas.getContext(version === 2 ? 'webgl2' : 'webgl', { antialias: false });
        const program = gl.createProgram();
        function compile(type, source) {
          const shader = gl.createShader(type);
          gl.shaderSource(shader, (version === 2 ? '#version 300 es\n' : '') + 'precision highp float;\n' + source);
          gl.compileShader(shader);
          if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
          gl.attachShader(program, shader);
        }
        compile(gl.VERTEX_SHADER, (version === 2 ? 'in' : 'attribute') +
          ' vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }');
        // Use the actual cloud column. Count implicit reads too, so
        // reverting to an unconditional relief lookup fails this test.
        const cloudShader = cloud.replace('varying vec3 vEast;', 'const vec3 vEast = vec3(1., 0., 0.);')
          .replace('varying vec2 vWeather;', 'const vec2 vWeather = vec2(.5);')
          .replaceAll('texture2D(cloudShadowMap,', 'countCover(cloudShadowMap,')
          .replaceAll('textureGrad(cloudShadowMap,', 'countCoverGrad(cloudShadowMap,')
          .replaceAll('texture2D(cloudRelief,', 'countImplicit(cloudRelief,');
        compile(gl.FRAGMENT_SHADER, `
          #define CLOUD_SAMPLES ${tier}
          float reads = 0., coverageReads = 0.;
          vec2 vUv;
          uniform sampler2D cloudShadowMap;
          uniform vec3 source;
          uniform bool measureCloud;
          const int enableCloudShadow = 1;
          const float cloudShadowStrength = .4;
          const vec3 lightColor = vec3(1.);
          const float shininess=80., broadShiny=18., specStrength=.8, broadStrength=.4, specFresnelK=1.8, sunI=2.45;
          #if __VERSION__ >= 300
            out vec4 outPixel;
            vec4 countRead(sampler2D map, vec2 uv, vec2 dx, vec2 dy) {
              reads += .25;
              return textureGrad(map, uv, dx, dy);
            }
            vec4 countImplicit(sampler2D map, vec2 uv) {
              reads += .25;
              return texture(map, uv);
            }
            vec4 countCover(sampler2D map, vec2 uv, float bias) {
              coverageReads += .0625;
              return texture(map, uv, bias);
            }
            vec4 countCoverGrad(sampler2D map, vec2 uv, vec2 dx, vec2 dy) {
              coverageReads += .0625;
              return textureGrad(map, uv, dx, dy);
            }
            #define textureGrad countRead
            #define texture2D texture
          #else
            #define outPixel gl_FragColor
            #define countCover texture2D
            #define countImplicit texture2D
          #endif
          ${cloudShader}
          ${ocean}
          void main() {
            vUv = gl_FragCoord.xy / 1024.;
            if (measureCloud) {
              float shadow, viewPath, moonPath;
              vec4 column = cloudColumn(vec3(0.,0.,1.), vec3(-.8,0.,.6), source, shadow, viewPath, moonPath);
              outPixel = vec4(column.r, coverageReads, column.b, reads);
              return;
            }
            float water = step(1., gl_FragCoord.x);
            vec3 reflected = oceanReflection(vec3(0.,0.,1.), vec3(-.8,0.,.6), source, .6, source.z, water, 1., 1.);
            outPixel = vec4(reflected, reads);
          }`);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
        gl.useProgram(program);
        const loc = gl.getAttribLocation(program, 'p');
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        const below = [0,0,-1], mirror = [.8,0,.6], shoulder = [.96,0,.28];
        function draw(wind, moon, sun = below, measureCloud = false) {
          gl.uniform1i(gl.getUniformLocation(program,'measureCloud'), Number(measureCloud));
          gl.uniform3f(gl.getUniformLocation(program,'cloudField'), .003, 1.6, 0);
          gl.uniform3fv(gl.getUniformLocation(program,'source'),sun);
          gl.uniform4f(gl.getUniformLocation(program,'moonHaze'),...moon,1);
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([wind,128,128,128]));
          gl.drawArrays(gl.TRIANGLES,0,3);
          const data = new Uint8Array(8);
          gl.readPixels(0,0,2,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
          if (gl.getError() !== gl.NO_ERROR || (!measureCloud && data.slice(0,4).some(Boolean))) throw Error('Land must stay dark');
          return [...data.slice(4)];
        }
        return { version, tier, calm: draw(48, mirror), rough: draw(208,mirror),
          calmSide: draw(48, shoulder), roughSide: draw(208, shoulder),
          dark: draw(128,below), sun: draw(128,below,mirror),
          offPath: draw(128,[-.8,0,.6]),
          duskBank: draw(255,below,[.9982,0,-.06],true),
          darkBank: draw(255,below,below,true), dayBank: draw(255,below,mirror,true),
          clearAir: draw(0,mirror,below,true), cloudBank: draw(255,mirror,below,true) };
      }
      return [sample(1,2), sample(1,4), ...[2,3,4,5].map(tier => sample(2, tier))];
    }, { ocean, cloud });
    console.log(checks);
    for (const { version, tier, calm, rough, calmSide, roughSide, dark, sun, offPath,
      darkBank, duskBank, dayBank, clearAir, cloudBank } of checks) {
      assert.deepEqual(dark, [0,0,0,0]);
      assert.deepEqual(offPath, [0,0,0,0], 'Moon above the horizon but outside the glint envelope');
      assert.deepEqual([clearAir[0], clearAir[2], clearAir[3]], [0,0,0], 'no scattering or relief read in clear air');
      assert.ok(duskBank[2] > darkBank[2] && darkBank[2] > 0, 'cloud crowns still catch the setting Sun');
      assert.ok(cloudBank[2] > 0);
      assert.ok(calm[2] > rough[2] && roughSide[2] > calmSide[2], 'calmer sea concentrates the glint');
      assert.ok(calm[0] / calm[2] > calmSide[0] / calmSide[2], 'silver core and blue shoulder');
      if (version === 2) {
        // The view path always reads the centre and each layer. The phone
        // tier shares the ground sample for lighting the sunward face.
        const coverage = pixel => Math.round(pixel[1] / 16);
        assert.equal(coverage(darkBank), tier + 1);
        assert.equal(coverage(cloudBank), tier + 2);
        assert.equal(coverage(dayBank), tier + (tier === 2 ? 2 : 3));
        assert.equal(coverage(duskBank), coverage(dayBank));
        assert.equal(Math.round(cloudBank[3] / 64), 1);
        for (const pixel of [calm, rough, calmSide, roughSide, sun]) {
          assert.equal(Math.round(pixel[3] / 64), tier === 2 ? 1 : 2);
        }
      }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
