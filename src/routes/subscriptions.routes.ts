import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/asyncHandler';
import { requireAuth } from '../middleware/auth';
import { paginationQuerySchema } from '../middleware/pagination';
import {
  cancelSubscription,
  listSubscriptionsForUser,
  subscribeUser,
  updateSubscriptionStatus,
} from '../services/subscriptions.service';
import { SUBSCRIPTION_STATUSES } from '../models/Subscription';

export const subscriptionsRouter = Router();

subscriptionsRouter.use(requireAuth);

const createSchema = z.object({
  mailerSlug: z.string().min(1).max(120),
  config: z.unknown(),
});

// PATCH only supports the user-facing transitions. `canceled` is reached
// via DELETE so the affordance stays one-direction in the UI.
const updateSchema = z.object({
  status: z.enum(SUBSCRIPTION_STATUSES.filter((s) => s !== 'canceled') as ['active', 'paused']),
});

const listQuerySchema = paginationQuerySchema.extend({
  // Opt-in flag for showing soft-canceled rows. The dashboard never sets
  // this; it exists for admin / audit views.
  includeCanceled: z
    .union([z.literal('true'), z.literal('false'), z.boolean()])
    .optional()
    .transform((v) => v === true || v === 'true'),
});

subscriptionsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const { limit, cursor, includeCanceled } = listQuerySchema.parse(req.query);
    const page = await listSubscriptionsForUser(req.session.userId!, {
      limit,
      ...(cursor ? { cursor } : {}),
      includeCanceled,
    });
    res.json({
      subscriptions: page.items,
      count: page.items.length,
      nextCursor: page.nextCursor,
    });
  }),
);

subscriptionsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const input = createSchema.parse(req.body);
    const subscription = await subscribeUser({
      userId: req.session.userId!,
      mailerSlug: input.mailerSlug,
      config: input.config,
    });
    res.status(201).json({ subscription });
  }),
);

subscriptionsRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const { status } = updateSchema.parse(req.body);
    const subscription = await updateSubscriptionStatus(
      req.session.userId!,
      String(req.params.id),
      status,
    );
    res.json({ subscription });
  }),
);

subscriptionsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    await cancelSubscription(req.session.userId!, String(req.params.id));
    res.status(204).end();
  }),
);
