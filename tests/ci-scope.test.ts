import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';

function scope(...paths: string[]): string {
  return execFileSync('bash', ['scripts/ci-scope.sh'], {
    encoding: 'utf8',
    input: paths.map((path) => `${path}\0`).join(''),
  }).trim();
}

test('only runs lint for AI instructions and documentation', () => {
  assert.equal(
    scope(
      '.agents/skills/review/SKILL.md',
      '.claude/skills/review/SKILL.md',
      '.codex/config.toml',
      'docs/adr/a b.md',
      'AGENTS.md',
      'README.md',
    ),
    'scope=lint',
  );
});

test('scripts, tests and executable hooks retain type checking and tests', () => {
  for (const path of [
    'scripts/lib/a.ts',
    'tests/a.test.ts',
    '.codex/hooks.json',
    '.codex/hooks/check.mjs',
    '.claude/hooks/check.sh',
    '.claude/settings.json',
  ]) {
    assert.equal(scope('README.md', path, 'docs/a.md'), 'scope=test', path);
  }
});

test('any site or unclassified path requires full CI, including moves into docs', () => {
  for (const path of [
    'src/pages/index.astro',
    'public/a.svg',
    'package.json',
    'new-file',
    'CLAUDE.md',
    '.github/workflows/ci.yml',
  ]) {
    assert.equal(scope(path, 'docs/file.md'), 'scope=full', path);
    assert.equal(
      scope('tests/a.ts', path, 'scripts/lib/a.ts'),
      'scope=full',
      path,
    );
  }
});
