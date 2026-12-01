import { Request } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

function key(req: Request) {
  return req.userId ? `user:${req.userId}` : `ip:${ipKeyGenerator(req.ip ?? '')}`;
}

export const marketSearchLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, keyGenerator: key, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many job searches. Try again shortly.' } });
export const scoreAndTailorLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, keyGenerator: key, standardHeaders: true, legacyHeaders: false, message: { error: 'AI request limit reached. Try again in an hour.' } });
export const tailorLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 12, keyGenerator: key, standardHeaders: true, legacyHeaders: false, message: { error: 'Resume tailoring limit reached. Try again in an hour.' } });
export const searchNowLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 4, keyGenerator: key, standardHeaders: true, legacyHeaders: false, message: { error: 'Manual search limit reached. Try again in an hour.' } });
export const pdfLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, keyGenerator: key, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many PDF downloads. Try again shortly.' } });
export const interviewLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 16, keyGenerator: key, standardHeaders: true, legacyHeaders: false, message: { error: 'Interview practice limit reached. Try again shortly.' } });
