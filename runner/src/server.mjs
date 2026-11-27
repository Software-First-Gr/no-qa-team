// Local dashboard: a tiny HTTP server (no dependencies) with server-sent events.
// Binds to 127.0.0.1 only. It runs commands from your config, so it must never
// be reachable from the network.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const PAGE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'index.html');

export function startServer(runner, { port, open = false } = {}) {
  const clients = new Set();
  const send = (event, data) => {
    const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of clients) res.write(msg);
  };
  runner.on('state', () => send('state', runner.snapshot()));
  runner.on('log', (l) => send('log', l));

  const json = (res, code, body) => {
    res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  const readBody = (req) =>
    new Promise((resolve) => {
      let b = '';
      req.on('data', (d) => (b += d));
      req.on('end', () => { try { resolve(b ? JSON.parse(b) : {}); } catch { resolve({}); } });
    });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    // Same-origin only: refuse cross-site POSTs (a web page you visit must not start runs).
    if (req.method === 'POST') {
      const origin = req.headers.origin;
      if (origin && origin !== `http://${req.headers.host}`) return json(res, 403, { error: 'cross-origin request refused' });
    }
    try {
      if (req.method === 'GET' && url.pathname === '/') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        return res.end(fs.readFileSync(PAGE));
      }
      if (req.method === 'GET' && url.pathname === '/api/state') return json(res, 200, runner.snapshot());
      if (req.method === 'GET' && url.pathname === '/api/events') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
        res.write(`event: state\ndata: ${JSON.stringify(runner.snapshot())}\n\n`);
        clients.add(res);
        const ping = setInterval(() => res.write(': ping\n\n'), 20000);
        req.on('close', () => { clearInterval(ping); clients.delete(res); });
        return;
      }
      const logMatch = url.pathname.match(/^\/api\/log\/([\w.-]+)$/);
      if (req.method === 'GET' && logMatch) {
        res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
        return res.end(runner.log(logMatch[1]));
      }
      if (req.method === 'GET' && url.pathname === '/api/failed-logs') {
        res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
        return res.end(runner.failedLogs());
      }
      if (req.method === 'POST' && url.pathname === '/api/run') {
        const body = await readBody(req);
        if (runner.isRunning()) return json(res, 409, { error: 'A run is already in progress' });
        const selection = body.preset ? { preset: body.preset } : body.failed ? { failed: true } : body.ids?.length ? { ids: body.ids } : 'all';
        try {
          runner.plan(selection); // validate before answering
        } catch (e) {
          return json(res, 400, { error: e.message });
        }
        runner.run(selection).catch((e) => send('error', { message: e.message }));
        return json(res, 202, { ok: true });
      }
      if (req.method === 'POST' && url.pathname === '/api/cancel') return json(res, 200, { cancelled: runner.cancel() });
      json(res, 404, { error: 'not found' });
    } catch (e) {
      json(res, 500, { error: e.message });
    }
  });

  return new Promise((resolve, reject) => {
    server.on('error', (e) => reject(e.code === 'EADDRINUSE' ? new Error(`Port ${port} is busy. Is the dashboard already open? Set "port" in noqa.config.mjs or pass --port.`) : e));
    server.listen(port, '127.0.0.1', () => {
      const address = `http://127.0.0.1:${server.address().port}`;
      if (open) openBrowser(address);
      resolve({ server, address });
    });
  });
}

function openBrowser(url) {
  const [cmd, args] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  try { spawn(cmd, args, { stdio: 'ignore', detached: true }).unref(); } catch {}
}
