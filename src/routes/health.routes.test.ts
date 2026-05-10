import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { healthRouter } from './health.routes';
import { buildTestApp } from '../__tests__/helpers/buildTestApp';

/**
 * Health endpoints are the contract every uptime monitor and platform
 * health probe leans on. They MUST never crash, even when the DB is
 * disconnected. These tests fix two important behaviors:
 *
 *   - `/live` is cheap and ALWAYS returns 200 (process liveness only).
 *   - `/ready` and `/` reflect Mongo's `readyState`: 200 when connected,
 *     503 otherwise. The body always carries a stable shape.
 */

const app = buildTestApp({ mounts: [{ path: '/health', router: healthRouter }] });

const stubReadyState = (state: number) =>
  vi.spyOn(mongoose.connection, 'readyState', 'get').mockReturnValue(state as 0 | 1 | 2 | 3 | 99);

afterEach(() => vi.restoreAllMocks());

describe('GET /health/live', () => {
  it('returns 200 with ok=true regardless of DB state (process liveness)', async () => {
    stubReadyState(0); // disconnected
    const res = await request(app).get('/health/live');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(typeof res.body.uptime).toBe('number');
    expect(typeof res.body.timestamp).toBe('string');
  });
});

describe('GET /health/ready', () => {
  it('returns 200 + ok=true + db=connected when Mongo is connected', async () => {
    stubReadyState(1);
    const res = await request(app).get('/health/ready');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, db: 'connected' });
  });

  it('returns 503 + ok=false when Mongo is disconnected', async () => {
    stubReadyState(0);
    const res = await request(app).get('/health/ready');
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ ok: false, db: 'disconnected' });
  });

  it('reports db=connecting (still 503) while Mongo is mid-handshake', async () => {
    stubReadyState(2);
    const res = await request(app).get('/health/ready');
    expect(res.status).toBe(503);
    expect(res.body.db).toBe('connecting');
  });
});

describe('GET /health/', () => {
  it('returns the combined snapshot with the same status code as /ready', async () => {
    stubReadyState(1);
    const res = await request(app).get('/health/');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.db).toBe('connected');
    expect(typeof res.body.uptime).toBe('number');
    expect(typeof res.body.version).toBe('string');
  });

  it('returns 503 with ok=false when Mongo is down', async () => {
    stubReadyState(0);
    const res = await request(app).get('/health/');
    expect(res.status).toBe(503);
    expect(res.body.ok).toBe(false);
  });
});
