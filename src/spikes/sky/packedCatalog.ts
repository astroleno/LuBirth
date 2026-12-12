// The source JSON stays authoritative. Group equal-significance bytes by
// column so gzip sees runs of similar values, without rounding the star data.
const scales = [1, 1, 1e6, 1e6, 1e2, 1e3, 1e6, 1e6, 1e6, 1e8, 1e8, 1e8];
const missing = -2147483648;
type Rows = (number | null)[][];
type Patch = [number, number, number | null];

/** Build time only. Keep uncommon precisions and signed zero out of the integer path. */
export function packStars(stars: Rows) {
  const count = stars.length;
  const bytes = new Uint8Array(count * scales.length * 4);
  const patches: Patch[] = [];
  for (let row = 0; row < count; row++) {
    if (stars[row].length !== scales.length) throw new Error('Unexpected star catalogue schema');
    for (let column = 0; column < scales.length; column++) {
      const value = stars[row][column];
      let word = missing;
      if (value !== null) {
        const scaled = Math.round(value * scales[column]);
        if (Object.is(value, -0)) patches.push([row, column, null]);
        else if (scaled > missing && scaled <= 2147483647 && Object.is(scaled / scales[column], value)) word = scaled;
        else patches.push([row, column, value]);
      }
      let index = column * 4 * count + row;
      for (let i = 0; i < 4; i++, index += count) bytes[index] = word >>> (i * 8);
    }
  }
  return { bytes, patches };
}

export function unpackStars(encoded: string, patches: Patch[]): Rows {
  const bytes = atob(encoded);
  const count = bytes.length / (4 * scales.length);
  const stars: Rows = Array.from({ length: count }, () => new Array(scales.length));
  for (let column = 0; column < scales.length; column++) {
    for (let row = 0; row < count; row++) {
      const index = column * 4 * count + row;
      const word = bytes.charCodeAt(index) | (bytes.charCodeAt(index + count) << 8)
        | (bytes.charCodeAt(index + 2 * count) << 16) | (bytes.charCodeAt(index + 3 * count) << 24);
      stars[row][column] = word === missing ? null : word / scales[column];
    }
  }
  for (const [row, column, value] of patches) stars[row][column] = value ?? -0;
  return stars;
}
