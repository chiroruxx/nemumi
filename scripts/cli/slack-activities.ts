import { appendFile, readFile } from 'node:fs/promises';
import { z } from 'zod';
import { collectSlackActivities } from '../lib/slack-activities.ts';

const env = z
  .object({
    SLACK_BOT_TOKEN: z.string().min(1),
    SLACK_CHANNEL_ID: z.string().min(1),
    GITHUB_OUTPUT: z.string().min(1),
  })
  .parse(process.env);

const branches = await readFile('/dev/stdin', 'utf8');
const { changes, errors } = await collectSlackActivities({
  channel: env.SLACK_CHANNEL_ID,
  token: env.SLACK_BOT_TOKEN,
  existingBranches: new Set(branches.split('\n')),
});
for (const error of errors) console.error(`::error::${error}`);

// Stay below the Actions matrix and UTF-16 job output limits. The next run picks up the rest.
const batch = [];
let size = 0;
for (const change of changes) {
  size += JSON.stringify(change).length + 1;
  if (batch.length === 256 || size > 480_000) break;
  batch.push(change);
}
await appendFile(
  env.GITHUB_OUTPUT,
  `changes=${JSON.stringify(batch)}\ninvalid=${errors.length}\n`,
);
