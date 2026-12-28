import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createModelClient } from '../src/modelClient.js';

// A small local server plays the role of Ollama, so no model is needed
describe('createModelClient', () => {
  let server;
  let url;
  let reply; // the text to answer with, or null to never answer
  let received;

  before(async () => {
    server = createServer(async (req, res) => {
      let body = '';
      for await (const chunk of req) body += chunk;
      received = { path: req.url, body: JSON.parse(body) };
      if (reply !== null) res.end(reply);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${server.address().port}`;
  });

  after(() => {
    server.closeAllConnections();
    server.close();
  });

  const modelSays = (content, extra = {}) => JSON.stringify({ message: { content }, ...extra });
  const extract = (timeoutMs = 2000) =>
    createModelClient({ url, model: 'test-model', timeoutMs }).extractFields('INVOICE 42');

  it('sends the invoice text and returns the fields', async () => {
    reply = modelSays('{"issuer":"ACME","lineItems":[]}');
    assert.deepEqual(await extract(), { issuer: 'ACME', lineItems: [] });
    assert.equal(received.path, '/api/chat');
    assert.equal(received.body.model, 'test-model');
    assert.match(received.body.messages.at(-1).content, /INVOICE 42/);
  });

  it('fails with MODEL_FAILED when the reply cannot be used', async () => {
    const replies = [
      '{"error":"model not found"}', 'not json', '{}', 'null', modelSays('oops'), modelSays('null'),
      modelSays('{"issuer":"ACME"}'), modelSays('{"lineItems":[]}', { done_reason: 'length' }),
    ];
    for (reply of replies) {
      await assert.rejects(extract(), { code: 'MODEL_FAILED' }, reply);
    }
  });

  it('fails with MODEL_FAILED after the timeout', async () => {
    reply = null;
    await assert.rejects(extract(100), { code: 'MODEL_FAILED' });
  });

  it('rejects a timeout that is not a positive whole number', () => {
    assert.throws(() => createModelClient({ timeoutMs: NaN }), TypeError);
  });
});
