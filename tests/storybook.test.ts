import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import storybookPackage from 'storybook/package.json' with { type: 'json' };
import colors from '../src/styles/colors.json' with { type: 'json' };

const runFile = promisify(execFile);
const storybook = fileURLToPath(
  new URL(storybookPackage.bin, import.meta.resolve('storybook/package.json')),
);

test('storybook dev and static build finish without Vite startup or shutdown errors', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'nemumi-storybook-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const options = {
    env: {
      ...process.env,
      ASTRO_TELEMETRY_DISABLED: '1',
      XDG_CONFIG_HOME: directory,
      XDG_STATE_HOME: directory,
    },
    timeout: 90_000,
  };

  await t.test('dev starts with resolvable optimization entries', async () => {
    const { stdout, stderr } = await runFile(
      process.execPath,
      [
        storybook,
        'dev',
        '--host',
        '127.0.0.1',
        '--port',
        '6197',
        '--ci',
        '--smoke-test',
        '--disable-telemetry',
      ],
      options,
    );
    assert.doesNotMatch(
      `${stdout}\n${stderr}`,
      /Failed to resolve dependency: ts-dedent/,
    );
  });

  await t.test(
    'static build waits for Astro setup and renders the color palette and wordmark',
    async () => {
      const outputDirectory = join(directory, 'catalog');
      const { stdout, stderr } = await runFile(
        process.execPath,
        [
          storybook,
          'build',
          '--output-dir',
          outputDirectory,
          '--disable-telemetry',
        ],
        options,
      );
      assert.doesNotMatch(
        `${stdout}\n${stderr}`,
        /Failed to create the dev server app|transport was disconnected|Vite module runner has been closed/,
      );

      const stories = JSON.parse(
        await readFile(
          join(outputDirectory, 'astro-prerendered-stories.json'),
          'utf8',
        ),
      ) as Record<string, string>;
      const palette = stories['基礎要素-配色--palette'];
      assert.ok(palette);
      for (const name of Object.keys(colors)) {
        assert.ok(palette.includes(`var(--${name})`), name);
      }
      const wordmark = stories['コンポーネント-wordmark--default'];
      assert.ok(wordmark);
      assert.match(wordmark, /aria-label="nemumi トップページへ"/);
      assert.match(wordmark, /favicon\.svg/);
    },
  );
});
