import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ErrorCode } from '../middleware/errors';
import { buildTestApp } from '../__tests__/helpers/buildTestApp';
import { mailersRouter } from './mailers.routes';
import * as mailersService from '../services/mailers.service';
import type { PublicMailer } from '../models/Mailer';

/**
 * Route-level integration tests for `/api/mailers`. We mock the service
 * layer so the test is fast and DB-free, while still exercising:
 *
 *   - Zod query parsing (vertical filter, pagination)
 *   - HTTP envelope on validation errors / 404s
 *   - Wire shape: `{ mailers, count, nextCursor }` / `{ mailer }`
 *
 * The service unit tests (separately) cover the Mongo-side logic.
 */

const buildPublicMailer = (overrides: Partial<PublicMailer> = {}): PublicMailer => ({
  id: new mongoose.Types.ObjectId().toString(),
  slug: 'hail-roof-alert',
  name: 'Hail Roof Alert',
  description: 'Notifies roofers when penny-sized hail hits a watched ZIP.',
  vertical: 'roofing',
  signalType: 'hail',
  cadenceMinutes: 60,
  active: true,
  isPublic: true,
  aiEnrichmentEnabled: true,
  ...overrides,
});

const app = buildTestApp({
  mounts: [{ path: '/api/mailers', router: mailersRouter }],
});

beforeEach(() => {
  vi.spyOn(mailersService, 'listActiveMailers').mockReset();
  vi.spyOn(mailersService, 'getMailerBySlug').mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /api/mailers', () => {
  it('returns the page envelope with mailers, count, and nextCursor', async () => {
    const items = [buildPublicMailer({ slug: 'a' }), buildPublicMailer({ slug: 'b' })];
    vi.spyOn(mailersService, 'listActiveMailers').mockResolvedValue({
      items,
      nextCursor: 'next-token',
    });

    const res = await request(app).get('/api/mailers');
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(2);
    expect(res.body.nextCursor).toBe('next-token');
    expect(res.body.mailers).toHaveLength(2);
    expect(res.body.mailers[0].slug).toBe('a');
  });

  it('forwards vertical, limit, and cursor through to the service', async () => {
    const spy = vi
      .spyOn(mailersService, 'listActiveMailers')
      .mockResolvedValue({ items: [], nextCursor: null });

    const res = await request(app)
      .get('/api/mailers')
      .query({ vertical: 'plumbing', limit: '10', cursor: 'tok' });

    expect(res.status).toBe(200);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith({
      vertical: 'plumbing',
      limit: 10,
      cursor: 'tok',
    });
  });

  it('omits vertical/cursor from the service call when not provided', async () => {
    const spy = vi
      .spyOn(mailersService, 'listActiveMailers')
      .mockResolvedValue({ items: [], nextCursor: null });

    await request(app).get('/api/mailers');

    expect(spy).toHaveBeenCalledTimes(1);
    const args = spy.mock.calls[0]?.[0] ?? {};
    expect(args).not.toHaveProperty('vertical');
    expect(args).not.toHaveProperty('cursor');
    expect(args.limit).toBe(50); // DEFAULT_PAGE_SIZE
  });

  it('returns 400 + code=validation_failed for an invalid vertical', async () => {
    const res = await request(app).get('/api/mailers').query({ vertical: 'banking' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe(ErrorCode.ValidationFailed);
    expect(res.body.details?.fieldErrors?.vertical).toBeDefined();
  });

  it('returns 400 when limit exceeds the cap', async () => {
    const res = await request(app).get('/api/mailers').query({ limit: '999' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe(ErrorCode.ValidationFailed);
  });
});

describe('GET /api/mailers/:slug', () => {
  it('returns 200 with the mailer when found', async () => {
    const mailer = buildPublicMailer({ slug: 'hail-roof-alert' });
    vi.spyOn(mailersService, 'getMailerBySlug').mockResolvedValue(mailer);

    const res = await request(app).get('/api/mailers/hail-roof-alert');
    expect(res.status).toBe(200);
    expect(res.body.mailer.slug).toBe('hail-roof-alert');
  });

  it('returns 404 + code=not_found when the slug is unknown', async () => {
    vi.spyOn(mailersService, 'getMailerBySlug').mockResolvedValue(null);

    const res = await request(app).get('/api/mailers/missing');
    expect(res.status).toBe(404);
    expect(res.body.code).toBe(ErrorCode.NotFound);
    expect(res.body.error).toBe('Mailer not found');
  });

  it('passes the trimmed slug through to the service', async () => {
    const spy = vi.spyOn(mailersService, 'getMailerBySlug').mockResolvedValue(null);
    await request(app).get('/api/mailers/%20hail-roof-alert%20'); // " hail-roof-alert "
    expect(spy).toHaveBeenCalledWith('hail-roof-alert');
  });
});
