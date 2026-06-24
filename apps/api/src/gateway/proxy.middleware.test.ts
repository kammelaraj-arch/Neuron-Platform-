import { describe, it, expect, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import http from 'node:http';
import { makeGatewayProxy } from './proxy.middleware';
import { signSession } from '../auth/session';
import type { AppConfig } from '../config';

// Regression guard for the gateway body-forwarding bug: the global JSON body-parser drains the
// request stream, so a POST-with-body must be RE-SERIALIZED from req.body — piping the drained
// stream forwarded an empty body while Content-Length still promised bytes, hanging the cell
// (every /connect/message / reply / delete stalled while body-less POSTs worked).

const SECRET = 'test-secret';
const cfg = { sessionSecret: SECRET, fabricUrls: { UK: 'http://fabric-uk:4000', IN: 'http://fabric-in:4000', US: 'http://fabric-us:4000' } } as unknown as AppConfig;

type Any = Record<string, unknown>;
function fakeReq(over: Any): Any {
  return { path: '/connect/message', originalUrl: '/connect/message', method: 'POST', headers: {}, cookies: {}, pipe: vi.fn(), ...over };
}
function fakeRes(): Any {
  return { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis(), writeHead: vi.fn(), headersSent: false };
}

describe('gateway proxy body forwarding', () => {
  it('re-serializes a parsed JSON body instead of piping the drained stream', () => {
    const cookie = signSession('u1:UK:c1', SECRET);
    const captured: { body?: string; headers?: Record<string, unknown> } = {};
    const upstream = Object.assign(new EventEmitter(), { setTimeout: vi.fn(), end: vi.fn((b?: Buffer) => { captured.body = b?.toString(); }) });
    const spy = vi.spyOn(http, 'request').mockImplementation(((opts: Any) => { captured.headers = opts.headers as Record<string, unknown>; return upstream as unknown as http.ClientRequest; }) as typeof http.request);

    const req = fakeReq({ headers: { 'content-type': 'application/json', 'content-length': '40' }, cookies: { anv_session: cookie }, body: { id: 'abc', connId: 'c' } });
    const res = fakeRes();
    makeGatewayProxy(cfg)(req as never, res as never, vi.fn());

    expect(req.pipe).not.toHaveBeenCalled();
    expect(captured.body).toBe(JSON.stringify({ id: 'abc', connId: 'c' }));
    expect(String(captured.headers!['content-length'])).toBe(String(Buffer.byteLength(captured.body!)));
    spy.mockRestore();
  });

  it('pipes a body-less POST (the mail list) without re-serializing', () => {
    const cookie = signSession('u1:UK:c1', SECRET);
    const upstream = Object.assign(new EventEmitter(), { setTimeout: vi.fn(), end: vi.fn() });
    const spy = vi.spyOn(http, 'request').mockImplementation((() => upstream as unknown as http.ClientRequest) as typeof http.request);
    const req = fakeReq({ path: '/connect/mail/all', originalUrl: '/connect/mail/all', headers: {}, cookies: { anv_session: cookie }, body: {} });
    const res = fakeRes();
    makeGatewayProxy(cfg)(req as never, res as never, vi.fn());
    expect(req.pipe).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('rejects with 401 and never proxies when the session is invalid', () => {
    const spy = vi.spyOn(http, 'request');
    const req = fakeReq({ cookies: {} });
    const res = fakeRes();
    makeGatewayProxy(cfg)(req as never, res as never, vi.fn());
    expect(res.status).toHaveBeenCalledWith(401);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
