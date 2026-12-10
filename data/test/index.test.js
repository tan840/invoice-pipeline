import assert from 'node:assert/strict';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import { describe, it } from 'node:test';
import { createApp } from '../src/index.js';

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
  it('responds with ok on GET /health', async () => {
    const app = createApp();
    const res = await invokeApp(app, { method: 'GET', url: '/health' });
    assert.equal(res.status, 200);
    assert.deepEqual(JSON.parse(res.body), { status: 'ok', server: 'data' });
  });

  it('returns 400 JSON on malformed JSON request body', async () => {
    const app = createApp();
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
    assert.deepEqual(JSON.parse(res.body), { error: 'Invalid JSON payload' });
  });
});
