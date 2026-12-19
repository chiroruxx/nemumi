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
    }),
  ),
  has_more: z.boolean().optional(),
  response_metadata: z
    .object({ next_cursor: z.string().optional() })
    .optional(),
});

function decodeSlack(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

class InvalidActivityError extends Error {}

type Activity = {
  startDate: string;
  title: string;
  types?: string[];
  url?: string;
};

function parseActivity(text: string): Activity {
  const match = /^日時:(.*)\nタグ:(.*)\n内容:(.*)\nリンク:(.*)$/.exec(text);
  if (!match)
    throw new InvalidActivityError(
      '「活動投稿」に続く 4 行の項目名・順序・半角コロンを確認してください',
    );
  const [, date, tags, content, link] = match.map((value) => value.trim());
  if (!z.iso.date().safeParse(date).success)
    throw new InvalidActivityError(
      '日時には実在する日付を YYYY-MM-DD で指定してください',
    );
  if (!nonBlankString.safeParse(content).success)
    throw new InvalidActivityError('内容が空です');

  const rawUrl = /^<([^|<>]+)(?:\|[^<>]*)?>$/.exec(link)?.[1] ?? link;
  const url = decodeSlack(rawUrl);
  if (
    link &&
    (!contentUrlSchema.safeParse(url).success ||
      !/^https?:\/\//i.test(url) ||
      /[\s<>]/.test(url))
  ) {
    throw new InvalidActivityError(
      'リンクには有効な HTTP または HTTPS の URL を指定してください',
    );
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

type SlackPost = z.infer<typeof history>['messages'][number];

function* activityPosts(messages: SlackPost[]): Generator<SlackPost> {
  for (const { ts, text } of messages) {
    const [firstLine, ...body] = text.split(/\r?\n/);
    if (firstLine === '活動投稿') yield { ts, text: body.join('\n') };
  }
}

async function* readPosts(options: Options): AsyncGenerator<SlackPost> {
  const channel = z
    .string()
    .regex(/^[A-Z0-9]+$/)
    .parse(options.channel);
  let cursor = '';
  do {
    const response = await ky
      .get('https://slack.com/api/conversations.history', {
        headers: { Authorization: `Bearer ${options.token}` },
        searchParams: { channel, limit: 200, cursor },
        fetch: options.fetch ?? globalThis.fetch,
      })
      .json();
    const page = history.parse(response);
    yield* activityPosts(page.messages);
    cursor = page.response_metadata?.next_cursor ?? '';
    if (page.has_more && !cursor)
      throw new Error('Slack の次ページを取得できません');
  } while (cursor);
}

type ActivityTarget = { id: string; branch: string };

function activityTarget(channel: string, ts: string): ActivityTarget {
  const id = `${channel}-${ts}`;
  return { id, branch: `automation/slack-${id}` };
}

function prepareChange(target: ActivityTarget, text: string): ActivityChange {
  const activity = parseActivity(text);
  return {
    branch: target.branch,
    file: `src/content/activities/${activity.startDate}-${target.id}.yaml`,
    yaml: Buffer.from(stringify(activity)).toString('base64'),
  };
}

export async function collectSlackActivities(
  options: Options,
): Promise<{ changes: ActivityChange[]; errors: string[] }> {
  const changes = new Map<string, ActivityChange>();
  const errors: string[] = [];
  for await (const message of readPosts(options)) {
    const target = activityTarget(options.channel, message.ts);
    if (options.existingBranches.has(target.branch)) continue;
    try {
      changes.set(target.id, prepareChange(target, message.text));
    } catch (error) {
      if (!(error instanceof InvalidActivityError)) throw error;
      errors.push(`${message.ts} ${error.message}`);
    }
  }
  return { changes: [...changes.values()], errors };
}
