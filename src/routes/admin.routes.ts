import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/asyncHandler';
import { requireAuth, requireRole } from '../middleware/auth';
import { ErrorCode, HttpError } from '../middleware/errors';
import { Mailer, SIGNAL_TYPES, VERTICALS, toPublicMailer } from '../models/Mailer';
import { MailerDraft } from '../models/MailerDraft';
import { runScheduled } from '../services/dispatcher';
import { designMailerDraft, readBudgetSnapshot } from '../services/ai';

/**
 * Admin-only surface. Mounted at `/api/admin`.
 *
 * The product has a `requireRole('admin')` middleware and an `admin` slot
 * on `User.role` — these routes are what put it to use:
 *
 *   POST /dispatcher/run         — fire-now: evaluate all due subs once
 *   PATCH /mailers/:slug/active  — toggle a mailer's `active` flag
 *
 * Both this fire-now route and the Heroku Scheduler script go through
 * the same `runScheduled` entry, which holds a single-flight lock — so
 * a manual fire-now during a scheduled tick won't double-send.
 */
export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('admin'));

const runDispatcherSchema = z.object({
  signalType: z.enum(SIGNAL_TYPES).optional(),
  mailerSlug: z.string().min(1).max(120).optional(),
  limit: z.number().int().min(1).max(10_000).optional(),
});

adminRouter.post(
  '/dispatcher/run',
  asyncHandler(async (req, res) => {
    const opts = runDispatcherSchema.parse(req.body ?? {});
    const result = await runScheduled(opts);

    // 409 means a scheduled (or another admin-triggered) run is in flight.
    // We surface it clearly so ops can decide to wait and retry, rather
    // than treating it as a generic 5xx.
    if (!result.acquired) {
      res.status(409).json({
        error: 'Another dispatcher run is in progress',
        code: ErrorCode.Conflict,
        details: { holderId: result.holderId, durationMs: result.durationMs },
      });
      return;
    }

    res.json({
      acquired: true,
      durationMs: result.durationMs,
      holderId: result.holderId,
      stats: {
        evaluated: result.evaluated,
        fired: result.fired,
        delivered: result.delivered,
        errors: result.errors,
        skipped: result.skipped,
      },
    });
  }),
);

const toggleActiveSchema = z.object({
  active: z.boolean(),
});

adminRouter.patch(
  '/mailers/:slug/active',
  asyncHandler(async (req, res) => {
    const { active } = toggleActiveSchema.parse(req.body);
    const slug = String(req.params.slug ?? '')
      .trim()
      .toLowerCase();
    if (!slug) throw new HttpError(400, 'Mailer slug required', ErrorCode.ValidationFailed);

    const mailer = await Mailer.findOneAndUpdate({ slug }, { $set: { active } }, { new: true });
    if (!mailer) throw new HttpError(404, 'Mailer not found', ErrorCode.NotFound);
    res.json({ mailer: toPublicMailer(mailer) });
  }),
);

// ─── AI surfaces ──────────────────────────────────────────────────────────
//
// Admin-only AI features:
//   GET  /ai/budget          — current daily token spend snapshot
//   POST /mailers/draft      — design a new mailer via AI agent
//   GET  /mailers/drafts     — list AI-authored drafts
//   POST /mailers/drafts/:id/promote — turn a draft into a real Mailer

adminRouter.get(
  '/ai/budget',
  asyncHandler(async (_req, res) => {
    const snap = await readBudgetSnapshot();
    res.json(snap);
  }),
);

const designerBodySchema = z
  .object({
    prompt: z.string().trim().min(10).max(4000),
    verticalHint: z.string().trim().min(2).max(120).optional(),
  })
  .strict();

adminRouter.post(
  '/mailers/draft',
  asyncHandler(async (req, res) => {
    const body = designerBodySchema.parse(req.body ?? {});
    const userId = req.session.userId;
    if (!userId) throw new HttpError(401, 'Auth required', ErrorCode.Unauthorized);

    const result = await designMailerDraft(body);
    if (!result.ok) {
      // 503 when AI failed (disabled, budget exceeded, max iterations,
      // upstream error). Echo the transcript so admins can see what the
      // agent tried.
      res.status(503).json({
        error: 'Mailer designer could not produce a draft',
        code: ErrorCode.Internal,
        details: {
          reason: result.reason,
          message: result.message ?? null,
          transcript: result.transcript,
        },
      });
      return;
    }

    const doc = await MailerDraft.create({
      ...result.draft,
      createdBy: userId,
      promptSummary: body.prompt.slice(0, 400),
      transcript: result.transcript,
    });

    res.status(201).json({ draft: doc.toJSON(), transcript: result.transcript });
  }),
);

adminRouter.get(
  '/mailers/drafts',
  asyncHandler(async (_req, res) => {
    const docs = await MailerDraft.find({}).sort({ createdAt: -1 }).limit(100).exec();
    res.json({ drafts: docs.map((d) => d.toJSON()) });
  }),
);

const promoteSchema = z
  .object({
    aiEnrichmentEnabled: z.boolean().optional(),
    active: z.boolean().optional(),
  })
  .strict()
  .optional();

adminRouter.post(
  '/mailers/drafts/:id/promote',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? '').trim();
    if (!id) throw new HttpError(400, 'Draft id required', ErrorCode.ValidationFailed);
    const opts = promoteSchema.parse(req.body ?? {}) ?? {};

    const draft = await MailerDraft.findById(id);
    if (!draft) throw new HttpError(404, 'Draft not found', ErrorCode.NotFound);
    if (draft.status !== 'draft') {
      throw new HttpError(409, 'Draft already finalized', ErrorCode.Conflict);
    }

    // Check the slug doesn't clash with the live catalog.
    const existing = await Mailer.findOne({ slug: draft.slug });
    if (existing) {
      throw new HttpError(409, 'Slug already in use by an existing mailer', ErrorCode.Conflict);
    }

    // Defensive: enum re-check at promote time. If an admin discarded
    // a signal type after the draft was authored we surface a typed
    // 422 instead of failing on the Mailer schema's enum validator.
    if (!SIGNAL_TYPES.includes(draft.signalType)) {
      throw new HttpError(
        422,
        'Draft references an unknown signalType',
        ErrorCode.ValidationFailed,
      );
    }
    if (!VERTICALS.includes(draft.vertical)) {
      throw new HttpError(422, 'Draft references an unknown vertical', ErrorCode.ValidationFailed);
    }

    const mailer = await Mailer.create({
      slug: draft.slug,
      name: draft.name,
      description: draft.description,
      vertical: draft.vertical,
      signalType: draft.signalType,
      cadenceMinutes: draft.cadenceMinutes,
      active: opts.active ?? true,
      aiEnrichmentEnabled: opts.aiEnrichmentEnabled ?? true,
    });

    draft.status = 'promoted';
    draft.promotedMailerId = mailer._id;
    await draft.save();

    res.status(201).json({ mailer: toPublicMailer(mailer), draft: draft.toJSON() });
  }),
);

adminRouter.post(
  '/mailers/drafts/:id/discard',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? '').trim();
    const draft = await MailerDraft.findById(id);
    if (!draft) throw new HttpError(404, 'Draft not found', ErrorCode.NotFound);
    if (draft.status !== 'draft') {
      throw new HttpError(409, 'Draft already finalized', ErrorCode.Conflict);
    }
    draft.status = 'discarded';
    await draft.save();
    res.json({ draft: draft.toJSON() });
  }),
);
