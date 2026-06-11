import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { createServer } from '../src/server.js';

test('dashboard API creates, updates, and deletes todos', async (t) => {
  const tempDir = await mkdtemp(path.join(tmpdir(), 'social-media-agent-'));
  t.after(() => rm(tempDir, { recursive: true, force: true }));

  const server = createServer({ dataFile: path.join(tempDir, 'data.json') });
  t.after(() => closeServer(server));
  const port = await listen(server);

  const createdResponse = await fetch(`http://127.0.0.1:${port}/api/todos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Film campus gym intro',
      dueDate: '2026-06-12',
      priority: 'High',
      status: 'Open'
    })
  });
  assert.equal(createdResponse.status, 201);
  const created = await createdResponse.json();
  assert.equal(created.title, 'Film campus gym intro');
  assert.ok(created.id);

  const updatedResponse = await fetch(`http://127.0.0.1:${port}/api/todos/${created.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Done' })
  });
  assert.equal(updatedResponse.status, 200);
  const updated = await updatedResponse.json();
  assert.equal(updated.status, 'Done');

  const listResponse = await fetch(`http://127.0.0.1:${port}/api/todos`);
  assert.equal(listResponse.status, 200);
  const todos = await listResponse.json();
  assert.ok(todos.some((todo) => todo.id === created.id && todo.status === 'Done'));

  const deletedResponse = await fetch(`http://127.0.0.1:${port}/api/todos/${created.id}`, {
    method: 'DELETE'
  });
  assert.equal(deletedResponse.status, 200);
});

test('server renders the static dashboard at root', async (t) => {
  const tempDir = await mkdtemp(path.join(tmpdir(), 'social-media-agent-'));
  t.after(() => rm(tempDir, { recursive: true, force: true }));

  const server = createServer({ dataFile: path.join(tempDir, 'data.json') });
  t.after(() => closeServer(server));
  const port = await listen(server);

  const response = await fetch(`http://127.0.0.1:${port}/`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') ?? '', /^text\/html/);
  assert.match(await response.text(), /Social Media Agent/);
});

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
