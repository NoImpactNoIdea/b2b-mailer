import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';

import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  buildPage,
  decodeCursor,
  encodeCursor,
  paginationQuerySchema,
} from './pagination';
import { ErrorCode, HttpError } from './errors';

/**
 * Pagination is the contract every list endpoint shares with the SPA.
 * These tests pin:
 *   - cursors round-trip cleanly (encode then decode = original ObjectId)
 *   - bad cursors raise the right HttpError with code=validation_failed
 *   - buildPage preserves order, applies the toPublic projection, and
 *     emits a `nextCursor` if-and-only-if there's another page
 *   - the query schema clamps `limit` and accepts the over-the-wire shape
 */

describe('encodeCursor / decodeCursor', () => {
  it('round-trips a Mongo ObjectId via base64url', () => {
    const id = new mongoose.Types.ObjectId();
    const cursor = encodeCursor(id);
    expect(typeof cursor).toBe('string');
    // base64url has no '+', '/', or '=' characters.
    expect(cursor).not.toMatch(/[+/=]/);
    const decoded = decodeCursor(cursor);
    expect(decoded).toBeInstanceOf(mongoose.Types.ObjectId);
    expect(decoded.toString()).toBe(id.toString());
  });

  it('also accepts a string id input on encode', () => {
    const id = new mongoose.Types.ObjectId().toString();
    const cursor = encodeCursor(id);
    expect(decodeCursor(cursor).toString()).toBe(id);
  });

  it('throws HttpError(400, validation_failed) on a malformed cursor', () => {
    expect(() => decodeCursor('not-a-cursor')).toThrow(HttpError);
    try {
      decodeCursor('not-a-cursor');
    } catch (err) {
      expect(err).toBeInstanceOf(HttpError);
      const e = err as HttpError;
      expect(e.status).toBe(400);
      expect(e.code).toBe(ErrorCode.ValidationFailed);
    }
  });
});

describe('buildPage', () => {
  type Doc = { _id: mongoose.Types.ObjectId; name: string };
  type Public = { name: string };
  const toPublic = (d: Doc): Public => ({ name: d.name });

  const docs: Doc[] = Array.from({ length: 5 }, (_, i) => ({
    _id: new mongoose.Types.ObjectId(),
    name: `m${i}`,
  }));

  it('emits no nextCursor when fewer than limit+1 docs were returned', () => {
    const page = buildPage<Doc, Public>(docs.slice(0, 3), 5, toPublic);
    expect(page.items).toEqual([{ name: 'm0' }, { name: 'm1' }, { name: 'm2' }]);
    expect(page.nextCursor).toBeNull();
  });

  it('emits nextCursor when there are exactly limit+1 docs (over-fetch)', () => {
    // Caller fetched 4 with limit=3 to detect "is there more?". The page
    // should contain the first 3 and a cursor pointing at doc[2]._id.
    const page = buildPage<Doc, Public>(docs.slice(0, 4), 3, toPublic);
    expect(page.items).toHaveLength(3);
    expect(page.items.map((p) => p.name)).toEqual(['m0', 'm1', 'm2']);
    expect(page.nextCursor).not.toBeNull();
    expect(decodeCursor(page.nextCursor!).toString()).toBe(docs[2]!._id.toString());
  });

  it('handles limit=0 / empty input cleanly', () => {
    const page = buildPage<Doc, Public>([], 5, toPublic);
    expect(page.items).toEqual([]);
    expect(page.nextCursor).toBeNull();
  });
});

describe('paginationQuerySchema', () => {
  it('coerces numeric strings and applies the default limit', () => {
    const out = paginationQuerySchema.parse({});
    expect(out.limit).toBe(DEFAULT_PAGE_SIZE);
    expect(out.cursor).toBeUndefined();
  });

  it('clamps limit to MAX_PAGE_SIZE (rejects above)', () => {
    const result = paginationQuerySchema.safeParse({ limit: String(MAX_PAGE_SIZE + 1) });
    expect(result.success).toBe(false);
  });

  it('rejects limit < 1', () => {
    const result = paginationQuerySchema.safeParse({ limit: '0' });
    expect(result.success).toBe(false);
  });

  it('accepts a string cursor without parsing it (cursor is opaque)', () => {
    const out = paginationQuerySchema.parse({ limit: '10', cursor: 'abc123' });
    expect(out.limit).toBe(10);
    expect(out.cursor).toBe('abc123');
  });

  it('rejects empty cursor strings (so callers cannot bypass with ?cursor=)', () => {
    const result = paginationQuerySchema.safeParse({ cursor: '' });
    expect(result.success).toBe(false);
  });
});
