import mongoose from 'mongoose';
import { env } from '../config/env';
import { logger } from '../config/logger';

let connecting: Promise<typeof mongoose> | null = null;
let listenersAttached = false;

const attachConnectionListeners = () => {
  if (listenersAttached) return;
  listenersAttached = true;
  mongoose.connection.on('connected', () => logger.info('[db] connected'));
  mongoose.connection.on('disconnected', () => logger.warn('[db] disconnected'));
  mongoose.connection.on('reconnected', () => logger.info('[db] reconnected'));
  mongoose.connection.on('error', (err) => logger.error({ err }, '[db] connection error'));
};

export const connectDatabase = async (): Promise<typeof mongoose> => {
  if (mongoose.connection.readyState === 1) return mongoose;
  if (connecting) return connecting;

  attachConnectionListeners();

  // strictQuery prevents accidental query operator typos.
  // autoIndex is on in dev (Mongoose builds indexes on first use), off in prod
  // (prefer running `npm run db:sync-indexes` during release phase).
  mongoose.set('strictQuery', true);
  mongoose.set('autoIndex', env.autoIndex);
  mongoose.set('bufferCommands', false);

  connecting = mongoose.connect(env.MONGODB_URI, {
    serverSelectionTimeoutMS: 10_000,
    socketTimeoutMS: 45_000,
    family: 4,
  });

  try {
    const conn = await connecting;
    logger.info(
      { host: conn.connection.host, db: conn.connection.name, autoIndex: env.autoIndex },
      '[db] ready',
    );
    return conn;
  } catch (err) {
    connecting = null;
    logger.error({ err }, '[db] failed to connect');
    throw err;
  }
};

export const disconnectDatabase = async (): Promise<void> => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    logger.info('[db] disconnected');
  }
};

/**
 * Ensure all model indexes match the schema. Safe to run repeatedly.
 * Intended use: Heroku release phase or one-off scripts.
 */
export const syncAllIndexes = async (): Promise<void> => {
  const models = mongoose.modelNames();
  for (const name of models) {
    const model = mongoose.model(name);
    const result = await model.syncIndexes();
    logger.info({ model: name, result }, '[db] synced indexes');
  }
};
