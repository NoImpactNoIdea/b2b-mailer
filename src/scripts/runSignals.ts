import { connectDatabase, disconnectDatabase } from '../db/connectDatabase';
import { runScheduled } from '../services/dispatcher';
import type { SignalType } from '../models/Mailer';
import { logger } from '../config/logger';

/**
 * Entry point for scheduled dispatcher runs.
 *
 * Production: invoked by Heroku Scheduler as a one-off dyno running
 *   `npm run signals:run:prod`
 * which executes the compiled JS bundle. The web dyno is untouched.
 *
 * Local dev: `npm run signals:run` (tsx) — same path, against the dev
 * Mongo. Pass debug filters via positional args:
 *   npm run signals:run -- --signal=mock --mailer=demo-signal --limit=5
 *
 * Concurrency: `runScheduled` acquires a single-flight Mongo lock, so
 * if the previous tick is still running, this invocation logs and
 * exits cleanly without re-evaluating subscriptions.
 */

const parseArgs = () => {
  const args: { signalType?: SignalType; mailerSlug?: string; limit?: number } = {};
  for (const arg of process.argv.slice(2)) {
    const [k, v] = arg.split('=');
    if (!k || !v) continue;
    if (k === '--signal') args.signalType = v as SignalType;
    if (k === '--mailer') args.mailerSlug = v;
    if (k === '--limit') args.limit = Number(v);
  }
  return args;
};

const main = async () => {
  await connectDatabase();
  const args = parseArgs();
  logger.info(args, '[dispatcher] starting scheduled run');

  const result = await runScheduled(args);

  if (!result.acquired) {
    logger.info(result, '[dispatcher] skipped — another run holds the lock');
  } else {
    logger.info(result, '[dispatcher] done');
  }

  await disconnectDatabase();
};

main().catch(async (err) => {
  logger.fatal({ err }, '[dispatcher] failed');
  await disconnectDatabase();
  process.exit(1);
});
