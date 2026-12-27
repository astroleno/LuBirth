// Check the production shader against a topocentric ray constructed in km.
// Samples bracket the moving horizon at both ends of the lunar orbit.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright-core');

const server = await createServer({
  configFile: false, optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error',
});
const load = path => server.ssrLoadModule('/src/' + path + '.ts');
try {
  const { createCelestialState, EARTH_RADIUS_KM } = await load('astro/celestialState');
  const { createEarthSceneFrame } = await load('astro/referenceFrames');
  const { cloudMoon, cloudShellFragment } = await load('scenes/simple/api/components/cloudShell');
  const samples = [];
  for (const utc of ['2025-12-05T10:20:00Z', '2025-12-17T10:20:00Z']) {
    const state = createCelestialState(utc);
    const moon = cloudMoon(state, createEarthSceneFrame(state));
    const d = state.moonDistanceKm;
    const p = EARTH_RADIUS_KM / d;
    assert.equal(moon[4], p);
    // Rotate into the local surface frame where zenith is +Z.
    for (const z of [p - .0005, p + .0005, .1, .42, .8, 1]) {
      const x = Math.sqrt(1 - z * z);
      const altitude = Math.atan2(d * z - EARTH_RADIUS_KM, d * x);
      samples.push({ x, z, p, expected: [Math.cos(altitude), 0, Math.sin(altitude)] });
    }
  }
  assert.ok(Math.abs(samples[0].p - samples.at(-1).p) > .001);
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: process.env.LUBIRTH_METAL ? ['--use-angle=metal', '--enable-gpu'] : ['--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage();
    const errors = await page.evaluate(({ shell, samples }) => {
      const gl = document.createElement('canvas').getContext('webgl2', { antialias: false });
      const program = gl.createProgram();
      function compile(type, code) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, '#version 300 es\nprecision highp float;\n' + code);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program, shader);
      }
      compile(gl.VERTEX_SHADER, 'void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}');
      const helpers = shell.slice(shell.indexOf('float moonlightAt'), shell.indexOf('float shellDistance'));
      compile(gl.FRAGMENT_SHADER, `
        uniform vec4 moonHaze;
        uniform vec3 expected;
        out vec4 pixel;
        ${helpers}
        void main() {
          vec3 n = vec3(0.,0.,1.);
          vec3 ray = localMoonRay(n);
          pixel = vec4(length(ray - expected) * 10000., float(moonlightAt(n) > 0.), 0., 1.);
        }`);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      gl.viewport(0, 0, 1, 1);
      return samples.map(({ x, z, p, expected }) => {
        gl.uniform4f(gl.getUniformLocation(program, 'moonHaze'), x, 0, z, 1);
        gl.uniform1f(gl.getUniformLocation(program, 'moonParallax'), p);
        gl.uniform3fv(gl.getUniformLocation(program, 'expected'), expected);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const pixel = new Uint8Array(4);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        if (pixel[3] !== 255 || gl.getError() !== gl.NO_ERROR) throw Error('WebGL read failed');
        if (Boolean(pixel[1]) !== (expected[2] > 0)) throw Error('Incorrect illuminated hemisphere');
        return (pixel[0] + 1) / (255 * 10000);
      });
    }, { shell: cloudShellFragment, samples });
    assert.ok(Math.max(...errors) < 3e-6);
    console.log('PASS', samples.length, 'surface rays, including ±0.0005 across the lunar horizon',
      { horizontalParallaxDeg: [samples[0], samples.at(-1)].map(s => Math.asin(s.p) * 180 / Math.PI),
        maxVectorErrorBound: Math.max(...errors) });
  } finally { await browser.close(); }
} finally { await server.close(); }
