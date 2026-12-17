import { createHash } from 'node:crypto';
import ky from 'ky';
import { stringify } from 'yaml';
import { z } from 'zod';
import {
  contentUrlSchema,
  nonBlankString,
} from '../../src/config/content-schema.ts';

const history = z.object({
  ok: z.literal(true),
  messages: z.array(
    z.object({
      ts: z.string().regex(/^\d+\.\d+$/),
      text: z.string().default(''),
      type: z.string(),
      subtype: z.string().optional(),
      thread_ts: z.string().optional(),
      bot_id: z.string().optional(),
    }),
  ),
  has_more: z.boolean().optional(),
  response_metadata: z
    .object({ next_cursor: z.string().optional() })
    .optional(),
});

function decodeSlack(text: string) {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function parseActivity(text: string) {
  const match = /^日時:(.*)\nタグ:(.*)\n内容:(.*)\nリンク:(.*)$/.exec(
    text.replaceAll('\r\n', '\n'),
  );
  if (!match) return '4 行の項目名・順序・半角コロンを確認してください';
  const [, date, tags, content, link] = match.map((value) => value.trim());
  if (!z.iso.date().safeParse(date).success)
    return '日時には実在する日付を YYYY-MM-DD で指定してください';
  if (!nonBlankString.safeParse(content).success) return '内容が空です';

  const rawUrl = /^<([^|<>]+)(?:\|[^<>]*)?>$/.exec(link)?.[1] ?? link;
  const url = decodeSlack(rawUrl);
  if (
    link &&
    (!contentUrlSchema.safeParse(url).success ||
      !/^https?:\/\//i.test(url) ||
      /[\s<>]/.test(url))
  ) {
    return 'リンクには有効な HTTP または HTTPS の URL を指定してください';
  }
  return {
    startDate: date,
    title: decodeSlack(content),
    ...(tags && {
      types: decodeSlack(tags)
        .split(/[ 　]+/)
        .map((tag) => tag.trim())
        .filter(Boolean),
    }),
    ...(url && { url }),
  };
}

type ActivityChange = { branch: string; file: string; yaml: string };

type Options = {
  channel: string;
  token: string;
  existingBranches: Set<string>;
  fetch?: typeof fetch;
};

type Message = z.infer<typeof history>['messages'][number];

function isDirectPost(message: Message) {
  return (
    message.type === 'message' &&
    !message.bot_id &&
    !message.subtype &&
    (!message.thread_ts || message.thread_ts === message.ts)
  );
}

async function* readPosts(options: Options) {
  let cursor = '';
  do {
    const response = await ky
      .get('https://slack.com/api/conversations.history', {
        headers: { Authorization: `Bearer ${options.token}` },
        searchParams: { channel: options.channel, limit: 200, cursor },
        fetch: options.fetch ?? globalThis.fetch,
      })
      .json();
    const page = history.parse(response);
    yield* page.messages.filter(isDirectPost);
    cursor = page.response_metadata?.next_cursor ?? '';
    if (page.has_more && !cursor)
      throw new Error('Slack の次ページを取得できません');
  } while (cursor);
}

function prepareChange(options: Options, message: Message) {
  const id = createHash('sha256')
    .update(`${options.channel}:${message.ts}`)
    .digest('hex')
    .slice(0, 24);
  const branch = `automation/slack-${id}`;
  if (options.existingBranches.has(branch)) return;
  const activity = parseActivity(message.text);
  if (typeof activity === 'string') return `${message.ts} ${activity}`;
  return {
    branch,
    file: `src/content/activities/${activity.startDate}-${id}.yaml`,
    yaml: Buffer.from(stringify(activity)).toString('base64'),
  };
}

export async function collectSlackActivities(options: Options) {
  const changes = new Map<string, ActivityChange>();
  const errors: string[] = [];
  for await (const message of readPosts(options)) {
    const change = prepareChange(options, message);
    if (typeof change === 'string') errors.push(change);
    else if (change) changes.set(change.branch, change);
  }
  return { changes: [...changes.values()], errors };
}
