import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'opening-bootstrap',
      transformIndexHtml: {
        order: 'pre',
        async handler(html) {
          const [script, css] = await Promise.all([
            build({
              absWorkingDir: __dirname,
              entryPoints: ['src/components/keepsake/openingBootstrap.ts'],
              bundle: true,
              write: false,
              minify: true,
              target: 'es2020',
            }),
            readFile(path.resolve(__dirname, 'src/components/keepsake/loading-handwriting.css'), 'utf8'),
          ]);
          return html
            .replace('<!-- opening-bootstrap -->', () =>
              `<style>${css}</style><script data-base="%BASE_URL%">${script.outputFiles[0].text}</script>`);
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
