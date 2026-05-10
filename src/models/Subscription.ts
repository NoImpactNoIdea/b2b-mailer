import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

export const SUBSCRIPTION_STATUSES = ['active', 'paused', 'canceled'] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

const subscriptionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    mailerId: { type: Schema.Types.ObjectId, ref: 'Mailer', required: true, index: true },
    // Denormalized for cheap lookups in the dispatcher (no join needed).
    mailerSlug: { type: String, required: true, index: true },
    signalType: { type: String, required: true, index: true },
    // Per-subscription params, validated against the signal's configSchema at write time.
    config: { type: Schema.Types.Mixed, required: true, default: {} },
    status: {
      type: String,
      enum: SUBSCRIPTION_STATUSES,
      required: true,
      default: 'active',
      index: true,
    },
    lastEvaluatedAt: { type: Date, default: null },
    lastDeliveredAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// One subscription per user per mailer.
subscriptionSchema.index({ userId: 1, mailerId: 1 }, { unique: true });

subscriptionSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret: Record<string, unknown>) => {
    if (ret._id) ret.id = String(ret._id);
    if (ret.userId) ret.userId = String(ret.userId);
    if (ret.mailerId) ret.mailerId = String(ret.mailerId);
    delete ret._id;
    return ret;
  },
});

// `InferSchemaType` does not include the `timestamps` fields, so we add
// them explicitly. ObjectId refs are also widened to the proper ObjectId
// type rather than the schema-typed string union.
export type SubscriptionDoc = InferSchemaType<typeof subscriptionSchema> & {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  mailerId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export interface PublicSubscription {
  id: string;
  userId: string;
  mailerId: string;
  mailerSlug: string;
  signalType: string;
  config: Record<string, unknown>;
  status: SubscriptionStatus;
  lastEvaluatedAt: string | null;
  lastDeliveredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export const toPublicSubscription = (doc: SubscriptionDoc): PublicSubscription => ({
  id: doc._id.toString(),
  userId: doc.userId.toString(),
  mailerId: doc.mailerId.toString(),
  mailerSlug: doc.mailerSlug,
  signalType: doc.signalType,
  config: (doc.config as Record<string, unknown>) ?? {},
  status: doc.status as SubscriptionStatus,
  lastEvaluatedAt: doc.lastEvaluatedAt ? doc.lastEvaluatedAt.toISOString() : null,
  lastDeliveredAt: doc.lastDeliveredAt ? doc.lastDeliveredAt.toISOString() : null,
  createdAt: doc.createdAt.toISOString(),
  updatedAt: doc.updatedAt.toISOString(),
});

export const Subscription: Model<SubscriptionDoc> =
  (mongoose.models.Subscription as Model<SubscriptionDoc>) ||
  mongoose.model<SubscriptionDoc>('Subscription', subscriptionSchema);
