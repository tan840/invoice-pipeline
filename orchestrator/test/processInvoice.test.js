import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { processInvoice } from '../src/processInvoice.js';

const invoice = { issuer: 'ACME GmbH', vatNumber: 'DE123456789', invoiceNumber: '1' };

// Fake services that remember how they were called
function fakeServices(overrides = {}) {
  const calls = [];
  const answers = {
    extract: invoice, checkVat: 'valid', validate: { decision: 'approved', issues: [] }, store: 7,
    ...overrides,
  };
  const services = { calls };
  for (const name of Object.keys(answers)) {
    services[name] = async (...args) => {
      calls.push([name, ...args]);
      if (answers[name] instanceof Error) throw answers[name];
      return answers[name];
    };
  }
  return services;
}

describe('processInvoice', () => {
  it('calls the services in order and stores the invoice with its decision', async () => {
    const services = fakeServices();
    const result = await processInvoice('pdf', services);
    assert.deepEqual(services.calls, [
      ['extract', 'pdf'],
      ['checkVat', 'DE123456789'],
      ['validate', invoice, 'valid'],
      ['store', { ...invoice, decision: 'approved' }],
    ]);
    assert.deepEqual(result, {
      decision: 'approved', issues: [], vatStatus: 'valid', id: 7, duplicate: false, invoice,
    });
  });

  it('stores invoices that need a review', async () => {
    const services = fakeServices({ validate: { decision: 'review', issues: [{}] } });
    assert.equal((await processInvoice('pdf', services)).id, 7);
    assert.equal(services.calls.at(-1)[1].decision, 'review');
  });

  it('does not store rejected invoices', async () => {
    const services = fakeServices({ validate: { decision: 'rejected', issues: [{}] } });
    const result = await processInvoice('pdf', services);
    assert.deepEqual([result.id, result.duplicate], [null, false]);
    assert.ok(!services.calls.some(([name]) => name === 'store'));
  });

  it('skips the VAT check when there is no VAT number', async () => {
    const services = fakeServices({ extract: { ...invoice, vatNumber: null } });
    assert.equal((await processInvoice('pdf', services)).vatStatus, null);
    assert.ok(!services.calls.some(([name]) => name === 'checkVat'));
  });

  it('reports an invoice that was already stored', async () => {
    const result = await processInvoice('pdf', fakeServices({ store: null }));
    assert.deepEqual([result.id, result.duplicate], [null, true]);
  });

  it('stores nothing when validation fails', async () => {
    const services = fakeServices({ validate: new Error('down') });
    await assert.rejects(processInvoice('pdf', services), /down/);
    assert.ok(!services.calls.some(([name]) => name === 'store'));
  });
});
