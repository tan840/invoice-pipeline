import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { run } from '../src/run.js';

const anyFile = fileURLToPath(import.meta.url); // the fake orchestrator accepts everything
const result = {
  decision: 'approved', issues: [], vatStatus: 'valid', id: 7, duplicate: false,
  invoice: {
    issuer: 'ACME GmbH', vatNumber: 'DE100', invoiceNumber: 'A-1', issueDate: '2026-12-10',
    currency: 'EUR', totalCents: 30050,
    lineItems: [{ description: 'Logo', quantity: 2, unitPriceCents: 15025 }],
  },
};

describe('cli', () => {
  let server;
  let url;
  let answer;
  let received;

  before(async () => {
    server = createServer(async (req, res) => {
      let size = 0;
      for await (const chunk of req) size += chunk.length;
      received = { request: `${req.method} ${req.url}`, type: req.headers['content-type'], key: req.headers['x-api-key'], size };
      res.writeHead(answer.status);
      res.end(typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body));
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${server.address().port}`;
  });

  after(() => {
    server.closeAllConnections();
    server.close();
  });

  function runWith(status, body) {
    answer = { status, body };
    return run([anyFile], { url, apiKey: 'test-key' });
  }

  it('sends the file and prints a stored invoice', async () => {
    const { output, exitCode } = await runWith(201, result);
    assert.equal(exitCode, 0);
    assert.match(output, /^APPROVED, stored with id 7/);
    assert.match(output, /Total: +300\.50 EUR/);
    assert.match(output, /2 x Logo, 150\.25 EUR each/);
    assert.doesNotMatch(output, /Problems/);
    assert.equal(received.request, 'POST /process');
    assert.equal(received.type, 'application/pdf');
    assert.equal(received.key, 'test-key');
    assert.ok(received.size > 0);
  });

  it('prints why an invoice was rejected, also when fields are missing', async () => {
    const invoice = {
      issuer: null, vatNumber: null, invoiceNumber: null, issueDate: null, currency: null,
      totalCents: null, lineItems: [],
    };
    const { output, exitCode } = await runWith(200, {
      ...result, decision: 'rejected', id: null, vatStatus: null, invoice,
      issues: [{ severity: 'error', message: 'issuer is missing' }],
    });
    assert.equal(exitCode, 1);
    assert.match(output, /^REJECTED, not stored/);
    assert.match(output, /\(not found\) \(not checked\)/);
    assert.match(output, /error: issuer is missing/);
  });

  it('reports a duplicate', async () => {
    const { output, exitCode } = await runWith(409, { ...result, id: null, duplicate: true });
    assert.equal(exitCode, 1);
    assert.match(output, /^DUPLICATE/);
  });

  it('removes terminal control characters from invoice text', async () => {
    const invoice = { ...result.invoice, issuer: 'ACME\u001b[2J' };
    const { output } = await runWith(201, { ...result, invoice });
    assert.ok(!output.includes('\u001b'));
  });

  it('exits with 2 when the invoice could not be processed', async () => {
    const refused = await runWith(422, { error: 'no text' });
    assert.deepEqual(refused, { output: 'Not processed: no text', exitCode: 2 });
    const wrongKey = await runWith(401, { error: 'Missing or wrong API key' });
    assert.equal(wrongKey.exitCode, 2);
    assert.match(wrongKey.output, /API_KEY/);
    assert.equal((await runWith(200, 'not json')).exitCode, 2);
    assert.equal((await runWith(200, {})).exitCode, 2);
  });

  it('exits with 2 for wrong arguments, a missing file, or no orchestrator', async () => {
    assert.match((await run([])).output, /^Usage/);
    assert.match((await run(['--help'])).output, /^Usage/);
    assert.match((await run(['missing.pdf'], { url })).output, /ENOENT/);

    const closed = createServer();
    await new Promise((resolve) => closed.listen(0, '127.0.0.1', resolve));
    const { port } = closed.address();
    await new Promise((resolve) => closed.close(resolve));
    const { output, exitCode } = await run([anyFile], { url: `http://127.0.0.1:${port}` });
    assert.equal(exitCode, 2);
    assert.match(output, /npm start/);
  });
});
