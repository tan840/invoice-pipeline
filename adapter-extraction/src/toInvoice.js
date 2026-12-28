import { parseCents, parseCurrency, parseDate, parseNumber } from './parseValues.js';

// Text without spaces and in lower case, to compare regardless of layout
function squash(text) {
  return text.replace(/\s/g, '').toLowerCase();
}

// Every number printed in the text, in cents and without its sign
function printedNumbers(text) {
  const tokens = [
    ...(text.match(/\d[\d.,]*/g) ?? []),
    ...(text.match(/\d{1,3}(?:[\s'’]\d{3})+(?:[.,]\d{1,2})?(?!\d)/g) ?? []),
  ];
  return new Set(tokens.map(parseCents));
}

/**
 * Turns the fields copied by the model into an invoice in the format of the
 * data service. A value that is not really printed in the PDF was made up by
 * the model, so it becomes null.
 * @param {object} fields The reply of modelClient.extractFields.
 * @param {string} text The text of the PDF.
 */
export function toInvoice(fields, text) {
  const squashedText = squash(text);
  const numbers = printedNumbers(text);

  function printed(value) {
    if (typeof value !== 'string' || value.trim() === '') return null;
    return squashedText.includes(squash(value)) ? value.trim() : null;
  }
  function printedCents(value) {
    const cents = parseCents(value);
    return cents !== null && numbers.has(Math.abs(cents)) ? cents : null;
  }

  function printedQuantity(value) {
    const quantity = parseNumber(value);
    return quantity !== null && numbers.has(Math.round(quantity * 100)) ? quantity : null;
  }

  const lineItems = fields.lineItems.map((line) => {
    let quantity = printedQuantity(line?.quantity);
    let unitPriceCents = printedCents(line?.unitPrice);
    const amountCents = printedCents(line?.amount);

    // If one value is missing, the other two may tell what it is
    if (quantity === null && unitPriceCents && amountCents) {
      const derived = Math.round((amountCents / unitPriceCents) * 100) / 100;
      const isExact = Math.round(derived * unitPriceCents) === amountCents;
      if (isExact && (derived === 1 || numbers.has(Math.round(derived * 100)))) quantity = derived;
    }
    // Simple invoices print only an amount, which means one of each
    if (quantity === null && unitPriceCents === null && amountCents !== null) quantity = 1;
    if (unitPriceCents === null && quantity && Number.isInteger(amountCents / quantity)) {
      unitPriceCents = amountCents === null ? null : amountCents / quantity;
    }
    return { description: printed(line?.description), quantity, unitPriceCents };
  });

  // Prices usually exclude VAT while the total includes it. The invoice format
  // has no tax field, so VAT becomes a line of its own when the total needs it.
  const totalCents = printedCents(fields.total);
  const taxCents = printedCents(fields.tax);
  const sum = lineItems.reduce(
    (cents, line) => cents + Math.round(line.quantity * line.unitPriceCents), 0
  );
  if (taxCents && sum + taxCents === totalCents) {
    lineItems.push({ description: 'VAT', quantity: 1, unitPriceCents: taxCents });
  }

  const issueDate = printed(fields.issueDate);
  const currency = printed(fields.currency);
  return {
    issuer: printed(fields.issuer),
    vatNumber: printed(fields.vatNumber)?.replace(/[\s-]/g, '').toUpperCase() ?? null,
    invoiceNumber: printed(fields.invoiceNumber),
    // A date we cannot read is passed on as printed, so validation can report it
    issueDate: parseDate(issueDate) ?? issueDate,
    currency: currency && parseCurrency(currency),
    totalCents,
    lineItems,
  };
}
