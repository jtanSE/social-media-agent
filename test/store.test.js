import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { createStore } from '../src/store.js';

test('store persists records to an injected data file', async (t) => {
  const tempDir = await mkdtemp(path.join(tmpdir(), 'social-media-agent-store-'));
  t.after(() => rm(tempDir, { recursive: true, force: true }));

  const dataFile = path.join(tempDir, 'data.json');
  const store = createStore({ dataFile });
  const todo = await store.create('todos', {
    title: 'Edit travel recap',
    dueDate: '2026-06-13',
    priority: 'Medium',
    status: 'Open'
  });

  const reloadedStore = createStore({ dataFile });
  const todos = await reloadedStore.list('todos');
  assert.ok(todos.some((item) => item.id === todo.id && item.title === 'Edit travel recap'));
});
