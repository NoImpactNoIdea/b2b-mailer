import { z } from 'zod';
import mongoose from 'mongoose';
import { ErrorCode, HttpError } from './errors';

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 200;

/**
 * Standard pagination contract for list endpoints.
 *
 * The cursor is opaque to the client: it's a base64url-encoded Mongo
 * `_id`. Callers should treat it as a black box token and just hand back
 * whatever `nextCursor` they last received. When no `nextCursor` is
 * returned, the list is exhausted.
 */
export const paginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
  cursor: z.string().min(1).max(128).optional(),
});

export type Pagination = z.infer<typeof paginationQuerySchema>;

export interface Page<T> {
  items: T[];
  /** Pass back as `?cursor=` to fetch the next page. `null` when exhausted. */
  nextCursor: string | null;
}

export const encodeCursor = (id: mongoose.Types.ObjectId | string): string =>
  Buffer.from(String(id), 'utf8').toString('base64url');

export const decodeCursor = (cursor: string): mongoose.Types.ObjectId => {
  try {
    const raw = Buffer.from(cursor, 'base64url').toString('utf8');
    return new mongoose.Types.ObjectId(raw);
  } catch {
    throw new HttpError(400, 'Invalid pagination cursor', ErrorCode.ValidationFailed);
  }
};

/**
 * Build a page envelope from the over-fetched docs returned by a
 * `find().limit(limit + 1)` cursor query. The "fetch one extra" trick
 * tells us whether there's a next page without a separate count query.
 */
export const buildPage = <Doc extends { _id: mongoose.Types.ObjectId }, Public>(
  docs: Doc[],
  limit: number,
  toPublic: (doc: Doc) => Public,
): Page<Public> => {
  const hasMore = docs.length > limit;
  const trimmed = hasMore ? docs.slice(0, limit) : docs;
  const last = trimmed[trimmed.length - 1];
  return {
    items: trimmed.map(toPublic),
    nextCursor: hasMore && last ? encodeCursor(last._id) : null,
  };
};
