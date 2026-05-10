import type { NextFunction, Request, Response } from 'express';
import { ErrorCode, HttpError } from './errors';

export const requireAuth = (req: Request, _res: Response, next: NextFunction) => {
  if (!req.session?.userId) {
    return next(new HttpError(401, 'Authentication required', ErrorCode.Unauthorized));
  }
  return next();
};

export const requireGuest = (req: Request, _res: Response, next: NextFunction) => {
  if (req.session?.userId) {
    return next(new HttpError(400, 'Already authenticated', ErrorCode.AlreadyAuthenticated));
  }
  return next();
};

export const requireRole =
  (role: 'user' | 'admin') => (req: Request, _res: Response, next: NextFunction) => {
    if (!req.session?.userId) {
      return next(new HttpError(401, 'Authentication required', ErrorCode.Unauthorized));
    }
    if (req.session.role !== role && req.session.role !== 'admin') {
      return next(new HttpError(403, 'Forbidden', ErrorCode.Forbidden));
    }
    return next();
  };
