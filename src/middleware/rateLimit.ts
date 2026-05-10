import rateLimit from 'express-rate-limit';

// Tight: login / register / forgot — guard against brute force.
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Try again in a few minutes.' },
});

// Looser: general API.
export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests. Slow down.' },
});

// AI-backed routes get their own quota so a recommender abuse spike
// can't push the whole API past `apiLimiter`. This sits in addition to
// the daily AI_DAILY_TOKEN_CAP (which guards spend regardless of how
// many distinct callers are hitting us). 10/min is generous for a real
// visitor; tightens up against scrapers.
export const aiPublicLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many AI requests. Try again in a minute.' },
});
