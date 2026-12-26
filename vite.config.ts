import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { deepStrictEqual } from 'node:assert';
import { packStars, unpackStars } from './src/spikes/sky/packedCatalog';

const skyDirectory = path.resolve(__dirname, 'src/spikes/sky');
const packedId = '\0lubirth-star-catalog';

// Include only city captions and district centres in the first bundle. The
// full searchable district table remains lazy. One unit is 0.001 degrees.
function nearbyCities() {
  const csv = readFileSync(path.resolve(__dirname, 'public/data/全国各地方省市经纬度及地方行政区号simple.csv'), 'utf8');
  const groups = new Map<string, number[]>();
  for (const row of csv.trim().split('\n').slice(1)) {
    const [name, , lon, lat] = row.split(',');
    const city = name.trim().replace(/市$/, '');
    if (!city || city.length > 18 || !Number.isFinite(+lon) || !Number.isFinite(+lat)) continue;
    const points = groups.get(city) ?? [];
    points.push(Math.round(+lon * 1000), Math.round(+lat * 1000));
    groups.set(city, points);
  }
  return Array.from(groups);
}

export default defineConfig({
  define: { 'import.meta.env.LUBIRTH_NEARBY_CITIES': JSON.stringify(nearbyCities()) },
  plugins: [
    react(),
    {
      name: 'lossless-star-catalog',
      apply: 'build',
      enforce: 'pre',
      resolveId(source, importer) {
        if (source === './data/catalog.json' && importer && path.dirname(importer) === skyDirectory) return packedId;
      },
      async load(id) {
        if (id !== packedId) return;
        const source = path.join(skyDirectory, 'data/catalog.json');
        this.addWatchFile(source);
        const { stars, ...metadata } = JSON.parse(await readFile(source, 'utf8'));
        const { bytes, patches } = packStars(stars);
        const encoded = Buffer.from(bytes).toString('base64');
        const extra = JSON.stringify(patches);
        deepStrictEqual(unpackStars(encoded, JSON.parse(extra)), stars);
        return `import { unpackStars } from '/src/spikes/sky/packedCatalog.ts';
          export default { ...${JSON.stringify(metadata)}, stars: unpackStars('${encoded}', ${extra}) };`;
      },
    },
    {
      name: 'opening-bootstrap',
      transformIndexHtml: {
        order: 'pre',
        async handler(html) {
          const [script, css, titleCss] = await Promise.all([
            build({
              absWorkingDir: __dirname,
              entryPoints: ['src/components/keepsake/openingBootstrap.ts'],
              bundle: true,
              write: false,
              minify: true,
              target: 'es2020',
            }),
            readFile(path.resolve(__dirname, 'src/components/keepsake/loading-handwriting.css'), 'utf8'),
            readFile(path.resolve(__dirname, 'src/components/keepsake/opening-title.css'), 'utf8'),
          ]);
          return html
            .replace('<!-- opening-bootstrap -->', () =>
              `<style>${css}\n${titleCss}</style><script data-base="%BASE_URL%">${script.outputFiles[0].text}</script>`);
        },
      },
    },
  ],
  base: process.env.LUBIRTH_ASSET_BASE || '/LuBirth/',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
