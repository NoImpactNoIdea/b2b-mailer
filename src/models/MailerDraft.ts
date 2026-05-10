import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

import { SIGNAL_TYPES, VERTICALS } from './Mailer';

/**
 * Drafts produced by the AI mailer-designer agent.
 *
 * Stored in a dedicated collection (NOT the production `Mailer`
 * catalog) so that no AI step can mutate live product. An admin
 * reviews each draft and explicitly clicks "promote" to create the
 * real `Mailer` row.
 *
 * Schema is intentionally permissive on the AI-authored fields:
 *   - configSchemaJSON  — JSON-Schema draft. Validated structurally
 *     when promoting; we don't try to parse it server-side.
 *   - transcript        — the agent's tool-call history for review.
 */

const transcriptItemSchema = new Schema(
  {
    name: { type: String, required: true },
    args: { type: Schema.Types.Mixed, default: null },
    result: { type: Schema.Types.Mixed, default: null },
    durationMs: { type: Number, default: 0 },
  },
  { _id: false },
);

const draftSchema = new Schema(
  {
    /** Admin user who initiated the draft (User._id). */
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },

    /** Structured fields the agent must propose. */
    slug: { type: String, required: true, lowercase: true, trim: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    vertical: { type: String, enum: VERTICALS, required: true },
    signalType: { type: String, enum: SIGNAL_TYPES, required: true },
    cadenceMinutes: { type: Number, required: true, min: 5 },
    /** Free-form JSON Schema for the per-subscription config. */
    configSchemaJSON: { type: Schema.Types.Mixed, default: null },

    /** Lifecycle. */
    status: {
      type: String,
      enum: ['draft', 'promoted', 'discarded'],
      default: 'draft',
      index: true,
    },
    /** When promoted, the resulting Mailer._id for traceability. */
    promotedMailerId: { type: Schema.Types.ObjectId, ref: 'Mailer', default: null },

    /** Agent transcript (tool calls + final args). Useful for debugging. */
    transcript: { type: [transcriptItemSchema], default: [] },

    /** The original natural-language prompt the admin sent. */
    promptSummary: { type: String, default: '' },
  },
  { timestamps: true },
);

draftSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret: Record<string, unknown>) => {
    if (ret._id) ret.id = String(ret._id);
    delete ret._id;
    if (ret.createdBy && typeof ret.createdBy !== 'string') {
      ret.createdBy = String(ret.createdBy);
    }
    if (ret.promotedMailerId && typeof ret.promotedMailerId !== 'string') {
      ret.promotedMailerId = String(ret.promotedMailerId);
    }
    return ret;
  },
});

export type MailerDraftDoc = InferSchemaType<typeof draftSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const MailerDraft: Model<MailerDraftDoc> =
  (mongoose.models.MailerDraft as Model<MailerDraftDoc>) ||
  mongoose.model<MailerDraftDoc>('MailerDraft', draftSchema);
