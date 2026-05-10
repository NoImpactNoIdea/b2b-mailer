import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';
import { VERTICALS, type Vertical } from './vertical';
import { SIGNAL_TYPES, type SignalType } from '../services/signals/definitions';

/**
 * Mailers are the catalog products users subscribe to. Every mailer is
 * tied to exactly one `signalType` whose definition lives in
 * `src/services/signals/definitions/`. The signal definition owns the
 * provider, config schema, and seed catalog metadata; this model just
 * stores per-deploy customization (cadence, active flag, AI enrichment).
 *
 * Adding a new mailer family:
 *   1. Create `src/services/signals/definitions/<type>.ts`.
 *   2. Register it in `definitions/index.ts`.
 * The `SIGNAL_TYPES` array referenced below auto-updates from there.
 */
export { VERTICALS, type Vertical };
export { SIGNAL_TYPES, type SignalType };

const mailerSchema = new Schema(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
      lowercase: true,
    },
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    vertical: { type: String, enum: VERTICALS, required: true, index: true },
    signalType: { type: String, enum: SIGNAL_TYPES, required: true, index: true },
    cadenceMinutes: { type: Number, required: true, min: 5, default: 60 },
    active: { type: Boolean, required: true, default: true, index: true },
    // Whether this mailer shows up in the public catalog (`GET /api/mailers`).
    // The dev/demo signal is `isPublic: false` so trade-business visitors
    // never see "Demo Signal" on the marketing surface; it stays
    // subscribe-able via direct slug for end-to-end smoke tests.
    isPublic: { type: Boolean, required: true, default: true, index: true },
    // When true, the dispatcher passes each fired evaluation through the
    // AI email enricher (`src/services/ai/emailEnricher.ts`) before
    // calling sendSignalAlertEmail. Default true so enrichment is on by
    // default; flip to false on sensitive mailers where compliance copy
    // must not be rewritten by an LLM.
    aiEnrichmentEnabled: { type: Boolean, required: true, default: true },
  },
  { timestamps: true },
);

mailerSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret: Record<string, unknown>) => {
    if (ret._id) ret.id = String(ret._id);
    delete ret._id;
    return ret;
  },
});

export type MailerDoc = InferSchemaType<typeof mailerSchema> & { _id: mongoose.Types.ObjectId };

export interface PublicMailer {
  id: string;
  slug: string;
  name: string;
  description: string;
  vertical: Vertical;
  signalType: SignalType;
  cadenceMinutes: number;
  active: boolean;
  /**
   * False for the dev/demo signal so trade-business visitors don't see
   * "Demo Signal" in the catalog. The list endpoint filters on this; the
   * single-mailer endpoint does not so direct-slug subscribes still work.
   */
  isPublic: boolean;
  aiEnrichmentEnabled: boolean;
}

export const toPublicMailer = (doc: MailerDoc): PublicMailer => ({
  id: doc._id.toString(),
  slug: doc.slug,
  name: doc.name,
  description: doc.description,
  vertical: doc.vertical as Vertical,
  signalType: doc.signalType as SignalType,
  cadenceMinutes: doc.cadenceMinutes,
  active: doc.active,
  // Legacy documents persisted before isPublic existed default to public.
  isPublic: doc.isPublic ?? true,
  aiEnrichmentEnabled: doc.aiEnrichmentEnabled ?? true,
});

export const Mailer: Model<MailerDoc> =
  (mongoose.models.Mailer as Model<MailerDoc>) || mongoose.model<MailerDoc>('Mailer', mailerSchema);
