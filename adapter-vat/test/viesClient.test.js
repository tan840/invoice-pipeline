import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createViesClient } from '../src/viesClient.js';

// A small local server plays the role of VIES, so these tests run offline
describe('createViesClient', () => {
  let server;
  let url;
  let reply; // { status, body }, or null to never answer
  let received;

  before(async () => {
    server = createServer(async (req, res) => {
      let body = '';
      for await (const chunk of req) body += chunk;
      received = { method: req.method, body: JSON.parse(body) };
      if (reply === null) return;
      res.writeHead(reply.status, { 'Content-Type': 'application/json' });
      res.end(reply.body);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${server.address().port}`;
  });

  after(() => {
    server.closeAllConnections();
    server.close();
  });

  function check(status, body, timeoutMs = 2000) {
    reply = { status, body: typeof body === 'string' ? body : JSON.stringify(body) };
    return createViesClient({ url, timeoutMs }).checkVat('DE', '123456789');
  }
  const viesError = (error) => ({ actionSucceed: false, errorWrappers: [{ error }] });

  it('sends the country code and number, and reports a valid number', async () => {
    assert.equal(await check(200, { valid: true }), 'valid');
    assert.deepEqual(received, {
      method: 'POST',
      body: { countryCode: 'DE', vatNumber: '123456789' },
    });
  });

  it('reports an invalid number', async () => {
    assert.equal(await check(200, { valid: false }), 'invalid');
  });

  it('reports a number that breaks its country format as invalid', async () => {
    assert.equal(await check(400, viesError('VOW-ERR-2600')), 'invalid');
  });

  it('reports VIES errors as unavailable, even with HTTP 200', async () => {
    for (const code of ['SERVICE_UNAVAILABLE', 'MS_UNAVAILABLE', 'TIMEOUT', 'MS_MAX_CONCURRENT_REQ']) {
      assert.equal(await check(200, viesError(code)), 'unavailable', code);
    }
    assert.equal(await check(500, viesError('X')), 'unavailable');
  });

  it('reports replies it does not understand as unavailable', async () => {
    assert.equal(await check(200, '<html>Maintenance</html>'), 'unavailable');
    assert.equal(await check(200, {}), 'unavailable');
    assert.equal(await check(200, 'null'), 'unavailable');
  });

  it('stops waiting after the timeout', async () => {
    reply = null;
    const client = createViesClient({ url, timeoutMs: 100 });
    assert.equal(await client.checkVat('DE', '123456789'), 'unavailable');
  });

  it('reports a failed connection as unavailable', async () => {
    const closed = createServer();
    await new Promise((resolve) => closed.listen(0, '127.0.0.1', resolve));
    const { port } = closed.address();
    await new Promise((resolve) => closed.close(resolve));
    const client = createViesClient({ url: `http://127.0.0.1:${port}`, timeoutMs: 2000 });
    assert.equal(await client.checkVat('DE', '123456789'), 'unavailable');
  });

  it('rejects a timeout that is not a positive whole number', () => {
    assert.throws(() => createViesClient({ url, timeoutMs: NaN }), TypeError);
    assert.throws(() => createViesClient({ url, timeoutMs: 0 }), TypeError);
  });
});
