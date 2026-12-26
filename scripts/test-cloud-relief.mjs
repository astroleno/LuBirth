import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { LinearMipmapLinearFilter, RepeatWrapping } from 'three';

const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
try {
  const { createCloudRelief } = await server.ssrLoadModule('/src/scenes/simple/api/components/cloudRelief.ts');
  const texture = createCloudRelief();
  const { data, width, height } = texture.image;
  assert.equal(width, 256);
  assert.equal(height, 256);
  assert.equal(data.byteLength, 256 * 1024);
  assert.equal(texture.wrapS, RepeatWrapping);
  assert.equal(texture.wrapT, RepeatWrapping);
  assert.equal(texture.minFilter, LinearMipmapLinearFilter);
  assert.ok(texture.generateMipmaps);

  // The last and first texels are neighbours. For all four channels check
  // that crossing the seam is comparable to taking any other one-pixel step.
  for (let c = 0; c < 4; ++c) {
    const sample = (x, y) => data[4 * (y * width + x) + c];
    let min = 255, max = 0, dx = 0, dy = 0, seamX = 0, seamY = 0;
    for (let y = 0; y < height; ++y) for (let x = 0; x < width; ++x) {
      const value = sample(x, y);
      min = Math.min(min, value);
      max = Math.max(max, value);
      if (x) dx += Math.abs(value - sample(x - 1, y));
      else seamX += Math.abs(value - sample(width - 1, y));
      if (y) dy += Math.abs(value - sample(x, y - 1));
      else seamY += Math.abs(value - sample(x, height - 1));
    }
    assert.ok(max - min > 100, 'channel ' + c + ' lost contrast');
    assert.ok(seamX < 2 * dx / (width - 1) && seamY < 2 * dy / (height - 1), 'discontinuity in channel ' + c);
  }
  texture.dispose();
  const next = createCloudRelief();
  assert.notEqual(next, texture);
  assert.equal(next.image.data, data);
  next.dispose();
  console.log('PASS periodic height, slopes and fine detail, mipmaps and shared 256 KiB across remounts');
} finally {
  await server.close();
}
