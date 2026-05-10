import {
  Mailer,
  toPublicMailer,
  type MailerDoc,
  type PublicMailer,
  type Vertical,
} from '../models/Mailer';
import { buildPage, decodeCursor, type Page } from '../middleware/pagination';

export interface ListMailersOptions {
  vertical?: Vertical;
  limit?: number;
  cursor?: string;
}

/**
 * Cursor-paginated list of active, publicly-visible mailers.
 *
 * Sort is `_id` ascending so the cursor is a single-key seek. Frontend
 * sorts/groups for display (e.g. by vertical) — a stable insertion-order
 * server sort is fine here because the catalog dataset is small.
 *
 * The `isPublic: true` filter hides the dev/demo signal from the
 * marketing catalog. The single-mailer endpoint (`getMailerBySlug`)
 * does NOT filter, so direct subscribes and end-to-end smoke tests
 * still work against `demo-signal`.
 */
export const listActiveMailers = async (
  opts: ListMailersOptions = {},
): Promise<Page<PublicMailer>> => {
  const { vertical, limit = 200, cursor } = opts;

  const filter: Record<string, unknown> = {
    active: true,
    isPublic: true,
    ...(vertical ? { vertical } : {}),
    ...(cursor ? { _id: { $gt: decodeCursor(cursor) } } : {}),
  };

  // Over-fetch by one to detect "is there a next page?" without a count.
  const docs = await Mailer.find(filter)
    .sort({ _id: 1 })
    .limit(limit + 1)
    .exec();

  return buildPage<MailerDoc, PublicMailer>(docs, limit, toPublicMailer);
};

export const getMailerBySlug = async (slug: string): Promise<PublicMailer | null> => {
  const doc = await Mailer.findOne({ slug: slug.toLowerCase().trim(), active: true });
  return doc ? toPublicMailer(doc) : null;
};
