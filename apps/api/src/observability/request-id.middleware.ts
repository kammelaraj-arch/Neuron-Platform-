// Correlation id per request — taken from an inbound x-request-id (so the gateway's id flows
// to the country service) or generated. Echoed on the response and used in every log line.

import type { Request, Response, NextFunction } from 'express';

export function requestId(req: Request & { reqId?: string }, res: Response, next: NextFunction): void {
  const incoming = req.headers['x-request-id'];
  const id = (typeof incoming === 'string' && incoming) || `req_${Math.random().toString(36).slice(2, 12)}`;
  req.reqId = id;
  res.setHeader('x-request-id', id);
  next();
}
