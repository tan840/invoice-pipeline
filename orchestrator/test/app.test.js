import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { createApp } from '../src/app.js';

describe('orchestrator app', () => {
  let server;
  let baseUrl;
  const services = {};

  before(async () => {
    await new Promise((resolve, reject) => {
      // Port 0 lets the system pick a free port
      server = createApp(services, { apiKey: 'test-key' }).listen(0, '127.0.0.1', (err) => (err ? reject(err) : resolve()));
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  beforeEach(() => {
    services.extract = async () => ({ issuer: 'ACME', vatNumber: 'DE100' });
    services.checkVat = async () => 'valid';
    services.validate = async () => ({ decision: 'approved', issues: [] });
    services.store = async () => 1;
  });

  after(() => {
    server.closeAllConnections();
    server.close();
  });

  async function post(body = '%PDF', type = 'application/pdf', keyHeader = { 'X-API-Key': 'test-key' }) {
    const res = await fetch(`${baseUrl}/process`, {
      method: 'POST', headers: { 'Content-Type': type, ...keyHeader }, body,
    });
    return { status: res.status, reply: await res.json() };
  }

  it('responds with ok on GET /health', async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.deepEqual(await res.json(), { status: 'ok', service: 'orchestrator' });
  });

  it('serves the API documentation on GET /docs', async () => {
    const res = await fetch(`${baseUrl}/docs`);
    assert.equal(res.status, 200);
    assert.match(await res.text(), /swagger-ui/);
  });

  it('returns 401 without the right API key, and does no work', async () => {
    services.extract = async () => assert.fail('the services must not be called');
    for (const keyHeader of [{}, { 'X-API-Key': '' }, { 'X-API-Key': 'wrong' }]) {
      const { status, reply } = await post('%PDF', 'application/pdf', keyHeader);
      assert.equal(status, 401);
      assert.deepEqual(reply, { error: 'Missing or wrong API key' });
    }
  });

  it('cannot be created without an API key', () => {
    for (const apiKey of [undefined, '']) {
      assert.throws(() => createApp(services, { apiKey }), TypeError);
    }
  });

  it('answers 201 when stored, 200 when rejected and 409 for a duplicate', async () => {
    const stored = await post();
    assert.equal(stored.status, 201);
    assert.equal(stored.reply.id, 1);

    services.store = async () => null;
    assert.equal((await post()).status, 409);

    services.validate = async () => ({ decision: 'rejected', issues: [] });
    const rejected = await post();
    assert.equal(rejected.status, 200);
    assert.equal(rejected.reply.decision, 'rejected');
  });

  it('refuses a body that is not a PDF or is too large', async () => {
    assert.equal((await post('{}', 'application/json')).status, 415);
    assert.equal((await post(Buffer.alloc(11 * 1024 * 1024))).status, 413);
  });

  it('passes on a refused file, and names a service that is down', async () => {
    services.extract = async () => {
      throw Object.assign(new Error('no text'), { code: 'FILE_REFUSED', status: 422 });
    };
    assert.deepEqual(await post(), { status: 422, reply: { error: 'no text' } });

    services.extract = async () => {
      throw Object.assign(new Error('down'), { code: 'SERVICE_FAILED', service: 'extraction' });
    };
    const { status, reply } = await post();
    assert.equal(status, 503);
    assert.match(reply.error, /extraction/);
  });
});
