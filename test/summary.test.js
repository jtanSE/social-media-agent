import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { createServer } from '../src/server.js';

const require = createRequire(import.meta.url);
const { version } = require('../package.json');

test('GET /api/summary returns version and collection counts', async (t) => {
  const tempDir = await mkdtemp(path.join(tmpdir(), 'social-media-agent-'));
  t.after(() => rm(tempDir, { recursive: true, force: true }));

  const server = createServer({ dataFile: path.join(tempDir, 'data.json') });
  t.after(() => closeServer(server));
  const port = await listen(server);

  const response = await fetch(`http://127.0.0.1:${port}/api/summary`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') ?? '', /^application\/json/);
  assert.equal(response.headers.get('cache-control'), 'no-store');

  const body = await response.json();
  assert.equal(body.version, version);
  assertSummaryCounts(body.counts);

  const initialTodoCount = body.counts.todos;
  const createdResponse = await fetch(`http://127.0.0.1:${port}/api/todos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Draft a campus creator brief',
      dueDate: '2026-06-12',
      priority: 'Medium',
      status: 'Open'
    })
  });
  assert.equal(createdResponse.status, 201);

  const updatedResponse = await fetch(`http://127.0.0.1:${port}/api/summary`);
  assert.equal(updatedResponse.status, 200);
  const updatedBody = await updatedResponse.json();
  assertSummaryCounts(updatedBody.counts);
  assert.equal(updatedBody.counts.todos, initialTodoCount + 1);
});

test('POST /api/summary returns method not allowed', async (t) => {
  const tempDir = await mkdtemp(path.join(tmpdir(), 'social-media-agent-'));
  t.after(() => rm(tempDir, { recursive: true, force: true }));

  const server = createServer({ dataFile: path.join(tempDir, 'data.json') });
  t.after(() => closeServer(server));
  const port = await listen(server);

  const response = await fetch(`http://127.0.0.1:${port}/api/summary`, { method: 'POST' });
  assert.equal(response.status, 405);
  assert.equal(response.headers.get('allow'), 'GET');
  assert.deepEqual(await response.json(), { error: 'Method Not Allowed' });
});

function assertSummaryCounts(counts) {
  for (const key of ['todos', 'ideas', 'posts', 'ugcDeals']) {
    assert.equal(Number.isInteger(counts[key]), true);
    assert.ok(counts[key] >= 0);
  }
}

function listen(targetServer) {
  return new Promise((resolve, reject) => {
    targetServer.once('error', reject);
    targetServer.listen(0, '127.0.0.1', () => {
      targetServer.off('error', reject);
      resolve(targetServer.address().port);
    });
  });
}

function closeServer(targetServer) {
  return new Promise((resolve, reject) => {
    if (!targetServer.listening) {
      resolve();
      return;
    }
    targetServer.close((error) => (error ? reject(error) : resolve()));
  });
}
