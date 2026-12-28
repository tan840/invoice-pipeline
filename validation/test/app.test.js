import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.js';

describe('validation service app', () => {
  let server;
  let baseUrl;

  before(async () => {
    await new Promise((resolve, reject) => {
      // Port 0 lets the system pick a free port
      server = createApp().listen(0, '127.0.0.1', (err) => (err ? reject(err) : resolve()));
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(() => {
    server.closeAllConnections();
    server.close();
  });

  function post(body) {
    return fetch(`${baseUrl}/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
  }

  const invoice = {
    issuer: 'ACME GmbH',
    vatNumber: 'DE123456789',
    invoiceNumber: '2026-0042',
    issueDate: '2026-01-10',
    currency: 'EUR',
    totalCents: 12050,
    lineItems: [{ description: 'Consulting', quantity: 1, unitPriceCents: 12050 }],
  };

  it('responds with ok on GET /health', async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: 'ok', service: 'validation' });
  });

  it('serves the API documentation on GET /docs', async () => {
    const res = await fetch(`${baseUrl}/docs`);
    assert.equal(res.status, 200);
    assert.match(await res.text(), /swagger-ui/);
  });

  it('answers 200 with the decision, using the VAT status it was given', async () => {
    const expected = { valid: 'approved', invalid: 'rejected', unavailable: 'review' };
    for (const [vatStatus, decision] of Object.entries(expected)) {
      const res = await post(JSON.stringify({ invoice, vatStatus }));
      assert.equal(res.status, 200);
      assert.equal((await res.json()).decision, decision);
    }
  });

  it('returns 400 JSON for requests it cannot use', async () => {
    const bodies = [
      '{invalid', '{}', '{"invoice":[]}', '{"invoice":null}',
      JSON.stringify({ invoice, vatStatus: 'maybe' }),
    ];
    for (const body of bodies) {
      const res = await post(body);
      assert.equal(res.status, 400, body);
      assert.equal(typeof (await res.json()).error, 'string');
    }
    const noBody = await fetch(`${baseUrl}/validate`, { method: 'POST' });
    assert.equal(noBody.status, 400);
  });
});
