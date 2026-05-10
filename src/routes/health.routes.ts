import { Router } from 'express';
import mongoose from 'mongoose';

export const healthRouter = Router();

// Liveness: process is alive and responsive. Cheap; never touches the DB.
// Heroku doesn't distinguish liveness vs readiness, but external uptime
// monitors should hit this one.
healthRouter.get('/live', (_req, res) => {
  res.json({
    ok: true,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

// Readiness: we can serve real requests (DB is reachable). Use this for
// load balancers / orchestrators that probe before sending traffic.
healthRouter.get('/ready', (_req, res) => {
  const state = mongoose.connection.readyState;
  const ready = state === 1;
  res.status(ready ? 200 : 503).json({
    ok: ready,
    db: stateLabel(state),
    timestamp: new Date().toISOString(),
  });
});

// Combined snapshot used by the frontend dashboard / generic monitors.
//
// Important: `ok` mirrors readiness (DB connected), not liveness, and the
// HTTP status follows suit. That way a generic "200-or-not" probe pointed
// at the root health URL still gets the truth instead of `ok: true` while
// the DB is down.
healthRouter.get('/', (_req, res) => {
  const state = mongoose.connection.readyState;
  const ready = state === 1;
  res.status(ready ? 200 : 503).json({
    ok: ready,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    db: stateLabel(state),
    version: process.env.npm_package_version ?? '0.0.0',
  });
});

const stateLabel = (
  state: number,
): 'connected' | 'connecting' | 'disconnecting' | 'disconnected' | 'unknown' => {
  switch (state) {
    case 0:
      return 'disconnected';
    case 1:
      return 'connected';
    case 2:
      return 'connecting';
    case 3:
      return 'disconnecting';
    default:
      return 'unknown';
  }
};
