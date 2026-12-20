import assert from 'node:assert/strict';
import test from 'node:test';
import { parse } from 'yaml';
import { collectSlackActivities } from '../scripts/lib/slack-activities.ts';

const valid =
  '活動投稿\n日時: 2024-02-29\nタグ: 登壇　\t 勉強会 Go\n内容: A &amp; B: イベント\nリンク: <https://example.com/?a=1&amp;b=2|案内>';
function message(
  text: string,
  ts = '123.456',
): { type: string; text: string; ts: string } {
  return { type: 'message', text, ts };
}
const options = {
  channel: 'C123',
  token: 'token',
  findBranches: (): Set<string> => new Set(),
};

test('collects marked posts across pages and reports invalid posts alongside valid YAML', async () => {
  const result = await collectSlackActivities({
    ...options,
    fetch: async (input) => {
      const request = new Request(input);
      assert.equal(request.headers.get('Authorization'), 'Bearer token');
      const params = new URL(request.url).searchParams;
      assert.equal(params.get('channel'), 'C123');
      assert.equal(params.get('limit'), params.has('cursor') ? '5' : '10');
      if (!params.get('cursor'))
        return Response.json({
          ok: true,
          messages: [
            { ...message(valid), thread_ts: '123.456' },
            { ...message('reply'), thread_ts: '100.0' },
            { ...message('join'), subtype: 'channel_join' },
            { ...message('bot'), bot_id: 'B123' },
            message('活動投稿\ninvalid', '122.000'),
          ],
          has_more: true,
          response_metadata: { next_cursor: 'next' },
        });
      assert.equal(params.get('cursor'), 'next');
      return Response.json({
        ok: true,
        messages: [
          message(
            '活動投稿\n日時:2026-12-17\nタグ:\n内容: 参加\nリンク:',
            '121.111',
          ),
        ],
      });
    },
  });
  assert.equal(result.changes.length, 2);
  assert.notEqual(result.changes[0].branch, result.changes[1].branch);
  assert.equal(result.changes[0].branch, 'automation/slack-C123-123.456');
  assert.equal(
    result.changes[0].file,
    'src/content/activities/2024-02-29-C123-123.456.yaml',
  );
  assert.deepEqual(
    result.changes.map((change) =>
      parse(Buffer.from(change.yaml, 'base64').toString()),
    ),
    [
      {
        startDate: '2024-02-29',
        title: 'A & B: イベント',
        types: ['登壇', '勉強会', 'Go'],
        url: 'https://example.com/?a=1&b=2',
      },
      { startDate: '2026-12-17', title: '参加' },
    ],
  );
  assert.equal(result.errors.length, 1);
  assert.match(result.errors[0], /122\.000/);
});

test('rejects malformed templates, dates, empty fields and invalid links', async () => {
  const invalid = [
    '活動投稿',
    '活動投稿\n',
    valid.replace('日時:', '日時：'),
    valid.replace('タグ:', '内容:'),
    valid.replace('2024-02-29', '2026-02-29'),
    valid.replace('2024-02-29', '2024-2-29'),
    valid.replace('2024-02-29', ''),
    valid.replace(/内容:.*/, '内容:  '),
    valid.replace('イベント', 'イベント\n説明'),
    valid.replace(/タグ:.*\n/, ''),
    valid.replace(/リンク:.*/, 'リンク: bad'),
    valid.replace(/リンク:.*/, 'リンク: javascript:alert(1)'),
  ];
  for (const text of invalid) {
    const result = await collectSlackActivities({
      ...options,
      fetch: async () => Response.json({ ok: true, messages: [message(text)] }),
    });
    assert.equal(result.errors.length, 1, text);
    assert.deepEqual(result.changes, []);
  }
});

test('counts all ten messages before filtering and skips PR search without activities', async () => {
  const result = await collectSlackActivities({
    ...options,
    findBranches: () => assert.fail('unexpected PR search'),
    fetch: async (input) => {
      const params = new URL(new Request(input).url).searchParams;
      assert.equal(params.get('limit'), '10');
      assert.equal(params.has('cursor'), false);
      return Response.json({
        ok: true,
        messages: Array.from({ length: 10 }, (_, i) =>
          message('雑談', `${20 - i}.0`),
        ),
        has_more: true,
        response_metadata: { next_cursor: 'older' },
      });
    },
  });
  assert.deepEqual(result, { changes: [], errors: [] });
});

test('searches since the oldest marked post in UTC and skips only exact matches before validation', async () => {
  const queries: string[] = [];
  const result = await collectSlackActivities({
    ...options,
    fetch: async () =>
      Response.json({
        ok: true,
        messages: [
          message(valid, '172800.000'),
          message('活動投稿', '172799.999999'),
          message('雑談', '1.000'),
        ],
      }),
    findBranches: (query) => {
      queries.push(query);
      return new Set([
        'automation/slack-C123-172799.999999',
        'automation/slack-C123-172800.0001',
      ]);
    },
  });
  assert.deepEqual(queries, ['created:>=1970-01-02 head:automation/slack-']);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(
    result.changes.map((change) => change.branch),
    ['automation/slack-C123-172800.000'],
  );
});

test('retries invalid posts until corrected and ignores edits after PR creation', async () => {
  let text = '活動投稿\ninvalid';
  const fetch = async (): Promise<Response> =>
    Response.json({ ok: true, messages: [message(text)] });
  const existingBranches = new Set<string>();
  const collect = (): ReturnType<typeof collectSlackActivities> =>
    collectSlackActivities({
      ...options,
      findBranches: () => existingBranches,
      fetch,
    });
  assert.equal((await collect()).errors.length, 1);
  assert.equal((await collect()).errors.length, 1);
  text = valid;
  const { changes } = await collect();
  existingBranches.add(changes[0].branch);
  text = '活動投稿\ninvalid again';
  assert.deepEqual(await collect(), { changes: [], errors: [] });
});

test('fails on Slack errors and incomplete history', async () => {
  for (const body of [
    { ok: false, error: 'invalid_auth' },
    { ok: true, messages: [], has_more: true },
  ]) {
    await assert.rejects(
      collectSlackActivities({
        ...options,
        fetch: async () => Response.json(body),
      }),
    );
  }
});

test('rejects channel IDs that cannot be used in activity paths', async () => {
  await assert.rejects(
    collectSlackActivities({
      ...options,
      channel: '../other',
      fetch: async () =>
        Response.json({ ok: true, messages: [message(valid)] }),
    }),
  );
});

test('selects only an exact first line regardless of Slack metadata', async () => {
  const result = await collectSlackActivities({
    ...options,
    fetch: async () =>
      Response.json({
        ok: true,
        messages: [
          message('雑談'),
          message(valid.replace('活動投稿\n', '')),
          message(`案内\n${valid}`),
          message(` ${valid}`),
          message(valid.replace('活動投稿', '活動投稿 ')),
          message(valid.replace('活動投稿', '活動投稿例')),
          {
            ...message(valid.replaceAll('\n', '\r\n'), '124.001'),
            bot_id: 'B123',
            subtype: 'bot_message',
          },
          { ...message(valid, '125.002'), thread_ts: '124.001' },
        ],
      }),
  });
  assert.deepEqual(result.errors, []);
  assert.deepEqual(
    result.changes.map((change) => change.branch),
    ['automation/slack-C123-124.001', 'automation/slack-C123-125.002'],
  );
});
