import { connectDatabase, disconnectDatabase, syncAllIndexes } from '../db/connectDatabase';
import { logger } from '../config/logger';

// Force model registration before syncing.
import '../models/User';
import '../models/Mailer';
import '../models/Subscription';

const main = async () => {
  await connectDatabase();
  logger.info('[db] syncing indexes');
  await syncAllIndexes();
  logger.info('[db] indexes in sync');
  await disconnectDatabase();
};

main().catch(async (err) => {
  logger.fatal({ err }, '[db] sync indexes failed');
  await disconnectDatabase();
  process.exit(1);
});
