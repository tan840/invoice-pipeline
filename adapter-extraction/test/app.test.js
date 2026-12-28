import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.js';

const file = (path) => readFileSync(new URL(path, import.meta.url));
const samplePdf = file('../samples/invoice-english.pdf');

describe('extraction adapter app', () => {
  let server;
  let baseUrl;
  let extractFields; // the fake model; each test sets its own

  before(async () => {
    const fakeModelClient = { extractFields: (text) => extractFields(text) };
    await new Promise((resolve, reject) => {
      // Port 0 lets the system pick a free port
      server = createApp(fakeModelClient).listen(0, '127.0.0.1', (err) =>
        err ? reject(err) : resolve()
      );
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(() => {
    server.closeAllConnections();
    server.close();
  });

  function post(body, type = 'application/pdf') {
    return fetch(`${baseUrl}/extract`, { method: 'POST', headers: { 'Content-Type': type }, body });
  }

  it('responds with ok on GET /health', async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.deepEqual(await res.json(), { status: 'ok', service: 'adapter-extraction' });
  });

  it('serves the API documentation on GET /docs', async () => {
    const res = await fetch(`${baseUrl}/docs`);
    assert.equal(res.status, 200);
    assert.match(await res.text(), /swagger-ui/);
  });

  it('gives the text of the PDF to the model and answers with an invoice', async () => {
    let seenText;
    extractFields = async (text) => {
      seenText = text;
      return { issuer: 'Northwind Example Ltd', total: 'EUR 1,323.48', lineItems: [] };
    };
    const res = await post(samplePdf);
    assert.equal(res.status, 200);
    const { invoice } = await res.json();
    assert.match(seenText, /Invoice number: NW-2026-118/);
    assert.equal(invoice.issuer, 'Northwind Example Ltd');
    assert.equal(invoice.totalCents, 132348);
    assert.equal(invoice.vatNumber, null);
  });

  it('refuses files it cannot use, without calling the model', async () => {
    extractFields = async () => assert.fail('the model must not be called');
    const cases = [
      [415, await post('{}', 'application/json')],
      [415, await fetch(`${baseUrl}/extract`, { method: 'POST' })],
      [400, await post('this is not a PDF')],
      [422, await post(file('./no-text.pdf'))],
      [413, await post(Buffer.alloc(11 * 1024 * 1024))],
    ];
    for (const [status, res] of cases) {
      assert.equal(res.status, status);
      assert.equal(typeof (await res.json()).error, 'string');
    }
  });

  it('returns 503 when the model fails', async () => {
    extractFields = async () => {
      throw Object.assign(new Error('model is down'), { code: 'MODEL_FAILED' });
    };
    const res = await post(samplePdf);
    assert.equal(res.status, 503);
    assert.match((await res.json()).error, /not available/);
  });
});
