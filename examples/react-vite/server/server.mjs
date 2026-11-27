// A tiny API + static server with no dependencies. Cookie sessions, roles,
// and the ownership rule enforced HERE, on the server, where it belongs.
//
//   node server/server.mjs          serve dist/ + API on $PORT (default 5181)
//   node server/server.mjs --dev    API on 5182, Vite dev server on 5181 proxies /api

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DEMO_PASSWORD, users, books, orders } from './seed.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dev = process.argv.includes('--dev');
const port = Number(process.env.PORT ?? (dev ? 5182 : 5181));
const sessions = new Map(); // token -> userName

const json = (res, code, body, headers = {}) => {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
};
const readJson = (req) => new Promise((resolve) => {
  let b = '';
  req.on('data', (d) => (b += d));
  req.on('end', () => { try { resolve(JSON.parse(b || '{}')); } catch { resolve({}); } });
});
const currentUser = (req) => {
  const token = /(?:^|;\s*)sid=([a-f0-9]+)/.exec(req.headers.cookie ?? '')?.[1];
  const name = token && sessions.get(token);
  return name ? users.find((u) => u.userName === name) : null;
};
const sameText = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
export const canView = (user, order) => !!user && (user.role === 'staff' || user.role === 'admin' || user.userName === order.customer);

async function api(req, res, url) {
  const user = currentUser(req);
  const p = url.pathname;

  if (req.method === 'POST' && p === '/api/login') {
    // Only same-origin JSON: blocks a form on another site from signing people in.
    if (!String(req.headers['content-type']).startsWith('application/json')) return json(res, 415, { error: 'JSON only' });
    const { userName = '', password = '' } = await readJson(req);
    const u = users.find((x) => x.userName === String(userName).toLowerCase());
    if (!u || !sameText(password, DEMO_PASSWORD)) return json(res, 401, { error: 'Wrong user name or password' });
    const token = crypto.randomBytes(24).toString('hex');
    sessions.set(token, u.userName);
    return json(res, 200, u, { 'set-cookie': `sid=${token}; HttpOnly; SameSite=Lax; Path=/` });
  }
  if (req.method === 'POST' && p === '/api/logout') {
    const token = /(?:^|;\s*)sid=([a-f0-9]+)/.exec(req.headers.cookie ?? '')?.[1];
    if (token) sessions.delete(token);
    return json(res, 200, {}, { 'set-cookie': 'sid=; Max-Age=0; Path=/' });
  }
  if (req.method !== 'GET') return json(res, 405, { error: 'method not allowed' });

  if (p === '/api/me') return user ? json(res, 200, user) : json(res, 401, { error: 'signed out' });
  if (p === '/api/books') return json(res, 200, books);
  let m = p.match(/^\/api\/books\/(\d+)$/);
  if (m) { const b = books.find((x) => x.id === +m[1]); return b ? json(res, 200, b) : json(res, 404, { error: 'no such book' }); }

  if (!user) return json(res, 401, { error: 'sign in first' });
  if (p === '/api/my-orders') return json(res, 200, orders.filter((o) => o.customer === user.userName));
  m = p.match(/^\/api\/orders\/(\d+)$/);
  if (m) {
    const o = orders.find((x) => x.id === +m[1]);
    // Not yours = does not exist, for you. 404, not 403: a 403 would confirm the order exists.
    return o && canView(user, o) ? json(res, 200, o) : json(res, 404, { error: 'no such order' });
  }
  if (p === '/api/orders') return user.role === 'staff' || user.role === 'admin' ? json(res, 200, orders) : json(res, 403, { error: 'staff only' });
  if (p === '/api/users') return user.role === 'admin' ? json(res, 200, users) : json(res, 403, { error: 'admins only' });
  return json(res, 404, { error: 'not found' });
}

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
function staticFile(res, url) {
  const dist = path.join(root, 'dist');
  let file = path.normalize(path.join(dist, decodeURIComponent(url.pathname)));
  if (!file.startsWith(dist)) return json(res, 400, { error: 'bad path' });
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html'); // SPA fallback
  if (!fs.existsSync(file)) return json(res, 500, { error: 'dist/ is missing: run npm run build' });
  res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  (url.pathname.startsWith('/api/') ? api(req, res, url) : dev ? json(res, 404, {}) : Promise.resolve(staticFile(res, url)))
    .catch((e) => json(res, 500, { error: e.message }));
}).listen(port, '127.0.0.1', () => console.log(`bookshop api${dev ? '' : ' + app'} on http://localhost:${port}`));

if (dev) {
  const { createServer } = await import('vite');
  const vite = await createServer({ root, server: { port: 5181, proxy: { '/api': `http://127.0.0.1:${port}` } } });
  await vite.listen();
  vite.printUrls();
}
