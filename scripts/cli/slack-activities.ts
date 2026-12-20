import { execFileSync } from 'node:child_process';
import { appendFile } from 'node:fs/promises';
import { z } from 'zod';
import { collectSlackActivities } from '../lib/slack-activities.ts';

const env = z
  .object({
    SLACK_BOT_TOKEN: z.string().min(1),
    SLACK_CHANNEL_ID: z.string().min(1),
    GITHUB_OUTPUT: z.string().min(1),
  })
  .parse(process.env);

const { changes, errors } = await collectSlackActivities({
  channel: env.SLACK_CHANNEL_ID,
  token: env.SLACK_BOT_TOKEN,
  findBranches(query) {
    const branches = execFileSync(
      'gh',
      [
        'pr',
        'list',
        '--state',
        'all',
        '--search',
        query,
        '--limit',
        '1000',
        '--json',
        'headRefName,isCrossRepository',
        '--jq',
        '.[] | select(.isCrossRepository == false) | .headRefName',
      ],
      { encoding: 'utf8' },
    );
    return new Set(branches.trim().split('\n'));
  },
});
for (const error of errors) console.error(`::error::${error}`);

// Stay below the Actions UTF-16 job output limit.
const batch = [];
let size = 0;
for (const change of changes) {
  size += JSON.stringify(change).length + 1;
  if (size > 480_000) break;
  batch.push(change);
}
await appendFile(
  env.GITHUB_OUTPUT,
  `changes=${JSON.stringify(batch)}\ninvalid=${errors.length}\n`,
);
