import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { createSqliteStorage } from '../src/storage/sqlite.js';

function invokeApp(app, { method = 'GET', url = '/', headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const socket = new Socket();
    const req = new IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.headers = { ...headers };

    const res = new ServerResponse(req);
    const chunks = [];
    res.write = (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      return true;
    };
    res.end = (chunk) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      res.emit('finish');
      resolve({
        status: res.statusCode,
        headers: res.getHeaders(),
        body: Buffer.concat(chunks).toString('utf8'),
      });
    };
    res.on('error', reject);

    app(req, res);

    if (body !== null) {
      req.push(body);
    }
    req.push(null);
  });
}

describe('data service app', () => {
  // Each test run uses its own temporary database, never data/invoices.db
  let tempDir;
  let storage;
  let app;

  before(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'invoice-pipeline-app-test-'));
    storage = createSqliteStorage(join(tempDir, 'test.db'));
    app = createApp(storage);
  });

  after(() => {
    storage.close();
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('responds with ok on GET /health', async () => {
    const res = await invokeApp(app, { method: 'GET', url: '/health' });
    assert.equal(res.status, 200);
    assert.deepEqual(JSON.parse(res.body), { status: 'ok', service: 'data' });
  });

  it('serves the API documentation on GET /docs/', async () => {
    const res = await invokeApp(app, { method: 'GET', url: '/docs/' });
    assert.equal(res.status, 200);
    assert.match(res.body, /swagger-ui/);
  });

  it('returns 400 JSON on malformed JSON request body', async () => {
    const badJson = '{invalid';
    const res = await invokeApp(app, {
      method: 'POST',
      url: '/health',
      headers: {
        'content-type': 'application/json',
        'content-length': String(Buffer.byteLength(badJson)),
      },
      body: badJson,
    });
    assert.equal(res.status, 400);
    assert.deepEqual(JSON.parse(res.body), { error: 'Malformed JSON' });
  });
});
