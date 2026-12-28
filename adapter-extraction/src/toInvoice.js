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
 * Reads quantity and unit price from the printed row of a line item, by looking
 * for two neighbouring numbers that multiply to the line amount.
 * @param {string} text The text of the PDF.
 * @param {string | null} description The start of the row.
 * @param {number | null} amountCents The line amount; if null, the last number in the row.
 * @returns {{ quantity: number, unitPriceCents: number } | null} null if it is not clear.
 */
function readRow(text, description, amountCents) {
  if (!description) return null;
  const found = new Map();

  for (const row of text.split('\n')) {
    const start = row.toLowerCase().indexOf(description.toLowerCase());
    if (start === -1) continue;
    const tokens = row.slice(start + description.length).match(/\d[\d.,]*/g) ?? [];
    const amount = amountCents ?? parseCents(tokens.at(-1));

    // Simple invoices print only an amount, which means one of each
    if (tokens.length === 1 && parseCents(tokens[0]) === amount) {
      found.set(`1 ${amount}`, { quantity: 1, unitPriceCents: amount });
    }
    for (let i = 0; i + 2 < tokens.length; i += 1) {
      let [quantity, price] = [tokens[i], tokens[i + 1]];
      // Some layouts print the price first; prices have cents, whole quantities do not
      if (/[.,]\d{2}$/.test(quantity) && !/[.,]\d{2}$/.test(price)) {
        [quantity, price] = [price, quantity];
      }
      const result = { quantity: parseNumber(quantity), unitPriceCents: parseCents(price) };
      if (Math.round(result.quantity * result.unitPriceCents) === amount) {
        found.set(`${result.quantity} ${result.unitPriceCents}`, result);
      }
    }
  }
  return found.size === 1 ? [...found.values()][0] : null;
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
    const description = printed(line?.description);
    // The printed row is more reliable than the model, which sometimes puts a
    // number in the wrong field. Without a clear row, use what the model copied.
    const fromRow = readRow(text, description, printedCents(line?.amount));
    return {
      description,
      quantity: fromRow?.quantity ?? printedQuantity(line?.quantity),
      unitPriceCents: fromRow?.unitPriceCents ?? printedCents(line?.unitPrice),
    };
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
