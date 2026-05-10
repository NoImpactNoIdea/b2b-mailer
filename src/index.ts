import type { Server } from 'node:http';
import { buildApp } from './app';
import { connectDatabase, disconnectDatabase } from './db/connectDatabase';
import { env } from './config/env';
import { logger } from './config/logger';

const SHUTDOWN_GRACE_MS = 10_000;

const start = async () => {
  await connectDatabase();
  const app = buildApp();
  const server = app.listen(env.PORT, () => {
    logger.info(
      {
        port: env.PORT,
        nodeEnv: env.NODE_ENV,
        clientOrigin: env.CLIENT_ORIGIN,
      },
      '[api] listening',
    );
  });

  installShutdownHandlers(server);
  installCrashHandlers();
};

const installShutdownHandlers = (server: Server) => {
  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, '[api] shutting down');

    // Force-exit timer in case `server.close` hangs on a stuck connection.
    const forceExit = setTimeout(() => {
      logger.error('[api] graceful shutdown timed out — forcing exit');
      process.exit(1);
    }, SHUTDOWN_GRACE_MS);
    forceExit.unref();

    server.close(async (err) => {
      if (err) logger.error({ err }, '[api] server close error');
      try {
        await disconnectDatabase();
      } catch (dbErr) {
        logger.error({ err: dbErr }, '[api] db disconnect error');
      }
      clearTimeout(forceExit);
      process.exit(err ? 1 : 0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
};

const installCrashHandlers = () => {
  process.on('unhandledRejection', (reason) => {
    logger.error({ err: reason }, '[api] unhandled rejection');
  });
  process.on('uncaughtException', (err) => {
    // Mirror Node's default behavior: log and exit. Process supervisor will restart.
    logger.fatal({ err }, '[api] uncaught exception');
    process.exit(1);
  });
};

start().catch((err) => {
  logger.fatal({ err }, '[api] fatal startup error');
  process.exit(1);
});
