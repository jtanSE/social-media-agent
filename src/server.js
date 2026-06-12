import { createServer as createHttpServer } from 'node:http';
import { createRequire } from 'node:module';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore } from './store.js';

const require = createRequire(import.meta.url);
const { version } = require('../package.json');
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultPublicDir = path.resolve(__dirname, '..', 'public');
const apiCollections = {
  todos: 'todos',
  ideas: 'ideas',
  posts: 'posts',
  metrics: 'metrics',
  ugc: 'ugcDeals',
  ugcDeals: 'ugcDeals'
};

export function createServer({
  getUptime = () => process.uptime(),
  dataFile,
  store = createStore({ dataFile }),
  publicDir = defaultPublicDir
} = {}) {
  return createHttpServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');

    if (url.pathname === '/health') {
      if (req.method !== 'GET') {
        sendJson(res, 405, { error: 'Method Not Allowed' }, { Allow: 'GET' });
        return;
      }

      sendJson(
        res,
        200,
        {
          status: 'ok',
          version,
          uptime: getUptime()
        },
        { 'Cache-Control': 'no-store' }
      );
      return;
    }

    if (url.pathname === '/api/dashboard') {
      handleAsync(req, res, async () => {
        if (req.method !== 'GET') {
          sendJson(res, 405, { error: 'Method Not Allowed' }, { Allow: 'GET' });
          return;
        }
        sendJson(res, 200, await store.read(), { 'Cache-Control': 'no-store' });
      });
      return;
    }

    if (url.pathname === '/api/summary') {
      handleAsync(req, res, async () => {
        if (req.method !== 'GET') {
          sendJson(res, 405, { error: 'Method Not Allowed' }, { Allow: 'GET' });
          return;
        }

        const data = await store.read();
        sendJson(
          res,
          200,
          {
            version,
            counts: {
              todos: data.todos.length,
              ideas: data.ideas.length,
              posts: data.posts.length,
              ugcDeals: data.ugcDeals.length
            }
          },
          { 'Cache-Control': 'no-store' }
        );
      });
      return;
    }

    if (url.pathname.startsWith('/api/')) {
      handleAsync(req, res, () => handleApi(req, res, url, store));
      return;
    }

    handleAsync(req, res, () => serveStatic(req, res, url, publicDir));
  });
}

export function sendJson(res, statusCode, payload, headers = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...headers
  });
  res.end(body);
}

async function handleApi(req, res, url, store) {
  const [, , rawCollection, id] = url.pathname.split('/');
  const collection = apiCollections[rawCollection];
  if (!collection) {
    sendJson(res, 404, { error: 'Not Found' });
    return;
  }

  if (!id && req.method === 'GET') {
    sendJson(res, 200, await store.list(collection), { 'Cache-Control': 'no-store' });
    return;
  }

  if (!id && req.method === 'POST') {
    const input = await readJsonBody(req);
    sendJson(res, 201, await store.create(collection, input));
    return;
  }

  if (id && req.method === 'PATCH') {
    const input = await readJsonBody(req);
    const updated = await store.update(collection, id, input);
    sendJson(res, updated ? 200 : 404, updated ?? { error: 'Not Found' });
    return;
  }

  if (id && req.method === 'DELETE') {
    const deleted = await store.remove(collection, id);
    sendJson(res, deleted ? 200 : 404, deleted ? { deleted } : { error: 'Not Found' });
    return;
  }

  const allow = id ? 'PATCH, DELETE' : 'GET, POST';
  sendJson(res, 405, { error: 'Method Not Allowed' }, { Allow: allow });
}

async function serveStatic(req, res, url, publicDir) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendJson(res, 405, { error: 'Method Not Allowed' }, { Allow: 'GET, HEAD' });
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    sendJson(res, 400, { error: 'Bad Request' });
    return;
  }

  if (pathname.includes('\\') || pathname.includes('\0')) {
    sendJson(res, 400, { error: 'Bad Request' });
    return;
  }

  const root = path.resolve(publicDir);
  const requestedPath = pathname === '/' ? '/index.html' : pathname;
  const filePath = path.resolve(root, `.${requestedPath}`);
  if (filePath !== root && !filePath.startsWith(`${root}${path.sep}`)) {
    sendJson(res, 403, { error: 'Forbidden' });
    return;
  }

  let fileStat;
  try {
    fileStat = await stat(filePath);
  } catch {
    sendJson(res, 404, { error: 'Not Found' });
    return;
  }

  if (!fileStat.isFile()) {
    sendJson(res, 404, { error: 'Not Found' });
    return;
  }

  res.writeHead(200, {
    'Content-Type': contentTypeFor(filePath),
    'Content-Length': fileStat.size,
    'Cache-Control': 'no-store'
  });

  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  createReadStream(filePath).pipe(res);
}

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1_000_000) {
      throw Object.assign(new Error('Request body too large'), { statusCode: 413 });
    }
    chunks.push(chunk);
  }

  if (chunks.length === 0) {
    return {};
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw Object.assign(new Error('Invalid JSON'), { statusCode: 400 });
  }
}

function handleAsync(req, res, handler) {
  handler().catch((error) => {
    const statusCode = error.statusCode || 500;
    sendJson(res, statusCode, {
      error: statusCode === 500 ? 'Internal Server Error' : error.message
    });
  });
}

function contentTypeFor(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return (
    {
      '.html': 'text/html; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.js': 'text/javascript; charset=utf-8',
      '.json': 'application/json; charset=utf-8',
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
      '.ico': 'image/x-icon'
    }[ext] ?? 'application/octet-stream'
  );
}
