import type { ModifyResult } from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../db/connectDatabase';
import { Mailer, type MailerDoc } from '../models/Mailer';
import { SIGNAL_DEFINITIONS } from '../services/signals/definitions';
import { logger } from '../config/logger';

/**
 * Canonical catalog. Every `SignalDefinition` carries the catalog
 * metadata (slug, name, description, default cadence) for its mailer,
 * so the seed script just walks the registered definitions and upserts
 * one mailer per signal type. After upserting it deactivates any active
 * mailer in the database whose slug isn't in the registered set, so
 * running the seed leaves the catalog matching exactly what's defined
 * in code.
 *
 * Adding a mailer = create a new `SignalDefinition` and register it in
 * `src/services/signals/definitions/index.ts`. No edits here.
 */
const main = async () => {
  await connectDatabase();
  const seeds = SIGNAL_DEFINITIONS.map((d) => ({
    slug: d.catalog.slug,
    name: d.catalog.name,
    description: d.catalog.description,
    vertical: d.vertical,
    signalType: d.type,
    cadenceMinutes: d.catalog.defaultCadenceMinutes,
    // Default to public if a definition didn't opt out. The mock signal
    // sets `isPublic: false` so it's seeded hidden from the catalog.
    isPublic: d.catalog.isPublic ?? true,
  }));

  let created = 0;
  let updated = 0;
  for (const seed of seeds) {
    // `includeResultMetadata: true` returns a `ModifyResult` rather than the
    // raw doc, which is the only shape that surfaces upsert-vs-update info.
    const result = (await Mailer.findOneAndUpdate(
      { slug: seed.slug },
      { $set: { ...seed, active: true } },
      { upsert: true, new: true, setDefaultsOnInsert: true, includeResultMetadata: true },
    )) as ModifyResult<MailerDoc>;
    if (result.lastErrorObject?.updatedExisting) updated++;
    else created++;
  }

  // Anything active in the DB whose slug isn't in the seed list is stale.
  // Deactivate it so the catalog matches the source of truth.
  const seedSlugs = seeds.map((s) => s.slug);
  const deactivation = await Mailer.updateMany(
    { slug: { $nin: seedSlugs }, active: true },
    { $set: { active: false } },
  );

  logger.info({ created, updated, deactivated: deactivation.modifiedCount }, '[seed] mailers');
  await disconnectDatabase();
};

main().catch(async (err) => {
  logger.fatal({ err }, '[seed] failed');
  await disconnectDatabase();
  process.exit(1);
});
