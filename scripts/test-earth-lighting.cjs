// Exercise the production GLSL on a synthetic height map in Chromium/WebGL2.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { chromium } = require('playwright-core');
const component = name => readFileSync('src/scenes/simple/api/components/' + name + '.tsx', 'utf8');
const earth = component('Earth');
const helpers = earth.slice(earth.indexOf('mat3 terrainFrame'), earth.indexOf('uniform sampler2D dayMap;', earth.indexOf('vec3 calculateDEMNormal')));
const edges = [...component('AtmosphereEffects').matchAll(/vFresnel = (.*?);/g)].map(m => m[1]);
assert.equal(edges.length, 2);
const shell = readFileSync('src/scenes/simple/api/components/cloudShell.ts', 'utf8');
const weather = shell.split('export const weatherGLSL')[1].split('`')[1];
assert.ok(weather.includes('weatherUV'));
const moonlight = shell.slice(shell.indexOf('float moonlightAt'), shell.indexOf('float shellDistance'));
const kernels = readFileSync('src/scenes/simple/api/components/earthSurfaceKernels.ts', 'utf8');
const night = kernels.split('export const nightRadianceGLSL')[1].split('`')[1];

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    const result = await page.evaluate(({ helpers, edges, weather, moonlight, night }) => {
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
        ${helpers}
        void main(){
          vec2 uv = vec2(1024.5/2048.,512.5/1024.);
          vec3 z = calculateDEMNormal(uv,dem,3.);
          vec3 blended = normalize(mix(vec3(0,0,1),z,0.05));
          vec3 viewNormal = up, vViewDirection = -sun;
          float shade = calculateDirectionalShadow(uv,sun,up,dem,16,0.0035,1.1,5.,1.5);
          color = vec4(length(blended.xy)*10.,shade,${edges.join(',')});
        }`);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      gl.viewport(0,0,1,1);
      gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
      function draw(dx, dy, up, sun) {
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
      const terrain = {
        flat:draw(0,0,front,[.8,0,.6]), grazing:draw(0,0,front,east),
        far:draw(205,0,front,east), near:draw(2,0,front,east),
        opposite:draw(-2,0,[0,0,-1],east), away:draw(2,0,[0,0,-1],east),
        north:draw(0,2,front,[0,1,0]), pole:draw(0,0,[0,1,0],[0,1,0])
      };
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
      return { ...terrain, failures, lighting };
    }, { helpers, edges, weather, moonlight, night });
    console.log(result);
    assert.deepEqual(result.lighting[0].slice(0,3), [255,0,0], 'Moon overhead, below horizon, dark atlas');
    assert.deepEqual(result.lighting[1].slice(0,3), [0,0,0], 'Moon fully eclipsed');
    assert.ok(Math.abs(result.lighting[0][3] - 127.5) < 1, 'retain brighter city signal');
    assert.deepEqual(result.failures, [0,0,0], 'Weather area, longitude seam and drift loop');
    assert.equal(result.flat[0], 0, 'flat terrain must preserve the radial normal');
    for (const key of ['far','away','pole','grazing']) assert.equal(result[key][1],255,key);
    for (const key of ['near','opposite','north']) assert.ok(result[key][1] < 240,key);
    for (const i of [2,3]) assert.ok(result.grazing[i] > result.flat[i]+50, 'shell angle response');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
