import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

export function readUserId(req: Request): string | null {
  const token = req.cookies?.token;
  if (!token) return null;
  try {
    return (jwt.verify(token, config.jwtSecret) as { sub: string }).sub;
  } catch {
    return null;
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const id = readUserId(req);
  if (!id) return res.status(401).json({ error: req.cookies?.token ? 'Session expired. Please sign in again.' : 'Not signed in' });
  req.userId = id;
  next();
}
