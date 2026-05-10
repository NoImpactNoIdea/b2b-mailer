import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/asyncHandler';
import { ErrorCode, HttpError } from '../middleware/errors';
import { paginationQuerySchema } from '../middleware/pagination';
import { getMailerBySlug, listActiveMailers } from '../services/mailers.service';
import { VERTICALS, type Vertical } from '../models/Mailer';

export const mailersRouter = Router();

const listQuerySchema = paginationQuerySchema.extend({
  vertical: z.enum(VERTICALS).optional(),
});

mailersRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const { vertical, limit, cursor } = listQuerySchema.parse(req.query);
    const page = await listActiveMailers({
      ...(vertical ? { vertical: vertical as Vertical } : {}),
      limit,
      ...(cursor ? { cursor } : {}),
    });
    res.json({
      mailers: page.items,
      count: page.items.length,
      nextCursor: page.nextCursor,
    });
  }),
);

mailersRouter.get(
  '/:slug',
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug ?? '').trim();
    const mailer = await getMailerBySlug(slug);
    if (!mailer) throw new HttpError(404, 'Mailer not found', ErrorCode.NotFound);
    res.json({ mailer });
  }),
);
