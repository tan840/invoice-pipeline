import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createServices } from '../src/services.js';

// One small local server plays the role of all the other services
describe('createServices', () => {
  let server;
  let services;
  let answer; // { status, body }, or null to never answer
  let received;

  before(async () => {
    server = createServer(async (req, res) => {
      let body = '';
      for await (const chunk of req) body += chunk;
      received = { request: `${req.method} ${req.url}`, type: req.headers['content-type'], body };
      if (answer === null) return;
      res.writeHead(answer.status);
      res.end(typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body));
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${server.address().port}`;
    services = createServices({
      extractionUrl: url, vatUrl: url, validationUrl: url, dataUrl: url,
      extractionTimeoutMs: 300, timeoutMs: 300,
    });
  });

  after(() => {
    server.closeAllConnections();
    server.close();
  });

  const answers = (status, body) => { answer = { status, body }; };

  it('extract sends the PDF and returns the invoice', async () => {
    answers(200, { invoice: { issuer: 'ACME' } });
    assert.deepEqual(await services.extract(Buffer.from('%PDF')), { issuer: 'ACME' });
    assert.deepEqual(received, { request: 'POST /extract', type: 'application/pdf', body: '%PDF' });
  });

  it('extract passes on why a file was refused', async () => {
    for (const status of [400, 413, 422]) {
      answers(status, { error: 'bad file' });
      await assert.rejects(services.extract(Buffer.from('x')), {
        code: 'FILE_REFUSED', status, message: 'bad file',
      });
    }
  });

  it('checkVat returns the status and escapes the number', async () => {
    for (const status of ['valid', 'invalid', 'unavailable']) {
      answers(200, { status });
      assert.equal(await services.checkVat('DE1/2'), status);
    }
    assert.equal(received.request, 'GET /vat/DE1%2F2');
    answers(400, { error: 'wrong format' });
    assert.equal(await services.checkVat('hello'), 'invalid');
  });

  it('checkVat answers unavailable instead of failing', async () => {
    for (const [status, body] of [[500, {}], [404, {}], [200, 'not json'], [200, {}]]) {
      answers(status, body);
      assert.equal(await services.checkVat('DE100'), 'unavailable');
    }
    answer = null;
    assert.equal(await services.checkVat('DE100'), 'unavailable');
  });

  it('validate sends the invoice and VAT status', async () => {
    answers(200, { decision: 'approved', issues: [] });
    assert.deepEqual(await services.validate({ a: 1 }, 'valid'), { decision: 'approved', issues: [] });
    assert.deepEqual(JSON.parse(received.body), { invoice: { a: 1 }, vatStatus: 'valid' });
  });

  it('store returns the id, or null for a duplicate', async () => {
    answers(201, { id: 3 });
    assert.equal(await services.store({ issuer: 'A' }), 3);
    assert.equal(received.request, 'POST /invoices');
    answers(409, { error: 'exists' });
    assert.equal(await services.store({ issuer: 'A' }), null);
  });

  it('extract, validate and store fail with the name of the service', async () => {
    const calls = {
      extraction: () => services.extract(Buffer.from('x')),
      validation: () => services.validate({}, null),
      data: () => services.store({}),
    };
    for (const [service, run] of Object.entries(calls)) {
      for (const bad of [{ status: 503, body: {} }, { status: 200, body: 'not json' }, { status: 200, body: {} }, null]) {
        answer = bad;
        await assert.rejects(run(), { code: 'SERVICE_FAILED', service });
      }
    }
  });
});
