import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { evaluateInvoice } from '../src/evaluateInvoice.js';

const goodInvoice = {
  issuer: 'ACME GmbH',
  vatNumber: 'DE123456789',
  invoiceNumber: '2026-0042',
  issueDate: '2026-12-10',
  currency: 'EUR',
  totalCents: 12050,
  lineItems: [{ description: 'Consulting', quantity: 1, unitPriceCents: 12050 }],
};

// Evaluates the good invoice with some fields changed
function evaluate(changes = {}, context = {}) {
  return evaluateInvoice(
    { ...goodInvoice, ...changes },
    { vatStatus: 'valid', today: '2026-12-28', ...context }
  );
}

function assertRejectedBy(rule, changes) {
  const { decision, issues } = evaluate(changes);
  assert.equal(decision, 'rejected');
  assert.deepEqual(issues.map((issue) => issue.rule), [rule], JSON.stringify(changes));
}

describe('evaluateInvoice', () => {
  it('approves a correct invoice', () => {
    assert.deepEqual(evaluate(), { decision: 'approved', issues: [] });
  });

  it('rejects each missing field once', () => {
    for (const field of Object.keys(goodInvoice)) {
      for (const value of [undefined, null]) assertRejectedBy('required-fields', { [field]: value });
    }
    assertRejectedBy('required-fields', { issuer: '  ' });
    assertRejectedBy('required-fields', { lineItems: [] });
    assert.equal(evaluateInvoice({}).issues.length, 7);
  });

  it('rejects dates that are not real or are in the future', () => {
    for (const issueDate of ['hello', '10/12/2026', '2026-02-30', '2026-13-01', 20261210, '2026-12-29']) {
      assertRejectedBy('issue-date', { issueDate });
    }
    assert.equal(evaluate({ issueDate: '2026-12-28' }).decision, 'approved');
  });

  it('rejects unknown currencies', () => {
    for (const currency of ['euro', 'eur', 'ZZZ', 5]) assertRejectedBy('currency', { currency });
    assert.equal(evaluate({ currency: 'SEK' }).decision, 'approved');
  });

  it('rejects a total that is not a whole number above 0', () => {
    for (const totalCents of [120.5, '12050']) assertRejectedBy('positive-total', { totalCents });
    for (const totalCents of [0, -5]) {
      assert.ok(evaluate({ totalCents }).issues.some((issue) => issue.rule === 'positive-total'));
    }
  });

  it('rejects broken line items', () => {
    for (const line of [null, 'x', {}, { quantity: 0, unitPriceCents: 1 }, { quantity: 1, unitPriceCents: 1.5 }]) {
      assertRejectedBy('line-items', { lineItems: [line] });
    }
    assertRejectedBy('line-items', { lineItems: 'x' });
  });

  it('compares the total with the line items', () => {
    assertRejectedBy('total-matches-lines', { totalCents: 12051 });
    // 1.5 x 333 = 499.5, rounded to 500, minus a discount of 100
    const lineItems = [{ quantity: 1.5, unitPriceCents: 333 }, { quantity: 1, unitPriceCents: -100 }];
    assert.equal(evaluate({ lineItems, totalCents: 400 }).decision, 'approved');
  });

  it('rejects an invalid VAT number', () => {
    const { decision, issues } = evaluate({}, { vatStatus: 'invalid' });
    assert.equal(decision, 'rejected');
    assert.equal(issues[0].rule, 'vat-number');
  });

  it('asks for a review when the VAT number could not be checked', () => {
    for (const vatStatus of ['unavailable', undefined, null]) {
      const { decision, issues } = evaluate({}, { vatStatus });
      assert.equal(decision, 'review');
      assert.equal(issues[0].severity, 'warning');
    }
  });

  it('rejects when there are both errors and warnings', () => {
    const { decision, issues } = evaluate({ currency: 'euro' }, { vatStatus: 'unavailable' });
    assert.equal(decision, 'rejected');
    assert.equal(issues.length, 2);
  });
});
