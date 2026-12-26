import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { deepStrictEqual } from 'node:assert';
import { packStars, unpackStars } from './src/spikes/sky/packedCatalog';

const skyDirectory = path.resolve(__dirname, 'src/spikes/sky');
const packedId = '\0lubirth-star-catalog';

export default defineConfig({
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
