import { NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodError } from 'zod';

export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<any>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    const first = err.issues[0];
    return res.status(400).json({ error: `${first.path.join('.') || 'input'}: ${first.message}` });
  }
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  console.error('[error]', err);
  res.status(500).json({ error: err.message || 'Something went wrong' });
}
