import { Router } from 'express';
import { z } from 'zod';

import { asyncHandler } from '../middleware/asyncHandler';
import { aiPublicLimiter } from '../middleware/rateLimit';
import { recommendMailers } from '../services/ai';

/**
 * Public, top-of-funnel mailer recommender.
 *
 * Wired without auth — recommendations are an acquisition surface that
 * runs before login. Both `aiPublicLimiter` (per-IP rate limit) and
 * the daily `AI_DAILY_TOKEN_CAP` keep the spend bounded.
 *
 * Body:
 *   - trade?: free-form, e.g. "plumber", "GC remodeler"
 *   - zips?: array of 5-digit US ZIPs the user serves
 *   - freeText?: optional notes
 *
 * Returns:
 *   - recommendations[]: { mailer, reason }
 *   - aiPicked: bool (false when we fell back to the static catalog)
 */

export const recommendationsRouter = Router();

const recommendationBodySchema = z
  .object({
    trade: z.string().trim().min(2).max(120).optional(),
    zips: z
      .array(
        z
          .string()
          .trim()
          .regex(/^\d{5}$/),
      )
      .max(50)
      .optional(),
    freeText: z.string().trim().max(2000).optional(),
  })
  .strict();

recommendationsRouter.post(
  '/',
  aiPublicLimiter,
  asyncHandler(async (req, res) => {
    const body = recommendationBodySchema.parse(req.body ?? {});
    const result = await recommendMailers(body);
    res.json(result);
  }),
);
