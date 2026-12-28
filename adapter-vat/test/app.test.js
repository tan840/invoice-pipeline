import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.js';

describe('VAT adapter app', () => {
  let server;
  let baseUrl;
  let viesStatus = 'valid';
  let viesCalls = [];

  before(async () => {
    // Tests never contact the real VIES
    const fakeViesClient = {
      async checkVat(countryCode, number) {
        viesCalls.push([countryCode, number]);
        return viesStatus;
      },
    };
    await new Promise((resolve, reject) => {
      // Port 0 lets the system pick a free port
      server = createApp(fakeViesClient).listen(0, '127.0.0.1', (err) =>
        err ? reject(err) : resolve()
      );
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(() => {
    server.closeAllConnections();
    server.close();
  });

  it('responds with ok on GET /health', async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: 'ok', service: 'adapter-vat' });
  });

  it('serves the API documentation on GET /docs', async () => {
    const res = await fetch(`${baseUrl}/docs`);
    assert.equal(res.status, 200);
    assert.match(await res.text(), /swagger-ui/);
  });

  for (const status of ['valid', 'invalid', 'unavailable']) {
    it(`passes on the answer "${status}" from VIES`, async () => {
      viesStatus = status;
      viesCalls = [];
      const res = await fetch(`${baseUrl}/vat/de%20123456789`);
      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), { vatNumber: 'DE123456789', status });
      assert.deepEqual(viesCalls, [['DE', '123456789']]);
    });
  }

  it('returns 400 for a badly formatted VAT number without calling VIES', async () => {
    viesCalls = [];
    const res = await fetch(`${baseUrl}/vat/hello`);
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /VAT number/);
    assert.deepEqual(viesCalls, []);
  });

  it('returns 400 JSON for a broken URL', async () => {
    const res = await fetch(`${baseUrl}/vat/%E0`);
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'Bad request' });
  });
});
