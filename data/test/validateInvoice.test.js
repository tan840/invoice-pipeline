import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateInvoice } from '../src/validateInvoice.js';

describe('validateInvoice', () => {
  it('accepts a full valid invoice', () => {
    const errors = validateInvoice({
      issuer: 'ACME GmbH',
      vatNumber: 'DE123456789',
      invoiceNumber: '2026-0042',
      issueDate: '2026-12-10',
      currency: 'EUR',
      totalCents: 12050,
      lineItems: [],
    });
    assert.deepEqual(errors, []);
  });

  it('accepts a minimal invoice (only required fields)', () => {
    assert.deepEqual(validateInvoice({ issuer: 'A', invoiceNumber: '1' }), []);
  });

  it('rejects a body that is not an object', () => {
    assert.equal(validateInvoice(null).length, 1);
    assert.equal(validateInvoice([]).length, 1);
    assert.equal(validateInvoice('text').length, 1);
  });

  it('requires issuer and invoiceNumber as non-empty strings', () => {
    assert.equal(validateInvoice({}).length, 2);
    assert.equal(validateInvoice({ issuer: '', invoiceNumber: '1' }).length, 1);
    assert.equal(validateInvoice({ issuer: 'A', invoiceNumber: '  ' }).length, 1);
    assert.equal(validateInvoice({ issuer: 123, invoiceNumber: '1' }).length, 1);
  });

  it('checks the types of optional fields when present', () => {
    const base = { issuer: 'A', invoiceNumber: '1' };
    assert.equal(validateInvoice({ ...base, vatNumber: 5 }).length, 1);
    assert.equal(validateInvoice({ ...base, issueDate: 20261210 }).length, 1);
    assert.equal(validateInvoice({ ...base, currency: true }).length, 1);
    assert.equal(validateInvoice({ ...base, totalCents: 120.5 }).length, 1);
    assert.equal(validateInvoice({ ...base, totalCents: '12050' }).length, 1);
    assert.equal(validateInvoice({ ...base, lineItems: 'x' }).length, 1);
  });

  it('accepts only the decisions of invoices that are stored', () => {
    const base = { issuer: 'A', invoiceNumber: '1' };
    assert.deepEqual(validateInvoice({ ...base, decision: 'approved' }), []);
    assert.deepEqual(validateInvoice({ ...base, decision: 'review' }), []);
    assert.equal(validateInvoice({ ...base, decision: 'rejected' }).length, 1);
  });

  it('treats null optional fields as absent', () => {
    assert.deepEqual(
      validateInvoice({ issuer: 'A', invoiceNumber: '1', totalCents: null, lineItems: null }),
      []
    );
  });
});
