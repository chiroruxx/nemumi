// @ts-check

import { fileURLToPath } from 'node:url';
import sitemap from '@astrojs/sitemap';
import { defineConfig, fontProviders } from 'astro/config';
import StyleDictionary from 'style-dictionary';

const tokenFile = fileURLToPath(
  new URL('./src/styles/colors.json', import.meta.url),
);
const tokenStylesheet = 'virtual:nemumi-design-tokens.css';
const resolvedTokenStylesheet = `\0${tokenStylesheet}`;

// https://astro.build/config
export default defineConfig({
  site: 'https://nemumi.dev',
  build: {
    // Inline the small shared stylesheet to remove its render-blocking request.
    inlineStylesheets: 'always',
  },
  vite: {
    plugins: [
      process.env.STORYBOOK === 'true' && {
        name: 'nemumi-storybook-astro-readiness',
        configureServer: {
          order: 'post',
          async handler(server) {
            // Astro starts loading its app in the background. Wait for it before Storybook can close the temporary server.
            await Reflect.get(server, Symbol.for('astro.devServerAppReady'));
          },
        },
      },
      {
        name: 'nemumi-design-tokens',
        config() {
          return process.env.STORYBOOK === 'true'
            ? {
                server: {
                  host: '127.0.0.1',
                  ws: { host: '127.0.0.1' },
                },
              }
            : undefined;
        },
        resolveId(id) {
          return id === tokenStylesheet ? resolvedTokenStylesheet : null;
        },
        hotUpdate({ file, modules }) {
          if (file !== tokenFile) return undefined;
          const stylesheet = this.environment.moduleGraph.getModuleById(
            resolvedTokenStylesheet,
          );
          return stylesheet ? [...modules, stylesheet] : undefined;
        },
        async load(id) {
          if (id !== resolvedTokenStylesheet) return undefined;
          this.addWatchFile(tokenFile);
          const dictionary = new StyleDictionary({
            source: [tokenFile],
            log: { verbosity: 'silent' },
            platforms: {
              css: {
                files: [
                  {
                    destination: 'tokens.css',
                    format: 'css/variables',
                    options: { showFileHeader: false },
                  },
                ],
              },
            },
          });
          const [stylesheet] = await dictionary.formatPlatform('css');
          if (typeof stylesheet?.output !== 'string') {
            throw new Error('Could not generate the design token stylesheet.');
          }
          return stylesheet.output;
        },
      },
    ],
    server: {
      watch: {
        // Lighthouse CI report output should not trigger a dev-server reload.
        ignored: ['**/.lighthouseci/**'],
      },
    },
  },
  fonts: [
    {
      provider: fontProviders.google(),
      name: 'DM Sans',
      cssVariable: '--font-dm-sans',
      weights: [400, 500, 600, 700],
      styles: ['normal'],
      // Keep Noto Sans JP next in the global font stack for Japanese glyphs.
      fallbacks: [],
    },
    {
      provider: fontProviders.google(),
      name: 'Noto Sans JP',
      cssVariable: '--font-noto-sans-jp',
      weights: ['400 600'],
      styles: ['normal'],
    },
  ],
  integrations: [
    sitemap({
      // The 404 page is for error handling and should not appear in search results.
      filter: (page) => new URL(page).pathname !== '/404.html',
    }),
  ],
});
