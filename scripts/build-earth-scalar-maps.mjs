// Optional offline authoring step. Requires dwebp from libwebp.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const texture = name => new URL('../public/textures/' + name, import.meta.url);
const linear = Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
});

function build(source, name, width, channel) {
  const height = width / 2;
  const ppm = execFileSync('dwebp', [fileURLToPath(texture(source)), '-quiet', '-ppm',
    '-resize', String(width), String(height), '-o', '-'], { maxBuffer: width * height * 3 + 128 });
  const header = Buffer.from(`P6\n${width} ${height}\n255\n`);
  if (!ppm.subarray(0, header.length).equals(header) || ppm.length !== header.length + width * height * 3) {
    throw new Error('Unexpected WebP decode for ' + source);
  }
  const pixels = new Uint8Array(width * height);
  let offset = header.length;
  // Three.js DataTexture reads the southernmost row first.
  for (let y = height - 1; y >= 0; y--) {
    for (let x = 0; x < width; x++) {
      pixels[y * width + x] = channel(ppm[offset++], ppm[offset++], ppm[offset++]);
    }
  }
  writeMap(name, pixels);
  return pixels;
}

function writeMap(name, pixels) {
  const encoded = gzipSync(pixels, { level: 9 });
  writeFileSync(texture(name), encoded);
  console.log(name, encoded.length, 'bytes on disk,', pixels.byteLength, 'bytes before mipmaps');
}

const lights = build('8k_earth_nightmap.webp', '8k_earth_nightmap.r8.gz', 8192, (r, g, b) => {
  // Prevent the near-black compression pedestal from becoming spurious lights.
  const value = Math.round(255 * (.2126 * linear[r] + .7152 * linear[g] + .0722 * linear[b]));
  // The unlit land in this atlas peaks at 1.6/255, which rounds to two.
  // Remove it before constructing mip levels, where it would bleed into halos.
  return value > 2 ? value : 0;
});
// Average in linear light after denoising. This matches mip level one
// of the close-up atlas, with no change to the original 2K RGBA budget.
const compact = new Uint8Array(4096 * 2048);
for (let y = 0; y < 2048; y++) {
  for (let x = 0; x < 4096; x++) {
    const i = 2 * (y * 8192 + x);
    compact[y * 4096 + x] = Math.round((lights[i] + lights[i + 1] + lights[i + 8192] + lights[i + 8193]) / 4);
  }
}
writeMap('4k_earth_nightmap.r8.gz', compact);

// This is a linear coverage mask. Keep antialiasing along coasts and at islands.
build('8k_earth_specular_map.webp', '4k_earth_water.r8.gz', 4096, r => r < 5 ? 0 : r > 250 ? 255 : r);
