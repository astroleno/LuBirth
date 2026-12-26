// Prepare overlapping 90° longitude strips from the existing day atlas.
// Each strip retains 8K sampling but fits the 4096 × 2048 texture budget.
// Run with dwebp and cwebp from libwebp. No network input is needed.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { statSync } from 'node:fs';

const path = name => fileURLToPath(new URL('../public/textures/' + name, import.meta.url));
const width = 2048, height = 4096, step = width / 2;
const ppmHeader = width => Buffer.from(`P6\n${width} ${height}\n255\n`);
const crop = (x, w) => {
  const header = ppmHeader(w);
  const bytes = execFileSync('dwebp', [path('8k_earth_daymap.webp'), '-quiet', '-ppm',
    '-crop', String(x), '0', String(w), String(height), '-o', '-'], { maxBuffer: header.length + w * height * 3 });
  if (!bytes.subarray(0, header.length).equals(header) || bytes.length !== header.length + w * height * 3) {
    throw new Error('Unexpected daylight source dimensions');
  }
  return bytes;
};

for (let band = 0; band < 8; band++) {
  let input;
  if (band === 0) {
    // Make the date line an ordinary interior column in the Pacific strip.
    const left = crop(7 * step, step).subarray(ppmHeader(step).length);
    const right = crop(0, step).subarray(ppmHeader(step).length);
    const header = ppmHeader(width), bytes = step * 3;
    input = Buffer.alloc(header.length + height * bytes * 2);
    input.set(header);
    for (let row = 0; row < height; row++) {
      const offset = header.length + row * 2 * bytes;
      left.copy(input, offset, row * bytes, (row + 1) * bytes);
      right.copy(input, offset + bytes, row * bytes, (row + 1) * bytes);
    }
  } else {
    input = crop((band - 1) * step, width);
  }
  const target = path(`4k_earth_daystrip_${band}.webp`);
  execFileSync('cwebp', ['-quiet', '-q', '88', '-m', '5', '-sharp_yuv', '-o', target, '--', '-'], { input });
  console.log('Center', band * 45 - 180, 'degrees, bytes', statSync(target).size);
}
