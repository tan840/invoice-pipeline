import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { toInvoice } from '../src/toInvoice.js';

const text = `Muster GmbH   USt-IdNr.: DE 123 456 789
Rechnung 2026-0042 vom 10.12.2026
Beratung 8 120,00 € 960,00 €
USt 182,40 €
Gesamt 1.142,40 €`;

const line = { description: 'Beratung', quantity: '8', unitPrice: '120,00 €', amount: '960,00 €' };
const fields = {
  issuer: 'Muster GmbH',
  vatNumber: 'DE 123 456 789',
  invoiceNumber: '2026-0042',
  issueDate: '10.12.2026',
  currency: '€',
  lineItems: [line],
  tax: '182,40 €',
  total: '1.142,40 €',
};
const empty = {
  issuer: null, vatNumber: null, invoiceNumber: null, issueDate: null, currency: null,
  lineItems: [], tax: null, total: null,
};

function firstLine(changes) {
  return toInvoice({ ...fields, lineItems: [{ ...line, ...changes }] }, text).lineItems[0];
}

describe('toInvoice', () => {
  it('converts the copied fields and adds VAT as a line', () => {
    assert.deepEqual(toInvoice(fields, text), {
      issuer: 'Muster GmbH',
      vatNumber: 'DE123456789',
      invoiceNumber: '2026-0042',
      issueDate: '2026-12-10',
      currency: 'EUR',
      totalCents: 114240,
      lineItems: [
        { description: 'Beratung', quantity: 8, unitPriceCents: 12000 },
        { description: 'VAT', quantity: 1, unitPriceCents: 18240 },
      ],
    });
  });

  it('gives null for values that are not printed in the PDF', () => {
    const invented = toInvoice({
      issuer: 'Invented Ltd', vatNumber: 'FR99999999999', invoiceNumber: 'X-1',
      issueDate: '01.01.2020', currency: '$', tax: '5,00', total: '999,00',
      lineItems: [{ description: 'Nothing', quantity: '77', unitPrice: '55,00', amount: '66,00' }],
    }, text);
    assert.deepEqual(invented, {
      issuer: null, vatNumber: null, invoiceNumber: null, issueDate: null, currency: null,
      totalCents: null, lineItems: [{ description: null, quantity: null, unitPriceCents: null }],
    });
  });

  it('accepts a reply in which nothing was found', () => {
    const invoice = toInvoice(empty, text);
    assert.equal(invoice.totalCents, null);
    assert.deepEqual(invoice.lineItems, []);
  });

  it('works out an unreadable quantity or price from the line amount', () => {
    assert.equal(firstLine({ quantity: 'I' }).quantity, 8);
    assert.equal(firstLine({ unitPrice: null }).unitPriceCents, 12000);
    const amountOnly = firstLine({ quantity: null, unitPrice: null });
    assert.deepEqual([amountOnly.quantity, amountOnly.unitPriceCents], [1, 96000]);
  });

  it('does not guess when too little is known', () => {
    assert.equal(firstLine({ quantity: 'I', amount: null }).quantity, null);
    assert.equal(firstLine({ unitPrice: null, amount: null }).unitPriceCents, null);
  });

  it('does not add a VAT line that does not explain the total', () => {
    assert.equal(toInvoice({ ...fields, total: '960,00 €' }, text).lineItems.length, 1);
  });

  it('passes on a date it cannot read, as printed', () => {
    const invoice = toInvoice({ ...empty, issueDate: '30.02.2026' }, 'Datum 30.02.2026');
    assert.equal(invoice.issueDate, '30.02.2026');
  });
});
