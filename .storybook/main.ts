import type { StorybookConfig } from '@storybook-astro/framework';

const config: StorybookConfig = {
  stories: ['./*.mdx', './*.stories.ts'],
  staticDirs: ['../public'],
  addons: ['@storybook/addon-docs'],
  framework: { name: '@storybook-astro/framework' },
  viteFinal(config): typeof config {
    const { optimizeDeps } = config;
    if (optimizeDeps?.include) {
      // Storybook Astro bundles ts-dedent in its renderer, so Vite does not need to prebundle it separately.
      optimizeDeps.include = optimizeDeps.include.filter(
        (id) => id !== 'ts-dedent',
      );
    }
    return config;
  },
  core: {
    builder: '@storybook/builder-vite',
    disableTelemetry: true,
  },
};

export default config;
