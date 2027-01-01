// A small server for this computer only. It shows the app and passes the few allowed
// questions on to X. It keeps no data and writes no log.
import { createServer as createHttpServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRequest, readAnswer, readLimit } from './x.mjs';

export const HOST = '127.0.0.1';
const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8' };
const MAX_BODY = 8 * 1024;
/** A second lock on top of the page's own pause (3 s), for more than one tab. */
const MIN_GAP_MS = 2500;
const TIMEOUT_MS = 20_000;

const SECURITY = {
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://pbs.twimg.com https://abs.twimg.com; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cache-Control': 'no-store',
};

/** `askX` and `now` are replaced in tests. */
export function createServer({ port, askX = fetch, now = Date.now, dist = DIST }) {
  const hosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
  let busy = false;
  let nextAt = 0;
  /** Until when X asked to stop, for each question. Only times: nothing about the person or the profiles. */
  const stopUntil = { connect: 0, user: 0, followers: 0, following: 0, reposts: 0, count: 0, tweets: 0, mentions: 0, search: 0, times: 0, lists: 0, members: 0, affiliates: 0, found: 0 };

  const send = (res, status, body) => {
    res.writeHead(status, { ...SECURITY, 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body));
  };

  async function passOn(req, res) {
    if (!(req.headers['content-type'] ?? '').startsWith('application/json')) return send(res, 415, { ok: false, code: 'refused' });
    let question;
    try {
      question = JSON.parse(await readBody(req));
    } catch {
      return send(res, 400, { ok: false, code: 'refused' });
    }
    const built = buildRequest(question);
    if (!built) return send(res, 400, { ok: false, code: 'refused' });
    if (built.problem) return send(res, 200, { ok: false, code: built.problem, notSent: true });
    const op = question.op;
    if (stopUntil[op] > now()) return send(res, 200, { ok: false, code: 'too-many', notSent: true, limit: { remaining: 0, resetAt: stopUntil[op] } });
    if (busy || nextAt > now()) return send(res, 200, { ok: false, code: 'too-fast', notSent: true });

    busy = true;
    try {
      // Redirects are refused, so the credentials can only ever go to api.x.com.
      const answer = await askX(built.url, { ...built.init, redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) });
      const limit = readLimit(answer.headers, now());
      const body = await answer.json().catch(() => null);
      const result = readAnswer(op, answer.status, body, limit);
      if (result.code === 'too-many') {
        limit.resetAt = limit.resetAt && limit.resetAt > now() ? limit.resetAt : now() + 15 * 60_000;
        stopUntil[op] = limit.resetAt;
      } else if (limit.remaining === 0 && limit.resetAt) stopUntil[op] = limit.resetAt;
      send(res, 200, result);
    } catch (e) {
      // The error itself is dropped: it could carry the address or the headers.
      send(res, 200, { ok: false, code: e?.name === 'TimeoutError' ? 'timeout' : 'offline' });
    } finally {
      busy = false;
      nextAt = now() + MIN_GAP_MS;
    }
  }

  async function showFile(pathname, res) {
    const file = normalize(join(dist, pathname === '/' ? 'index.html' : pathname));
    const type = TYPES[extname(file)];
    if (!file.startsWith(dist.endsWith(sep) ? dist : dist + sep) || !type) return send(res, 404, { ok: false });
    try {
      const content = await readFile(file);
      res.writeHead(200, { ...SECURITY, 'Content-Type': type });
      res.end(content);
    } catch {
      send(res, 404, { ok: false });
    }
  }

  return createHttpServer((req, res) => {
    void (async () => {
      // Host: stops a web page whose name was pointed at this computer.
      if (!hosts.has(req.headers.host ?? '')) return send(res, 403, { ok: false, code: 'refused' });
      const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
      if (pathname === '/api/x') {
        // Origin: only this app's own page may ask.
        if (req.method !== 'POST' || req.headers.origin !== `http://${req.headers.host}`) return send(res, 403, { ok: false, code: 'refused' });
        const site = req.headers['sec-fetch-site'];
        if (site && site !== 'same-origin') return send(res, 403, { ok: false, code: 'refused' });
        return passOn(req, res);
      }
      if (req.method !== 'GET') return send(res, 405, { ok: false });
      return showFile(pathname, res);
    })().catch(() => {
      if (!res.headersSent) send(res, 400, { ok: false, code: 'refused' });
      else res.end();
    });
  });
}

async function readBody(req) {
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > MAX_BODY) throw new Error('too big');
    parts.push(part);
  }
  return Buffer.concat(parts).toString('utf8');
}
