import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createRequire } from 'node:module';
import { createServer } from '../src/server.js';

const require = createRequire(import.meta.url);
const { version } = require('../package.json');

let server;

after(async () => {
  if (server?.listening) {
    await closeServer(server);
  }
});

test('GET /health returns version and uptime', async () => {
  server = createServer();
  const port = await listen(server);

  const firstResponse = await fetch(`http://127.0.0.1:${port}/health`);
  assert.equal(firstResponse.status, 200);
  assert.match(firstResponse.headers.get('content-type') ?? '', /^application\/json/);
  assert.equal(firstResponse.headers.get('cache-control'), 'no-store');

  const firstBody = await firstResponse.json();
  assert.equal(firstBody.status, 'ok');
  assert.equal(firstBody.version, version);
  assert.equal(typeof firstBody.uptime, 'number');
  assert.ok(firstBody.uptime >= 0);

  await new Promise((resolve) => setTimeout(resolve, 20));

  const secondResponse = await fetch(`http://127.0.0.1:${port}/health`);
  const secondBody = await secondResponse.json();
  assert.ok(secondBody.uptime > firstBody.uptime);
});

test('unknown routes return 404', async () => {
  const response = await fetch(`http://127.0.0.1:${server.address().port}/missing`);
  assert.equal(response.status, 404);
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
    targetServer.close((error) => (error ? reject(error) : resolve()));
  });
}
