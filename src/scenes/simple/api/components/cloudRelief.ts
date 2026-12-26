import * as THREE from 'three';

// A periodic height field, its two slopes and the short wavelengths alone.
// One filtered lookup gives all layers a shared shape, even on mobile.
const size = 256;
const wrap = (n: number) => n & (size - 1);

function createReliefPixels() {
  const field = new Float32Array(size * size);
  const ridges = new Float32Array(field.length);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  let seed = 173;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const bands = [
    { cells: 8, amplitude: .62 },
    { cells: 16, amplitude: .38 },
    { cells: 32, amplitude: .20 },
    { cells: 64, amplitude: .075 },
  ];
  for (const { cells, amplitude } of bands) {
    const grid = Float32Array.from({ length: cells * cells }, () => random() * 2 - 1);
    const fillRow = (y: number) => {
      const v = y * cells / size, j = Math.floor(v);
      const a = j * cells, b = ((j + 1) % cells) * cells;
      const vertical = smooth(v - j);
      for (let x = 0; x < size; ++x) {
        const u = x * cells / size, i = Math.floor(u), next = (i + 1) % cells;
        const t = smooth(u - i);
        const value = lerp(lerp(grid[a + i], grid[a + next], t),
          lerp(grid[b + i], grid[b + next], t), vertical);
        field[y * size + x] += amplitude * value;
        if (cells >= 32) ridges[y * size + x] += amplitude * (cells === 64 ? 3.5 : 2.2) * value;
      }
    };
    for (let y = 0; y < size; ++y) fillRow(y);
  }

  // Stamp two scales of overlapping domes into the noise, once per page.
  // Wrapping each footprint keeps the relief and its derivatives continuous
  // when a cloud crosses the date line. No per-fragment noise loop.
  const domes = new Float32Array(field.length);
  for (const cells of [16, 32]) {
    const step = size / cells;
    domes.fill(0);
    const stamp = (i: number) => {
      const cx = (i % cells + random()) * step;
      const cy = (Math.floor(i / cells) + random()) * step;
      const radius = (.54 + .57 * random()) * step;
      const height = .57 + .43 * random();
      for (let y = Math.ceil(cy - radius); y <= cy + radius; ++y) {
        const row = wrap(y) * size;
        const dy = (y - cy) / radius;
        for (let x = Math.ceil(cx - radius); x <= cx + radius; ++x) {
          const dx = (x - cx) / radius;
          const cap = 1 - dx * dx - dy * dy;
          const k = row + wrap(x);
          if (cap > 0) domes[k] = Math.max(domes[k], height * Math.sqrt(cap));
        }
      }
    };
    for (let i = 0; i < cells * cells; ++i) stamp(i);
    const combine = (i: number) => {
      const shape = domes[i] - .51;
      field[i] += (cells === 16 ? .52 : .26) * shape;
      if (cells === 32) ridges[i] += .42 * shape;
    };
    for (let i = 0; i < field.length; ++i) combine(i);
  }
  const encode = (value: number) => Math.round(127.5 * (1 + THREE.MathUtils.clamp(value, -1, 1)));
  const data = new Uint8Array(size * size * 4);
  const writePixel = (x: number, y: number) => {
    const i = y * size + x;
    data[i * 4] = encode(field[i]);
    // Slopes use a wider footprint than the height channel, so light responds
    // to the face of each billow instead of individual fine texels.
    data[i * 4 + 1] = encode(3.6 * (field[y * size + wrap(x + 2)] - field[y * size + wrap(x - 2)]));
    data[i * 4 + 2] = encode(3.6 * (field[wrap(y + 2) * size + x] - field[wrap(y - 2) * size + x]));
    data[i * 4 + 3] = encode(ridges[i]);
  };
  for (let y = 0; y < size; ++y) for (let x = 0; x < size; ++x) writePixel(x, y);
  return data;
}

// Keep the 256 KiB of immutable pixels across Earth / sky switches. Each
// renderer still owns a separate texture and can dispose it on unmount.
let pixels: ReturnType<typeof createReliefPixels> | undefined;
export function createCloudRelief() {
  pixels ??= createReliefPixels();
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
