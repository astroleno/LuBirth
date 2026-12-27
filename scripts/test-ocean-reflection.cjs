// Exercise the production ocean shader on either side of a shoreline.
// The alpha channel counts executed wave-atlas calls, not GPU transactions.
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

const component = name => readFileSync('src/scenes/simple/api/components/' + name + '.ts', 'utf8');
const ocean = component('oceanReflection').split('`')[1];
const shell = component('cloudShell');
const moonlight = shell.slice(shell.indexOf('float moonlightAt'), shell.indexOf('float shellDistance'));

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH,
    args: process.env.LUBIRTH_METAL ? ['--use-angle=metal', '--enable-gpu'] : ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    const checks = await page.evaluate(({ ocean, moonlight }) => {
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
        compile(gl.FRAGMENT_SHADER, `
          #define CLOUD_SAMPLES ${tier}
          float reads = 0.;
          vec2 vUv;
          uniform sampler2D cloudRelief;
          uniform vec4 moonHaze;
          uniform vec3 source;
          const vec3 vEast = vec3(1., 0., 0.), lightColor = vec3(1.), cloudField = vec3(0.);
          const float shininess=80., broadShiny=18., specStrength=.8, broadStrength=.4, specFresnelK=1.8, sunI=2.45;
          #if __VERSION__ >= 300
            out vec4 outPixel;
            vec4 countRead(sampler2D map, vec2 uv, vec2 dx, vec2 dy) {
              reads += .25;
              return textureGrad(map, uv, dx, dy);
            }
            #define textureGrad countRead
          #else
            #define outPixel gl_FragColor
          #endif
          ${moonlight}
          ${ocean}
          void main() {
            vUv = gl_FragCoord.xy / 1024.;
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
        function draw(wind, moon, sun = below) {
          gl.uniform3fv(gl.getUniformLocation(program,'source'),sun);
          gl.uniform4f(gl.getUniformLocation(program,'moonHaze'),...moon,1);
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([wind,128,128,128]));
          gl.drawArrays(gl.TRIANGLES,0,3);
          const data = new Uint8Array(8);
          gl.readPixels(0,0,2,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
          if (gl.getError() !== gl.NO_ERROR || data.slice(0,4).some(Boolean)) throw Error('Land must stay dark');
          return [...data.slice(4)];
        }
        return { version, tier, calm: draw(48, mirror), rough: draw(208,mirror),
          calmSide: draw(48, shoulder), roughSide: draw(208, shoulder),
          dark: draw(128,below), sun: draw(128,below,mirror) };
      }
      return [sample(1,2), sample(1,4), sample(2,2), sample(2,4)];
    }, { ocean, moonlight });
    console.log(checks);
    for (const { version, tier, calm, rough, calmSide, roughSide, dark, sun } of checks) {
      assert.deepEqual(dark, [0,0,0,0]);
      assert.ok(calm[2] > rough[2] && roughSide[2] > calmSide[2], 'calmer sea concentrates the glint');
      assert.ok(calm[0] / calm[2] > calmSide[0] / calmSide[2], 'silver core and blue shoulder');
      if (version === 2) {
        for (const pixel of [calm, rough, calmSide, roughSide, sun]) {
          assert.equal(Math.round(pixel[3] / 64), tier === 2 ? 1 : 2);
        }
      }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
