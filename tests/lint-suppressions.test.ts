import assert from 'node:assert/strict';
import test from 'node:test';
import stylelint from 'stylelint';

const globalRule = 'selector-pseudo-class-disallowed-list';

async function lintStyle(css: string): Promise<stylelint.LinterResult> {
  return stylelint.lint({
    code: `<style>\n${css}\n</style>`,
    codeFilename: 'src/lint-suppression-probe.astro',
    configFile: 'stylelint.config.mjs',
  });
}

test('the Stylelint checker rejects file and same-line suppressions, including attempts to disable the restriction', async () => {
  for (const css of [
    `/* stylelint-disable ${globalRule} -- External markup. */\n:global(body) { color: red; }`,
    `:global(body) { color: red; } /* stylelint-disable-line ${globalRule} -- External markup. */`,
    '/* stylelint-disable -- External markup. */\n:global(body) { color: red; }',
    '/* stylelint-disable comment-word-disallowed-list -- Bypass the restriction. */\nbody { color: red; }',
    '/* stylelint-disable-next-line comment-word-disallowed-list -- Bypass the restriction. */\n/* stylelint-disable selector-pseudo-class-disallowed-list -- External markup. */\n:global(body) { color: red; }',
  ]) {
    const result = await lintStyle(css);
    assert.equal(result.errored, true, css);
    assert.ok(
      result.results.some((entry) =>
        entry.warnings.some(
          (warning) =>
            warning.rule === 'comment-word-disallowed-list' ||
            warning.rule === 'reportDisables' ||
            warning.rule === '--report-unscoped-disables',
        ),
      ),
      css,
    );
  }
});

test('the Stylelint checker requires a specific rule and a reason for next-line suppressions', async () => {
  for (const comment of [
    `/* stylelint-disable-next-line ${globalRule} */`,
    `/* stylelint-disable-next-line ${globalRule} -- */`,
    '/* stylelint-disable-next-line -- External markup. */',
  ]) {
    assert.equal(
      (await lintStyle(`${comment}\n:global(body) { color: red; }`)).errored,
      true,
      comment,
    );
  }
});

test('the Stylelint checker permits documented next-line suppressions and ordinary comments', async () => {
  const result = await lintStyle(
    `/* Ordinary component styles. */\n/* stylelint-disable-next-line ${globalRule} -- External markup is outside this component. */\n:global(body) { color: red; }`,
  );
  assert.equal(
    result.errored,
    false,
    JSON.stringify(result.results.flatMap((entry) => entry.warnings)),
  );
});

test('the Stylelint checker still checks global selectors after the suppressed line', async () => {
  const result = await lintStyle(
    `/* stylelint-disable-next-line ${globalRule} -- External markup. */\n:global(body) { color: red; }\n:global(main) { color: blue; }`,
  );
  assert.equal(result.errored, true);
  assert.equal(
    result.results.flatMap((entry) =>
      entry.warnings.filter((warning) => warning.rule === globalRule),
    ).length,
    1,
  );
});
